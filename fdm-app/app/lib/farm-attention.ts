/**
 * The rules behind "Dit vraagt aandacht" on the farm dashboard.
 *
 * Each rule looks at facts of the farm in the selected year and, when its cause is present,
 * returns one row: a level, one sentence of explanation and one action. Some facts come from the
 * database and are known when the page renders; others come from calculations that load after
 * render. A calculated fact is `undefined` while it loads and `null` when it is not available
 * (no NMI connection, an error, or not applicable), so the rules can be evaluated again as the
 * results arrive.
 *
 * The module has no server imports, so the page evaluates the rules in the browser.
 */

/** How urgent a row is. Only an exceeded usage norm is urgent. */
export type AttentionLevel = "urgent" | "attention" | "info"

/** The rules, in the order of the issue table: legal before agronomic within a level. */
export const ATTENTION_RULES = [
  "norm-exceeded",
  "calculation-failed",
  "missing-main-cultivation",
  "norm-almost-full",
  "norm-incomplete",
  "nitrogen-surplus",
  "data-request",
  "soil-indicators",
  "weidemelk",
  "harvest-missing",
  "soil-estimated",
  "fertilizer-plan-outdated",
  "grazing-today",
  "mineralization",
] as const

export type AttentionRuleId = (typeof ATTENTION_RULES)[number]

/** One row of "Dit vraagt aandacht". */
export interface AttentionItem {
  id: AttentionRuleId
  level: AttentionLevel
  /** One sentence that says what is the matter. */
  message: string
  /**
   * The single action of the row: a link; `review-suggestions` to open the review of the
   * cultivation suggestions on the dashboard itself; `retry` to run the failed calculations
   * again; or `pending` while the action is not known yet (shown disabled).
   */
  action:
    | { label: string; href: string }
    | { label: string; kind: "review-suggestions" | "retry" | "pending" }
  /** Only info rows can be hidden for the year. */
  dismissible: boolean
}

/** A calculated fact: `undefined` while it loads, `null` when it is not available. */
export type Calculated<T> = T | null | undefined

/** Share of a usage norm from which it counts as almost full. A proposal; see FDM-558. */
export const NORM_ALMOST_FULL_SHARE = 0.9
/** A measured soil analysis older than this counts as outdated. A proposal; see FDM-558. */
export const SOIL_ANALYSIS_MAX_AGE_YEARS = 4
/**
 * Indicator scores (0–100) below this are "Onvoldoende", as in `getScoreTier`; the soil indicator
 * row only appears for these.
 */
export const SOIL_INDICATOR_INSUFFICIENT_SCORE = 40
/** The days with at least 6 hours of grazing needed for Weidemelk. */
export const WEIDEMELK_TARGET_DAYS = 120

/** At most this many rows show before "Toon nog n punten"; urgent rows always show. */
export const ATTENTION_VISIBLE_ROWS = 5

/** The usage of one farm-level norm. */
export interface FarmNormUsage {
  key: "nitrogen" | "phosphate" | "manure"
  /** Dutch name, such as "stikstof". */
  label: string
  /** Applied, in kg for the farm. */
  used: number
  /** The norm, in kg for the farm. */
  limit: number
  unit: string
}

export type NormStatus = "within" | "almost-full" | "exceeded"

/** The status of a norm: exceeded above the limit, almost full from 90 % of it. */
export function getNormStatus(norm: Pick<FarmNormUsage, "used" | "limit">): NormStatus {
  if (norm.used > norm.limit) return "exceeded"
  if (norm.limit > 0 && norm.used >= norm.limit * NORM_ALMOST_FULL_SHARE) return "almost-full"
  return "within"
}

/** The facts the rules look at. */
export interface FarmAttentionInput {
  b_id_farm: string
  /** The selected year, as in the URL (`"2026"`). */
  calendar: string
  /** The current year in the Netherlands. */
  currentYear: number
  /** Whether the user may change the farm; otherwise the rows offer a view instead. */
  canWrite: boolean
  fields: {
    count: number
    /** Fields without a main cultivation in the year. */
    missingMainCultivation: number
  }
  /** Fields with a cultivation suggestion that can be accepted. */
  cultivationSuggestions: Calculated<number>
  /** Main cultivations harvested once that have no harvest after their usual harvest date. */
  harvestsMissing: { count: number; cropName: string | null }
  soil: {
    /** Fields without a measured soil analysis (none, or only an estimate). */
    fieldsWithoutAnalysis: number
    /** Fields whose latest measured analysis is older than the maximum age. */
    fieldsWithOldAnalysis: number
  }
  /** Open data requests for this farm. */
  dataRequestsWaiting: Calculated<number>
  /**
   * Weidemelk progress of a dairy farm in the year, or `null` for a farm without dairy cows.
   * `remainingSeasonDays` counts the grazing season days after today, plus today while its grazing
   * is not recorded (0 for a past year).
   */
  weidemelk: null | {
    qualifyingDays: number
    plannedDays: number
    remainingSeasonDays: number
  }
  /**
   * Whether today's grazing is recorded, or `null` when the rule does not apply (no herds, no
   * grazing, outside the grazing season or not the current year).
   */
  grazingToday: null | { recorded: boolean }
  /**
   * The Dutch names of the calculations that failed, such as "de gebruiksruimte". Their rules
   * cannot be evaluated, so the list must not look complete.
   */
  failedCalculations: string[]
  norms: Calculated<{ items: FarmNormUsage[]; fieldsNotCounted: number }>
  nitrogenBalance: Calculated<{ balance: number; target: number; hasHarvests: boolean }>
  soilIndicators: Calculated<{
    /**
     * The indicator with the lowest score below the threshold, and on how many fields it is
     * below the threshold.
     */
    lowest: { name: string; score: number; fields: number } | null
    /** Fields with an insufficient indicator and a recommended measure they don't apply yet. */
    fieldsWithOpenMeasures: number
  }>
  fertilizerPlan: Calculated<{ outdated: boolean }>
  /** `null` also for users without the mineralization feature. */
  mineralization: Calculated<{ fieldsNeedingAttention: number }>
}

const LEVEL_ORDER: Record<AttentionLevel, number> = { urgent: 0, attention: 1, info: 2 }

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)
const formatNumber = (n: number) => Math.round(n).toLocaleString("nl-NL")
const listFormat = new Intl.ListFormat("nl", { type: "conjunction" })

/** Whether any calculated fact, or the count of data requests, is still loading. */
export function hasPendingCalculations(input: FarmAttentionInput): boolean {
  return (
    input.dataRequestsWaiting === undefined ||
    input.norms === undefined ||
    input.nitrogenBalance === undefined ||
    input.soilIndicators === undefined ||
    input.fertilizerPlan === undefined ||
    input.mineralization === undefined
  )
}

/**
 * Evaluates all rules and returns the rows in their order: urgent, attention, info; within a
 * level in the order of {@link ATTENTION_RULES}.
 */
export function getAttentionItems(input: FarmAttentionInput): AttentionItem[] {
  const { b_id_farm, calendar, canWrite } = input
  const year = Number(calendar)
  const isCurrentYear = year === input.currentYear
  const farmPath = `/farm/${b_id_farm}`
  const yearPath = `${farmPath}/${calendar}`
  const items: AttentionItem[] = []

  // 1. Usage norm exceeded
  const norms = input.norms ?? null
  const exceeded = norms?.items.filter((norm) => getNormStatus(norm) === "exceeded") ?? []
  if (norms && exceeded.length > 0) {
    const parts = exceeded.map(
      (norm) => `${norm.label} (${formatNumber(norm.used - norm.limit)} ${norm.unit} te veel)`,
    )
    const notCounted =
      norms.fieldsNotCounted > 0
        ? ` ${norms.fieldsNotCounted} ${plural(norms.fieldsNotCounted, "perceel telt", "percelen tellen")} nog niet mee.`
        : ""
    items.push({
      id: "norm-exceeded",
      level: "urgent",
      message: `De gebruiksruimte voor ${listFormat.format(parts)} is overschreden.${notCounted}`,
      action: { label: "Bekijk gebruiksruimte", href: `${yearPath}/norms` },
      dismissible: false,
    })
  }

  // Calculations that failed: their rules are unknown, so say so instead of looking complete
  const failed = input.failedCalculations
  if (failed.length > 0) {
    const names = listFormat.format(failed)
    items.push({
      id: "calculation-failed",
      level: "attention",
      message: `${names.charAt(0).toUpperCase()}${names.slice(1)} ${failed.length === 1 ? "kon" : "konden"} niet worden berekend. Daardoor kunnen hier punten ontbreken.`,
      action: { label: "Opnieuw proberen", kind: "retry" },
      dismissible: false,
    })
  }

  // 2. Fields without a main cultivation
  const missing = input.fields.missingMainCultivation
  if (missing > 0) {
    const suggestions = input.cultivationSuggestions
    items.push({
      id: "missing-main-cultivation",
      level: "attention",
      message: `${missing} ${plural(missing, "perceel heeft", "percelen hebben")} nog geen hoofdteelt in ${calendar}. Zonder hoofdteelt tellen ze niet mee voor de gebruiksruimte en het advies.`,
      action: !canWrite
        ? { label: "Bekijk bouwplan", href: `${yearPath}/rotation` }
        : suggestions === undefined
          ? // The suggestions still load; the action is known once they arrive
            { label: "Voorstellen zoeken", kind: "pending" }
          : suggestions && suggestions > 0
            ? { label: "Controleer voorstellen", kind: "review-suggestions" }
            : { label: "Hoofdteelten vastleggen", href: `${yearPath}/rotation` },
      dismissible: false,
    })
  }

  // 3. Usage norm almost full, current year only
  const almostFull = norms?.items.filter((norm) => getNormStatus(norm) === "almost-full") ?? []
  if (isCurrentYear && almostFull.length > 0) {
    const parts = almostFull.map(
      (norm) => `${norm.label} (${Math.floor((norm.used / norm.limit) * 100)}%)`,
    )
    items.push({
      id: "norm-almost-full",
      level: "attention",
      message: `De gebruiksruimte voor ${listFormat.format(parts)} is bijna vol.`,
      action: { label: "Bekijk gebruiksruimte", href: `${yearPath}/norms` },
      dismissible: false,
    })
  }

  // Usage norms incomplete: the limits of these fields count, their usage does not, so the totals
  // can look within the limit. An exceeded norm already says so in its own row.
  if (norms && norms.fieldsNotCounted > 0 && exceeded.length === 0) {
    const n = norms.fieldsNotCounted
    items.push({
      id: "norm-incomplete",
      level: "attention",
      message: `Voor ${n} ${plural(n, "perceel", "percelen")} kon de gebruiksruimte niet worden berekend. Of de gebruiksruimte is overschreden, is daardoor niet zeker.`,
      action: { label: "Bekijk gebruiksruimte", href: `${yearPath}/norms` },
      dismissible: false,
    })
  }

  // 4. Nitrogen surplus above target, only once harvests are recorded
  const balance = input.nitrogenBalance
  if (balance?.hasHarvests && balance.balance > balance.target) {
    items.push({
      id: "nitrogen-surplus",
      level: "attention",
      message: `Het stikstofoverschot is ${formatNumber(balance.balance)} kg N/ha, ${formatNumber(balance.balance - balance.target)} kg N/ha boven de streefwaarde van ${formatNumber(balance.target)} kg N/ha.`,
      action: { label: "Bekijk stikstofbalans", href: `${yearPath}/balance/nitrogen` },
      dismissible: false,
    })
  }

  // 5. Data request waiting
  const requests = input.dataRequestsWaiting ?? 0
  if (requests > 0) {
    items.push({
      id: "data-request",
      level: "attention",
      message:
        requests === 1
          ? "Een organisatie vraagt een rapport van dit bedrijf op."
          : `${requests} uitvragen van organisaties wachten op een rapport van dit bedrijf.`,
      action: { label: "Bekijk uitvraag", href: `${farmPath}/reports` },
      dismissible: false,
    })
  }

  // 6. Soil indicators insufficient, with measures that can help; one row for all indicators.
  // Measures are a choice, not an obligation, so this is a pointer (info), not a shortfall.
  const indicators = input.soilIndicators
  if (indicators?.lowest && indicators.fieldsWithOpenMeasures > 0) {
    const { lowest } = indicators
    items.push({
      id: "soil-indicators",
      level: "info",
      message: `Op ${lowest.fields} ${plural(lowest.fields, "perceel", "percelen")} scoort ${lowest.name} onvoldoende (laagste: ${Math.round(lowest.score)} van 100). Voor ${indicators.fieldsWithOpenMeasures} ${plural(indicators.fieldsWithOpenMeasures, "perceel", "percelen")} met een lage score zijn maatregelen aanbevolen die de bodem kunnen verbeteren.`,
      action: { label: "Bekijk aanbevolen maatregelen", href: `${yearPath}/measures` },
      dismissible: true,
    })
  }

  // 7. Weidemelk target out of reach: the missing days no longer fit in the rest of the season
  const weidemelk = input.weidemelk
  if (weidemelk && weidemelk.qualifyingDays < WEIDEMELK_TARGET_DAYS) {
    const needed = WEIDEMELK_TARGET_DAYS - weidemelk.qualifyingDays
    if (needed > weidemelk.remainingSeasonDays) {
      items.push({
        id: "weidemelk",
        level: "attention",
        message: isCurrentYear
          ? `Weidemelk is dit jaar niet meer haalbaar: er zijn nog ${needed} weidedagen nodig en het seizoen heeft nog ${weidemelk.remainingSeasonDays} dagen.`
          : `Weidemelk is in ${calendar} niet gehaald: ${weidemelk.qualifyingDays} van de ${WEIDEMELK_TARGET_DAYS} weidedagen.`,
        action: { label: "Bekijk weidegang", href: `${yearPath}/livestock/grazing/insights` },
        dismissible: false,
      })
    }
  }

  // 8. Harvest missing
  const harvests = input.harvestsMissing
  if (harvests.count > 0) {
    items.push({
      id: "harvest-missing",
      level: "info",
      message:
        harvests.count === 1 && harvests.cropName
          ? `${harvests.cropName} heeft nog geen oogst, terwijl de gebruikelijke oogstperiode voorbij is.`
          : `${harvests.count} gewassen hebben nog geen oogst, terwijl de gebruikelijke oogstperiode voorbij is.`,
      action: canWrite
        ? { label: "Oogst toevoegen", href: `${yearPath}/rotation` }
        : { label: "Bekijk bouwplan", href: `${yearPath}/rotation` },
      dismissible: true,
    })
  }

  // 9. Estimated soil
  const { fieldsWithoutAnalysis, fieldsWithOldAnalysis } = input.soil
  if (fieldsWithoutAnalysis + fieldsWithOldAnalysis > 0) {
    const parts = [
      fieldsWithoutAnalysis > 0
        ? `${fieldsWithoutAnalysis} ${plural(fieldsWithoutAnalysis, "perceel heeft", "percelen hebben")} geen gemeten bodemanalyse`
        : null,
      fieldsWithOldAnalysis > 0
        ? `${fieldsWithOldAnalysis} ${plural(fieldsWithOldAnalysis, "perceel heeft", "percelen hebben")} een bodemanalyse ouder dan ${SOIL_ANALYSIS_MAX_AGE_YEARS} jaar`
        : null,
    ].filter((part): part is string => part !== null)
    items.push({
      id: "soil-estimated",
      level: "info",
      // Only a field without a measured analysis gets an estimate; an old one is still used
      message: `${listFormat.format(parts)}.${fieldsWithoutAnalysis > 0 ? ` Zonder gemeten bodemanalyse rekenen we met een schatting.` : ""}`,
      action: canWrite
        ? { label: "Upload bodemanalyses", href: `${farmPath}/soil-analysis/bulk` }
        : { label: "Bekijk percelen", href: `${yearPath}/field` },
      dismissible: true,
    })
  }

  // 10. Fertilizer plan out of date
  if (input.fertilizerPlan?.outdated) {
    items.push({
      id: "fertilizer-plan-outdated",
      level: "info",
      message: "Bemestingen of gewassen zijn gewijzigd na het laatste bemestingsplan van dit jaar.",
      action: canWrite
        ? { label: "Maak nieuw bemestingsplan", href: `${farmPath}/reports` }
        : { label: "Bekijk rapporten", href: `${farmPath}/reports` },
      dismissible: true,
    })
  }

  // 11. Today's grazing not recorded, current year only
  if (isCurrentYear && input.grazingToday && !input.grazingToday.recorded) {
    items.push({
      id: "grazing-today",
      level: "info",
      message: "De beweiding van vandaag is nog niet vastgelegd.",
      action: canWrite
        ? { label: "Beweiding vandaag", href: `${yearPath}/atlas/grazing` }
        : { label: "Bekijk beweidingskalender", href: `${yearPath}/livestock/grazing` },
      dismissible: true,
    })
  }

  // 12. Mineralization flags fields
  const mineralization = input.mineralization
  if (mineralization && mineralization.fieldsNeedingAttention > 0) {
    const n = mineralization.fieldsNeedingAttention
    items.push({
      id: "mineralization",
      level: "info",
      message: `De mineralisatieberekening vraagt aandacht voor ${n} ${plural(n, "perceel", "percelen")}.`,
      action: { label: "Bekijk mineralisatie", href: `${yearPath}/mineralization` },
      dismissible: true,
    })
  }

  return items.sort(
    (a, b) =>
      LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] ||
      ATTENTION_RULES.indexOf(a.id) - ATTENTION_RULES.indexOf(b.id),
  )
}

/**
 * Splits the rows into the visible ones and the rest, behind "Toon nog n punten": at most
 * {@link ATTENTION_VISIBLE_ROWS}, but urgent rows are never hidden.
 */
export function splitVisibleAttentionItems(items: AttentionItem[]): {
  visible: AttentionItem[]
  hidden: AttentionItem[]
} {
  const urgent = items.filter((item) => item.level === "urgent").length
  const visibleCount = Math.max(ATTENTION_VISIBLE_ROWS, urgent)
  return { visible: items.slice(0, visibleCount), hidden: items.slice(visibleCount) }
}
