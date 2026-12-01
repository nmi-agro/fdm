import { z } from "zod"
import {
  DateStringSchema,
  EmailSchema,
  ExportCultivationIdSchema,
  ExportFarmIdSchema,
  ExportFertilizerApplicationIdSchema,
  ExportFieldIdSchema,
  ExportGrazingIdSchema,
  ExportHarvestIdSchema,
  ExportHerdIdSchema,
  ExportMeasureIdSchema,
  ExportSoilSamplingIdSchema,
  harvestAnalysisShape,
  PrincipalIdSchema,
  soilParameterShape,
} from "./schemas"

/*
 * Schemas of `POST /farms/export`. The ids in the export steps (`b_id_farm_source`, `b_id_source`,
 * `b_lu_id_source`, …) are obfuscated strings: they only link the steps of one export to each
 * other and differ between exports. They never expose a legacy identifier.
 *
 * Invalid objects are exported too, so fdm-app can show them. Arguments that are `null` "only when
 * the step is invalid" are never `null` in a `valid` or `corrected` step.
 */

/** Description suffix of an argument that is missing only on an invalid step. */
const NULL_WHEN_INVALID = "`null` only when the step is `invalid`."

/** Request body of `POST /farms/export`. */
export const ExportFarmRequestSchema = z
  .object({
    email: EmailSchema.describe(
      "Verified email address of the signed-in FDM user. The service exports the one legacy farm of this address, found directly or through a helpdesk override.",
    ),
    principal_id: PrincipalIdSchema.describe(
      "Id of the FDM user who requests the export. Only recorded with the export request; not used to find the farm.",
    ),
  })
  .openapi("ExportFarmRequest")

/** Arguments to call fdm-core's addFarm */
export const ExportedFarmSchema = z
  .object({
    b_id_farm_source: ExportFarmIdSchema,
    b_name_farm: z.string().nullable().describe("Farm display name. `null` when not set."),
    b_businessid_farm: z
      .string()
      .nullable()
      .describe("Chamber of commerce or business registration number. `null` when not found."),
    b_address_farm: z
      .string()
      .nullable()
      .describe("Street address of the farm. `null` when not found."),
    b_postalcode_farm: z
      .string()
      .nullable()
      .describe("Postal code of the farm address. `null` when not found."),
  })
  .openapi("ExportedFarm", { description: "Arguments of fdm-core `addFarm`." })

/** Arguments to call fdm-core's addDerogation */
export const ExportedDerogationSchema = z
  .object({
    b_id_farm_source: ExportFarmIdSchema,
    b_derogation_year: z
      .int()
      .describe("Calendar year for which the farm is granted derogation, for example 2025."),
  })
  .openapi("ExportedDerogation", { description: "Arguments of fdm-core `addDerogation`." })

/** Arguments to call fdm-core's addField */
export const ExportedFieldSchema = z
  .object({
    b_id_source: ExportFieldIdSchema,
    b_id_source_rvo: z
      .string()
      .nullable()
      .describe(
        "Field id in the RVO registration; this, not `b_id_source`, corresponds to FDM's `b_id_source`. `null` if not found.",
      ),
    b_id_farm_source: ExportFarmIdSchema,
    b_name: z.string().nullable().describe("Name of the field, if it is specified."),
    b_bufferstrip: z.boolean().describe("Whether this field is estimated to be a buffer strip."),
    b_acquiring_method: z
      .enum([
        "nl_01",
        "nl_02",
        "nl_03",
        "nl_04",
        "nl_07",
        "nl_09",
        "nl_10",
        "nl_11",
        "nl_12",
        "nl_13",
        "nl_61",
        "nl_63",
        "unknown",
      ])
      .describe(
        "How the farm acquired the right to use the field, following the RVO registration.",
      ),
    b_geometry: z
      .discriminatedUnion("type", [
        z.object({
          type: z.literal("Polygon").describe("GeoJSON geometry type."),
          coordinates: z
            .number()
            .array()
            .array()
            .array()
            .describe("Linear rings of [longitude, latitude] positions in WGS84."),
        }),
        z.object({
          type: z.literal("MultiPolygon").describe("GeoJSON geometry type."),
          coordinates: z
            .number()
            .array()
            .array()
            .array()
            .array()
            .describe("Polygons of linear rings of [longitude, latitude] positions in WGS84."),
        }),
      ])
      .nullable()
      .describe(
        `Actual boundary of the field as GeoJSON Polygon or MultiPolygon. ${NULL_WHEN_INVALID}`,
      ),
    b_start: z.iso
      .datetime({ offset: true })
      .describe("Start of the first year in which the field is in use, ISO 8601 with offset."),
    b_end: z.iso
      .datetime({ offset: true })
      .nullable()
      .describe(
        "End of the last year in which the field is in use, ISO 8601 with offset. `null` when open-ended.",
      ),
  })
  .openapi("ExportedField", { description: "Arguments of fdm-core `addField`." })

/** Arguments to call fdm-core's addCultivation */
export const ExportedCultivationSchema = z
  .object({
    b_lu_id_source: ExportCultivationIdSchema,
    b_id_source: ExportFieldIdSchema.nullable().describe(
      `Obfuscated id of the field of the cultivation. ${NULL_WHEN_INVALID}`,
    ),
    b_lu_catalogue: z
      .string()
      .nullable()
      .describe(
        `Identifier of the cultivation in its catalogue, prefixed by the catalogue, e.g. 'nl_265'. ${NULL_WHEN_INVALID}`,
      ),
    b_lu_start: DateStringSchema.nullable().describe(
      `Start date of the cultivation, in YYYY-MM-DD format. ${NULL_WHEN_INVALID}`,
    ),
    b_lu_end: DateStringSchema.nullable().describe(
      "End date of the cultivation, in YYYY-MM-DD format.",
    ),
    b_lu_variety: z.string().nullable().describe("Cultivation variety identifier."),
    m_cropresidue: z.boolean().describe("Whether crop residues remain in the field after harvest."),
  })
  .openapi("ExportedCultivation", { description: "Arguments of fdm-core `addCultivation`." })

/** Arguments to call fdm-core's addHarvest */
export const ExportedHarvestSchema = z
  .object({
    b_id_harvesting_source: ExportHarvestIdSchema,
    b_lu_id_source: ExportCultivationIdSchema.nullable().describe(
      `Obfuscated id of the harvested cultivation, from an \`addCultivation\` step earlier in the export. ${NULL_WHEN_INVALID}`,
    ),
    b_lu_harvest_date: DateStringSchema.nullable().describe(
      `Date in YYYY-MM-DD format. ${NULL_WHEN_INVALID}`,
    ),
    properties: z
      .object(harvestAnalysisShape((schema) => schema.nullable()))
      .describe("Harvestable analysis values."),
  })
  .openapi("ExportedHarvest", {
    description:
      "Arguments of fdm-core `addHarvest`. A legacy mowing is exported as a harvest of a grass cultivation on its field, with its dry matter yield as `b_lu_yield` and its crude protein as `b_lu_cp`. When the field has no grass cultivation on the mowing date, the export generates one (`missing_grass`).",
  })

/** Arguments to call fdm-core's addFertilizerApplication */
export const ExportedFertilizerApplicationSchema = z
  .object({
    p_app_id_source: ExportFertilizerApplicationIdSchema,
    b_id_source: ExportFieldIdSchema.nullable().describe(
      `Obfuscated id of the field of the fertilizer application. ${NULL_WHEN_INVALID}`,
    ),
    p_id_catalogue: z
      .string()
      .nullable()
      .describe(
        `Catalogue ID of the fertilizer. Must be mapped to the fertilizer_picking entry's p_id. ${NULL_WHEN_INVALID}`,
      ),
    p_app_amount_display: z
      .number()
      .nullable()
      .describe(
        `Application amount in the display unit (\`p_app_amount_unit\` of the fertilizer). Must be greater than 0 and the kg/ha amount, when converted, must be less than 100000. ${NULL_WHEN_INVALID}`,
      ),
    p_app_method: z
      .enum([
        "slotted coulter",
        "incorporation",
        "incorporation 2 tracks",
        "injection",
        "shallow injection",
        "spraying",
        "broadcasting",
        "spoke wheel",
        "pocket placement",
        "narrowband",
      ])
      .nullable()
      .describe(`Method of application. ${NULL_WHEN_INVALID}`),
    p_app_date: DateStringSchema.nullable().describe(
      `Date in YYYY-MM-DD format. ${NULL_WHEN_INVALID}`,
    ),
  })
  .openapi("ExportedFertilizerApplication", {
    description: "Arguments of fdm-core `addFertilizerApplication`.",
  })

/** Arguments to call fdm-core's addMeasure */
export const ExportedMeasureSchema = z
  .object({
    m_id_source: ExportMeasureIdSchema,
    b_id_source: ExportFieldIdSchema.nullable().describe(
      `Obfuscated id of the field the measure is applied to. ${NULL_WHEN_INVALID}`,
    ),
    m_id_catalogue: z
      .string()
      .nullable()
      .describe(
        `Id of the measure in the FDM measure catalogue, e.g. 'BM162'. ${NULL_WHEN_INVALID}`,
      ),
  })
  .openapi("ExportedMeasure", { description: "Arguments of fdm-core `addMeasure`." })

/** Arguments to call fdm-core's addSoilAnalysis */
export const ExportedSoilAnalysisSchema = z
  .object({
    b_id_source: ExportFieldIdSchema.nullable().describe(
      `Obfuscated id of the field the soil was sampled on. ${NULL_WHEN_INVALID}`,
    ),
    a_date: DateStringSchema.nullable().describe(
      `Date of the analysis in YYYY-MM-DD format. For an NMI BodemSchat estimate, 31 January of the year of the estimate. ${NULL_WHEN_INVALID}`,
    ),
    a_source: z
      .string()
      .describe(
        `Code for the laboratory that has provided this soil analysis. Either "nl-other-nmi" or "unknown".`,
      ),
    b_id_sampling: ExportSoilSamplingIdSchema,
    a_depth_upper: z
      .number()
      .describe("Upper boundary of the sampled soil layer, measured from the surface (cm)."),
    a_depth_lower: z
      .number()
      .describe("Lower boundary of the sampled soil layer, measured from the surface (cm)."),
    b_sampling_date: DateStringSchema.nullable().describe("Date in YYYY-MM-DD format."),
    ...soilParameterShape(),
  })
  .openapi("ExportedSoilAnalysis", { description: "Arguments of fdm-core `addSoilAnalysis`." })

/** Arguments to call fdm-core's createHerdWithAnimals */
export const ExportedHerdSchema = z
  .object({
    l_id_herd_source: ExportHerdIdSchema,
    b_id_farm_source: ExportFarmIdSchema,
    l_herd_name: z
      .string()
      .describe(
        "Generated name of the herd: the number of animals and the Dutch name of the category, for example '100 Koeien'. A second herd of the same size and category gets a number, for example '100 Koeien (2)'.",
      ),
    l_id_category: z
      .string()
      .describe(
        "Animal category of the herd in the `rvo` animal category catalogue, for example 'rvo_100'.",
      ),
    l_start: DateStringSchema.describe(
      "Start of the herd in YYYY-MM-DD format: the start of its first grazing.",
    ),
    count: z
      .int()
      .min(1)
      .describe(
        "Number of animals to create in the herd. It equals the number of animals of each grazing of the herd and doesn't change.",
      ),
    l_arriving_date: DateStringSchema.describe(
      "Date in YYYY-MM-DD format on which the animals arrive and join the herd; the same as `l_start`.",
    ),
  })
  .openapi("ExportedHerd", {
    description:
      "Arguments of fdm-core `createHerdWithAnimals`. The legacy portal records grazings with a number of animals, not herds, so the service generates the herds: one per group of grazings of the same category and number of animals that don't overlap in time.",
  })

/** Arguments to call fdm-core's addGrazing */
export const ExportedGrazingSchema = z
  .object({
    l_id_grazing_source: ExportGrazingIdSchema,
    l_id_herd_source: ExportHerdIdSchema.nullable().describe(
      `Obfuscated id of the herd that grazed, from a \`createHerdWithAnimals\` step earlier in the export. ${NULL_WHEN_INVALID}`,
    ),
    b_id_source: ExportFieldIdSchema.nullable().describe(
      `Obfuscated id of the grazed field. The grazing covers the whole field. ${NULL_WHEN_INVALID}`,
    ),
    l_grazing_start: DateStringSchema.nullable().describe(
      `First day of the grazing in YYYY-MM-DD format. ${NULL_WHEN_INVALID}`,
    ),
    l_grazing_end: DateStringSchema.nullable().describe(
      `Last day of the grazing in YYYY-MM-DD format. ${NULL_WHEN_INVALID}`,
    ),
  })
  .openapi("ExportedGrazing", { description: "Arguments of fdm-core `addGrazing`." })

/** Post-processing and validation result of the object of an export step. */
const ExportFarmStepStatus = z
  .enum(["valid", "corrected", "invalid"])
  .describe(
    "`valid`: exported as is. `corrected`: the service changed the data to make it valid (see `warnings`). `invalid`: the data could not be made valid; fdm-app should skip the step.",
  )

/**
 * Builds one variant of {@link ExportFarmStep}.
 *
 * @param functionName - Name of the fdm-core function.
 * @param args - Schema of the arguments of the call.
 * @returns The variant schema.
 */
function exportStep<const N extends string, A extends z.ZodType>(functionName: N, args: A) {
  return z.object({
    functionName: z.literal(functionName).describe("Name of the fdm-core function to call."),
    status: ExportFarmStepStatus,
    warnings: z
      .string()
      .array()
      .describe(
        "Codes of the problems in the legacy data that made this step `corrected` or `invalid`. Field: `invalid_geometry`. Link to a field: `unknown_field`, `invalid_field`. Cultivation: `unknown_cultivation`, `missing_start_date`, `invalid_start_date`, `invalid_end_date`, `cultivation_not_valid_in_year`, `harvests_dropped`, `missing_grass` (a grass cultivation generated for the mowings of a field and year without one). Harvest: `missing_harvest_date`, `invalid_harvest_date`, `not_harvestable`, `invalid_cultivation`. Fertilizer application: `unknown_fertilizer`, `missing_application_method`, `unknown_application_method`, `application_method_not_allowed`, `invalid_amount`, `missing_date`, `invalid_date`. Measure: `unknown_indicator`. Soil analysis: `missing_soil_parameter`, `missing_date`. Grazing: `unknown_cattle_type`, `missing_grazing_count`, `invalid_grazing_count`, `missing_start_date`, `invalid_start_date`, `missing_end_date`, `invalid_end_date`. New codes can be added; show an unknown code as is.",
      ),
    arguments: args,
  })
}

/** Arguments of a step that takes none. */
const NoArgumentsSchema = z.null().describe("This function takes no arguments from the payload.")

/**
 * One step of the export. Corresponds to a fdm-core function call that fdm-app runs to import the
 * farm. Catalogue enablement has no arguments on purpose.
 */
const ExportFarmStep = z
  .discriminatedUnion("functionName", [
    exportStep("addFarm", ExportedFarmSchema),
    exportStep("addDerogation", ExportedDerogationSchema),
    exportStep("enableCultivationCatalogue", NoArgumentsSchema),
    exportStep("enableFertilizerCatalogue", NoArgumentsSchema),
    exportStep("addField", ExportedFieldSchema),
    exportStep("addCultivation", ExportedCultivationSchema),
    exportStep("addHarvest", ExportedHarvestSchema),
    exportStep("addFertilizerApplication", ExportedFertilizerApplicationSchema),
    exportStep("addMeasure", ExportedMeasureSchema),
    exportStep("addSoilAnalysis", ExportedSoilAnalysisSchema),
    exportStep("createHerdWithAnimals", ExportedHerdSchema),
    exportStep("addGrazing", ExportedGrazingSchema),
  ])
  .openapi("ExportFarmStep")

/** Suggested invitation of an advisor. */
const InvitationSuggestion = z
  .object({
    type: z.enum(["user", "organization"]).describe("Principal type of the recipient."),
    lookup: z
      .string()
      .describe("Email or organization name, which regular fdm-app users can look up."),
    role: z
      .enum(["owner", "advisor", "researcher"])
      .describe("Suggested role of the recipient on the new FDM farm."),
  })
  .openapi("InvitationSuggestion")

/** Response body of `POST /farms/export`. */
export const ExportFarmResponseSchema = z
  .object({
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
      .array(ExportFarmStep)
      .describe(
        "Steps to create a new farm and add cultivations, fertilizer applications, soil analyses, indicators, herds and grazings to it, porting the old farm to FDM. The ids in the steps are obfuscated and only link the steps of this export.",
      ),
    invitationSuggestions: z
      .array(InvitationSuggestion)
      .describe("Advisors to invite on the farm."),
  })
  .openapi("ExportFarmResponse")
