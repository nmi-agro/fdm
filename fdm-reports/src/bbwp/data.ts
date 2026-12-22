import {
  aggregateFarmScores,
  collectInputForBln3ScoreForFarm,
  fdmCalculator,
  findMainCultivation,
  getFarmIndicatorsFromInput,
  getScoreTier,
  getYearTimeframe,
  scoreToDisplay,
  summarizeFarmMeasures,
} from "@nmi-agro/fdm-calculator"
import {
  type FdmType,
  generateCalculationHash,
  getCultivationsForFarm,
  getFarm,
  getMeasuresForFarm,
} from "@nmi-agro/fdm-core"
import { format } from "date-fns"
import type { ReportParameters } from "../registry"
import type { BbwpReport } from "./types"
import pkg from "../package"
import { collectScope } from "../scope"
import { BBWP_AGGREGATION_ID, BBWP_INDICATOR_IDS } from "./labels"
import { BBWP_SCHEMA_VERSION } from "./schema"

/**
 * Collects the input of a BBWP report: the farm, the BLN3 input of its fields, and the measures
 * and cultivations of the year. For a data request of only the matching fields, it also collects
 * which fields the report holds (`scope`).
 *
 * The per-field maps are stored as plain objects, so the input hashes and stores as JSON.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the report. Needs read access to the farm.
 * @param b_id_farm - The farm.
 * @param year - Calendar year of the report.
 * @param parameters - Optional parameters, such as the data request.
 * @returns The input of the report.
 */
export async function collectBbwpInput(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
  year: number,
  parameters: ReportParameters = {},
) {
  const timeframe = getYearTimeframe(year)
  const [farm, bln3, measuresByField, cultivationsByField, scope] = await Promise.all([
    getFarm(fdm, principal_id, b_id_farm),
    collectInputForBln3ScoreForFarm(fdm, principal_id, b_id_farm, timeframe),
    getMeasuresForFarm(fdm, principal_id, b_id_farm, timeframe),
    getCultivationsForFarm(fdm, principal_id, b_id_farm, timeframe),
    parameters.b_id_request
      ? collectScope(fdm, principal_id, b_id_farm, parameters.b_id_request, year)
      : undefined,
  ])

  // The reader's own ID and roles are not data of the farm. Left out, the hash is the same for
  // every reader, so a report made by the farmer is not outdated for an advisor.
  const { b_id_principal: _reader, roles: _roles, ...farmData } = farm

  return {
    year: year,
    farm: farmData,
    fields: bln3.fields,
    bln3Inputs: Object.fromEntries(bln3.inputs),
    measures: Object.fromEntries(measuresByField),
    cultivations: Object.fromEntries(cultivationsByField),
    // The fields the report holds, for a data request of only the matching fields; part of the
    // hash, so the report is outdated when another field starts to match
    scope: scope,
  }
}

/** The input data of a BBWP report, as collected from the database. */
export type BbwpInput = Awaited<ReturnType<typeof collectBbwpInput>>

/**
 * Computes a hash of the input data of a BBWP report. A saved report is up to date when the hash
 * of the current input equals the hash stored with the report. The hash includes the versions
 * of `fdm-reports` and `fdm-calculator`, so a new calculation method marks reports as outdated.
 *
 * @param input - The input data from {@link collectBbwpInput}.
 * @returns The hash.
 */
export function getBbwpInputHash(input: BbwpInput): string {
  return generateCalculationHash(
    "computeBbwp",
    `fdm-reports:${pkg.version}|${fdmCalculator.calculatorVersion}`,
    input,
  )
}

/** A finite number, or `undefined` for a missing or non-numeric value. */
function finiteOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

/** A date as `YYYY-MM-DD` in the local time zone, or `null`. */
function toIsoDate(date: Date | string | null | undefined): string | null {
  return date ? format(new Date(date), "yyyy-MM-dd") : null
}

/** Whether a score (0–1) falls in the red tier: below 40 on the 0–100 scale. */
function isRed(score: number): boolean {
  return getScoreTier(scoreToDisplay(score)) === "red"
}

/**
 * The BBWP indicators of a list of indicator scores, in the order of `BBWP_INDICATOR_IDS`.
 * Indicators without a finite score are left out.
 */
function pickBbwpIndicators(
  indicators: { indicator_id: string; index?: number; score: number }[],
): BbwpReport["scores"]["farm"]["indicators"] {
  const byId = new Map(indicators.map((indicator) => [indicator.indicator_id, indicator]))
  return BBWP_INDICATOR_IDS.flatMap((indicator_id) => {
    const indicator = byId.get(indicator_id)
    const score = finiteOrUndefined(indicator?.score)
    if (!indicator || score === undefined) return []
    const index = finiteOrUndefined(indicator.index)
    return [index === undefined ? { indicator_id, score } : { indicator_id, index, score }]
  })
}

/** The BBWP score (0–1) among the aggregations of a field or farm score. */
function getBbwpScore(score: {
  aggregations?: { aggregation_id: string; score: number }[]
}): number | undefined {
  return finiteOrUndefined(
    score.aggregations?.find((a) => a.aggregation_id === BBWP_AGGREGATION_ID)?.score,
  )
}

/**
 * The BBWP score (0–1) without measures, per field that has measures in its score input.
 *
 * The NMI API gives the score without measures per indicator, but not for the BBWP score. So
 * these fields are scored once more, with the same input without the measures.
 */
async function getBbwpWithoutMeasures(
  fdm: FdmType,
  input: BbwpInput,
  nmiApiKey: string | undefined,
): Promise<Map<string, number | undefined>> {
  const inputs = new Map(
    Object.entries(input.bln3Inputs).flatMap(([b_id, { measures, ...withoutMeasures }]) =>
      measures?.length ? [[b_id, withoutMeasures] as const] : [],
    ),
  )
  if (inputs.size === 0) return new Map()
  const { fields } = await getFarmIndicatorsFromInput(
    fdm,
    input.farm.b_id_farm,
    input.year,
    { fields: input.fields.filter((field) => inputs.has(field.b_id)), inputs },
    nmiApiKey,
  )
  return new Map(fields.map((field) => [field.b_id, getBbwpScore(field.score)]))
}

/**
 * The area-weighted BBWP score (0–1) of the farm without measures, over the same fields as the
 * score with measures. `undefined` when one of those fields has no score without measures, so
 * the two always compare.
 */
function getFarmBbwpIndex(fields: BbwpReport["scores"]["fields"]): number | undefined {
  const withScore = fields.filter((field) => field.bbwp !== undefined)
  if (withScore.some((field) => field.bbwpIndex === undefined)) return undefined
  return getBbwpScore(
    aggregateFarmScores(
      withScore.map(({ b_id, b_area, bbwpIndex }) => ({
        b_id,
        b_area,
        score: {
          indicators: [],
          aggregations: [{ aggregation_id: BBWP_AGGREGATION_ID, score: bbwpIndex ?? Number.NaN }],
        },
      })),
    ),
  )
}

/**
 * Calculates the content of a BBWP report from its collected input: the BLN3 scores of the
 * fields and the farm, the measures of the year and the fields that need attention.
 *
 * - The farm scores are the area-weighted mean of the field scores:
 *   `score_farm = Σ (score_field × b_area) / Σ b_area`, over the fields with a score.
 * - The BBWP score without measures comes from scoring the fields with measures once more, with
 *   the same input without the measures; for the other fields it equals the score.
 * - A field needs attention when at least one BBWP indicator scores below 40 (0–100 scale)
 *   without the adopted measures, so a field stays listed when its measures lift the score.
 * - The measures of the farm carry the number and area of their fields; the dates are per field.
 * - For a data request of only the matching fields, the farm scores and measures stay those of
 *   the whole farm, and the field-level content, with the dates of the measures, holds only the
 *   matching fields.
 *
 * @param fdm - The FDM instance, for the calculation cache.
 * @param input - The input from {@link collectBbwpInput}.
 * @param options - `nmiApiKey`: the key for the NMI API.
 * @returns The content of the report.
 * @throws {IndicatorsUnavailableError} When a field cannot be scored, for example without an
 *   NMI API key.
 */
export async function computeBbwpData(
  fdm: FdmType,
  input: BbwpInput,
  options: { nmiApiKey: string | undefined },
): Promise<BbwpReport> {
  const { farm, fields, year, scope } = input
  const [indicators, bbwpWithoutMeasures] = await Promise.all([
    getFarmIndicatorsFromInput(
      fdm,
      farm.b_id_farm,
      year,
      { fields, inputs: new Map(Object.entries(input.bln3Inputs)) },
      options.nmiApiKey,
    ),
    getBbwpWithoutMeasures(fdm, input, options.nmiApiKey),
  ])
  // The measures of the fields with a score only, so the summary matches the farm scores
  const scoredIds = new Set(indicators.fields.map((field) => field.b_id))
  const summary = summarizeFarmMeasures(
    farm.b_id_farm,
    fields.filter((field) => scoredIds.has(field.b_id)),
    new Map(Object.entries(input.measures)),
    new Map(Object.entries(input.cultivations)),
    year,
  )

  const fieldsById = new Map(fields.map((field) => [field.b_id, field]))
  const nameOf = (b_id: string) => fieldsById.get(b_id)?.b_name ?? "Onbekend perceel"

  // The scored and excluded fields keep the order of the farm's fields (largest first), as in the
  // fertilizer plan
  const scoredFields: BbwpReport["scores"]["fields"] = indicators.fields.map((field) => {
    const main = findMainCultivation(input.cultivations[field.b_id] ?? [], year)
    const bbwp = getBbwpScore(field.score)
    return {
      b_id: field.b_id,
      b_name: nameOf(field.b_id),
      b_area: field.b_area ?? 0,
      mainCrop: main?.b_lu_name || "Geen gewas",
      soil_status: field.soil_status,
      has_bcs: field.has_bcs,
      bbwp: bbwp,
      // Without measures on the field the two scores are the same
      bbwpIndex: bbwpWithoutMeasures.has(field.b_id) ? bbwpWithoutMeasures.get(field.b_id) : bbwp,
      indicators: pickBbwpIndicators(field.score.indicators),
      measures: (input.measures[field.b_id] ?? [])
        .map((measure) => ({
          m_id: measure.m_id,
          m_name: measure.m_name,
          m_start: toIsoDate(measure.m_start),
          m_end: toIsoDate(measure.m_end),
        }))
        .sort(
          (a, b) =>
            a.m_name.localeCompare(b.m_name, "nl") ||
            (a.m_start ?? "").localeCompare(b.m_start ?? ""),
        ),
    }
  })

  const excluded: BbwpReport["scores"]["excluded"] = indicators.excluded.map((field) => ({
    b_id: field.b_id,
    b_name: nameOf(field.b_id),
    b_area: field.b_area ?? 0,
    exclusion_reason: field.exclusion_reason,
  }))

  const totalArea = fields.reduce((sum, field) => sum + (field.b_area ?? 0), 0)
  const scoredArea = scoredFields.reduce((sum, field) => sum + field.b_area, 0)

  const data: BbwpReport = {
    schemaVersion: BBWP_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    farm: {
      b_name_farm: farm.b_name_farm || "Onbekend",
      b_businessid_farm: farm.b_businessid_farm || undefined,
    },
    year: String(year),
    totalFields: fields.length,
    scoredFields: scoredFields.length,
    totalArea: totalArea,
    scoredArea: scoredArea,
    totalMeasures: summary.measures.reduce((sum, measure) => sum + measure.fieldCount, 0),
    measures: summary.measures
      .map((measure) => ({
        m_id: measure.m_id,
        m_name: measure.m_name,
        m_summary: measure.m_summary,
        fieldCount: measure.fieldCount,
        b_area: measure.b_area,
      }))
      .sort((a, b) => a.m_name.localeCompare(b.m_name, "nl")),
    fieldsAttention: getFieldsAttention(scoredFields),
    scores: {
      farm: {
        bbwp: getBbwpScore(indicators.farm),
        bbwpIndex: getFarmBbwpIndex(scoredFields),
        indicators: pickBbwpIndicators(indicators.farm.indicators),
      },
      fields: scoredFields,
      excluded: excluded,
    },
  }
  if (!scope) return data

  const matching = new Set(scope.b_ids)
  const fieldsInScope = scoredFields.filter((field) => matching.has(field.b_id))
  const excludedInScope = excluded.filter((field) => matching.has(field.b_id))
  return {
    ...data,
    scope: {
      b_id_request: scope.b_id_request,
      matching_fields: fieldsInScope.length + excludedInScope.length,
      total_fields: fields.length,
    },
    fieldsAttention: getFieldsAttention(fieldsInScope),
    scores: { ...data.scores, fields: fieldsInScope, excluded: excludedInScope },
  }
}

/**
 * The fields with at least one BBWP indicator in the red tier without measures, lowest BBWP score
 * first (fields without a BBWP score last), each with its red indicators, lowest score first, and
 * its number of measures. An indicator without an index is judged by its score with measures.
 */
function getFieldsAttention(fields: BbwpReport["scores"]["fields"]): BbwpReport["fieldsAttention"] {
  return fields
    .map((field) => ({
      b_id: field.b_id,
      b_name: field.b_name,
      b_area: field.b_area,
      bbwp: field.bbwp,
      indicators: field.indicators
        .map(({ indicator_id, index, score }) => ({ indicator_id, value: index ?? score }))
        .filter((indicator) => isRed(indicator.value))
        .sort((a, b) => a.value - b.value)
        .map((indicator) => indicator.indicator_id),
      measureCount: new Set(field.measures.map((measure) => measure.m_id)).size,
    }))
    .filter((field) => field.indicators.length > 0)
    .sort((a, b) => (a.bbwp ?? Infinity) - (b.bbwp ?? Infinity))
}
