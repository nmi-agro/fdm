import { FdmType } from "@nmi-agro/fdm-core"
import z from "zod"
import { handleError, handleErrorResponse } from "./error"
import { authorized, endpoint, legacyExportServiceClient } from "./legacy-service-client"
import { LegacyFarmNotFoundError, resolveUserEmailAddress } from "./legacy-service-util"
import { FdmFarmIdSchema } from "./schemas"
import { displayFarmName } from "./util"
import { parseResponseBody } from "./validation"

/** Summary of a legacy farm, shown to the user before they confirm the import. */
export const LegacyFarmSummarySchema = z
  .object({
    b_name_farm: z
      .string()
      .nullable()
      .describe(
        "Name of the farm. `null` when not set, or when it is the portal's default name `Farm 1`.",
      ),
    b_years_farm: z
      .int()
      .array()
      .describe(
        "Years in which the farm has fields, ascending. Empty when the farm has no fields.",
      ),
    counts: z
      .looseObject({
        fields: z.int().describe("Number of fields."),
        cultivations: z.int().describe("Number of cultivations."),
        measures: z.int().describe("Number of BBWP measures."),
        fertilizer_applications: z.int().describe("Number of fertilizer applications."),
        advisors: z.int().describe("Number of linked advisors."),
      })
      .describe("Number of items per kind, over all years."),
  })
  .describe(
    "Summary of a legacy farm, shown to the user before they confirm the import. It contains no legacy identifier: the export and the claim find the farm from the email address.",
  )

/** Response body of `POST /lookups`: a union on `result`. */
export const LookupResultSchema = z.discriminatedUnion("result", [
  z.object({
    result: z.literal("none").describe("No legacy farm belongs to the email address."),
  }),
  z.object({
    result: z
      .literal("found")
      .describe("The legacy farm of the email address. An email address has at most one farm."),
    farm: LegacyFarmSummarySchema,
  }),
  z.object({
    result: z.literal("already_imported").describe("The matching legacy farm was imported before."),
    b_id_farm: FdmFarmIdSchema,
  }),
])

interface LookupOptions {
  signal?: AbortSignal
}
export type LookupResult = z.infer<typeof LookupResultSchema>

/** Looks up a legacy farm with the user's email address. The user is looked up on the database first. */
export async function lookupLegacyFarmOfUser(
  fdm: FdmType,
  principal_id: string,
  options?: { signal: AbortSignal },
) {
  try {
    const email = await resolveUserEmailAddress(fdm, principal_id)

    return await lookupLegacyFarm(email, options ?? {})
  } catch (err) {
    throw handleError(err, "Exception for lookupLegacyFarmOfUser")
  }
}

/** Looks up a legacy farm with the given email address. */
export async function lookupLegacyFarmByEmail(email: string, options?: LookupOptions) {
  try {
    return await lookupLegacyFarm(email, options ?? {})
  } catch (err) {
    throw handleError(err, "Exception for lookupLegacyFarmByEmail")
  }
}

/** Calls the /lookups endpoint on the legacy portal export service. There is no exception handling. */
async function lookupLegacyFarm(email: string, options: LookupOptions) {
  const response = await legacyExportServiceClient.request(
    endpoint("/lookups"),
    await authorized({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: email }),
      signal: options.signal,
    }),
  )

  if (!response.ok) {
    if (response.status === 404) {
      throw new LegacyFarmNotFoundError()
    }

    throw handleErrorResponse(response)
  }

  const result = await parseResponseBody(LookupResultSchema, response)

  if (result.result !== "found") {
    return result
  }

  return {
    ...result,
    farm: { ...result.farm, b_name_farm: displayFarmName(result.farm.b_name_farm) },
  }
}
