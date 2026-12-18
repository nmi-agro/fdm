import { FdmType } from "@nmi-agro/fdm-core"
import z from "zod"
import { handleError, handleErrorResponse, makeError } from "./error"
import { authorized, endpoint, legacyExportServiceClient } from "./legacy-service-client"
import { resolveUserEmailAddress } from "./legacy-service-util"
import {
  DateTimeSchema,
  EmailSchema,
  LegacyFarmNameSchema,
  LookupReferenceSchema,
  PrincipalIdSchema,
} from "./schemas"
import { displayFarmName } from "./util"
import { parseResponseBody } from "./validation"

// We use 400 so that we don't trigger a not found page.

/** Thrown when a lookup reference is unknown, expired, of another user, or can no longer be used. */
export const LookupReferenceExpiredError = makeError(
  400,
  "lookup_reference_expired",
  "The lookup reference is not valid or has expired.",
)

/** Thrown when the farm of the advised farmer was imported after the advisor lookup. */
export const FarmerAlreadyImportedError = makeError(
  400,
  "farmer_already_imported",
  "The farm of this farmer is already imported.",
)

/** Request body of `POST /advisor-lookups`. */
export const AdvisorLookupRequestSchema = z.object({
  principal_id: PrincipalIdSchema.describe(
    "Id of the signed-in FDM user who looks up. Only this user can use the returned lookup references.",
  ),
  email: EmailSchema.describe(
    "Verified email address of the signed-in FDM user. fdm-app only sends verified addresses.",
  ),
})

/** A farmer whom the user advised in the legacy portal. */
export const AdvisedFarmerSchema = z
  .object({
    name: z.string().nullable().describe("Name of the farmer. `null` when not set."),
    b_name_farm: LegacyFarmNameSchema,
    status: z
      .enum(["not_invited", "invited", "imported"])
      .describe(
        "`not_invited`: this advisor has not invited the farmer. `invited`: this advisor invited the farmer before and may do so again. `imported`: the farm is already in FDM, so there is nothing to invite for.",
      ),
    invited_at: DateTimeSchema.nullable().describe(
      "When this advisor last invited the farmer, in UTC. `null` when they did not.",
    ),
    lookup_reference: LookupReferenceSchema.nullable().describe(
      "Reference to send to `POST /advisor-requests` to invite this farmer. Valid for one hour after `looked_up_at`. `null` when the farmer can't be invited: the farm is already imported, or no email address is known that finds this farm. The helpdesk can solve the second case.",
    ),
    looked_up_at: DateTimeSchema.describe("When this lookup was done, in UTC."),
  })
  .describe(
    "A farmer whom the user advised in the legacy portal. It contains no legacy identifier and no email address.",
  )

/** Response body of `POST /advisor-lookups`. */
export const AdvisorLookupResponseSchema = z.array(AdvisedFarmerSchema)

/** Request body of `POST /advisor-requests`. */
export const AdvisorRequestSchema = z.object({
  principal_id: PrincipalIdSchema.describe(
    "Id of the FDM user who invites the farmer. Must be the user who did the advisor lookup.",
  ),
  lookup_reference: LookupReferenceSchema,
})

/** Response body of `POST /advisor-requests`. */
export const AdvisorRequestResponseSchema = z.object({
  result: z.literal("success").describe("The request was recorded."),
  looked_up_at: DateTimeSchema.describe(
    "When the advisor lookup that returned the `lookup_reference` was done, in UTC.",
  ),
  email: z
    .string()
    .describe(
      "Email address to send the invitation to: that of the newest helpdesk override of the farm, otherwise the farmer's address in the legacy portal.",
    ),
  b_name_farm: LegacyFarmNameSchema,
})

/** A farmer whom the user advised in the legacy portal. */
export type AdvisedFarmer = z.infer<typeof AdvisedFarmerSchema>

/** Result of {@link requestFarmerInvitationOfUser}. The email address is for the server only. */
export type AdvisorRequestResult = z.infer<typeof AdvisorRequestResponseSchema>

interface AdvisorOptions {
  signal?: AbortSignal
}

/**
 * Lists the farmers whom the user advised in the legacy portal, with the status of each: not
 * invited, invited by this user, or already imported. The email address of the user is looked up
 * on the database first.
 *
 * @param fdm The FDM instance.
 * @param principal_id The signed-in user. Organizations are refused.
 * @param options Optional abort signal for the request.
 * @returns The advised farmers, empty when the user advised nobody. Farm names that are the
 *   portal's default name are `null`.
 */
export async function lookupAdvisedFarmersOfUser(
  fdm: FdmType,
  principal_id: string,
  options?: AdvisorOptions,
): Promise<AdvisedFarmer[]> {
  try {
    const email = await resolveUserEmailAddress(fdm, principal_id)

    return await lookupAdvisedFarmers(email, principal_id, options ?? {})
  } catch (err) {
    throw handleError(err, "Exception for lookupAdvisedFarmersOfUser")
  }
}

/**
 * Lists the farmers whom the given email address advised in the legacy portal. The caller must
 * pass an address that was verified server side, of the given principal.
 *
 * @param email Verified email address of the user.
 * @param principal_id The user; only they can use the returned lookup references.
 * @param options Optional abort signal for the request.
 */
export async function lookupAdvisedFarmersByEmail(
  email: string,
  principal_id: string,
  options?: AdvisorOptions,
): Promise<AdvisedFarmer[]> {
  try {
    return await lookupAdvisedFarmers(email, principal_id, options ?? {})
  } catch (err) {
    throw handleError(err, "Exception for lookupAdvisedFarmersByEmail")
  }
}

/**
 * Records at the service that the user invites the advised farmer of the lookup reference, and
 * returns the address to send the invitation to. Send it only to that address, and never pass the
 * address on to the client.
 *
 * @param fdm The FDM instance.
 * @param principal_id The user who did the advisor lookup. Organizations are refused.
 * @param lookup_reference A reference from {@link lookupAdvisedFarmersOfUser} of this user.
 * @param options Optional abort signal for the request.
 * @returns The recipient address, the farm name (`null` for the portal's default name) and when
 *   the lookup was done.
 * @throws `lookup_reference_expired` when the reference is unknown, expired or of another user,
 *   and `farmer_already_imported` when the farm was imported after the lookup.
 */
export async function requestFarmerInvitationOfUser(
  fdm: FdmType,
  principal_id: string,
  lookup_reference: string,
  options?: AdvisorOptions,
): Promise<AdvisorRequestResult> {
  try {
    // Only a verified user may invite, as only they can look up.
    await resolveUserEmailAddress(fdm, principal_id)

    return await requestFarmerInvitation(principal_id, lookup_reference, options ?? {})
  } catch (err) {
    throw handleError(err, "Exception for requestFarmerInvitationOfUser")
  }
}

/** Calls the /advisor-lookups endpoint on the legacy portal export service. There is no exception handling. */
async function lookupAdvisedFarmers(
  email: string,
  principal_id: string,
  options: AdvisorOptions,
): Promise<AdvisedFarmer[]> {
  const response = await legacyExportServiceClient.request(
    endpoint("/advisor-lookups"),
    await authorized({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ principal_id: principal_id, email: email }),
      signal: options.signal,
    }),
  )

  if (!response.ok) {
    throw handleErrorResponse(response)
  }

  const farmers = await parseResponseBody(AdvisorLookupResponseSchema, response)

  return farmers.map((farmer) => ({
    ...farmer,
    b_name_farm: displayFarmName(farmer.b_name_farm),
  }))
}

/** Calls the /advisor-requests endpoint on the legacy portal export service. There is no exception handling. */
async function requestFarmerInvitation(
  principal_id: string,
  lookup_reference: string,
  options: AdvisorOptions,
): Promise<AdvisorRequestResult> {
  const response = await legacyExportServiceClient.request(
    endpoint("/advisor-requests"),
    await authorized({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ principal_id: principal_id, lookup_reference: lookup_reference }),
      signal: options.signal,
    }),
  )

  if (!response.ok) {
    if (response.status === 404) {
      throw new LookupReferenceExpiredError()
    }
    if (response.status === 409) {
      throw new FarmerAlreadyImportedError()
    }

    throw handleErrorResponse(response)
  }

  const result = await parseResponseBody(AdvisorRequestResponseSchema, response)

  return { ...result, b_name_farm: displayFarmName(result.b_name_farm) }
}
