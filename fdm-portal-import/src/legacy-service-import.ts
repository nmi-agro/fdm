import { FdmType } from "@nmi-agro/fdm-core"
import z from "zod"
import { handleError, handleErrorResponse } from "./error"
import { authorized, endpoint, legacyExportServiceClient } from "./legacy-service-client"
import { LegacyFarmNotFoundError, resolveUserEmailAddress } from "./legacy-service-util"
import { ExportFarmStepSchema, InvitationSuggestionSchema } from "./schemas"
import { parseResponseBody } from "./validation"

/** Response body of `POST /farms/export`. */
export const ExportFarmResponseSchema = z.object({
  stats: z
    .object({
      numFields: z.int().describe("Number of fields to be imported."),
      numWarnings: z
        .object({
          merged_fields: z.int().describe("Legacy per-year field records merged into one field."),
          merged_zones: z.int().describe("Fields with several zones that were simplified."),
          invalid_geometry: z.int().describe("Invalid geometries that were skipped or repaired."),
          unknown_cultivation: z.int().describe("Cultivations with an unknown crop code."),
          unknown_fertilizer: z.int().describe("Fertilizers without a catalogue match."),
          unknown_measure: z.int().describe("Measures that could not be mapped."),
          unknown_cattle_type: z
            .int()
            .describe("Grazings with a cattle type without an animal category."),
        })
        .describe("Number of warnings per kind."),
      numInvalid: z
        .object({
          farm: z.int().describe("Invalid farms."),
          field: z.int().describe("Invalid fields."),
          zone: z.int().describe("Invalid zones."),
          cultivation: z.int().describe("Invalid cultivations."),
          harvest: z.int().describe("Invalid harvests."),
          fertilizerApplication: z.int().describe("Invalid fertilizer applications."),
          soilAnalysis: z.int().describe("Invalid soil analyses."),
          measure: z.int().describe("Invalid measures."),
          grazing: z.int().describe("Invalid grazings."),
        })
        .describe(
          "Number of invalid objects encountered. Some of the counted objects might have been corrected instead of being rejected entirely.",
        ),
    })
    .describe("Some summary statistics."),
  steps: z
    .array(ExportFarmStepSchema)
    .describe(
      "Steps to create a new farm and add cultivations, fertilizer applications, soil analyses, measures, herds and grazings to it, porting the old farm to FDM. The ids in the steps are obfuscated and only link the steps of this export.",
    ),
  invitationSuggestions: z
    .array(InvitationSuggestionSchema)
    .describe("Advisors to invite on the farm."),
})

interface ImportFarmOptions {
  signal?: AbortSignal
  /**
   * Number of animals according to the user, from 1 to 5000, for the grazings without a number of
   * animals (see `lacksOnlyGrazingCount`).
   */
  default_grazing_count?: number
}
export type ImportFarmResponse = z.infer<typeof ExportFarmResponseSchema>

/** Imports the legacy farm of the given user as FDM function calls. The user is looked up on the database first. */
export async function importLegacyFarmOfUser(
  fdm: FdmType,
  principal_id: string,
  options?: ImportFarmOptions,
) {
  try {
    const email = await resolveUserEmailAddress(fdm, principal_id)

    return await importLegacyFarm(email, principal_id, options ?? {})
  } catch (err) {
    throw handleError(err, "Exception for importLegacyFarmOfUser")
  }
}

/** Calls the /farms/export endpoint on the legacy portal export service. There is no exception handling. */
async function importLegacyFarm(email: string, principal_id: string, options: ImportFarmOptions) {
  const response = await legacyExportServiceClient.request(
    endpoint("/farms/export"),
    await authorized({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: email,
        principal_id: principal_id,
        default_grazing_count: options.default_grazing_count,
      }),
      signal: options.signal,
    }),
  )

  if (!response.ok) {
    if (response.status === 404) {
      throw new LegacyFarmNotFoundError()
    }

    throw handleErrorResponse(response)
  }

  return await parseResponseBody(ExportFarmResponseSchema, response)
}
