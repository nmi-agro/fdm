import { FdmType } from "@nmi-agro/fdm-core"
import z from "zod"
import { handleError, handleErrorResponse } from "./error"
import { authorized, legacyExportServiceClient } from "./legacy-service-client"
import { LegacyFarmNotFoundError, resolveUserEmailAddress } from "./legacy-service-util"
import { ExportFarmStepSchema, InvitationSuggestion } from "./schemas"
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
          unknown_indicator: z.int().describe("Indicators or measures that could not be mapped."),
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
          indicator: z.int().describe("Invalid indicators."),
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
      "Steps to create a new farm and add cultivations, fertilizer applications, soil analyses, indicators, herds and grazings to it, porting the old farm to FDM. The ids in the steps are obfuscated and only link the steps of this export.",
    ),
  invitationSuggestions: z.array(InvitationSuggestion).describe("Advisors to invite on the farm."),
})

/** Imports the legacy farm of the given user as FDM function calls. The user is looked up on the database first. */
export async function importLegacyFarmOfUser(fdm: FdmType, principal_id: string) {
  try {
    const email = await resolveUserEmailAddress(fdm, principal_id)

    return await importLegacyFarm(email)
  } catch (err) {
    throw handleError(err, "Exception for importLegacyFarmOfUser")
  }
}

/** Imports the legacy farm for the given email address. */
export async function importLegacyFarmByEmail(email: string) {
  try {
    return await importLegacyFarm(email)
  } catch (err) {
    throw handleError(err, "Exception for importLegacyFarmByEmail")
  }
}

/** Calls the /farms/export endpoint on the legacy portal export service. There is no exception handling. */
export async function importLegacyFarm(email: string) {
  const requestBody = new FormData()
  requestBody.append("email", email)

  const response = await legacyExportServiceClient.request(
    "/farms/export",
    authorized({
      method: "POST",
      body: requestBody,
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
