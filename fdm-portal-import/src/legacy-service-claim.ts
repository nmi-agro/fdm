import { checkPermission, FdmType } from "@nmi-agro/fdm-core"
import z from "zod"
import { handleError, handleErrorResponse, makeError } from "./error"
import { authorized, endpoint, legacyExportServiceClient } from "./legacy-service-client"
import { LegacyFarmNotFoundError, resolveUserEmailAddress } from "./legacy-service-util"
import { DateTimeSchema, FdmFarmIdSchema, PrincipalIdSchema } from "./schemas"
import { parseResponseBody } from "./validation"

/** Thrown when the legacy farm was already claimed for another FDM farm. */
export const ClaimConflictError = makeError(
  409,
  "claim_conflict",
  "The legacy farm was already imported into another farm.",
)

/**
 * Response body of `POST /farm-claims`. The claim also holds the id of the legacy farm, which is
 * left out here on purpose: parsing strips it, so it never reaches the caller.
 */
export const FarmClaimSchema = z
  .object({
    b_id_farm: FdmFarmIdSchema,
    principal_id: PrincipalIdSchema,
    claimed_at: DateTimeSchema.describe("When the legacy farm was claimed."),
    released_at: DateTimeSchema.nullable().describe(
      "When the claim was released, so that the legacy farm can be imported again. `null` while the claim holds.",
    ),
  })
  .describe("A record that a legacy farm was imported into an FDM farm.")

export type FarmClaim = z.infer<typeof FarmClaimSchema>

/** Result of {@link claimLegacyFarmOfUser}. */
export interface ClaimLegacyFarmResult {
  /** The claim. */
  claim: FarmClaim
  /** `true` when this call created the claim, `false` when the claim already existed. */
  created: boolean
}

interface ClaimFarmOptions {
  signal?: AbortSignal
}

/**
 * Records that the legacy farm of the user was imported into the given FDM farm. Afterwards a
 * lookup of the user returns `already_imported` with this farm, and the legacy farm cannot be
 * imported again. Claiming the same farm again is safe: the existing claim is returned.
 *
 * Call it after the import has been committed.
 *
 * @param fdm The FDM instance.
 * @param principal_id The user who imported the farm. Needs write access to the farm.
 * @param b_id_farm The FDM farm that the legacy farm was imported into.
 * @param options Optional abort signal for the request.
 * @returns The claim, without the id of the legacy farm.
 * @throws `legacy_farm_not_found` when the user has no legacy farm, and `claim_conflict` when the
 *   legacy farm was already claimed for another FDM farm.
 */
export async function claimLegacyFarmOfUser(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
  options?: ClaimFarmOptions,
): Promise<ClaimLegacyFarmResult> {
  try {
    await checkPermission(fdm, "farm", "write", b_id_farm, principal_id, "claimLegacyFarmOfUser")
    const email = await resolveUserEmailAddress(fdm, principal_id)

    return await claimLegacyFarm(email, principal_id, b_id_farm, options ?? {})
  } catch (err) {
    throw handleError(err, "Exception for claimLegacyFarmOfUser")
  }
}

/** Calls the /farm-claims endpoint on the legacy portal export service. There is no exception handling. */
async function claimLegacyFarm(
  email: string,
  principal_id: string,
  b_id_farm: string,
  options: ClaimFarmOptions,
): Promise<ClaimLegacyFarmResult> {
  const response = await legacyExportServiceClient.request(
    endpoint("/farm-claims"),
    await authorized({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: email,
        principal_id: principal_id,
        b_id_farm: b_id_farm,
      }),
      signal: options.signal,
    }),
  )

  if (!response.ok) {
    if (response.status === 404) {
      throw new LegacyFarmNotFoundError()
    }
    if (response.status === 409) {
      throw new ClaimConflictError()
    }

    throw handleErrorResponse(response)
  }

  return {
    claim: await parseResponseBody(FarmClaimSchema, response),
    created: response.status === 201,
  }
}
