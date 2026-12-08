import { z } from "zod"
import type { FertilizerPlanReport } from "./types"

/** Version of the JSON schema of the fertilizer plan. Bump it when the output changes. */
export const FERTILIZER_PLAN_SCHEMA_VERSION = "1.1.0"

const usageNorms = z
  .object({
    nitrogen: z.number().describe("Nitrogen usage norm (kg N)"),
    manure: z.number().describe("Nitrogen from animal manure usage norm (kg N)"),
    phosphate: z.number().describe("Phosphate usage norm (kg P2O5)"),
    renure: z.number().optional().describe("RENURE usage norm (kg N), when applicable"),
  })
  .describe("Usage norms (gebruiksnormen)")

const nutrientAdvice = {
  d_n_req: z.number().describe("Nitrogen advice (kg N)"),
  d_p_req: z.number().describe("Phosphate advice (kg P2O5)"),
  d_k_req: z.number().describe("Potassium advice (kg K2O)"),
  d_c_req: z.number().describe("Organic carbon advice (kg EOC)"),
}

const plannedDoses = {
  p_dose_n: z.number().describe("Planned total nitrogen (kg N)"),
  p_dose_nw: z.number().describe("Planned effective nitrogen (kg N)"),
  p_dose_p: z.number().describe("Planned phosphate (kg P2O5)"),
  p_dose_k: z.number().describe("Planned potassium (kg K2O)"),
  p_dose_eoc: z.number().describe("Planned effective organic carbon (kg EOC)"),
}

/**
 * The blocks of the fertilizer plan: the named parts of its content, each with a plain-language
 * description and the schema of its data.
 */
export const fertilizerPlanBlocks = {
  farm: {
    description: "Name and KvK number of the farm, the year, and the total and productive area.",
    schema: z.object({
      farm: z.object({
        b_name_farm: z.string(),
        b_businessid_farm: z.string().optional().describe("KvK number"),
      }),
      year: z.string().describe("Calendar year of the plan"),
      totalArea: z.number().describe("Total area of the fields (ha)"),
      productiveArea: z.number().describe("Area without buffer strips (ha)"),
    }),
  },
  norms: {
    description: "Usage norms of the farm and how far the planned applications fill them.",
    schema: z.object({
      norms: usageNorms.describe("Usage norms of the farm (kg)"),
      normsFilling: usageNorms.describe("Filling of the usage norms by planned applications (kg)"),
    }),
  },
  advice: {
    description: "Nutrient advice and planned doses, summed over the farm.",
    schema: z.object({
      totalAdvice: z.object(nutrientAdvice).describe("Nutrient advice of the farm (kg)"),
      plannedUsage: z.object(plannedDoses).describe("Planned doses of the farm (kg)"),
    }),
  },
  organicMatterBalance: {
    description: "Organic matter balance of the farm, area-weighted over its fields.",
    schema: z.object({
      omBalance: z
        .object({
          balance: z.number(),
          supply: z.number(),
          degradation: z.number(),
        })
        .optional()
        .describe("Organic matter balance (kg EOC/ha)"),
    }),
  },
  fields: {
    description:
      "Per field, identified by b_id: crop, soil, usage norms, nutrient advice, planned doses, organic matter balance and the planned fertilizer applications. No field geometry.",
    schema: z.object({
      fields: z.array(
        z.object({
          b_id: z.string(),
          b_name: z.string(),
          b_area: z.number().describe("Area (ha)"),
          b_bufferstrip: z.boolean(),
          mainCrop: z.string(),
          catchCrop: z.string().optional(),
          soil: z.object({
            b_sampling_date: z.string().optional(),
            a_p_al: z.number().optional(),
            a_p_cc: z.number().optional(),
            a_k_cc: z.number().optional(),
            a_ph_cc: z.number().optional(),
            a_som_loi: z.number().optional(),
            b_soiltype_agr: z.string().optional(),
            a_clay_mi: z.number().optional(),
            a_sand_mi: z.number().optional(),
            a_silt_mi: z.number().optional(),
          }),
          norms: usageNorms.describe("Usage norms of the field (kg/ha)"),
          normsFilling: usageNorms.describe("Filling of the usage norms (kg/ha)"),
          advice: z
            .object({
              ...nutrientAdvice,
              d_mg_req: z.number(),
              d_s_req: z.number(),
              d_ca_req: z.number(),
              d_na_req: z.number(),
              d_cu_req: z.number(),
              d_zn_req: z.number(),
              d_co_req: z.number(),
              d_mn_req: z.number(),
              d_mo_req: z.number(),
              d_b_req: z.number(),
            })
            .describe("Nutrient advice of the field (kg/ha)"),
          planned: z
            .object({
              ...plannedDoses,
              p_dose_mg: z.number(),
              p_dose_s: z.number(),
              p_dose_ca: z.number(),
              p_dose_na: z.number(),
              p_dose_cu: z.number(),
              p_dose_zn: z.number(),
              p_dose_co: z.number(),
              p_dose_mn: z.number(),
              p_dose_mo: z.number(),
              p_dose_b: z.number(),
            })
            .describe("Planned doses of the field (kg/ha)"),
          omBalance: z
            .object({
              balance: z.number(),
              supply: z.number(),
              supplyManure: z.number(),
              supplyCompost: z.number(),
              supplyCultivations: z.number(),
              supplyResidues: z.number(),
              degradation: z.number(),
            })
            .optional()
            .describe("Organic matter balance of the field (kg EOC/ha)"),
          applications: z.array(
            z.object({
              date: z.string(),
              product: z.string(),
              quantity: z.number().nullable().describe("Applied amount (kg/ha)"),
              quantity_display: z.number().nullable().describe("Amount in quantity_unit"),
              // The units of AppAmountUnit in fdm-core; the type check at the end keeps them in step
              quantity_unit: z.enum(["kg/ha", "l/ha", "m3/ha", "ton/ha"]),
              p_dose_n: z.number(),
              p_dose_nw: z.number(),
              p_dose_p: z.number(),
              p_dose_k: z.number(),
            }),
          ),
        }),
      ),
    }),
  },
} as const

/** The schema of the content of a fertilizer plan: all blocks together. */
export const fertilizerPlanReportSchema = z
  .object({
    schemaVersion: z
      .literal(FERTILIZER_PLAN_SCHEMA_VERSION)
      .describe("Version of this schema that the content follows"),
    generatedAt: z.string().describe("ISO timestamp of the calculation"),
    scope: z
      .object({
        b_id_request: z.string().describe("The data request the plan is made for"),
        matching_fields: z.number().describe("Number of fields that match and are in `fields`"),
        total_fields: z.number().describe("Number of fields of the farm in the year"),
      })
      .optional()
      .describe(
        "Set when the plan holds only the fields that match the target group of a data request; the farm totals stay those of the whole farm",
      ),
  })
  .extend(fertilizerPlanBlocks.farm.schema.shape)
  .extend(fertilizerPlanBlocks.norms.schema.shape)
  .extend(fertilizerPlanBlocks.advice.schema.shape)
  .extend(fertilizerPlanBlocks.organicMatterBalance.schema.shape)
  .extend(fertilizerPlanBlocks.fields.schema.shape)

// Compile-time check: every fertilizer plan the calculation produces fits the schema
export const _reportFitsSchema = (
  report: FertilizerPlanReport,
): z.infer<typeof fertilizerPlanReportSchema> => report
