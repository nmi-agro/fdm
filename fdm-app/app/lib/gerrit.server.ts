import type { PostHog } from "posthog-node"
import {
  DEFAULT_MODEL,
  DEFAULT_THINKING_LEVEL,
  type FarmFieldSummary,
  type FertilizerPlanOutput,
  FertilizerPlanSchema,
  getProductiveFields,
  type PostHogTracking,
  prefetchFarmData,
} from "@nmi-agro/fdm-agents"
import {
  aggregateNormFillingsToFarmLevel,
  aggregateNormsToFarmLevel,
  calculateDose,
  calculateNitrogenBalanceField,
  calculateNitrogenBalancesFieldToFarm,
  calculateOrganicMatterBalanceField,
  collectGrazingInputForBalances,
  collectInputForNitrogenBalance,
  collectInputForOrganicMatterBalance,
  createFunctionsForFertilizerApplicationFilling,
  getNutrientAdvice,
  isNormsYear,
  type NormFilling,
  type NutrientAdvice,
} from "@nmi-agro/fdm-calculator"
import {
  type FertilizerApplication,
  getCurrentSoilData,
  getField,
  getFields,
  type PrincipalId,
} from "@nmi-agro/fdm-core"
import type { FieldMetrics } from "~/components/blocks/gerrit/types"
import { getFieldNormValues } from "~/integrations/calculator"
import { serverConfig } from "~/lib/config.server"
import { reportError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"

function isValidDutchCropCatalogue(b_lu_catalogue: string | undefined) {
  return /^nl_\d+$/.test(b_lu_catalogue ?? "")
}

/**
 * Fetches the farm data for a Gerrit run in advance (crop guide, nutrient advice, legal norms and
 * fertilizers), so the agent can skip its first tool round.
 *
 * @param agentContext The run context the agent gets.
 * @param fieldsSummary The fields of the farm.
 * @returns The prompt block, or an empty string when nothing could be fetched.
 */
export function prefetchGerritFarmData(
  agentContext: Record<string, unknown>,
  fieldsSummary: FarmFieldSummary[],
): Promise<string> {
  const productiveFields = getProductiveFields(fieldsSummary)
  return prefetchFarmData(
    fdm,
    agentContext,
    {
      b_ids: productiveFields.map((f) => f.b_id),
      b_lu_catalogues: [...new Set(productiveFields.map((f) => f.b_lu_catalogue))],
    },
    serverConfig.integrations.nmi?.api_key,
  )
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Reads the Gerrit session ID from the request URL. The page creates one per attempt, so the
 * clarify run and the plan run end up in the same PostHog AI session. Only a UUID is accepted.
 */
export function getGerritSessionId(url: URL): string | undefined {
  const sessionId = url.searchParams.get("sessionId")
  return sessionId && UUID_PATTERN.test(sessionId) ? sessionId : undefined
}

/**
 * Builds the PostHog tracking of a Gerrit run, with properties to compare runs by phase, farm
 * size, strategies, model and thinking level.
 *
 * @returns The tracking, or `undefined` when PostHog is not configured.
 */
export function getGerritPostHogTracking(
  posthog: PostHog | null,
  principalId: string,
  sessionId: string | undefined,
  run: {
    phase: "clarify" | "plan"
    calendar: string
    fieldCount: number
    strategies?: Record<string, boolean>
  },
): PostHogTracking | undefined {
  if (!posthog) return undefined
  const strategyProperties = Object.fromEntries(
    Object.entries(run.strategies ?? {}).map(([key, value]) => [`strategy_${key}`, value]),
  )
  return {
    client: posthog,
    distinctId: principalId,
    sessionId,
    properties: {
      gerrit_phase: run.phase,
      calendar: run.calendar,
      field_count: run.fieldCount,
      gemini_model: DEFAULT_MODEL,
      thinking_level: DEFAULT_THINKING_LEVEL,
      ...strategyProperties,
    },
  }
}

/**
 * Attempts to repair truncated JSON by removing the last incomplete element
 * and closing any open arrays/objects. Returns null if repair is not possible.
 */
export function repairTruncatedJson(json: string): string | null {
  const lastCompleteObject = json.lastIndexOf("},")
  if (lastCompleteObject === -1) return null
  const trimmed = json.slice(0, lastCompleteObject + 1)
  let openBraces = 0
  let openBrackets = 0
  let inString = false
  let isEscaped = false
  for (const ch of trimmed) {
    if (isEscaped) {
      isEscaped = false
      continue
    }
    if (ch === "\\") {
      isEscaped = true
      continue
    }
    if (ch === '"') {
      inString = !inString
      continue
    }
    if (inString) continue
    if (ch === "{") openBraces++
    else if (ch === "}") openBraces--
    else if (ch === "[") openBrackets++
    else if (ch === "]") openBrackets--
  }
  let repaired = trimmed
  for (let i = 0; i < openBrackets; i++) repaired += "]"
  for (let i = 0; i < openBraces; i++) repaired += "}"
  try {
    JSON.parse(repaired)
    return repaired
  } catch {
    return null
  }
}

/**
 * Reads the final answer of Gerrit: the structured response, or else the JSON object in the
 * final text (repaired when it was cut off).
 *
 * @returns The answer, or `undefined` when neither holds a valid answer.
 */
export function parseGerritFinalAnswer(
  structuredResponse: unknown,
  rawResult: string,
): FertilizerPlanOutput | undefined {
  const structured = FertilizerPlanSchema.safeParse(structuredResponse)
  if (structured.success) return structured.data

  const firstBrace = rawResult.indexOf("{")
  const lastBrace = rawResult.lastIndexOf("}")
  if (firstBrace === -1 || lastBrace <= firstBrace) return undefined
  const json = rawResult.slice(firstBrace, lastBrace + 1)
  for (const candidate of [json, repairTruncatedJson(json)]) {
    if (!candidate) continue
    try {
      const parsed = FertilizerPlanSchema.safeParse(JSON.parse(candidate))
      if (parsed.success) return parsed.data
    } catch {
      // Not valid JSON; try the next candidate
    }
  }
  return undefined
}

export async function computePlanMetrics(
  principalId: PrincipalId,
  b_id_farm: string,
  calendar: string,
  enrichedPlan: Array<{
    b_id: string
    b_lu_catalogue?: string
    b_area: number | null
    b_bufferstrip: boolean
    applications: Array<{
      p_id_catalogue: string
      p_app_amount: number
      p_app_date: string
      p_app_method?: string | null
    }>
    fieldMetrics: FieldMetrics | null
  }>,
  fertilizers: any[],
  nmiApiKey?: string,
) {
  // Never fall back to the norms of another year: those have other rules (e.g. derogation, Renure).
  if (!isNormsYear(calendar)) {
    throw new Error(`[computePlanMetrics] No legal application norms for calendar "${calendar}"`)
  }
  const year = calendar
  const fillingFuncs = createFunctionsForFertilizerApplicationFilling("NL", year)
  const fieldMetricsMap: Record<string, FieldMetrics> = {}

  const timeframe = {
    start: new Date(`${calendar}-01-01`),
    end: new Date(`${calendar}-12-31`),
  }

  // Both balances share one read of the grazing data of the farm (no phosphate history years);
  // when it fails, the error is reported and each reads it itself
  const grazing = await collectGrazingInputForBalances(
    fdm,
    principalId,
    b_id_farm,
    timeframe,
    undefined,
    0,
  ).catch((error: unknown) => {
    reportError(error, { page: "gerrit grazing input" })
    return undefined
  })
  const [omInput, nInput] = await Promise.all([
    collectInputForOrganicMatterBalance(fdm, principalId, b_id_farm, timeframe, undefined, {
      grazing,
    }).catch(() => null),
    collectInputForNitrogenBalance(fdm, principalId, b_id_farm, timeframe, undefined, {
      grazing,
    }).catch(() => null),
  ])

  const fieldResults = await Promise.allSettled(
    enrichedPlan
      .filter((f) => f.b_area)
      .map(async (field) => {
        let manure: { normValue: number; normSource: string } | undefined
        let nitrogen: { normValue: number; normSource: string } | undefined
        let phosphate: { normValue: number; normSource: string } | undefined
        let renure: { normValue: number; normSource: string } | undefined
        try {
          const norms = await getFieldNormValues({
            fdm,
            principal_id: principalId,
            b_id: field.b_id,
            calendar: year,
          })
          if (norms.manure && norms.phosphate && norms.nitrogen) {
            manure = norms.manure
            phosphate = norms.phosphate
            nitrogen = norms.nitrogen
            renure = norms.renure
          } else {
            throw new Error("Missing norms")
          }
        } catch (err) {
          console.warn(`[computePlanMetrics] Norm calc failed for ${field.b_id}:`, err)
          throw err
        }

        const syntheticApps: FertilizerApplication[] = field.applications
          .map((app, i) => {
            const fert = fertilizers.find((f) => f.p_id_catalogue === app.p_id_catalogue)
            if (!fert) {
              console.warn(
                `[computePlanMetrics] Skipping application with unknown fertilizer ${app.p_id_catalogue} for field ${field.b_id}`,
              )
              return null
            }
            return {
              p_id: fert.p_id,
              p_id_catalogue: app.p_id_catalogue,
              p_name_nl: fert.p_name_nl ?? null,
              p_app_amount: app.p_app_amount,
              p_app_date: new Date(app.p_app_date),
              p_app_id: `plan-${field.b_id}-${i}`,
              p_app_method: app.p_app_method ?? null,
              p_source: "fdm" as const,
              p_source_id: null,
              b_id: field.b_id,
              b_calendar: year,
            } as unknown as FertilizerApplication
          })
          .filter((app): app is FertilizerApplication => app !== null)

        let manureFilling: NormFilling
        let nitrogenFilling: NormFilling
        let phosphateFilling: NormFilling
        let renureFilling: NormFilling | undefined

        try {
          const baseInput = await fillingFuncs.collectInputForFertilizerApplicationFilling(
            fdm,
            principalId,
            field.b_id,
            phosphate?.normValue ?? 0,
          )
          const fillingInput = {
            ...baseInput,
            applications: syntheticApps,
            fertilizers,
          } as Awaited<ReturnType<typeof fillingFuncs.collectInputForFertilizerApplicationFilling>>
          const [manureResult, nitrogenResult, phosphateResult, renureResult] = await Promise.all([
            Promise.resolve(
              fillingFuncs.calculateFertilizerApplicationFillingForManure(fdm, fillingInput),
            ),
            fillingFuncs.calculateFertilizerApplicationFillingForNitrogen(fdm, fillingInput),
            Promise.resolve(
              fillingFuncs.calculateFertilizerApplicationFillingForPhosphate(fdm, fillingInput),
            ),
            "calculateFertilizerApplicationFillingForRenure" in fillingFuncs
              ? Promise.resolve(
                  fillingFuncs.calculateFertilizerApplicationFillingForRenure(
                    fdm,
                    fillingInput as never,
                  ),
                )
              : Promise.resolve(undefined),
          ])
          manureFilling = manureResult
          nitrogenFilling = nitrogenResult
          phosphateFilling = phosphateResult
          renureFilling = renureResult
        } catch (err) {
          console.warn(`[computePlanMetrics] Filling calc failed for ${field.b_id}:`, err)
          throw err
        }

        // Fetch NMI nutrient advice per field
        let advice: NutrientAdvice | null = null
        if (nmiApiKey && isValidDutchCropCatalogue(field.b_lu_catalogue)) {
          try {
            const [fieldData, currentSoilData] = await Promise.all([
              getField(fdm, principalId, field.b_id),
              getCurrentSoilData(fdm, principalId, field.b_id),
            ])
            advice = await getNutrientAdvice(fdm, {
              b_lu_catalogue: field.b_lu_catalogue!,
              b_centroid: fieldData.b_centroid ?? [0, 0],
              currentSoilData,
              nmiApiKey,
              b_bufferstrip: fieldData.b_bufferstrip,
            })
          } catch (err) {
            console.warn(`[computePlanMetrics] NMI advice failed for ${field.b_id}:`, err)
          }
        }

        const proposedDose = calculateDose({
          applications: syntheticApps,
          fertilizers,
        })

        let omBalance = field.fieldMetrics?.omBalance ?? null
        if (omInput) {
          const fieldOmInput = omInput.fields.find((f: any) => f.field.b_id === field.b_id)
          if (fieldOmInput) {
            try {
              const omResult = calculateOrganicMatterBalanceField({
                fieldInput: {
                  ...fieldOmInput,
                  fertilizerApplications: syntheticApps,
                },
                fertilizerDetails: omInput.fertilizerDetails,
                cultivationDetails: omInput.cultivationDetails,
                timeFrame: timeframe,
              })
              omBalance = omResult.balance
            } catch (e) {
              console.warn(`[computePlanMetrics] OM calc failed for ${field.b_id}:`, e)
            }
          }
        }

        let nBalance: ReturnType<typeof calculateNitrogenBalanceField> | null = null
        if (nInput) {
          const fieldNInput = nInput.fields.find((f: any) => f.field.b_id === field.b_id)
          if (fieldNInput) {
            try {
              nBalance = calculateNitrogenBalanceField({
                fieldInput: {
                  ...fieldNInput,
                  fertilizerApplications: syntheticApps,
                },
                fertilizerDetails: nInput.fertilizerDetails,
                cultivationDetails: nInput.cultivationDetails,
                timeFrame: timeframe,
              })
            } catch (e) {
              console.warn(`[computePlanMetrics] N calc failed for ${field.b_id}:`, e)
            }
          }
        }

        fieldMetricsMap[field.b_id] = {
          normsFilling: {
            manure: manureFilling,
            nitrogen: nitrogenFilling,
            phosphate: phosphateFilling,
            renure: renureFilling,
          },
          norms: {
            manure: manure!,
            nitrogen: nitrogen!,
            phosphate: phosphate!,
            renure: renure,
          },
          nBalance: nBalance
            ? {
                balance: nBalance.balance,
                target: nBalance.target,
                emission: nBalance.emission,
              }
            : null,
          omBalance,
          advice,
          proposedDose: proposedDose.dose,
        }
        return {
          b_id: field.b_id,
          b_area: field.b_area ?? 0,
          b_bufferstrip: field.b_bufferstrip,
          nBalance,
          fieldData: field,
        }
      }),
  )

  const validFields = fieldResults
    .filter(
      (
        r,
      ): r is PromiseFulfilledResult<{
        b_id: string
        b_area: number
        b_bufferstrip: boolean
        nBalance: ReturnType<typeof calculateNitrogenBalanceField> | null
        fieldData: any
      }> => r.status === "fulfilled",
    )
    .map((r) => r.value)
    .filter((f) => fieldMetricsMap[f.b_id])

  if (validFields.length === 0) return null

  // Compute norms from ALL farm fields (matching simulateFarmPlan logic)
  // so the farm-level norm denominator is consistent.
  const allFarmFields = await getFields(fdm, principalId, b_id_farm, timeframe)
  const allFarmFieldNorms = await Promise.all(
    allFarmFields
      .filter((f) => !f.b_bufferstrip && f.b_area)
      .map(async (f) => {
        try {
          const norms = await getFieldNormValues({
            fdm,
            principal_id: principalId,
            b_id: f.b_id,
            calendar: year,
          })
          return {
            b_id: f.b_id,
            b_area: f.b_area ?? 0,
            norms,
          }
        } catch {
          return null
        }
      }),
  )

  const farmNormsKg = aggregateNormsToFarmLevel(
    allFarmFieldNorms
      .filter(
        (field): field is NonNullable<(typeof allFarmFieldNorms)[number]> =>
          field?.b_id != null && field.norms != null,
      )
      .map((field) => ({
        b_id: field.b_id,
        b_area: field.b_area ?? 0,
        norms: field.norms,
      })),
  )

  const farmFillingsKg = aggregateNormFillingsToFarmLevel(
    validFields.map((f) => ({
      b_id: f.b_id,
      b_area: f.b_area,
      normsFilling: fieldMetricsMap[f.b_id].normsFilling,
    })),
  )

  const fieldsWithNBalance = validFields.filter((f) => f.nBalance !== null)
  const farmNBalance =
    fieldsWithNBalance.length > 0
      ? calculateNitrogenBalancesFieldToFarm(
          fieldsWithNBalance.map((f) => ({
            b_id: f.b_id,
            b_area: f.b_area,
            b_bufferstrip: f.b_bufferstrip,
            balance: f.nBalance!,
          })),
          false,
          [],
        )
      : null

  return {
    fieldMetricsMap,
    farmTotals: {
      normsFilling: farmFillingsKg,
      norms: farmNormsKg,
      nBalance: farmNBalance,
    },
  }
}
