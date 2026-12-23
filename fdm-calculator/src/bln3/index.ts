import type { FdmType, PrincipalId } from "@nmi-agro/fdm-core"
import {
  getEnabledMeasureCatalogues,
  getField,
  getMeasures,
  getMeasuresFromCatalogue,
} from "@nmi-agro/fdm-core"
import type { SoilStatus } from "../shared/soil-source"
import type { Bln3ExclusionReason } from "./exclusion"
import type { Bln3Score, Bln3ScoreCollectedInputs } from "./types"
import {
  getBln3MeasureAdvice,
  getBln3MeasureApplicability,
  getBln3Score,
  getBln3Scores,
} from "./api"
import { IndicatorsUnavailableError } from "./errors"
import {
  collectInputForBln3MeasureApplicability,
  collectInputForBln3Score,
  collectInputForBln3ScoreForFarm,
  getYearTimeframe,
  hasBcsInput,
} from "./input"
import { buildMeasureOptions, type MeasureOption } from "./recommendations"
import { aggregateFarmScores, type FarmScores } from "./scoring"

export {
  collectInputForBln3MeasureApplicability,
  collectInputForBln3MeasureApplicabilityForFarm,
  collectInputForBln3Score,
  collectInputForBln3ScoreForFarm,
  getYearTimeframe,
} from "./input"
export {
  getBln3MeasureAdvice,
  getBln3MeasureApplicability,
  getBln3Score,
  getBln3Scores,
  requestBln3MeasureAdvice,
  requestBln3MeasureApplicability,
  requestBln3Score,
} from "./api"

/** Maximum number of NMI API requests at the same time when scoring a whole farm. */
const FARM_BATCH_SIZE = 5

function requireKey(nmiApiKey: string | undefined): string {
  if (!nmiApiKey) {
    throw new IndicatorsUnavailableError("Indicator calculations are not available on this server")
  }
  return nmiApiKey
}

/**
 * Result of a indicator score request for one field.
 */
export type FieldIndicators = {
  b_id: string
  year: number
  /**
   * `true` for buffer strips, nature fields and fields without a main cultivation in the year,
   * which have no indicator score
   */
  is_excluded: boolean
  /** Why the field is excluded; `null` when it is not */
  exclusion_reason: Bln3ExclusionReason | null
  /** Score of the field; `null` only when the field is excluded */
  score: Bln3Score | null
}

/**
 * Retrieves the indicator and aggregation scores of a field for a calendar year.
 *
 * Only the adopted measures for the given year are considered.
 * Meanwhile, all soil analyses up to the given year are used.
 * The cultivation history for all time is considered, regardless of the given year,
 * in order to cover the full multi-year history needed for the BLN3 calculation.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal on whose behalf access is checked.
 * @param b_id - Field identifier.
 * @param year - Four-digit calendar year, used to limit adopted measures and soil analyses
 * considered.
 * @param nmiApiKey - NMI API key resolved server-side.
 * @returns The score, or `is_excluded: true` without score for excluded fields.
 * @throws {IndicatorsUnavailableError} When the score cannot be produced.
 */
export async function getFieldIndicators(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: string,
  year: number,
  nmiApiKey: string | undefined,
): Promise<FieldIndicators> {
  const inputs = await collectInputForBln3Score(fdm, principal_id, b_id, getYearTimeframe(year))
  if (inputs.isExcluded) {
    return {
      b_id,
      year,
      is_excluded: true,
      exclusion_reason: inputs.exclusionReason ?? null,
      score: null,
    }
  }
  const key = requireKey(nmiApiKey)
  let score: Bln3Score | null
  try {
    score = await getBln3Score(fdm, { ...inputs, nmiApiKey: key })
  } catch (cause) {
    throw new IndicatorsUnavailableError("indicator score is unavailable", { cause })
  }
  if (!score) {
    throw new IndicatorsUnavailableError("indicator score is unavailable")
  }
  return { b_id, year, is_excluded: false, exclusion_reason: null, score }
}

/**
 * Result of indicator scoring for all eligible fields of a farm.
 */
export type FarmIndicators = {
  b_id_farm: string
  year: number
  fields: {
    b_id: string
    b_area: number | null
    score: Bln3Score
    /** Whether the soil data of the field is measured or only estimated, see `getSoilStatus` */
    soil_status: SoilStatus
    /** Whether the score could use a BodemConditieScore of the field */
    has_bcs: boolean
  }[]
  /** Fields without a score in the year, with the reason they are left out */
  excluded: { b_id: string; b_area: number | null; exclusion_reason: Bln3ExclusionReason }[]
  farm: FarmScores
}

/** The collected input of {@link getFarmIndicatorsFromInput}, from `collectInputForBln3ScoreForFarm`. */
export type FarmIndicatorsInput = Awaited<ReturnType<typeof collectInputForBln3ScoreForFarm>>

/**
 * Retrieves indicator scores for all eligible fields of a farm and the area-weighted farm scores.
 *
 * Buffer strips, nature fields and fields without a main cultivation in the year are left out
 * of the fields and the weighting. If any
 * eligible field cannot be scored, the whole request fails instead of returning partial
 * aggregates.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal on whose behalf access is checked.
 * @param b_id_farm - Farm identifier.
 * @param year - Four-digit calendar year.
 * @param nmiApiKey - NMI API key resolved server-side.
 * @returns Per-field scores and farm-level aggregates; empty when no field is eligible.
 * @throws {IndicatorsUnavailableError} When an eligible field cannot be scored.
 */
export async function getFarmIndicators(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  year: number,
  nmiApiKey: string | undefined,
): Promise<FarmIndicators> {
  // The collector reads the fields too, so they are read once
  const input = await collectInputForBln3ScoreForFarm(
    fdm,
    principal_id,
    b_id_farm,
    getYearTimeframe(year),
  )
  return getFarmIndicatorsFromInput(fdm, b_id_farm, year, input, nmiApiKey)
}

/**
 * Scores the fields of a farm from input that was collected before, as {@link getFarmIndicators}
 * does after collecting it. Use it when the input is needed on its own too, for example to hash
 * it before the scores are requested from the NMI API.
 *
 * @param fdm - The FDM instance, used for the calculation cache.
 * @param b_id_farm - Farm identifier.
 * @param year - Four-digit calendar year the input was collected for.
 * @param input - Fields and inputs from `collectInputForBln3ScoreForFarm` for that year.
 * @param nmiApiKey - NMI API key resolved server-side.
 * @returns Per-field scores, the excluded fields and the farm-level aggregates.
 * @throws {IndicatorsUnavailableError} When the key is missing or an eligible field cannot be scored.
 */
export async function getFarmIndicatorsFromInput(
  fdm: FdmType,
  b_id_farm: string,
  year: number,
  input: FarmIndicatorsInput,
  nmiApiKey: string | undefined,
): Promise<FarmIndicators> {
  const { fields, inputs: inputsByField } = input

  const eligible: { field: (typeof fields)[number]; inputs: Bln3ScoreCollectedInputs }[] = []
  const excluded: FarmIndicators["excluded"] = []
  for (const field of fields) {
    const inputs = inputsByField.get(field.b_id)
    if (!inputs) continue
    if (inputs.isExcluded && inputs.exclusionReason) {
      excluded.push({
        b_id: field.b_id,
        b_area: field.b_area,
        exclusion_reason: inputs.exclusionReason,
      })
    } else if (!inputs.isExcluded) {
      eligible.push({ field, inputs })
    }
  }

  const scored: FarmIndicators["fields"] = []
  if (eligible.length > 0) {
    const key = requireKey(nmiApiKey)
    const results = await getBln3Scores(
      fdm,
      eligible.map(({ inputs }) => ({ ...inputs, nmiApiKey: key })),
      { concurrency: FARM_BATCH_SIZE },
    )
    for (const [index, result] of results.entries()) {
      if (result.status === "rejected") {
        throw new IndicatorsUnavailableError("indicator score is unavailable", {
          cause: result.reason,
        })
      }
      if (!result.value) {
        throw new IndicatorsUnavailableError("indicator score is unavailable")
      }
      const { field, inputs } = eligible[index]
      scored.push({
        b_id: field.b_id,
        b_area: field.b_area,
        score: result.value,
        soil_status: inputs.soilStatus ?? "missing",
        has_bcs: hasBcsInput(inputs),
      })
    }
  }

  return {
    b_id_farm,
    year,
    fields: scored,
    excluded,
    farm: aggregateFarmScores(scored),
  }
}

/**
 * Result of the measure options of a field.
 */
export type FieldMeasureOptions = {
  b_id: string
  year: number
  is_excluded: boolean
  /** Why the field is excluded; `null` when it is not */
  exclusion_reason: Bln3ExclusionReason | null
  data: MeasureOption[]
}

/**
 * Retrieves the field-level measure catalogue with applicability, active and conflicting
 * status, predicted impacts and recommendations for a calendar year.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - Principal on whose behalf access is checked.
 * @param b_id - Field identifier.
 * @param year - Four-digit calendar year.
 * @param nmiApiKey - NMI API key resolved server-side.
 * @returns The options, or an empty list with `is_excluded: true` for excluded fields.
 * @throws {IndicatorsUnavailableError} When score, applicability or advice is unavailable.
 */
export async function getFieldMeasureOptions(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: string,
  year: number,
  nmiApiKey: string | undefined,
): Promise<FieldMeasureOptions> {
  const timeframe = getYearTimeframe(year)
  const field = await getField(fdm, principal_id, b_id)

  const inputs = await collectInputForBln3MeasureApplicability(
    fdm,
    principal_id,
    b_id,
    year,
    timeframe,
  )
  if (inputs.isExcluded) {
    return {
      b_id,
      year,
      is_excluded: true,
      exclusion_reason: inputs.exclusionReason ?? null,
      data: [],
    }
  }
  const key = requireKey(nmiApiKey)

  const [catalogue, enabledSources, measures] = await Promise.all([
    // Only the measures available in the year are options
    getMeasuresFromCatalogue(fdm, year),
    getEnabledMeasureCatalogues(fdm, principal_id, field.b_id_farm),
    getMeasures(fdm, principal_id, b_id, timeframe),
  ])

  const { score } = await getFieldIndicators(fdm, principal_id, b_id, year, key)
  if (!score) {
    throw new IndicatorsUnavailableError("indicator score is unavailable")
  }

  let applicability: Awaited<ReturnType<typeof getBln3MeasureApplicability>>
  let advice: Awaited<ReturnType<typeof getBln3MeasureAdvice>>
  try {
    ;[applicability, advice] = await Promise.all([
      getBln3MeasureApplicability(fdm, { ...inputs, nmiApiKey: key }),
      getBln3MeasureAdvice(fdm, { ...inputs, nmiApiKey: key }),
    ])
  } catch (cause) {
    throw new IndicatorsUnavailableError("measure applicability or advice is unavailable", {
      cause,
    })
  }
  if (!advice) {
    throw new IndicatorsUnavailableError("measure advice is unavailable")
  }

  const data = buildMeasureOptions({
    catalogue,
    enabledSources,
    activeMeasures: measures.map((m) => ({
      b_id_measure: m.b_id_measure,
      m_id: m.m_id,
      m_conflicts: m.m_conflicts,
    })),
    applicability,
    advice,
    score,
  })
  return { b_id, year, is_excluded: false, exclusion_reason: null, data }
}
