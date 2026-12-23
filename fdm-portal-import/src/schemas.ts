import z from "zod"

/** Identifier of an FDM user. */
export const PrincipalIdSchema = z
  .string()
  .min(1)
  .describe("Id of the FDM user (`principal_id` in fdm-core).")

/**
 * Builds the schema of an obfuscated id in an export payload. These ids only link the steps of one
 * export to each other (for example a cultivation to its field); they are not legacy identifiers
 * and differ between exports, so fdm-app must not store them as a lasting reference.
 *
 * @param what - What the id identifies, for the description.
 * @returns A described, non-empty string schema.
 */
export function exportIdSchema(what: string) {
  return z
    .string()
    .min(1)
    .describe(
      `Obfuscated id of the ${what}. It only links the steps of this export and differs between exports; don't store it.`,
    )
}

/** Obfuscated id of the farm in an export. */
export const ExportFarmIdSchema = exportIdSchema("farm")
/** Obfuscated id of a field in an export. */
export const ExportFieldIdSchema = exportIdSchema("field")
/** Obfuscated id of a cultivation in an export. */
export const ExportCultivationIdSchema = exportIdSchema("cultivation on a field")
/** Obfuscated id of a harvest event in an export. */
export const ExportHarvestIdSchema = exportIdSchema("harvest event")
/** Obfuscated id of a fertilizer application in an export. */
export const ExportFertilizerApplicationIdSchema = exportIdSchema("fertilizer application")
/** Obfuscated id of a measure in an export. */
export const ExportMeasureIdSchema = exportIdSchema("measure")
/** Obfuscated id of a soil sampling event in an export. */
export const ExportSoilSamplingIdSchema = exportIdSchema("soil sampling event")
/** Obfuscated id of a generated herd in an export. */
export const ExportHerdIdSchema = exportIdSchema("herd")
/** Obfuscated id of a grazing in an export. */
export const ExportGrazingIdSchema = exportIdSchema("grazing")

/** Legacy date format. */
export const DateStringSchema = z.string().date().describe("Example: 2024-01-15")

/** Moment in time, as an ISO 8601 string in UTC. */
export const DateTimeSchema = z.iso
  .datetime()
  .describe("Moment in time, as an ISO 8601 string in UTC.")

/** Email address of an FDM user. */
export const EmailSchema = z.email().describe("Email address of the FDM user.")

/** Largest page size that list endpoints accept. */
const MAX_PAGE_SIZE = 100

/** Page fields for a JSON request body; spread them into an object schema. */
export const pageBodyShape = {
  limit: z
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(50)
    .describe(`Maximum number of items to return, 1–${MAX_PAGE_SIZE}. Default 50.`),
  offset: z.int().min(0).default(0).describe("Number of items to skip. Default 0."),
}

/** Page parameters in a query string. Only for non-personal values. */
export const PageQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(50)
    .describe(`Maximum number of items to return, 1–${MAX_PAGE_SIZE}. Default 50.`),
  offset: z.coerce.number().int().min(0).default(0).describe("Number of items to skip. Default 0."),
})

/** Describes the RFC 9457 problem details payload returned by error responses. */
export const ProblemDetailsSchema = z.object({
  type: z
    .string()
    .describe("URI that identifies the problem type, `urn:nmi-agro:p2f:problem:<slug>`."),
  title: z.string().describe("Short, human-readable summary of the problem type."),
  status: z.number().int().describe("HTTP status code of the response."),
  detail: z.string().describe("Human-readable explanation of this occurrence of the problem."),
  instance: z.string().describe("Path of the request that caused the problem."),
  error_id: z
    .string()
    .describe("Unique identifier of this error occurrence, to quote when reporting a problem."),
})

/**
 * Builds an OpenAPI response definition for an RFC 9457 problem document.
 *
 * @param description - When the status is returned.
 * @returns A response definition for use in `createRoute({ responses })`.
 */
export function problemResponseDefinition(description: string) {
  return {
    description,
    content: { "application/problem+json": { schema: ProblemDetailsSchema } },
  }
}

/**
 * Error responses that every route can return. Requests without a valid ID token never reach the
 * service: Cloud Run refuses them with 401 or 403 before the application runs.
 */
export const commonErrorResponses = {
  500: problemResponseDefinition("Internal server error."),
}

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
export const ExportFarmRequestSchema = z.object({
  email: EmailSchema.describe(
    "Verified email address of the signed-in FDM user. The service exports the one legacy farm of this address, found directly or through a helpdesk override.",
  ),
  principal_id: PrincipalIdSchema.describe(
    "Id of the FDM user who requests the export. Only recorded with the export request; not used to find the farm.",
  ),
})

// ---------------------------------------------------------------------------
// Harvest analysis
// ---------------------------------------------------------------------------

/** Harvest analysis parameters with their unit and typical range. */
export const harvestAnalysisDescriptions = {
  b_lu_yield: "Dry matter yield of the harvested product (kg DM/ha). Typical range 0–150000.",
  b_lu_yield_fresh: "Fresh matter yield of the harvested product (kg/ha). Typical range 0–150000.",
  b_lu_yield_bruto:
    "Gross fresh yield of the harvested product, including tare such as soil and stones (kg/ha).",
  b_lu_tarra: "Tare: share of the gross yield that is not product, such as soil and stones (%).",
  b_lu_dm: "Dry matter content of the harvested product (g DM/kg fresh). Range 0–1000.",
  b_lu_moist: "Moisture content of the harvested product (%).",
  b_lu_uww: "Underwater weight of potatoes (g/5 kg), a measure of their dry matter content.",
  b_lu_cp: "Crude protein content of the harvested product (g/kg DM). Typical range 0–500.",
  b_lu_n_harvestable: "Nitrogen content of the harvested product (g N/kg DM). Typical range 4–100.",
  b_lu_n_residue: "Nitrogen content of the crop residue (g N/kg DM). Typical range 3.5–100.",
  b_lu_p_harvestable:
    "Phosphate content of the harvested product (g P2O5/kg DM). Typical range 2.5–100.",
  b_lu_p_residue: "Phosphate content of the crop residue (g P2O5/kg DM). Typical range 1.9–100.",
  b_lu_k_harvestable:
    "Potassium content of the harvested product (g K2O/kg DM). Typical range 5–115.",
  b_lu_k_residue: "Potassium content of the crop residue (g K2O/kg DM). Typical range 4–170.",
} as const

type HarvestAnalysisCode = keyof typeof harvestAnalysisDescriptions

/**
 * Builds an object shape with one described numeric schema per harvest analysis parameter.
 *
 * @param modifier - Applied to every field, e.g. to make it nullable or optional.
 * @returns A Zod shape keyed by harvest analysis parameter code.
 */
export function harvestAnalysisShape<T extends z.ZodTypeAny>(
  modifier: (schema: z.ZodNumber) => T,
): Record<HarvestAnalysisCode, T> {
  return Object.fromEntries(
    Object.entries(harvestAnalysisDescriptions).map(([code, description]) => [
      code,
      modifier(z.number()).describe(description),
    ]),
  ) as Record<HarvestAnalysisCode, T>
}

// ---------------------------------------------------------------------------
// Soil analysis parameters
// ---------------------------------------------------------------------------

/** Soil analysis parameters with their unit and typical range. Each key is the parameter code. */
export const soilParameterDescriptions = {
  a_al_ox: "Aluminium extractable with oxalate (mmol Al/kg). Typical range 0.1–1000.",
  a_c_of: "Organic carbon content (g C/kg). Typical range 0.1–600.",
  a_ca_co:
    "Exchangeable calcium, extracted with cobalt hexamine (mmol+/kg). Typical range 0.1–500.",
  a_ca_co_po: "Calcium occupation of the cation exchange capacity (%). Typical range 1–100.",
  a_caco3_if: "Carbonated lime content (%). Typical range 0.1–50.",
  a_cec_co: "Cation exchange capacity (mmol+/kg). Typical range 1–1000.",
  a_clay_mi: "Clay content (%). Typical range 0.1–75.",
  a_cn_fr: "Carbon to nitrogen ratio (ratio, unitless). Typical range 5–40.",
  a_com_fr: "Carbon fraction of the organic matter (fraction, 0–1). Typical range 0.3–0.8.",
  a_cu_cc: "Plant-available copper (µg Cu/kg). Typical range 0.1–50000.",
  a_density_sa: "Dry bulk density (g/cm³). Typical range 0.5–3.",
  a_fe_ox: "Iron extractable with oxalate (mmol Fe/kg). Typical range 0.1–1000.",
  a_k_cc: "Plant-available potassium (mg K/kg). Typical range 1–600.",
  a_k_co:
    "Exchangeable potassium, extracted with cobalt hexamine (mmol+/kg). Typical range 0.1–150.",
  a_k_co_po: "Potassium occupation of the cation exchange capacity (%). Typical range 0.1–50.",
  a_mg_cc: "Plant-available magnesium (mg Mg/kg). Typical range 1–1100.",
  a_mg_co:
    "Exchangeable magnesium, extracted with cobalt hexamine (mmol+/kg). Typical range 0.1–150.",
  a_mg_co_po: "Magnesium occupation of the cation exchange capacity (%). Typical range 0.1–50.",
  a_n_pmn:
    "Microbial activity as potentially mineralizable nitrogen (mg N/kg). Typical range 1–500.",
  a_n_rt: "Total nitrogen content (mg N/kg). Typical range 1–30000.",
  a_nh4_cc:
    "Plant-available ammonium-N, determined with a 0.01 M CaCl2 extraction (mg N/l). Typical range 0–100.",
  a_nmin_cc:
    "Plant-available mineral nitrogen in the sampled layer (kg N/ha). Typical range 0–500.",
  a_no3_cc:
    "Plant-available nitrate-N, determined with a 0.01 M CaCl2 extraction (mg N/l). Typical range 0–100.",
  a_p_al: "Phosphate extractable with ammonium lactate, P-AL (mg P2O5/100 g). Typical range 1–250.",
  a_p_cc: "Plant-available phosphorus, extracted with CaCl2 (mg P/kg). Typical range 0.1–100.",
  a_p_ox: "Phosphorus extractable with oxalate (mmol P/kg). Typical range 0.1–100.",
  a_p_rt: "Total phosphorus content (g P/kg). Typical range 0.01–10.",
  a_p_sg: "Phosphate saturation degree (%). Typical range 0.1–100.",
  a_p_wa: "Phosphate in water extraction, Pw (mg P2O5/l). Typical range 1–250.",
  a_ph_cc: "Acidity (pH) measured in CaCl2 (unitless). Typical range 3–10.",
  a_s_rt: "Total sulfur content (mg S/kg). Typical range 1–10000.",
  a_sand_mi: "Sand content (%). Typical range 0.1–100.",
  a_silt_mi: "Silt content (%). Typical range 0.1–100.",
  a_som_loi:
    "Soil organic matter content, determined by loss on ignition (%). Typical range 0.5–75.",
  a_zn_cc: "Plant-available zinc (µg Zn/kg). Typical range 5–50000.",
  b_gwl_class: "Groundwater class (Dutch 'grondwatertrap').",
  b_soiltype_agr: "Agricultural soil type.",
  // Soil condition score (BCS): visual scores from a field assessment, 0, 1 or 2 each.
  a_ss_bcs:
    "Soil condition score (BCS): soil structure, judged from clod size and aggregate stability. 0 (poor), 1 (moderate) or 2 (good).",
  a_sc_bcs:
    "Soil condition score (BCS): subsoil compaction, judged from resistance when pressing and platy structures. 0 (poor), 1 (moderate) or 2 (good).",
  a_rd_bcs:
    "Soil condition score (BCS): rooting, judged from rooting depth, density and branching. 0 (poor), 1 (moderate) or 2 (good).",
  a_ew_bcs:
    "Soil condition score (BCS): earthworms, judged from their number and species. 0 (poor), 1 (moderate) or 2 (good).",
  a_cc_bcs:
    "Soil condition score (BCS): crop cover, the share of the soil surface covered by vegetation. 0 (poor), 1 (moderate) or 2 (good).",
  a_gs_bcs:
    "Soil condition score (BCS): coloured mottles (rust, blue or grey spots that indicate waterlogging). 0 (many), 1 (some) or 2 (none).",
  a_p_bcs:
    "Soil condition score (BCS): puddling, water standing on the surface. 0 (none), 1 (some) or 2 (much); a higher score lowers the soil condition.",
  a_c_bcs:
    "Soil condition score (BCS): cracks visible in the topsoil. 0 (none), 1 (some) or 2 (many); a higher score lowers the soil condition.",
  a_rt_bcs:
    "Soil condition score (BCS): ruts and trampling. 0 (none), 1 (some) or 2 (much); a higher score lowers the soil condition.",
} as const

/** Code of a soil parameter that the API accepts and returns. */
export type SoilParameterCode = keyof typeof soilParameterDescriptions
type CategoricalSoilParameterCode = "b_gwl_class" | "b_soiltype_agr"
type NumericSoilParameterCode = Exclude<SoilParameterCode, CategoricalSoilParameterCode>

/** Soil parameter fields that are nullable, as returned in responses. */
type NullableSoilParameterShape = {
  [K in NumericSoilParameterCode]: z.ZodNullable<z.ZodNumber>
} & { [K in CategoricalSoilParameterCode]: z.ZodNullable<z.ZodString> }

const ENUM_SOIL_PARAMETERS = ["b_gwl_class", "b_soiltype_agr"]

/**
 * Gets the soil analysis soil parameter schema fields.
 *
 * @returns An object with the fields, which can be used with z.object
 */
export function soilParameterShape(): NullableSoilParameterShape {
  function mapper([code, description]: [string, string]) {
    if (ENUM_SOIL_PARAMETERS.includes(code)) {
      return [code, z.string().nullable().describe(description)] as const
    }

    return [code, z.number().nullable().describe(description)] as const
  }

  return Object.fromEntries(Object.entries(soilParameterDescriptions).map(mapper))
}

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
  .describe("Arguments of fdm-core `addFarm`.")

/** Arguments to call fdm-core's addDerogation */
export const ExportedDerogationSchema = z
  .object({
    b_id_farm_source: ExportFarmIdSchema,
    b_derogation_year: z
      .int()
      .describe("Calendar year for which the farm is granted derogation, for example 2025."),
  })
  .describe("Arguments of fdm-core `addDerogation`.")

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
  .describe("Arguments of fdm-core `addField`.")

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
    m_cropresidue: z
      .boolean()
      .nullable()
      .describe("Whether crop residues remain in the field after harvest. `null` when not known."),
  })
  .describe("Arguments of fdm-core `addCultivation`.")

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
  .describe(
    "Arguments of fdm-core `addHarvest`. A legacy mowing is exported as a harvest of a grass cultivation on its field, with its dry matter yield as `b_lu_yield` and its crude protein as `b_lu_cp`. When the field has no grass cultivation on the mowing date, the export generates one (`missing_grass`).",
  )

/** Arguments to call fdm-core's addFertilizerApplicationInKgHa */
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
    p_app_amount: z
      .number()
      .nullable()
      .describe(
        `Applied amount in kg/ha, whatever the display unit of the fertilizer. Greater than 0 and at most 100000; a higher legacy amount is capped at 100000 with the warning \`amount_too_high\`. ${NULL_WHEN_INVALID}`,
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
  .describe("Arguments of fdm-core `addFertilizerApplicationInKgHa`.")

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
    m_start: DateStringSchema.nullable().describe(
      `First day of the measure in YYYY-MM-DD format: 1 January of the year the legacy portal recorded it for. ${NULL_WHEN_INVALID}`,
    ),
    m_end: DateStringSchema.nullable().describe(
      `Last day the measure is applied (inclusive) in YYYY-MM-DD format: 31 December of the year the legacy portal recorded it for. ${NULL_WHEN_INVALID}`,
    ),
  })
  .describe("Arguments of fdm-core `addMeasure`.")

/** Arguments to call fdm-core's addSoilAnalysis */
export const ExportedSoilAnalysisSchema = z
  .object({
    b_id_source: ExportFieldIdSchema.nullable().describe(
      `Obfuscated id of the field the soil was sampled on. ${NULL_WHEN_INVALID}`,
    ),
    a_date: DateStringSchema.nullable().describe(
      `Date of the analysis in YYYY-MM-DD format. The sampling date of a mineral nitrogen analysis (only \`a_nmin_cc\`); otherwise 31 January of the year for which the user entered the soil values. ${NULL_WHEN_INVALID}`,
    ),
    a_source: z
      .string()
      .describe(
        `Source of the soil analysis. "other" for soil values that the user entered in the legacy portal; the parameters that the user did not enter are \`null\`. "nl-other-nmi" for an NMI BodemSchat estimate.`,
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
  .describe("Arguments of fdm-core `addSoilAnalysis`.")

/** Arguments to call fdm-core's addHerd */
export const ExportedHerdSchema = z
  .object({
    l_id_herd_source: ExportHerdIdSchema,
    b_id_farm_source: ExportFarmIdSchema,
    l_herd_name: z
      .string()
      .describe(
        "Generated name of the herd: the Dutch name of the category, for example 'Koeien' ('Dieren' for a category without one). When a category has several herds, they are numbered, for example 'Koeien #2'.",
      ),
    l_id_category: z
      .string()
      .describe(
        "Animal category of the herd in the `rvo` animal category catalogue, for example 'rvo_100'.",
      ),
    l_start: DateStringSchema.describe(
      "Start of the herd in YYYY-MM-DD format: the start of its first grazing. The herd has no end.",
    ),
  })
  .describe(
    "Arguments of fdm-core `addHerd`. The legacy portal records grazings with a number of animals, not herds, so the service generates the herds: per animal category, as many as grazings share a day at most. Grazings of one herd never share a day. Its animals come from `addAnimalsToHerd` and `removeAnimalsFromHerd` steps after it.",
  )

/** Arguments to call fdm-core's addAnimalsToHerd */
export const ExportedHerdAnimalsAddedSchema = z
  .object({
    l_id_herd_source: ExportHerdIdSchema.describe(
      "Obfuscated id of the herd, from an `addHerd` step earlier in the export.",
    ),
    count: z.int().min(1).describe("Number of new animals that join the herd."),
    l_arriving_date: DateStringSchema.describe(
      "Day in YYYY-MM-DD format on which the animals arrive and join the herd: the first day of the grazing that needs them.",
    ),
  })
  .describe(
    "Arguments of fdm-core `addAnimalsToHerd`. Generated before a grazing of the herd with more animals than the herd holds, so the herd holds the number of animals that grazed.",
  )

/** Arguments to call fdm-core's removeAnimalsFromHerd */
export const ExportedHerdAnimalsRemovedSchema = z
  .object({
    l_id_herd_source: ExportHerdIdSchema.describe(
      "Obfuscated id of the herd, from an `addHerd` step earlier in the export.",
    ),
    count: z.int().min(1).describe("Number of animals that leave the herd."),
    l_leaving_date: DateStringSchema.describe(
      "Day in YYYY-MM-DD format on which the animals leave: the first day of the grazing that needs fewer animals, after the last day of the previous grazing of the herd.",
    ),
  })
  .describe(
    "Arguments of fdm-core `removeAnimalsFromHerd`. Generated before a grazing of the herd with fewer animals than the herd holds, so the herd holds the number of animals that grazed.",
  )

/** Arguments to call fdm-core's addGrazing */
export const ExportedGrazingSchema = z
  .object({
    l_id_grazing_source: ExportGrazingIdSchema,
    l_id_herd_source: ExportHerdIdSchema.nullable().describe(
      `Obfuscated id of the herd that grazed, from an \`addHerd\` step earlier in the export. ${NULL_WHEN_INVALID}`,
    ),
    b_id_source: ExportFieldIdSchema.nullable().describe(
      `Obfuscated id of the grazed field. The grazing covers the whole field. ${NULL_WHEN_INVALID}`,
    ),
    l_grazing_start: DateStringSchema.nullable().describe(
      "First day of the grazing in YYYY-MM-DD format. `null` only when the step is `invalid`; kept when only the number of animals is missing.",
    ),
    l_grazing_end: DateStringSchema.nullable().describe(
      "Last day of the grazing in YYYY-MM-DD format. `null` only when the step is `invalid`; kept when only the number of animals is missing.",
    ),
  })
  .describe("Arguments of fdm-core `addGrazing`.")

/** Post-processing and validation result of the object of an export step. */
export const ExportFarmStepStatus = z
  .enum(["valid", "corrected", "invalid"])
  .describe(
    "`valid`: exported as is. `corrected`: the service changed the data to make it valid (see `warnings`). `invalid`: the data could not be made valid; fdm-app should skip the step.",
  )

/** Suggested invitation of an advisor. */
export const InvitationSuggestionSchema = z.object({
  type: z.enum(["user", "organization"]).describe("Principal type of the recipient."),
  lookup: z
    .string()
    .describe(
      "Email address of a user, or the slug of an organization, as fdm-core identifies principals. The export suggests users only; they may not have an account yet.",
    ),
  role: z
    .enum(["owner", "advisor", "researcher"])
    .describe("Suggested role of the recipient on the new FDM farm."),
})
export type InvitationSuggestion = z.infer<typeof InvitationSuggestionSchema>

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
        "Codes of the problems in the legacy data that made this step `corrected` or `invalid`. Farm: `default_name_overridden`. Field: `invalid_geometry`, `field_parts_dropped` (set by the FDM validation: the field consists of several separate parts, of which only the largest is kept). Link to a field: `unknown_field`, `invalid_field`. Cultivation: `unknown_cultivation`, `missing_start_date`, `invalid_start_date`, `invalid_end_date`, `cultivation_not_valid_in_year`, `harvests_dropped`, `cultivation_ended_by_harvest` (the end date of a cultivation that is harvested once is set to the date of its harvest step), `missing_grass` (a grass cultivation generated for the mowings of a field and year without one). Harvest: `missing_harvest_date`, `invalid_harvest_date`, `not_harvestable`, `invalid_cultivation`, `no_matching_cultivation` (set by the FDM validation: the field has no BRP crop that this harvest belongs to). Fertilizer application: `unknown_fertilizer`, `missing_application_method`, `unknown_application_method`, `application_method_not_allowed`, `invalid_amount`, `amount_too_high` (capped at 100000 kg/ha), `missing_date`, `invalid_date`. Measure: `unknown_measure`, `missing_start_date`, `invalid_end_date`, `conflicting_measure` (the field has a conflicting measure with at least as much effect, or the same measure twice; that one is kept), `measure_time_period_clipped` (the period is shortened to the days on which the measure is available). Soil analysis: `missing_soil_parameter`, `missing_date`. Herd: `unknown_cattle_type`, `unknown_farm`, `invalid_farm`. Animals joining or leaving a herd: `unknown_herd`, `invalid_herd`. Grazing: `missing_cattle_type` (dairy cows are assumed), `unknown_cattle_type`, `missing_grazing_count` and `invalid_grazing_count` (`corrected` with a number from the other grazings of the farm or from the user, otherwise `invalid`; see `lacksOnlyGrazingCount`), `missing_start_date`, `invalid_start_date`, `missing_end_date`, `invalid_end_date`, `field_of_other_farm` (the field and the herd belong to different farms), `no_grassland` (set by the FDM validation: the field has no grassland on every day of the grazing). New codes can be added; show an unknown code as is.",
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
export const ExportFarmStepSchema = z.discriminatedUnion("functionName", [
  exportStep("addFarm", ExportedFarmSchema),
  exportStep("addDerogation", ExportedDerogationSchema),
  exportStep("enableCultivationCatalogue", NoArgumentsSchema),
  exportStep("enableFertilizerCatalogue", NoArgumentsSchema),
  exportStep("enableMeasureCatalogue", NoArgumentsSchema),
  exportStep("enableAnimalCategoryCatalogue", NoArgumentsSchema),
  exportStep("addField", ExportedFieldSchema),
  exportStep("addCultivation", ExportedCultivationSchema),
  exportStep("addHarvest", ExportedHarvestSchema),
  exportStep("addFertilizerApplicationInKgHa", ExportedFertilizerApplicationSchema),
  exportStep("addMeasure", ExportedMeasureSchema),
  exportStep("addSoilAnalysis", ExportedSoilAnalysisSchema),
  exportStep("addHerd", ExportedHerdSchema),
  exportStep("addAnimalsToHerd", ExportedHerdAnimalsAddedSchema),
  exportStep("removeAnimalsFromHerd", ExportedHerdAnimalsRemovedSchema),
  exportStep("addGrazing", ExportedGrazingSchema),
])

export type ImportFarmStep = z.infer<typeof ExportFarmStepSchema>

/*
 * Shared, described field schemas.
 *
 * Every field that appears in more than one request or response schema is defined here once, so
 * its OpenAPI description (meaning, unit and value range) stays the same everywhere it is used.
 * Units follow the FDM parameter conventions; ranges are the typical valid range of the parameter.
 */

// ---------------------------------------------------------------------------
// Identifiers
// ---------------------------------------------------------------------------

/**
 * Identifier of a legacy farm in the portal database. Only the helpdesk endpoints and the claim
 * response use it; the export uses obfuscated ids instead (see {@link exportIdSchema}).
 */
export const LegacyFarmIdSchema = z.int().describe("Id of the legacy farm in the portal database.")

/** Fields that identify a legacy farm; spread them into an object schema. */
export const legacyFarmRefShape = {
  legacy_farm_id: LegacyFarmIdSchema,
}

/** Name of a legacy farm. */
export const LegacyFarmNameSchema = z
  .string()
  .nullable()
  .describe("Name of the legacy farm. `null` when not set.")

/** Reference from an advisor lookup to one advised farmer. */
export const LookupReferenceSchema = z
  .string()
  .min(1)
  .describe(
    "Reference to one farmer from `POST /advisor-lookups`. Valid for one hour, only for the FDM user who did the lookup.",
  )

/** Identifier of an FDM farm. */
export const FdmFarmIdSchema = z
  .string()
  .min(1)
  .describe("Id of the FDM farm (`b_id_farm`) that the legacy farm was imported into.")

/** Free-text reason that the helpdesk gives for a change. */
export const ReasonSchema = z
  .string()
  .max(1000)
  .nullable()
  .optional()
  .describe("Why the helpdesk makes this change. Optional; never logged.")
