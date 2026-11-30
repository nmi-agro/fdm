import type { RunnableConfig } from "@langchain/core/runnables"
import type {
  FdmType,
  Fertilizer,
  FertilizerApplication,
  Field,
  PrincipalId,
  Timeframe,
} from "@nmi-agro/fdm-core"
import { tool, type StructuredToolInterface } from "@langchain/core/tools"
import {
  aggregateNormFillingsToFarmLevel,
  aggregateNormsToFarmLevel,
  calculateDose,
  calculateNitrogenBalanceField,
  calculateNitrogenBalancesFieldToFarm,
  calculateNormsForFields,
  calculateOrganicMatterBalanceField,
  collectInputForNitrogenBalance,
  collectInputForOrganicMatterBalance,
  createFunctionsForFertilizerApplicationFilling,
  createFunctionsForNorms,
  createUncachedFunctionsForFertilizerApplicationFilling,
  getNutrientAdvice,
  isNormsYear,
  type NormsYear,
  NUTRIENT_ADVICE_CONCURRENCY,
  type NutrientAdviceCut,
  selectCutAdviceForYield,
} from "@nmi-agro/fdm-calculator"
import {
  getCultivations,
  getCultivationsForFarm,
  getCurrentSoilData,
  getCurrentSoilDataForFarm,
  getFertilizers,
  getField,
  getFields,
  getHarvests,
  getHarvestsForFarm,
} from "@nmi-agro/fdm-core"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { z } from "zod"

interface AdviceArgs {
  b_ids: string[]
}

/**
 * RVO mestcodes for Renure ("REcovered Nitrogen from manURE") products: processed
 * animal-manure fractions that behave like artificial fertilizer and are exempt
 * from the 170 kg N/ha dierlijke-mest ceiling from 2026 onwards, but count fully
 * toward the total-N and phosphate norms (capped at their own 80 kg N/ha norm).
 */
const RENURE_RVO_CODES = ["130", "131", "132", "133", "134"]

function isRenureRvoCode(p_type_rvo?: string | null): boolean {
  return !!p_type_rvo && RENURE_RVO_CODES.includes(p_type_rvo)
}

export function isValidDutchCropCatalogue(b_lu_catalogue: string | null | undefined) {
  return /^nl_\d+$/.test(b_lu_catalogue ?? "")
}

/**
 * Determines the main cultivation based on the "May 15th" rule.
 * It searches for a cultivation that is active on May 15th of the given calendar year.
 */
export function getMainCultivation(cultivations: any[], calendarYear: string) {
  const targetDate = new Date(`${calendarYear}-05-15T12:00:00`)
  const sorted = [...cultivations].sort(
    (a, b) => new Date(b.b_lu_start).getTime() - new Date(a.b_lu_start).getTime(),
  )
  return sorted.find((c) => {
    const start = new Date(c.b_lu_start)
    const end = c.b_lu_end ? new Date(c.b_lu_end) : null
    return end ? start <= targetDate && end >= targetDate : start <= targetDate
  })
}

/**
 * Reads the field data that the tools need for several fields, with one query per data type for
 * the whole farm instead of one per field. A field that is not part of the farm is read on its
 * own, as is every field when no farm is known or the farm cannot be read, so the result and the
 * permission check for such a field stay as they were. Each farm-level read starts on first use.
 *
 * @param fdm - The FDM instance.
 * @param principalId - The principal of the agent session.
 * @param b_id_farm - The farm of the session, if known.
 * @param cultivationTimeframe - The timeframe of the cultivations.
 */
function createFieldReader(
  fdm: FdmType,
  principalId: PrincipalId,
  b_id_farm: string | undefined,
  cultivationTimeframe: Timeframe,
) {
  const readOnce = <T>(read: (farm: string) => Promise<T>) => {
    let promise: Promise<T | null> | undefined
    return () => {
      promise ??= b_id_farm ? read(b_id_farm).catch(() => null) : Promise.resolve(null)
      return promise
    }
  }
  const farmFields = readOnce(async (farm) => {
    const byId = new Map<string, Field>()
    for (const field of await getFields(fdm, principalId, farm)) {
      if (!byId.has(field.b_id)) byId.set(field.b_id, field)
    }
    return byId
  })
  const farmCultivations = readOnce((farm) =>
    getCultivationsForFarm(fdm, principalId, farm, cultivationTimeframe),
  )
  const farmSoilData = readOnce((farm) => getCurrentSoilDataForFarm(fdm, principalId, farm))
  const farmHarvests = readOnce((farm) =>
    getHarvestsForFarm(fdm, principalId, farm, cultivationTimeframe),
  )
  const isFarmField = async (b_id: string) => (await farmFields())?.has(b_id) ?? false

  return {
    /** The field, as `getField` returns it. */
    async getField(b_id: string): Promise<Field> {
      return (await farmFields())?.get(b_id) ?? getField(fdm, principalId, b_id)
    },
    /** The cultivations of the field in the timeframe, as `getCultivations` returns them. */
    async getCultivations(b_id: string) {
      const byField = (await isFarmField(b_id)) ? await farmCultivations() : null
      return byField
        ? (byField.get(b_id) ?? [])
        : getCultivations(fdm, principalId, b_id, cultivationTimeframe)
    },
    /** The current soil data of the field, as `getCurrentSoilData` returns it. */
    async getCurrentSoilData(b_id: string) {
      const byField = (await isFarmField(b_id)) ? await farmSoilData() : null
      return byField ? (byField.get(b_id) ?? []) : getCurrentSoilData(fdm, principalId, b_id)
    },
    /** The harvests of a cultivation of the field in the timeframe, as `getHarvests` returns them. */
    async getHarvests(b_id: string, b_lu: string) {
      const byCultivation = (await isFarmField(b_id)) ? await farmHarvests() : null
      return byCultivation
        ? (byCultivation.get(b_lu) ?? [])
        : getHarvests(fdm, principalId, b_lu, cultivationTimeframe)
    },
  }
}

/**
 * Narrows a calendar year to a year with legal application norms.
 *
 * @param calendar - The calendar year, for example `"2027"`.
 * @returns The calendar as a norms year.
 * @throws When there are no norms for that year, instead of silently using another year.
 */
function toNormsYear(calendar: string): NormsYear {
  if (!isNormsYear(calendar)) {
    throw new Error(`Legal application norms are not available for calendar year ${calendar}`)
  }
  return calendar
}

/** The norm input of a field, or the error that prevented collecting it. */
type NormInputResult = { input: object } | { error: unknown }

/**
 * Collects the norm input of several fields: the fields of the farm with one farm-level read, and
 * a field that is not found there (or every field, when the farm cannot be read) on its own, as
 * before.
 *
 * @returns The input or error per field ID.
 */
async function collectNormInputs(
  fdm: FdmType,
  principalId: PrincipalId,
  b_id_farm: string | undefined,
  calendar: string,
  b_ids: readonly string[],
): Promise<Map<string, NormInputResult>> {
  const normFunctions = createFunctionsForNorms("NL", toNormsYear(calendar))
  const farmInputs: Map<string, object> | null = b_id_farm
    ? await normFunctions.collectInputForNormsForFarm(fdm, principalId, b_id_farm).catch(() => null)
    : null
  const results = new Map<string, NormInputResult>()
  await Promise.all(
    [...new Set(b_ids)].map(async (b_id) => {
      const input = farmInputs?.get(b_id)
      if (input) {
        results.set(b_id, { input })
        return
      }
      try {
        results.set(b_id, {
          input: await normFunctions.collectInputForNorms(fdm, principalId, b_id),
        })
      } catch (error) {
        results.set(b_id, { error })
      }
    }),
  )
  return results
}

/**
 * Calculates the legal norms of several fields, with one cache lookup per norm for all fields.
 *
 * @returns The norms or error per field ID.
 */
async function calculateNorms(
  fdm: FdmType,
  calendar: string,
  inputs: Map<string, NormInputResult>,
) {
  const entries = [...inputs]
  const results = await calculateNormsForFields(
    fdm,
    "NL",
    toNormsYear(calendar),
    entries.map(([, result]) => ("input" in result ? result.input : undefined)),
  )
  return new Map(
    entries.map(([b_id, input], index) => {
      if ("error" in input) return [b_id, { error: input.error }] as const
      const result = results[index]
      return [b_id, result ?? { error: new Error(`No norm input for field ${b_id}`) }] as const
    }),
  )
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

/** A fertilizer application proposed for a field. */
export interface ProposedApplication {
  p_id_catalogue: string
  /** Application amount in kg/ha. */
  p_app_amount: number
  /** Application date in YYYY-MM-DD format. */
  p_app_date: string
  p_app_method?: string
}

/** The proposed applications of one field in a simulated plan. */
export interface SimulatedFieldPlan {
  b_id: string
  applications: ProposedApplication[]
}

/** Options of {@link createFertilizerPlannerTools}. */
export interface FertilizerPlannerToolsOptions {
  /** NMI API key for the nutrient advice. */
  nmiApiKey?: string
  /**
   * Called with `null` when a `simulateFarmPlan` call starts, and with the proposed plan, one
   * entry per field, when it completes. A simulation that fails therefore leaves no plan, so an
   * earlier plan is never mistaken for the last one.
   */
  onPlanSimulated?: (fields: SimulatedFieldPlan[] | null) => void
}

/**
 * Expands the field groups of a `simulateFarmPlan` call to one entry per field.
 *
 * @throws When a field appears in more than one group.
 */
function expandFieldGroups(groups: SimulationFieldGroup[]): SimulatedFieldPlan[] {
  const fields: SimulatedFieldPlan[] = []
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const group of groups) {
    for (const b_id of group.b_ids) {
      if (seen.has(b_id)) duplicates.add(b_id)
      seen.add(b_id)
      fields.push({ b_id, applications: group.applications })
    }
  }
  if (duplicates.size > 0) {
    throw new Error(
      `Fields [${[...duplicates].join(", ")}] appear in more than one fieldGroup. Put each field in exactly one group.`,
    )
  }
  return fields
}

/** The total of a balance term that is either a number or an object with a `total`. */
function totalOf(value: unknown): number | undefined {
  if (typeof value === "number") return value
  return (value as { total?: number } | undefined)?.total
}

/** Picks one number per norm (manure, nitrogen, phosphate and, when present, renure). */
function pickNormNumbers<T>(
  values: Record<string, T | undefined> | undefined,
  pick: (value: T) => number | undefined,
) {
  const result: Record<string, number | undefined> = {}
  for (const key of ["manure", "nitrogen", "phosphate", "renure"]) {
    const value = values?.[key]
    if (value !== undefined) result[key] = pick(value)
  }
  return result
}

/** Leaves out the values that are `null` or `undefined`. */
function withoutNullValues(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value != null))
}

/** Leaves out the values that carry no information for the agent: `null`, `undefined`, 0 and empty lists. */
function withoutEmptyValues(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([, value]) => value != null && value !== 0 && !(Array.isArray(value) && value.length === 0),
    ),
  )
}

/**
 * The nutrient advice of a field as the agent sees it: the yearly requirements above 0 and, for
 * grassland with harvested or planned cuts of known yield, the advice of those cuts. The per-cut
 * advice depends on the cut weight (`yieldclass`), so it is only given where the yield of the
 * cut tells which weight applies; otherwise the agent plans against the yearly advice, as for
 * every other crop.
 *
 * @param advice The nutrient advice of the field.
 * @param cutsForYield The advice of the cuts with a known yield (see `selectCutAdviceForYield`).
 */
function compactAdvice(
  advice: unknown,
  cutsForYield: ReturnType<typeof selectCutAdviceForYield> = [],
): unknown {
  if (!advice || typeof advice !== "object") return advice
  const { cuts: _cuts, ...yearly } = advice as Record<string, unknown>
  const compact = withoutEmptyValues(yearly)
  if (cutsForYield.length > 0) {
    compact.cuts = cutsForYield.map(({ date, ...cut }) => ({
      ...cut,
      date: date.toISOString().split("T")[0],
    }))
  }
  return compact
}

/**
 * The advice of the harvested or planned cuts of a grassland field whose yield is known.
 * Returns no cuts when the harvests can't be read.
 */
async function getCutAdviceForYield(
  reader: ReturnType<typeof createFieldReader>,
  b_id: string,
  b_lu: string,
  cuts: NutrientAdviceCut[],
) {
  try {
    const harvests = await reader.getHarvests(b_id, b_lu)
    return selectCutAdviceForYield(
      cuts,
      harvests
        .filter((harvest) => harvest.b_lu_harvest_date)
        .map((harvest) => ({
          date: new Date(harvest.b_lu_harvest_date as unknown as string),
          dmYield: harvest.harvestable?.harvestable_analyses?.[0]?.b_lu_yield ?? null,
        })),
    )
  } catch {
    return []
  }
}

/** "1 perceel" or "n percelen". */
function fieldCount(count: number): string {
  return count === 1 ? "1 perceel" : `${count} percelen`
}

/**
 * Compacts a field result of `simulateFarmPlan` for the agent: norms and fillings as numbers,
 * only the totals of the nitrogen balance, doses above 0 and no empty fields. The nutrient advice
 * is left out, because the agent already has it from `getFarmNutrientAdvice` and the shortfall
 * check runs in code.
 */
function toAgentFieldResult(result: SimulationFieldResult): SimulationFieldResult {
  const metrics = result.fieldMetrics
  if (!metrics) return result
  const { advice: _advice, normsFilling, norms, nBalance, proposedDose, ...rest } = metrics
  return {
    ...result,
    fieldMetrics: withoutNullValues({
      ...rest,
      proposedDose: proposedDose ? withoutEmptyValues(proposedDose) : null,
      normsFilling: pickNormNumbers<{ normFilling: number }>(normsFilling, (f) => f.normFilling),
      norms: pickNormNumbers<{ normValue: number }>(norms, (n) => n.normValue),
      nBalance: nBalance
        ? {
            balance: nBalance.balance,
            target: nBalance.target,
            emission: {
              ammonia: totalOf(nBalance.emission?.ammonia),
              nitrate: totalOf(nBalance.emission?.nitrate),
            },
          }
        : null,
    }),
  }
}

/**
 * Creates tools for the fertilizer application planner.
 * @param fdm The non-serializable FDM database instance.
 * @param options The NMI API key and a callback for each simulated plan.
 */
export function createFertilizerPlannerTools(
  fdm: FdmType,
  options: FertilizerPlannerToolsOptions = {},
): StructuredToolInterface[] {
  /**
   * Tool for fetching the list of fields for a farm.
   */
  const getFarmFieldsTool = tool(
    async (input: any, config?: RunnableConfig) => {
      const principalId = config?.configurable?.principalId as PrincipalId
      if (!principalId) {
        throw new Error("Missing principalId in agent context")
      }
      const b_id_farm = (config?.configurable?.b_id_farm as string) || input?.b_id_farm
      if (!b_id_farm) {
        throw new Error("Missing b_id_farm in agent context")
      }
      const calendar =
        (config?.configurable?.calendar as string) ||
        input?.calendar ||
        new Date().getFullYear().toString()
      const timeframe = {
        start: new Date(`${calendar}-01-01`),
        end: new Date(`${calendar}-12-31`),
      }

      // One query per data type for the whole farm
      const [fields, cultivationsByField, soilDataByField] = await Promise.all([
        getFields(fdm, principalId, b_id_farm, timeframe),
        getCultivationsForFarm(fdm, principalId, b_id_farm, timeframe),
        getCurrentSoilDataForFarm(fdm, principalId, b_id_farm, timeframe),
      ])
      const fieldDetails = fields.map((f) => {
        const cultivations = cultivationsByField.get(f.b_id) ?? []
        const currentSoilData = soilDataByField.get(f.b_id) ?? []
        const mainLu = getMainCultivation(cultivations, calendar)

        const getSoilParam = (param: string) =>
          currentSoilData.find((d) => d.parameter === param)?.value ?? null

        return {
          b_id: f.b_id,
          b_name: f.b_name,
          b_area: f.b_area,
          b_bufferstrip: f.b_bufferstrip,
          b_lu_catalogue: mainLu?.b_lu_catalogue || null,
          b_lu_name: mainLu?.b_lu_name || null,
          b_lu_croprotation: mainLu?.b_lu_croprotation || null,
          b_lu_start: mainLu?.b_lu_start
            ? new Date(mainLu.b_lu_start).toISOString().split("T")[0]
            : null,
          b_soiltype_agr: getSoilParam("b_soiltype_agr"),
          a_clay_mi: getSoilParam("a_clay_mi"),
          a_sand_mi: getSoilParam("a_sand_mi"),
          a_silt_mi: getSoilParam("a_silt_mi"),
          b_gwl_class: getSoilParam("b_gwl_class"),
          a_som_loi: getSoilParam("a_som_loi"),
        }
      })
      // Must return an object (not array) — Gemini rejects array as top-level function_response.
      return { fields: fieldDetails }
    },
    {
      name: "getFarmFields",
      description:
        "Haal de lijst op van alle percelen die bij het bedrijf horen voor het huidige jaar, inclusief de hoofdteeltgegevens en belangrijkste bodemeigenschappen (landbouwgrondsoort, textuur, grondwaterklasse, organische stof).",
      schema: z.object({
        b_id_farm: z.string().optional().describe("Het ID van het bedrijf (b_id_farm)"),
        calendar: z.string().optional().describe('Het kalenderjaar (bijv. "2025")'),
      }),
    },
  )

  /**
   * Tool for fetching nutrient advice (N, P, K and others).
   */
  const getFarmNutrientAdviceTool = tool(
    async (input: any, config?: RunnableConfig) => {
      const principalId = config?.configurable?.principalId as PrincipalId | undefined
      if (!principalId) {
        throw new Error("Missing principalId in agent context")
      }
      const calendar =
        (config?.configurable?.calendar as string) || new Date().getFullYear().toString()
      const timeframe = {
        start: new Date(`${calendar}-01-01`),
        end: new Date(`${calendar}-12-31`),
      }

      // The NMI API key comes from the tool options — never from the LLM.
      const nmiApiKey = options.nmiApiKey
      if (!nmiApiKey) {
        throw new Error("Missing NMI API key in the tool options")
      }
      const args = input as AdviceArgs
      const reader = createFieldReader(
        fdm,
        principalId,
        config?.configurable?.b_id_farm as string | undefined,
        timeframe,
      )

      type AdviceInput = NutrientAdviceInput
      type AdviceResult = {
        b_id: string
        advice: unknown
        skipped?: string
        error?: string
      }
      type AdviceRequest = { b_id: string; b_lu: string; input: AdviceInput }
      const prepared = await Promise.all(
        args.b_ids.map(async (b_id): Promise<AdviceResult | AdviceRequest> => {
          try {
            const field = await reader.getField(b_id)
            const cultivations = await reader.getCultivations(b_id)
            const mainLu = getMainCultivation(cultivations, calendar)
            const currentSoilData = await reader.getCurrentSoilData(b_id)

            if (!mainLu) {
              return { b_id, advice: null }
            }

            if (!isValidDutchCropCatalogue(mainLu.b_lu_catalogue)) {
              return {
                b_id,
                advice: null,
                skipped: `Invalid crop catalogue for NMI nutrient advice: ${mainLu.b_lu_catalogue}`,
              }
            }

            // Skip NMI for fields with no known agricultural crop type.
            // This covers unknown BRP codes (null croprotation) and
            // nature/landscape fields which the NMI API does not support.
            if (!mainLu.b_lu_croprotation || mainLu.b_lu_croprotation === "nature") {
              return {
                b_id,
                advice: null,
                skipped: `Crop type not suitable for NMI nutrient advice: ${mainLu.b_lu_croprotation ?? "unknown"}`,
              }
            }

            return {
              b_id,
              b_lu: mainLu.b_lu,
              input: {
                b_lu_catalogue: mainLu.b_lu_catalogue,
                b_centroid: field.b_centroid ?? [0, 0],
                currentSoilData: currentSoilData,
                nmiApiKey,
                b_bufferstrip: field.b_bufferstrip,
              },
            }
          } catch (e) {
            return { b_id, advice: null, error: errorMessage(e) }
          }
        }),
      )

      // Look up the advice of all fields in the cache at once
      const requests = prepared.filter((entry): entry is AdviceRequest => "input" in entry)
      const advices = await Promise.allSettled(
        getNutrientAdvice.many(
          fdm,
          requests.map(({ input }) => input),
          { concurrency: NUTRIENT_ADVICE_CONCURRENCY },
        ),
      )
      const adviceByRequest = new Map(requests.map((request, i) => [request, advices[i]]))
      const results = await Promise.all(
        prepared.map(async (entry): Promise<AdviceResult> => {
          if (!("input" in entry)) return entry
          const advice = adviceByRequest.get(entry)
          if (advice?.status !== "fulfilled") {
            return { b_id: entry.b_id, advice: null, error: errorMessage(advice?.reason) }
          }
          // For grassland with harvested or planned cuts of known yield, the advice of those cuts
          const cutsForYield = advice.value.cuts?.length
            ? await getCutAdviceForYield(reader, entry.b_id, entry.b_lu, advice.value.cuts)
            : []
          return { b_id: entry.b_id, advice: compactAdvice(advice.value, cutsForYield) }
        }),
      )
      // Must return an object (not array) — Gemini rejects array as top-level function_response.
      return { advicePerField: results }
    },
    {
      name: "getFarmNutrientAdvice",
      description:
        "Haal het volledige bemestingsadvies op (N, P, K, Ca, Mg, S, micronutriënten) voor specifieke percelen op basis van bodemmonsters en teeltrotatie.",
      schema: z.object({
        b_ids: z
          .array(z.string())
          .describe("Lijst van perceel-ID's (b_id) om advies voor op te halen"),
      }),
    },
  )

  /**
   * Tool for fetching legal norms (Animal Manure N, Workable N, Phosphate).
   */
  const getFarmLegalNormsTool = tool(
    async (input: any, config?: RunnableConfig) => {
      const principalId = config?.configurable?.principalId as PrincipalId | undefined
      if (!principalId) {
        throw new Error("Missing principalId in agent context")
      }
      const calendar =
        (config?.configurable?.calendar as string) || new Date().getFullYear().toString()

      const b_id_farm = (config?.configurable?.b_id_farm as string) || input?.b_id_farm
      const b_ids: string[] = input.b_ids
      const normInputs = await collectNormInputs(fdm, principalId, b_id_farm, calendar, b_ids)
      const normsByField = await calculateNorms(fdm, calendar, normInputs)
      const results = b_ids.map((b_id) => {
        const result = normsByField.get(b_id)
        if (!result || "error" in result) {
          return { b_id, norms: null, error: errorMessage(result?.error) }
        }
        const { manure, phosphate, nitrogen } = result.values
        return {
          b_id,
          norms: {
            animalManureN: manure.normValue,
            workableN: nitrogen.normValue,
            phosphate: phosphate.normValue,
          },
        }
      })
      // Must return an object (not array) — Gemini rejects array as top-level function_response.
      return { normsPerField: results }
    },
    {
      name: "getFarmLegalNorms",
      description:
        "Haal de drie wettelijke grenzen op (dierlijke mest stikstof, werkzame stikstof totaal en fosfaat) voor percelen.",
      schema: z.object({
        b_id_farm: z.string().describe("Het ID van het bedrijf (b_id_farm)"),
        b_ids: z.array(z.string()).describe("Lijst van perceel-ID's (b_id) om te controleren"),
      }),
    },
  )

  /**
   * Tool for searching fertilizers in the farm inventory.
   */
  const searchFertilizersTool = tool(
    async (input: any, config?: RunnableConfig) => {
      const args = (input || {}) as SearchArgs
      const principalId = config?.configurable?.principalId as PrincipalId
      const b_id_farm = (config?.configurable?.b_id_farm as string) || args.b_id_farm

      if (!fdm || !principalId || !b_id_farm) {
        return { fertilizers: [] }
      }

      const farmFertilizers = await getFertilizers(fdm, principalId, b_id_farm)
      let results = [...farmFertilizers]

      // Restrict to the user-selected fertilizers if provided (non-empty list only).
      const allowedIds = config?.configurable?.allowedFertilizerCatalogueIds as string[] | undefined
      if (allowedIds && allowedIds.length > 0) {
        results = results.filter((f) => allowedIds.includes(f.p_id_catalogue))
      }

      // Exclude Renure products (RVO mestcodes 130-134) when the user has explicitly opted out
      // of using them for this plan. Only meaningful from calendar year 2026 onwards — before
      // then, these codes are legally just regular animal manure with no separate Renure
      // classification, so the toggle must never filter them out for earlier years. The strategy
      // comes from the run context's `strategies`, as the Gerrit callers pass it.
      const strategies = config?.configurable?.strategies as { includeRenure?: boolean } | undefined
      const includeRenure = strategies?.includeRenure
      const calendarForRenure =
        (config?.configurable?.calendar as string) || new Date().getFullYear().toString()
      if (includeRenure === false && Number.parseInt(calendarForRenure, 10) >= 2026) {
        results = results.filter((f) => !isRenureRvoCode(f.p_type_rvo))
      }

      if (args.p_type) {
        results = results.filter((f) => f.p_type === args.p_type)
      }

      if (args.query) {
        const q = args.query.toLowerCase()
        results = results.filter(
          (f) =>
            f.p_name_nl?.toLowerCase().includes(q) || f.p_id_catalogue?.toLowerCase().includes(q),
        )
      }

      // Must return an object (not array) — Gemini rejects array as top-level function_response.
      // Values that are null, 0 or empty are left out to keep the result small.
      return {
        fertilizers: results.slice(0, 50).map((f) =>
          withoutEmptyValues({
            p_id_catalogue: f.p_id_catalogue,
            p_name_nl: f.p_name_nl,
            p_type: f.p_type,
            p_type_rvo: f.p_type_rvo,
            p_app_method_options: f.p_app_method_options || [],
            p_n_rt: f.p_n_rt,
            p_n_wc: f.p_n_wc,
            p_p_rt: f.p_p_rt,
            p_k_rt: f.p_k_rt,
            p_mg_rt: f.p_mg_rt,
            p_ca_rt: f.p_ca_rt,
            p_s_rt: f.p_s_rt,
            p_cu_rt: f.p_cu_rt,
            p_zn_rt: f.p_zn_rt,
            p_b_rt: f.p_b_rt,
            p_om: f.p_om,
            p_eom: f.p_eom,
            p_ef_nh3: f.p_ef_nh3,
            p_source: f.p_source,
            p_app_amount_unit: f.p_app_amount_unit,
            p_density: f.p_density,
          }),
        ),
      }
    },
    {
      name: "searchFertilizers",
      description:
        "Zoek naar meststofproducten beschikbaar in de bedrijfsvoorraad (inclusief eigen producten) op naam of type.",
      schema: z.object({
        b_id_farm: z
          .string()
          .optional()
          .describe("Het ID van het bedrijf (b_id_farm) om de voorraad voor te doorzoeken"),
        query: z.string().optional().describe('Zoekterm (bijv. "varkensdrijfmest", "KAS")'),
        p_type: z
          .enum(["manure", "mineral", "compost"])
          .optional()
          .describe("Filter op meststoftype"),
      }),
    },
  )

  /**
   * Tool for simulating farm plans and checking compliance across all 3 norms and organic matter balance.
   */
  const simulateFarmPlanTool = tool(
    async (input: any, config?: RunnableConfig) => {
      // Discard the previous plan: only a completed simulation sets a new one
      options.onPlanSimulated?.(null)
      const args = input as SimulationArgs
      const principalId = config?.configurable?.principalId as PrincipalId
      const b_id_farm = (config?.configurable?.b_id_farm as string) || args.b_id_farm
      const calendar =
        (config?.configurable?.calendar as string) || new Date().getFullYear().toString()
      const nmiApiKey = options.nmiApiKey

      if (!fdm || !principalId || !b_id_farm) {
        throw new Error("Database connection or Farm ID missing")
      }

      const proposedFields = expandFieldGroups(args.fieldGroups ?? [])

      const timeframe = {
        start: new Date(`${calendar}-01-01`),
        end: new Date(`${calendar}-12-31`),
      }

      const [omInput, nInput, fertilizers] = await Promise.all([
        collectInputForOrganicMatterBalance(fdm, principalId, b_id_farm, timeframe),
        collectInputForNitrogenBalance(fdm, principalId, b_id_farm, timeframe),
        getFertilizers(fdm, principalId, b_id_farm),
      ])

      const fillFuncs = createUncachedFunctionsForFertilizerApplicationFilling(
        "NL",
        toNormsYear(calendar),
      )
      const reader = createFieldReader(fdm, principalId, b_id_farm, timeframe)
      const errorResult = (b_id: string, e: unknown): SimulationFieldResult => ({
        b_id,
        b_area: null,
        error: errorMessage(e),
        isValid: false,
        fieldMetrics: null,
      })

      // The crop of each proposed field, from its main cultivation, so the agent doesn't have to
      // send it along. A field whose cultivations can't be read is checked further below.
      const fields: SimulationField[] = await Promise.all(
        proposedFields.map(async (field) => {
          const mainLu = await reader
            .getCultivations(field.b_id)
            .then((cultivations) => getMainCultivation(cultivations, calendar))
            .catch(() => undefined)
          return {
            ...field,
            b_lu_catalogue: mainLu?.b_lu_catalogue ?? "",
            b_lu_name: mainLu?.b_lu_name ?? "",
            b_lu_croprotation: mainLu?.b_lu_croprotation ?? null,
          }
        }),
      )

      // 1. Check each proposed field and build its proposed applications
      const checked: ({ result: SimulationFieldResult } | CheckedField)[] = await Promise.all(
        fields.map(async (fieldData) => {
          try {
            const fieldInfo = await reader.getField(fieldData.b_id)

            if (fieldInfo.b_id_farm !== b_id_farm) {
              return {
                result: {
                  b_id: fieldData.b_id,
                  b_area: null,
                  error: `Field ${fieldData.b_id} does not belong to farm ${b_id_farm}.`,
                  isValid: false,
                  isForeignField: true,
                  fieldMetrics: null,
                },
              }
            }

            if (fieldInfo.b_bufferstrip && fieldData.applications.length > 0) {
              return {
                result: {
                  b_id: fieldData.b_id,
                  b_area: fieldInfo.b_area,
                  error: "Field is a buffer strip and cannot receive fertilizer applications.",
                  isValid: false,
                  isBufferStripViolation: true,
                  fieldMetrics: null,
                },
              }
            }

            // Build properly typed FertilizerApplication objects from proposed
            // applications. Synthetic p_app_id values are used because these
            // applications are not yet persisted in the database.
            const proposedApps = fieldData.applications.map((app, idx) => {
              const fertilizer = fertilizers.find(
                (f: Fertilizer) => f.p_id_catalogue === app.p_id_catalogue,
              )
              if (!fertilizer) {
                throw new Error(`Fertilizer ${app.p_id_catalogue} not found in farm inventory.`)
              }
              const allowedMethods = fertilizer.p_app_method_options ?? []
              if (!app.p_app_method && allowedMethods.length > 0) {
                throw new Error(
                  `Application method is required for ${fertilizer.p_name_nl ?? app.p_id_catalogue}. Allowed methods: ${allowedMethods.join(", ")}.`,
                )
              }
              if (
                app.p_app_method &&
                allowedMethods.length > 0 &&
                !allowedMethods.includes(app.p_app_method as any)
              ) {
                throw new Error(
                  `Invalid application method for ${fertilizer.p_name_nl ?? app.p_id_catalogue}. Allowed methods: ${allowedMethods.join(", ")}.`,
                )
              }
              return {
                p_app_id: `synth-${fieldData.b_id}-${idx}`,
                p_id: fertilizer.p_id,
                p_id_catalogue: app.p_id_catalogue,
                p_app_amount: app.p_app_amount,
                p_app_date: new Date(app.p_app_date),
                p_app_method: app.p_app_method,
              } as unknown as FertilizerApplication
            })

            return { fieldData, fieldInfo, proposedApps }
          } catch (e) {
            return { result: errorResult(fieldData.b_id, e) }
          }
        }),
      )

      // 2. Legal norms of the proposed fields and of all fields of the farm, with one cache
      // lookup per norm (phosphate.normValue is required as input to the filling functions).
      const pending = checked.filter((entry): entry is CheckedField => !("result" in entry))
      const allFarmFields = await getFields(fdm, principalId, b_id_farm, timeframe)
      const farmNormFields = allFarmFields.filter((f) => !f.b_bufferstrip && f.b_area)
      const normInputs = await collectNormInputs(fdm, principalId, b_id_farm, calendar, [
        ...pending.map(({ fieldData }) => fieldData.b_id),
        ...farmNormFields.map((f) => f.b_id),
      ])
      const normsByField = await calculateNorms(fdm, calendar, normInputs)

      // 3. The filling input of the proposed fields, read for the whole farm at once; a field
      // that is not found there is read on its own.
      const phosphateNormByField = new Map<string, number>()
      for (const { fieldData } of pending) {
        const norms = normsByField.get(fieldData.b_id)
        if (norms && "values" in norms) {
          phosphateNormByField.set(fieldData.b_id, norms.values.phosphate.normValue)
        }
      }
      type FillingInput = Awaited<
        ReturnType<typeof fillFuncs.collectInputForFertilizerApplicationFilling>
      >
      const farmFillingInputs =
        phosphateNormByField.size > 0
          ? ((await createFunctionsForFertilizerApplicationFilling("NL", toNormsYear(calendar))
              .collectInputForFertilizerApplicationFillingForFarm(
                fdm,
                principalId,
                b_id_farm,
                phosphateNormByField,
              )
              .catch(() => null)) as Map<string, FillingInput> | null)
          : null

      // 4. Fillings, balances and dose of each proposed field
      const evaluated: EvaluatedField[] = await Promise.all(
        pending.map(async ({ fieldData, fieldInfo, proposedApps }) => {
          try {
            const norms = normsByField.get(fieldData.b_id)
            if (!norms || "error" in norms) {
              throw norms?.error ?? new Error(`No norms for field ${fieldData.b_id}`)
            }
            const { manure, phosphate, nitrogen, renure } = norms.values

            // Calculate norm fillings using the proper Dutch regulatory logic
            // from fdm-calculator (Table 9 werkingscoëfficiënten, Table 11
            // mestcodes, organic-rich fertilizer discount regulation).
            const collectedFillingInput =
              farmFillingInputs?.get(fieldData.b_id) ??
              (await fillFuncs.collectInputForFertilizerApplicationFilling(
                fdm,
                principalId,
                fieldData.b_id,
                phosphate.normValue,
              ))
            const fillingInput = {
              ...collectedFillingInput,
              applications: proposedApps,
            }
            const [manureFilling, nitrogenFilling, phosphateFilling, renureFilling] =
              await Promise.all([
                Promise.resolve(
                  fillFuncs.calculateFertilizerApplicationFillingForManure(fillingInput),
                ),
                fillFuncs.calculateFertilizerApplicationFillingForNitrogen(fillingInput),
                Promise.resolve(
                  fillFuncs.calculateFertilizerApplicationFillingForPhosphate(fillingInput),
                ),
                Number.parseInt(calendar, 10) >= 2026 &&
                (fillFuncs as any).calculateFertilizerApplicationFillingForRenure
                  ? (fillFuncs as any).calculateFertilizerApplicationFillingForRenure(fillingInput)
                  : Promise.resolve(undefined),
              ])

            // Calculate organic matter balance using proposed applications.
            const fieldOmInput = omInput.fields.find((f: any) => f.field.b_id === fieldData.b_id)
            let omBalance = null
            let omBalanceError: string | null = null
            if (fieldOmInput) {
              try {
                omBalance = calculateOrganicMatterBalanceField({
                  fieldInput: {
                    ...fieldOmInput,
                    fertilizerApplications: proposedApps,
                  },
                  fertilizerDetails: omInput.fertilizerDetails,
                  cultivationDetails: omInput.cultivationDetails,
                  timeFrame: timeframe,
                })
              } catch (e) {
                omBalanceError = e instanceof Error ? e.message : String(e)
              }
            }

            // Calculate nitrogen balance using proposed applications.
            const fieldNInput = nInput.fields.find((f: any) => f.field.b_id === fieldData.b_id)
            let nBalance = null
            let nBalanceError: string | null = null
            if (fieldNInput) {
              try {
                nBalance = calculateNitrogenBalanceField({
                  fieldInput: {
                    ...fieldNInput,
                    fertilizerApplications: proposedApps,
                  },
                  fertilizerDetails: nInput.fertilizerDetails,
                  cultivationDetails: nInput.cultivationDetails,
                  timeFrame: timeframe,
                })
              } catch (e) {
                nBalanceError = e instanceof Error ? e.message : String(e)
              }
            }

            // Calculate nutrient doses from the proposed plan so the agent
            // can compare what the plan provides against the nutrient advice.
            const rawDose = calculateDose({
              applications: proposedApps,
              fertilizers,
            }).dose

            // Prepare the nutrient advice so the agent can compare dose vs advice
            // inside a single simulation step without a separate tool call. The
            // advice of all fields is looked up together below.
            let adviceInput: NutrientAdviceInput | undefined
            let adviceSkipped: string | null = null
            if (nmiApiKey && isValidDutchCropCatalogue(fieldData.b_lu_catalogue)) {
              // Guard against unknown/non-agricultural BRP codes that NMI doesn't support.
              const croprotation = fieldData.b_lu_croprotation

              if (!croprotation || croprotation === "nature") {
                adviceSkipped = `Crop type not suitable for NMI nutrient advice: ${croprotation ?? "unknown"}`
              } else {
                try {
                  const currentSoilData = await reader.getCurrentSoilData(fieldData.b_id)
                  adviceInput = {
                    b_lu_catalogue: fieldData.b_lu_catalogue,
                    b_centroid: fieldInfo.b_centroid ?? [0, 0],
                    currentSoilData,
                    nmiApiKey,
                    b_bufferstrip: fieldInfo.b_bufferstrip,
                  }
                } catch {
                  // advice remains null if the fetch fails; not an error
                  adviceSkipped = `Could not fetch NMI nutrient advice for field ${fieldData.b_id}`
                }
              }
            } else if (nmiApiKey && !isValidDutchCropCatalogue(fieldData.b_lu_catalogue)) {
              adviceSkipped = `Invalid crop catalogue for NMI nutrient advice: ${fieldData.b_lu_catalogue}`
            }

            const result: SimulationFieldResult = {
              b_id: fieldData.b_id,
              b_area: fieldInfo.b_area,
              isValid: true,
              fieldMetrics: {
                // Structured for aggregateNormFillingsToFarmLevel
                normsFilling: {
                  manure: manureFilling,
                  nitrogen: nitrogenFilling,
                  phosphate: phosphateFilling,
                  renure: renureFilling,
                },
                // Structured for aggregateNormsToFarmLevel
                norms: {
                  manure,
                  nitrogen,
                  phosphate,
                  renure,
                },
                // Proposed nutrient dose (kg/ha) for comparison with
                // nutrient advice. p_dose_nw (workable N) is the correct
                // field to compare against advice.d_n_req — d_n_req
                // expresses the agronomic N requirement in werkzame N.
                // p_dose_n (total N) is included for reference only.
                // p_dose_eoc is omitted as it is not a plant nutrient.
                proposedDose: {
                  p_dose_n: rawDose.p_dose_n,
                  p_dose_nw: rawDose.p_dose_nw,
                  p_dose_p: rawDose.p_dose_p,
                  p_dose_k: rawDose.p_dose_k,
                  p_dose_s: rawDose.p_dose_s,
                  p_dose_mg: rawDose.p_dose_mg,
                  p_dose_ca: rawDose.p_dose_ca,
                  p_dose_na: rawDose.p_dose_na,
                  p_dose_cu: rawDose.p_dose_cu,
                  p_dose_zn: rawDose.p_dose_zn,
                  p_dose_b: rawDose.p_dose_b,
                  p_dose_mn: rawDose.p_dose_mn,
                  p_dose_mo: rawDose.p_dose_mo,
                  p_dose_co: rawDose.p_dose_co,
                },
                omBalance: omBalance?.balance ?? null,
                omBalanceError,
                eomSupplyPerHa: omBalance?.supply?.fertilizers?.total ?? null,
                nBalance: nBalance || null,
                nBalanceError,
                advice: null,
                adviceSkipped,
              },
            }
            return { result, adviceInput }
          } catch (e) {
            return { result: errorResult(fieldData.b_id, e) }
          }
        }),
      )

      // 5. Nutrient advice of the proposed fields, looked up in the cache at once
      const adviceFields = evaluated.filter(
        (entry): entry is Required<EvaluatedField> => entry.adviceInput !== undefined,
      )
      const advices = await Promise.allSettled(
        getNutrientAdvice.many(
          fdm,
          adviceFields.map(({ adviceInput }) => adviceInput),
          { concurrency: NUTRIENT_ADVICE_CONCURRENCY },
        ),
      )
      for (const [i, { result }] of adviceFields.entries()) {
        const advice = advices[i]
        if (advice.status === "fulfilled") {
          result.fieldMetrics.advice = advice.value
        } else {
          // advice remains null if the fetch fails; not an error
          result.fieldMetrics.adviceSkipped = `Could not fetch NMI nutrient advice for field ${result.b_id}`
        }
      }

      const evaluatedResults = evaluated.map(({ result }) => result)
      const fieldResults = checked.map((entry) =>
        "result" in entry ? entry.result : (evaluatedResults.shift() as SimulationFieldResult),
      )
      const validFieldResults = fieldResults.filter((r: any) => r.isValid && r.b_area)

      // Norms for ALL farm fields, from the norms calculated above.
      const failedNormFields: string[] = []
      const allFarmFieldNorms = farmNormFields.map((f) => {
        const norms = normsByField.get(f.b_id)
        if (!norms || "error" in norms) {
          failedNormFields.push(f.b_id)
          return null
        }
        return { b_id: f.b_id, b_area: f.b_area as number, norms: norms.values }
      })

      // Aggregate to farm level using fdm-calculator functions.
      // Norms cover ALL farm fields; fillings cover only the simulated fields.
      const farmNormsKg = aggregateNormsToFarmLevel(
        allFarmFieldNorms
          .filter((r): r is NonNullable<typeof r> => r != null)
          .map((r) => ({
            b_id: r.b_id,
            b_area: r.b_area,
            norms: r.norms,
          })),
      )

      const farmFillingsKg = aggregateNormFillingsToFarmLevel(
        validFieldResults.map((r: any) => ({
          b_id: r.b_id,
          b_area: r.b_area,
          normsFilling: r.fieldMetrics.normsFilling,
        })),
      )

      const farmNBalance = calculateNitrogenBalancesFieldToFarm(
        validFieldResults.map((r: any) => ({
          b_id: r.b_id,
          b_area: r.b_area,
          b_bufferstrip: false,
          balance: r.fieldMetrics.nBalance || undefined,
        })),
        false,
        [],
      )

      const hasBufferStripViolations = fieldResults.some(
        (r: any) => r.isBufferStripViolation === true,
      )

      const complianceIssues: string[] = []
      const agronomicWarnings: string[] = []

      if (failedNormFields.length > 0) {
        agronomicWarnings.push(
          `Normberekening mislukt voor ${failedNormFields.length} perceel(en): [${failedNormFields.join(", ")}]. Normen op bedrijfsniveau kunnen iets te laag zijn weergegeven.`,
        )
      }

      if (hasBufferStripViolations) {
        const bufferFields = fieldResults
          .filter((r: any) => r.isBufferStripViolation === true)
          .map((r: any) => r.b_id)
        complianceIssues.push(
          `Bufferstrook-overtreding: Percelen [${bufferFields.join(", ")}] zijn bufferstroken en mogen geen meststoffen ontvangen.`,
        )
      }

      const foreignFields = fieldResults
        .filter((r: any) => r.isForeignField === true)
        .map((r: any) => r.b_id)
      if (foreignFields.length > 0) {
        complianceIssues.push(
          `Percelen [${foreignFields.join(", ")}] horen niet bij bedrijf ${b_id_farm}.`,
        )
      }

      if (farmFillingsKg.manure > farmNormsKg.manure) {
        const excess = Math.round(farmFillingsKg.manure - farmNormsKg.manure)
        complianceIssues.push(
          `Wettelijke normoverschrijding (Mest-N): Bedrijf overschrijdt de grens met ${excess} kg N. Totaal toegediend: ${farmFillingsKg.manure} kg, Grens: ${farmNormsKg.manure} kg.`,
        )
      }

      if (farmFillingsKg.nitrogen > farmNormsKg.nitrogen) {
        const excess = Math.round(farmFillingsKg.nitrogen - farmNormsKg.nitrogen)
        complianceIssues.push(
          `Wettelijke normoverschrijding (Werkzame N): Bedrijf overschrijdt de grens met ${excess} kg N. Totaal toegediend: ${farmFillingsKg.nitrogen} kg, Grens: ${farmNormsKg.nitrogen} kg.`,
        )
      }

      if (farmFillingsKg.phosphate > farmNormsKg.phosphate) {
        const excess = Math.round(farmFillingsKg.phosphate - farmNormsKg.phosphate)
        complianceIssues.push(
          `Wettelijke normoverschrijding (Fosfaat): Bedrijf overschrijdt de grens met ${excess} kg P2O5. Totaal toegediend: ${farmFillingsKg.phosphate} kg, Grens: ${farmNormsKg.phosphate} kg.`,
        )
      }

      if (
        Number.parseInt(calendar, 10) >= 2026 &&
        farmNormsKg.renure !== undefined &&
        farmFillingsKg.renure > farmNormsKg.renure
      ) {
        const excess = Math.round(farmFillingsKg.renure - farmNormsKg.renure)
        complianceIssues.push(
          `Wettelijke normoverschrijding (Renure stikstof): Bedrijf overschrijdt de grens met ${excess} kg N. Totaal toegediend: ${farmFillingsKg.renure} kg, Grens: ${farmNormsKg.renure} kg.`,
        )
      }

      if (args.strategies?.isOrganic) {
        for (const field of fields) {
          for (const app of field.applications) {
            const fert = fertilizers.find(
              (f: Fertilizer) => f.p_id_catalogue === app.p_id_catalogue,
            )
            if (fert?.p_type === "mineral") {
              complianceIssues.push(
                `Strategie-overtreding (Biologische teelt): Plan bevat een minerale meststof (${fert.p_id_catalogue} op perceel ${field.b_id}), wat niet is toegestaan.`,
              )
            }
          }
        }
      }

      if (args.strategies?.isDerogation) {
        for (const field of fields) {
          for (const app of field.applications) {
            const fert = fertilizers.find(
              (f: Fertilizer) => f.p_id_catalogue === app.p_id_catalogue,
            )
            if (fert?.p_type === "mineral" && fert.p_p_rt != null && fert.p_p_rt > 0) {
              complianceIssues.push(
                `Strategie-overtreding (Derogatie): Plan bevat een minerale meststof met fosfaat (${fert.p_id_catalogue} op perceel ${field.b_id}), wat onder derogatieregels niet is toegestaan.`,
              )
            }
          }
        }
      }

      if (args.strategies?.includeRenure === false && Number.parseInt(calendar, 10) >= 2026) {
        for (const field of fields) {
          for (const app of field.applications) {
            const fert = fertilizers.find(
              (f: Fertilizer) => f.p_id_catalogue === app.p_id_catalogue,
            )
            if (isRenureRvoCode(fert?.p_type_rvo)) {
              complianceIssues.push(
                `Strategie-overtreding (Renure): Plan bevat een Renure-product (${fert?.p_id_catalogue} op perceel ${field.b_id}, RVO mestcode ${fert?.p_type_rvo}), terwijl de strategie "Renure-producten overwegen" op NEE staat.`,
              )
            }
          }
        }
      }

      if (args.strategies?.keepNitrogenBalanceBelowTarget) {
        if (
          farmNBalance.balance &&
          farmNBalance.target &&
          farmNBalance.balance > farmNBalance.target
        ) {
          const excess = Math.round(farmNBalance.balance - farmNBalance.target)
          agronomicWarnings.push(
            `Strategiewaarschuwing (Stikstofdoel): De stikstofbalans op bedrijfsniveau (${Math.round(farmNBalance.balance)} kg N/ha) overschrijdt het doel (${Math.round(farmNBalance.target)} kg N/ha) met ${excess} kg N/ha.`,
          )
        }
      }

      if (args.strategies?.workOnRotationLevel) {
        const groupedByCrop: Record<string, SimulationField[]> = {}
        for (const field of fields) {
          let cropGroup = field.b_lu_catalogue
          // A field without a known main cultivation belongs to no group
          if (!cropGroup) continue
          // Normalize grassland codes
          if (["nl_265", "nl_266", "nl_331"].includes(cropGroup)) {
            cropGroup = "grassland"
          }
          if (!groupedByCrop[cropGroup]) {
            groupedByCrop[cropGroup] = []
          }
          groupedByCrop[cropGroup].push(field)
        }

        for (const fields of Object.values(groupedByCrop)) {
          if (fields.length <= 1) continue

          const referenceField = fields[0]
          const referenceApps = [...referenceField.applications].sort((a, b) => {
            return (
              a.p_id_catalogue.localeCompare(b.p_id_catalogue) ||
              a.p_app_amount - b.p_app_amount ||
              a.p_app_date.localeCompare(b.p_app_date)
            )
          })

          for (let i = 1; i < fields.length; i++) {
            const currentField = fields[i]
            const currentApps = [...currentField.applications].sort((a, b) => {
              return (
                a.p_id_catalogue.localeCompare(b.p_id_catalogue) ||
                a.p_app_amount - b.p_app_amount ||
                a.p_app_date.localeCompare(b.p_app_date)
              )
            })

            let mismatch = false
            if (currentApps.length !== referenceApps.length) {
              mismatch = true
            } else {
              for (let j = 0; j < referenceApps.length; j++) {
                const ref = referenceApps[j]
                const cur = currentApps[j]
                if (
                  ref.p_id_catalogue !== cur.p_id_catalogue ||
                  ref.p_app_amount !== cur.p_app_amount ||
                  ref.p_app_date !== cur.p_app_date ||
                  ref.p_app_method !== cur.p_app_method
                ) {
                  mismatch = true
                  break
                }
              }
            }

            if (mismatch) {
              agronomicWarnings.push(
                `Strategiewaarschuwing (Bouwplanniveau): Perceel ${currentField.b_id} (Gewas: ${currentField.b_lu_name}) heeft andere giften dan andere percelen in dezelfde groep. Voor de strategie "Werken op bouwplanniveau" moeten alle percelen met hetzelfde gewas identieke giften ontvangen.`,
              )
            }
          }
        }
      }

      if (args.strategies?.reduceAmmoniaEmissions) {
        // NH3 emission factor threshold: 0.30 (30 %) separates
        // low-emission methods (injection / incorporation ≤ 0.24) from
        // high-emission methods (broadcasting / spraying ≥ 0.68). The
        // emission value is sourced from the already-computed per-field
        // nitrogen balance (emission.ammonia.fertilizers.total), which
        // internally uses calculateNitrogenEmissionViaAmmoniaByFertilizers.
        const NH3_EMISSION_FACTOR_THRESHOLD = 0.3
        for (const result of fieldResults) {
          if (!result.fieldMetrics?.nBalance) continue
          const nh3FromFertilizers: number =
            result.fieldMetrics.nBalance.emission?.ammonia?.fertilizers?.total ?? 0
          const nFromFertilizers: number =
            result.fieldMetrics.nBalance.supply?.fertilizers?.total ?? 0
          if (nFromFertilizers > 0) {
            // Emission values are negative (losses); supply is positive.
            const avgEmissionFactor = Math.abs(nh3FromFertilizers) / nFromFertilizers
            if (avgEmissionFactor > NH3_EMISSION_FACTOR_THRESHOLD) {
              const fieldData = fields.find((f) => f.b_id === result.b_id)
              agronomicWarnings.push(
                `Strategiewaarschuwing (Ammoniakreductie): Perceel ${result.b_id}${fieldData ? ` (${fieldData.b_lu_name})` : ""} heeft een hoge gewogen gemiddelde NH3-emissiefactor (${Math.round(avgEmissionFactor * 100)}%, drempel: ${NH3_EMISSION_FACTOR_THRESHOLD * 100}%). Overweeg emissiearme toedieningsmethoden (bijv. injectie of inwerken) in plaats van breedwerpig strooien of spuiten.`,
              )
            }
          }
        }
      }

      if (args.strategies?.fillManureSpace) {
        if (farmFillingsKg.manure < farmNormsKg.manure * 0.95) {
          // warn if less than 95% full
          const remaining = Math.round(farmNormsKg.manure - farmFillingsKg.manure)
          const nitrogenHeadroom = farmNormsKg.nitrogen - farmFillingsKg.nitrogen
          const phosphateHeadroom = farmNormsKg.phosphate - farmFillingsKg.phosphate
          if (
            nitrogenHeadroom <= farmNormsKg.nitrogen * 0.05 ||
            phosphateHeadroom <= farmNormsKg.phosphate * 0.05
          ) {
            agronomicWarnings.push(
              `Strategiewaarschuwing (Mestruimte vullen): Het bedrijf heeft ongebruikte mestruimte (${remaining} kg N), maar de ruimte voor werkzame N en/of fosfaat is beperkend. Controleer eerst of minerale N met hoge werkzaamheid deels vervangen kan worden door een agronomisch geschikte mest met een lagere p_n_wc, zodat de dierlijke-mestruimte gevuld wordt zonder werkzame N of fosfaat te overschrijden. Als vervanging niet haalbaar is vanwege gewasspecifieke richtlijnen, productbeschikbaarheid of fosfaat, leg die beperking dan uit in plaats van simpelweg mest toe te voegen.`,
            )
          } else {
            agronomicWarnings.push(
              `Strategiewaarschuwing (Mestruimte vullen): Het bedrijf heeft ongebruikte mestruimte (${remaining} kg N beschikbaar). Overweeg meer mest toe te voegen om het gebruik te maximaliseren.`,
            )
          }
        }
      }

      // One warning for all fields with a negative organic matter balance
      const negativeOmFields = validFieldResults
        .filter((r: any) => r.fieldMetrics?.omBalance && r.fieldMetrics.omBalance < 0)
        .map((r: any) => `${r.b_id} ${Math.round(r.fieldMetrics.omBalance)}`)
      if (negativeOmFields.length > 0) {
        agronomicWarnings.push(
          `Strategiewaarschuwing (Organische stof): ${fieldCount(negativeOmFields.length)} met een negatieve organische stofbalans (kg EOS/ha): ${negativeOmFields.join(", ")}. Overweeg compost of een andere meststof met een hoog EOS-gehalte toe te passen.`,
        )
      }

      // NPK advice-compliance check: independent of any strategy flag, flag fields where the
      // proposed dose falls meaningfully short (>5%) of the agronomic advice (advice.d_*_req),
      // so the agent doesn't stop iterating just because the legal norms are satisfied while the
      // cultivation is still underfed. p_dose_nw (workable N) is compared against d_n_req, not
      // p_dose_n (total N, reference only). Skipped when no advice is available for a field.
      // The shortfalls are reported as one warning per nutrient.
      const shortfallsByNutrient = new Map<string, { unit: string; fields: string[] }>()
      for (const r of validFieldResults) {
        const advice = r.fieldMetrics?.advice
        const dose = r.fieldMetrics?.proposedDose
        if (!advice || !dose) continue

        const nutrientChecks: Array<{
          label: string
          unit: string
          doseValue: number | null | undefined
          adviceValue: number | null | undefined
        }> = [
          {
            label: "Stikstof",
            unit: "kg N/ha",
            doseValue: dose.p_dose_nw,
            adviceValue: advice.d_n_req,
          },
          {
            label: "Fosfaat",
            unit: "kg P2O5/ha",
            doseValue: dose.p_dose_p,
            adviceValue: advice.d_p_req,
          },
          {
            label: "Kalium",
            unit: "kg K2O/ha",
            doseValue: dose.p_dose_k,
            adviceValue: advice.d_k_req,
          },
        ]

        for (const check of nutrientChecks) {
          if (check.adviceValue == null || check.adviceValue <= 0 || check.doseValue == null)
            continue
          const shortfall = check.adviceValue - check.doseValue
          if (shortfall > check.adviceValue * 0.05) {
            const entry = shortfallsByNutrient.get(check.label) ?? {
              unit: check.unit,
              fields: [],
            }
            entry.fields.push(
              `${r.b_id} ${Math.round(check.doseValue)}/${Math.round(check.adviceValue)}`,
            )
            shortfallsByNutrient.set(check.label, entry)
          }
        }
      }
      for (const [label, { unit, fields: shortFields }] of shortfallsByNutrient) {
        agronomicWarnings.push(
          `Agronomisch tekort (${label}) op ${fieldCount(shortFields.length)} (gift/advies in ${unit}): ${shortFields.join(", ")}. Vul aan indien er nog ruimte is binnen de wettelijke normen op bedrijfsniveau.`,
        )
      }

      options.onPlanSimulated?.(
        fields.map(({ b_id, applications }) => ({
          b_id,
          applications: applications.map((app) => ({ ...app })),
        })),
      )

      // The per-field balances are already in fieldResults
      const { fields: _fieldBalances, ...farmNBalanceTotals } = farmNBalance
      return {
        fieldResults: fieldResults.map(toAgentFieldResult),
        // Farm-level totals in kg — legal compliance is verified here, NOT per field
        farmTotals: {
          normsFilling: farmFillingsKg,
          norms: farmNormsKg,
          nBalance: farmNBalanceTotals,
        },
        isValid: complianceIssues.length === 0,
        complianceIssues,
        agronomicWarnings,
      }
    },
    {
      name: "simulateFarmPlan",
      description:
        "Simuleert een voorgesteld bemestingsplan om de conformiteit met alle 3 gebruiksruimtes, de organische stofbalans en de stikstofbalans te controleren. Het laatst gesimuleerde plan wordt het definitieve plan.",
      schema: z.object({
        b_id_farm: z.string().optional().describe("Het ID van het bedrijf (b_id_farm)"),
        strategies: z
          .object({
            isOrganic: z.boolean().optional(),
            fillManureSpace: z.boolean().optional(),
            reduceAmmoniaEmissions: z.boolean().optional(),
            keepNitrogenBalanceBelowTarget: z.boolean().optional(),
            workOnRotationLevel: z.boolean().optional(),
            isDerogation: z.boolean().optional(),
            includeRenure: z.boolean().optional(),
          })
          .optional()
          .describe("Door de gebruiker in te stellen strategieën voor waarschuwingen"),
        fieldGroups: z
          .array(
            z.object({
              b_ids: z
                .array(z.string())
                .min(1)
                .describe(
                  "De perceel-ID's die exact deze giften krijgen. Elk perceel staat in precies één groep; een groep met één perceel is normaal.",
                ),
              applications: z.array(
                z.object({
                  p_id_catalogue: z.string(),
                  p_app_amount: z.number().describe("Gifthoeveelheid in kg/ha"),
                  p_app_date: z.string().describe("Toedieningsdatum in formaat YYYY-MM-DD"),
                  p_app_method: z.string().optional(),
                }),
              ),
            }),
          )
          .describe(
            "Voorgestelde giften per perceel. Groeperen is alleen een kortere schrijfwijze: bepaal eerst per perceel de giften en zet percelen pas samen in een groep als hun giften toch al exact gelijk zijn.",
          ),
      }),
    },
  )

  /**
   * Tool for loading crop-specific fertilizer preferences from the skill reference files.
   * Returns guidance for the crops present on the farm, loaded from individual per-crop
   * markdown files so only relevant content is returned.
   */
  const getCropFertilizerGuideTool = tool(
    async (rawInput: { b_lu_catalogues: string[] }) => {
      const input = rawInput
      const catalogues = input.b_lu_catalogues.filter(Boolean)
      const currentDir = dirname(fileURLToPath(import.meta.url))
      // Resolve the skills base path — works for both bundled dist and source/test.
      const distPath = join(currentDir, "skills", "crop-specific-fertilizer-preferences")
      const srcPath = join(currentDir, "..", "..", "skills", "crop-specific-fertilizer-preferences")
      const skillBase = existsSync(distPath) ? distPath : srcPath

      const indexPath = join(skillBase, "assets", "crop-index.json")
      let cropIndex: Record<string, string>
      try {
        cropIndex = JSON.parse(readFileSync(indexPath, "utf-8"))
      } catch {
        return {
          guide: "Geen gewasspecifieke bemestingsrichtlijnen beschikbaar (index niet gevonden).",
          matchedCrops: [],
        }
      }

      // Deduplicate filenames so each guide file is loaded at most once.
      const filesToLoad = new Set<string>()
      for (const code of catalogues) {
        const file = cropIndex[code]
        if (file) filesToLoad.add(file)
      }

      if (filesToLoad.size === 0) {
        return {
          guide:
            "Geen gewasspecifieke bemestingsrichtlijnen gevonden voor de opgegeven gewascodes.",
          matchedCrops: [],
        }
      }

      const sections: string[] = []
      for (const file of filesToLoad) {
        const filePath = join(skillBase, "references", file)
        if (existsSync(filePath)) {
          sections.push(readFileSync(filePath, "utf-8"))
        }
      }

      return {
        guide: sections.join("\n\n---\n\n"),
        matchedCrops: [...filesToLoad],
      }
    },
    {
      name: "getCropFertilizerGuide",
      description:
        "Laad de gewasspecifieke bemestingsvoorkeuren en -beperkingen voor de gewassen op dit bedrijf. Roep dit één keer aan en geef alle unieke b_lu_catalogue-waarden op die op het bedrijf voorkomen. Geeft agronomische regels (gewenste producten, gedeelde timing, te vermijden nutriënten) per gewasgroep terug.",
      schema: z.object({
        b_lu_catalogues: z
          .array(z.string())
          .describe(
            "Lijst van unieke gewascataloguscodes die op het bedrijf voorkomen (bijv. ['nl_2014', 'nl_259', 'nl_265'])",
          ),
      }),
    },
  )

  return [
    getFarmFieldsTool,
    getFarmNutrientAdviceTool,
    getFarmLegalNormsTool,
    searchFertilizersTool,
    simulateFarmPlanTool,
    getCropFertilizerGuideTool,
  ]
}

/**
 * Returns the planner tool subset safe for the clarify agent:
 * all tools except simulateFarmPlan (which is plan-execution, not investigation).
 */
export function createClarifyAgentTools(
  fdm: FdmType,
  options: Pick<FertilizerPlannerToolsOptions, "nmiApiKey"> = {},
) {
  return createFertilizerPlannerTools(fdm, options).filter((t) => t.name !== "simulateFarmPlan")
}

interface SearchArgs {
  b_id_farm: string
  query?: string
  p_type?: "manure" | "mineral" | "compost"
}

/** A group of fields with identical proposed applications, as the agent sends it. */
interface SimulationFieldGroup {
  b_ids: string[]
  applications: ProposedApplication[]
}

/** A proposed field with the crop of its main cultivation ("" when unknown). */
interface SimulationField extends SimulatedFieldPlan {
  b_lu_catalogue: string
  b_lu_name: string
  b_lu_croprotation: string | null
}

/** A proposed field of `simulateFarmPlan` that passed the checks on the field itself. */
interface CheckedField {
  fieldData: SimulationField
  fieldInfo: Field
  proposedApps: FertilizerApplication[]
}

/** The result of a proposed field of `simulateFarmPlan`, as the agent sees it. */
interface SimulationFieldResult {
  b_id: string
  b_area: number | null
  isValid: boolean
  error?: string
  isForeignField?: boolean
  isBufferStripViolation?: boolean
  fieldMetrics: any
}

type NutrientAdviceInput = Parameters<typeof getNutrientAdvice>[1]

/** A proposed field after its fillings and balances, with its nutrient advice still to look up. */
interface EvaluatedField {
  result: SimulationFieldResult
  adviceInput?: NutrientAdviceInput
}

interface SimulationArgs {
  b_id_farm: string
  strategies?: {
    isOrganic?: boolean
    fillManureSpace?: boolean
    reduceAmmoniaEmissions?: boolean
    keepNitrogenBalanceBelowTarget?: boolean
    workOnRotationLevel?: boolean
    isDerogation?: boolean
    includeRenure?: boolean
  }
  fieldGroups: SimulationFieldGroup[]
}
