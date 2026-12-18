import z from "zod"
import {
  DateTimeSchema,
  EmailSchema,
  LegacyFarmNameSchema,
  LookupReferenceSchema,
  PrincipalIdSchema,
} from "./schemas"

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

export type AdvisedFarmer = z.infer<typeof AdvisedFarmerSchema>

export type AdvisorRequest = z.infer<typeof AdvisorRequestResponseSchema>
