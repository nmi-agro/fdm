import { z } from "zod"
import { BBWP_INDICATOR_IDS } from "./labels"

/** Version of the JSON schema of the BBWP report. Bump it when the output changes. */
export const BBWP_SCHEMA_VERSION = "1.0.0"

const indicatorId = z.enum(BBWP_INDICATOR_IDS).describe("ID of the BBWP indicator")

const indicatorScore = z.object({
  indicator_id: indicatorId,
  index: z
    .number()
    .optional()
    .describe("Score without measures (0–1); left out when the NMI API gives none"),
  score: z.number().describe("Score with the adopted measures (0–1)"),
})

const bbwpScore = z.number().optional().describe("BBWP score with the adopted measures (0–1)")

const bbwpIndex = z.number().optional().describe("BBWP score without measures (0–1)")

const isoDate = z.string().describe("Date as YYYY-MM-DD")

/**
 * The blocks of the BBWP report: the named parts of its content, each with a plain-language
 * description and the schema of its data.
 */
export const bbwpBlocks = {
  farm: {
    description:
      "Name and KvK number of the farm, the year, and the number and area of all fields and of the fields with a score.",
    schema: z.object({
      farm: z.object({
        b_name_farm: z.string(),
        b_businessid_farm: z.string().optional().describe("KvK number"),
      }),
      year: z.string().describe("Calendar year of the report"),
      totalFields: z.number().describe("Number of fields of the farm"),
      scoredFields: z.number().describe("Number of fields with a score"),
      totalArea: z.number().describe("Total area of the fields (ha)"),
      scoredArea: z.number().describe("Area of the fields with a score (ha)"),
    }),
  },
  measures: {
    description:
      "All measures taken in the year on the fields that count for the scores, with the number and area of the fields per measure. The dates are with the fields, in `scores.fields`.",
    schema: z.object({
      totalMeasures: z
        .number()
        .describe(
          "Number of measures taken on the fields together: a measure on three fields counts three times",
        ),
      measures: z.array(
        z.object({
          m_id: z.string(),
          m_name: z.string(),
          m_summary: z.string().nullable(),
          fieldCount: z.number().describe("Number of fields with the measure"),
          b_area: z.number().describe("Total area of the fields with the measure (ha)"),
        }),
      ),
    }),
  },
  fieldsAttention: {
    description:
      "Fields with at least one BBWP indicator scoring below 40 without measures, lowest BBWP score first, with those indicators and the number of measures on the field.",
    schema: z.object({
      fieldsAttention: z.array(
        z.object({
          b_id: z.string(),
          b_name: z.string(),
          b_area: z.number().describe("Area (ha)"),
          bbwp: bbwpScore,
          indicators: z
            .array(indicatorId)
            .describe("The indicators scoring below 40 without measures, lowest first"),
          measureCount: z
            .number()
            .describe("Number of different measures on the field in the year"),
        }),
      ),
    }),
  },
  scores: {
    description:
      "The nine BBWP indicator scores and the BBWP score, with and without measures, per field and area-weighted for the farm, and the fields without a score.",
    schema: z.object({
      scores: z.object({
        farm: z
          .object({
            bbwp: bbwpScore,
            bbwpIndex: bbwpIndex,
            indicators: z.array(indicatorScore),
          })
          .describe("Area-weighted scores of all fields of the farm with a score"),
        fields: z.array(
          z.object({
            b_id: z.string(),
            b_name: z.string(),
            b_area: z.number().describe("Area (ha)"),
            mainCrop: z.string().describe("Name of the main cultivation in the year"),
            soil_status: z
              .enum(["measured", "estimated", "missing"])
              .describe(
                "Whether the soil values the score uses come from an analysis or only from an estimate",
              ),
            has_bcs: z.boolean().describe("Whether the score used a BodemConditieScore"),
            bbwp: bbwpScore,
            bbwpIndex: bbwpIndex,
            indicators: z.array(indicatorScore),
            measures: z
              .array(
                z.object({
                  m_id: z.string(),
                  m_name: z.string(),
                  m_start: isoDate.nullable().describe("First day; null when unknown"),
                  m_end: isoDate.nullable().describe("Last day; null when ongoing"),
                }),
              )
              .describe(
                "Measures on the field in the year; one with more than one period is listed once per period",
              ),
          }),
        ),
        excluded: z
          .array(
            z.object({
              b_id: z.string(),
              b_name: z.string(),
              b_area: z.number().describe("Area (ha)"),
              exclusion_reason: z.enum(["bufferstrip", "nature", "no_main_cultivation"]),
            }),
          )
          .describe(
            "Fields without a score: buffer strips, nature and fields without a main cultivation",
          ),
      }),
    }),
  },
} as const

/** The schema of the content of a BBWP report: all blocks together. */
export const bbwpReportSchema = z
  .object({
    schemaVersion: z
      .literal(BBWP_SCHEMA_VERSION)
      .describe("Version of this schema that the content follows"),
    generatedAt: z.string().describe("ISO timestamp of the calculation"),
    scope: z
      .object({
        b_id_request: z.string().describe("The data request the report is made for"),
        matching_fields: z
          .number()
          .describe("Number of fields that match and are in `scores.fields` or `scores.excluded`"),
        total_fields: z.number().describe("Number of fields of the farm in the year"),
      })
      .optional()
      .describe(
        "Set when the report holds only the fields that match the target group of a data request; the farm scores and measures stay those of the whole farm",
      ),
  })
  .extend(bbwpBlocks.farm.schema.shape)
  .extend(bbwpBlocks.measures.schema.shape)
  .extend(bbwpBlocks.fieldsAttention.schema.shape)
  .extend(bbwpBlocks.scores.schema.shape)
