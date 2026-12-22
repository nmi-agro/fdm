/**
 * The rules behind "Dit vraagt aandacht" on the farm dashboard.
 *
 * Each rule looks at facts of the farm in the selected year and, when its cause is present,
 * returns one row: a level, a short headline with an optional detail, and one action. Some facts come from the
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
  /** A short headline that says what is the matter, with its key figure. */
  title: string
  /** At most one sentence with the figures or the consequence, shown below the title. */
  detail?: string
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

/** How many other low indicators the soil row names before it only counts the rest. */
const SOIL_INDICATORS_NAMED = 2
/** The days with at least 6 hours of grazing needed for Weidemelk. */
export const WEIDEMELK_TARGET_DAYS = 120

/**
 * Where a farm stands with Weidemelk: `reached`; `on-track` when the grazed and planned days
 * together reach the target; `at-risk` when the missing days still fit in the rest of the season
 * but are not planned; `out-of-reach` when they no longer fit.
 */
export type WeidemelkStatus = "reached" | "on-track" | "at-risk" | "out-of-reach"

/**
 * The Weidemelk status of a year, from the days with at least 6 hours of grazing.
 *
 * @param progress - Grazed and planned qualifying days, and the grazing season days left (0 for a
 *   past year).
 * @returns The status; see {@link WeidemelkStatus}.
 */
export function getWeidemelkStatus(progress: {
  qualifyingDays: number
  plannedDays: number
  remainingSeasonDays: number
}): WeidemelkStatus {
  const needed = WEIDEMELK_TARGET_DAYS - progress.qualifyingDays
  if (needed <= 0) return "reached"
  if (needed > progress.remainingSeasonDays) return "out-of-reach"
  return progress.plannedDays >= needed ? "on-track" : "at-risk"
}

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
   * `remainingSeasonDays` counts the grazing season days after today, plus today while it does
   * not count for Weidemelk yet (0 for a past year).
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
     * The indicators that score below the threshold on fields where a recommended measure can
     * improve them, with the number of such fields, most fields first.
     */
    improvable: { name: string; fields: number }[]
  }>
  fertilizerPlan: Calculated<{ outdated: boolean }>
  /**
   * The kinds of signal of the mineralization calculation with their number of fields, most
   * urgent first. `null` also for users without the mineralization feature.
   */
  mineralization: Calculated<{
    fieldsNeedingAttention: number
    signals: { label: string; fields: number }[]
  }>
}

const LEVEL_ORDER: Record<AttentionLevel, number> = { urgent: 0, attention: 1, info: 2 }

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)
const fieldCount = (n: number) => `${n} ${plural(n, "perceel", "percelen")}`
/** A label inside a sentence: lower case, except an abbreviation such as "N-tekort". */
const inSentence = (label: string) =>
  /^[A-Z]-/.test(label) ? label : `${label.charAt(0).toLowerCase()}${label.slice(1)}`
const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`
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
      (norm) => `${norm.label} ${formatNumber(norm.used - norm.limit)} ${norm.unit} te veel`,
    )
    const notCounted =
      norms.fieldsNotCounted > 0
        ? ` ${norms.fieldsNotCounted} ${plural(norms.fieldsNotCounted, "perceel telt", "percelen tellen")} nog niet mee.`
        : ""
    items.push({
      id: "norm-exceeded",
      level: "urgent",
      title: "Gebruiksruimte overschreden",
      detail: `${capitalize(listFormat.format(parts))}.${notCounted}`,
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
      title: `${capitalize(names)} ${failed.length === 1 ? "kon" : "konden"} niet worden berekend`,
      detail: "Daardoor kunnen hier punten ontbreken.",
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
      title: `${fieldCount(missing)} zonder hoofdteelt in ${calendar}`,
      detail: `Zonder hoofdteelt ${plural(missing, "telt het", "tellen ze")} niet mee voor de gebruiksruimte en het advies.`,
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
      (norm) => `${norm.label} ${Math.floor((norm.used / norm.limit) * 100)}% gebruikt`,
    )
    items.push({
      id: "norm-almost-full",
      level: "attention",
      title: "Gebruiksruimte bijna vol",
      detail: `${capitalize(listFormat.format(parts))}.`,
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
      title: "Gebruiksruimte niet volledig berekend",
      detail: `Voor ${fieldCount(n)} lukte het niet, dus of de gebruiksruimte is overschreden, is niet zeker.`,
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
      title: `Stikstofoverschot ${formatNumber(balance.balance - balance.target)} kg N/ha boven de streefwaarde`,
      detail: `Overschot ${formatNumber(balance.balance)} kg N/ha, streefwaarde ${formatNumber(balance.target)} kg N/ha.`,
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
      title:
        requests === 1
          ? "Een organisatie vraagt een rapport op"
          : `${requests} uitvragen wachten op een rapport`,
      action: { label: "Bekijk uitvraag", href: `${farmPath}/reports` },
      dismissible: false,
    })
  }

  // 6. Low soil scores that a recommended measure can improve; one row for all indicators. A low
  // score without such a measure, or a recommendation on its own, is no point here. Measures are
  // a choice, not an obligation, so this is a pointer (info), not a shortfall.
  const [worst, ...otherIndicators] = input.soilIndicators?.improvable ?? []
  if (worst) {
    const named = otherIndicators.slice(0, SOIL_INDICATORS_NAMED)
    const unnamed = otherIndicators.length - named.length
    const also = [
      ...named.map(
        (indicator) => `${inSentence(indicator.name)} op ${fieldCount(indicator.fields)}`,
      ),
      ...(unnamed > 0
        ? [`${unnamed} ${plural(unnamed, "andere indicator", "andere indicatoren")}`]
        : []),
    ]
    items.push({
      id: "soil-indicators",
      level: "info",
      title: `${worst.name} scoort onvoldoende op ${fieldCount(worst.fields)}`,
      detail: `${also.length > 0 ? `Ook ${listFormat.format(also)}. ` : ""}Aanbevolen maatregelen kunnen dit verbeteren.`,
      action: { label: "Bekijk maatregelen", href: `${yearPath}/measures` },
      dismissible: true,
    })
  }

  // 7. Weidemelk target out of reach: the missing days no longer fit in the rest of the season
  const weidemelk = input.weidemelk
  if (weidemelk && getWeidemelkStatus(weidemelk) === "out-of-reach") {
    const needed = WEIDEMELK_TARGET_DAYS - weidemelk.qualifyingDays
    items.push({
      id: "weidemelk",
      level: "attention",
      title: isCurrentYear
        ? "Weidemelk niet meer haalbaar"
        : `Weidemelk niet gehaald in ${calendar}`,
      detail: isCurrentYear
        ? `Nog ${needed} weidedagen nodig, het seizoen heeft nog ${weidemelk.remainingSeasonDays} dagen.`
        : `${weidemelk.qualifyingDays} van de ${WEIDEMELK_TARGET_DAYS} weidedagen.`,
      action: { label: "Bekijk weidegang", href: `${yearPath}/livestock/grazing/insights` },
      dismissible: false,
    })
  }

  // 8. Harvest missing
  const harvests = input.harvestsMissing
  if (harvests.count > 0) {
    items.push({
      id: "harvest-missing",
      level: "info",
      title:
        harvests.count === 1 && harvests.cropName
          ? `${harvests.cropName} zonder oogst`
          : `${harvests.count} ${plural(harvests.count, "gewas", "gewassen")} zonder oogst`,
      detail: "De gebruikelijke oogstperiode is voorbij.",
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
        ? `${fieldCount(fieldsWithoutAnalysis)} zonder gemeten bodemanalyse`
        : null,
      fieldsWithOldAnalysis > 0
        ? `${fieldCount(fieldsWithOldAnalysis)} met een bodemanalyse ouder dan ${SOIL_ANALYSIS_MAX_AGE_YEARS} jaar`
        : null,
    ].filter((part): part is string => part !== null)
    items.push({
      id: "soil-estimated",
      level: "info",
      title: listFormat.format(parts),
      // Only a field without a measured analysis gets an estimate; an old one is still used
      detail:
        fieldsWithoutAnalysis > 0
          ? "Zonder gemeten bodemanalyse rekenen we met een schatting."
          : undefined,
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
      title: "Bemestingsplan verouderd",
      detail: "Bemestingen of gewassen zijn gewijzigd na het laatste plan van dit jaar.",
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
      title: "Beweiding van vandaag nog niet vastgelegd",
      action: canWrite
        ? { label: "Beweiding vandaag", href: `${yearPath}/atlas/grazing` }
        : { label: "Bekijk beweidingskalender", href: `${yearPath}/livestock/grazing` },
      dismissible: true,
    })
  }

  // 12. Mineralization flags fields
  const mineralization = input.mineralization
  if (mineralization && mineralization.fieldsNeedingAttention > 0) {
    // The most urgent kind of signal is the headline; the other kinds follow in the detail
    const [first, ...others] = mineralization.signals
    const n = mineralization.fieldsNeedingAttention
    items.push({
      id: "mineralization",
      level: "info",
      title: first
        ? `${first.label} op ${fieldCount(first.fields)}`
        : `Mineralisatie vraagt aandacht op ${fieldCount(n)}`,
      detail:
        others.length > 0
          ? `Ook: ${listFormat.format(others.map((signal) => `${inSentence(signal.label)} op ${fieldCount(signal.fields)}`))}.`
          : undefined,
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
