import type { CultivationCatalogue } from "@nmi-agro/fdm-core"
import type { ImportFarmStep } from "./schemas"
import { lacksOnlyGrazingCount } from "./grazing-count"
import { withIssue, yearOf } from "./validation"

/** The crop registered for a field in one year in the Dutch crop registration (BRP). */
export interface BrpCrop {
  /** Calendar year in which the crop is the main cultivation. */
  year: number
  /** Catalogue code of the crop, for example `nl_265`. */
  b_lu_catalogue: string
}

/** The properties of a cultivation catalogue entry that {@link applyBrpCultivations} reads. */
export type BrpCatalogueEntry = Pick<
  CultivationCatalogue,
  | "b_lu_catalogue"
  | "b_lu_name"
  | "b_lu_harvestable"
  | "b_lu_croprotation"
  | "b_lu_start_default"
  | "b_date_harvest_default"
  | "b_lu_ya"
>

/**
 * A field and year in which the legacy portal has mowings or grazings while the field has no
 * grassland on those days according to the BRP.
 */
export interface GrasslandConflict {
  /** Id of the field in these steps; it differs between exports. */
  b_id_source: string
  b_name: string | null
  year: number
  /** Catalogue code of the BRP crop of that year, or `null` when there is none. */
  b_lu_catalogue: string | null
  /** Name of the BRP crop of that year, or `null` when there is none. */
  b_lu_name: string | null
  /** Number of mowings in the year on days without grassland. */
  mowings: number
  /** Number of grazings with days without grassland in the year. */
  grazings: number
}

/** Input of {@link applyBrpCultivations}. */
export interface ApplyBrpCultivationsInput {
  steps: ImportFarmStep[]
  /** The BRP crops per field (`b_id_source` of its `addField` step), in any order. */
  crops: ReadonlyMap<string, readonly BrpCrop[]>
  /** The entries of the `brp` catalogue. */
  catalogue: readonly BrpCatalogueEntry[]
  /** The last year that gets a BRP crop. */
  calendar: number
  /**
   * Whether the user confirmed that the field was grassland in the year. Asked for the years with a
   * {@link GrasslandConflict} only; by default no field was.
   */
  isGrassland?: (b_id_source: string, year: number) => boolean
}

/** Grassland code for a field that the user calls grassland and that has no code of its own. */
const DEFAULT_GRASSLAND = "nl_266"
/** Default dates of a crop without them in the catalogue, as in fdm-core. */
const DEFAULT_START = "03-15"
const DEFAULT_END = "09-15"
/** The main cultivation of a year is the one present longest between these days. */
const MAIN_WINDOW_START = "05-15"
const MAIN_WINDOW_END = "07-15"

type StepOf<N extends ImportFarmStep["functionName"]> = Extract<ImportFarmStep, { functionName: N }>

/** A cultivation of a field; dates are `YYYY-MM-DD`. */
interface Placed {
  id: string
  entry: BrpCatalogueEntry
  first: number
  last: number
  start: string
  end: string | null
}

/** A mowing (one day) or grazing, which needs grassland on each of its days. */
interface GrassEvent {
  index: number
  kind: "mowings" | "grazings"
  start: string
  end: string
}

const amsterdamDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" })

function addDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + days)
  return next.toISOString().slice(0, 10)
}

const later = (a: string, b: string) => (a > b ? a : b)
const earlier = (a: string, b: string) => (a < b ? a : b)

/** Whether the crop can be mown and grazed: a grass that is harvested more than once. */
function isGrass(entry: BrpCatalogueEntry | undefined): boolean {
  return entry?.b_lu_croprotation === "grass" && entry.b_lu_harvestable === "multiple"
}

function isAvailable(entry: BrpCatalogueEntry, year: number): boolean {
  return !entry.b_lu_ya || entry.b_lu_ya.length === 0 || entry.b_lu_ya.includes(year)
}

/**
 * The default start of a crop that is the main cultivation of `year`: in the year before when its
 * default falls after 15 July (such as winter wheat), or on 1 January when its code is not
 * available in that year.
 */
function defaultStart(entry: BrpCatalogueEntry, year: number): string {
  const day = entry.b_lu_start_default ?? DEFAULT_START
  const end = entry.b_date_harvest_default ?? DEFAULT_END
  if (day <= MAIN_WINDOW_END && day < end) return `${year}-${day}`
  return isAvailable(entry, year - 1) ? `${year - 1}-${day}` : `${year}-01-01`
}

/** What the steps say about one field. */
interface FieldInput {
  b_id_source: string
  start: string
  end: string | null
  events: GrassEvent[]
  /** Harvest date per year and code of the legacy crops that are harvested once. */
  onceHarvests: Map<string, string>
}

/**
 * Turns the main crop per year into cultivations that don't overlap, in order of their start.
 * Consecutive years of a crop that is not harvested once are one cultivation.
 *
 * @param notGrassland - The years without a grassland, according to the user: grassland of an
 *   earlier year doesn't run on into them.
 */
function placeCultivations(
  field: FieldInput,
  mainCrops: ReadonlyMap<number, BrpCatalogueEntry>,
  lastCatalogueYear: number,
  notGrassland: ReadonlySet<number> = new Set(),
): Placed[] {
  const runs: { entry: BrpCatalogueEntry; first: number; last: number }[] = []
  for (const year of [...mainCrops.keys()].sort((a, b) => a - b)) {
    const entry = mainCrops.get(year) as BrpCatalogueEntry
    const run = runs.at(-1)
    if (
      run?.entry.b_lu_catalogue === entry.b_lu_catalogue &&
      entry.b_lu_harvestable !== "once" &&
      run.last === year - 1
    ) {
      run.last = year
    } else {
      runs.push({ entry, first: year, last: year })
    }
  }

  const placed: Placed[] = []
  for (const { entry, first, last } of runs) {
    let start = defaultStart(entry, first)
    const previous = placed.at(-1)

    if (previous?.entry.b_lu_harvestable === "once") {
      // Sown after the harvest of the previous crop
      start = later(start, addDays(previous.end as string, 1))
    } else if (previous) {
      const yearEnd = `${previous.last}-12-31`
      let end = earlier(yearEnd, addDays(start, -1))
      if (isGrass(previous.entry) && !isGrass(entry)) {
        // Grassland stays until it was last mown or grazed: until the end of the year before a crop
        // that is sown in the autumn, or before the sowing of a crop that is sown in the spring
        const limit =
          start <= yearEnd
            ? yearEnd
            : earlier(addDays(start, -1), `${previous.last + 1}-${MAIN_WINDOW_START}`)
        for (const event of field.events) {
          const year = yearOf(event.end)
          if (event.end <= limit && !notGrassland.has(year) && isAvailable(previous.entry, year)) {
            end = later(end, event.end)
          }
        }
      }
      previous.end = end
      start = later(start, addDays(end, 1))
    }

    let end: string | null = null
    if (entry.b_lu_harvestable === "once") {
      const harvest = field.onceHarvests.get(`${first}|${entry.b_lu_catalogue}`)
      end = `${first}-${entry.b_date_harvest_default ?? DEFAULT_END}`
      if (field.end !== null) end = earlier(end, field.end)
      if (harvest !== undefined && harvest > start) end = harvest
    }
    placed.push({ id: `brp:${field.b_id_source}:${first}`, entry, first, last, start, end })
  }

  // The last crop runs on until the field ends, as long as its code stays available and the user
  // didn't say that it was no grassland in a later year
  const last = placed.at(-1)
  if (last && last.entry.b_lu_harvestable !== "once") {
    const until = field.end === null ? lastCatalogueYear : yearOf(field.end)
    let available = true
    for (let year = last.last + 1; year <= until; year++) {
      available &&= isAvailable(last.entry, year)
      if (isGrass(last.entry) && notGrassland.has(year)) available = false
    }
    last.end = available ? field.end : `${last.last}-12-31`
  }
  return placed
}

/** The days of the event without grassland, as the years they are in; empty when all have it. */
function yearsWithoutGrass(event: GrassEvent, cultivations: Placed[]): number[] {
  const years = new Set<number>()
  const addYears = (from: string, to: string) => {
    for (let year = yearOf(from); year <= yearOf(to); year++) years.add(year)
  }
  let uncovered = event.start
  for (const { entry, start, end } of cultivations) {
    if (!isGrass(entry) || (end !== null && end < uncovered)) continue
    if (start > event.end) break
    if (start > uncovered) addYears(uncovered, addDays(start, -1))
    if (end === null || end >= event.end) return [...years]
    uncovered = addDays(end, 1)
  }
  addYears(uncovered, event.end)
  return [...years]
}

/**
 * Replaces the cultivations of the legacy portal by the main cultivations of the BRP.
 *
 * Every `addCultivation` step is removed. Each field gets the BRP crop of every year in which it is
 * in use between 15 May and 15 July (for grassland: on any day), up to the calendar year, directly
 * after its `addField` step:
 *
 * - A crop that is not harvested once, such as grassland, is one cultivation over consecutive years.
 *   It ends on 31 December of its last year, or before the next crop starts. The last one has no end
 *   date, unless the field ends or its catalogue code is discontinued.
 * - A crop starts on its default date in the catalogue, in the year before when that is after 15
 *   July, such as winter wheat, but never before the previous crop has ended.
 * - A year without a BRP crop, or with a code that is not in the catalogue in that year, stays empty.
 *
 * The harvests go to the BRP crop with the same code in the year of the harvest, and the mowings
 * (harvests of grassland) to the grassland on that day. A harvest without such a crop becomes
 * invalid with "no_matching_cultivation". Of several harvests of a crop that is harvested once, the
 * last step counts.
 *
 * A mowing or grazing on a day without grassland is a conflict, reported per field and year. In the
 * years that `isGrassland` confirms, grassland replaces the BRP crop: with the code that the legacy
 * portal had, or temporary grassland. In the other years the mowing becomes invalid with
 * "no_matching_cultivation" and the grazing with "no_grassland". A grazing that only lacks its number
 * of animals (see {@link lacksOnlyGrazingCount}) counts as a grazing here, and stays invalid.
 *
 * @param input - See {@link ApplyBrpCultivationsInput}.
 * @returns New steps, and every conflict whether `isGrassland` resolved it or not.
 */
export function applyBrpCultivations({
  steps,
  crops,
  catalogue,
  calendar,
  isGrassland = () => false,
}: ApplyBrpCultivationsInput): { steps: ImportFarmStep[]; conflicts: GrasslandConflict[] } {
  const byCode = new Map(catalogue.map((entry) => [entry.b_lu_catalogue, entry]))
  const lastCatalogueYear = Math.max(...catalogue.flatMap((entry) => entry.b_lu_ya ?? []))
  const entryOf = (code: string | null) => (code === null ? undefined : byCode.get(code))

  // The legacy cultivations, which only tell what was harvested and which grassland it was
  const legacy = new Map<string, StepOf<"addCultivation">["arguments"]>()
  const legacyGrassland = new Map<string, StepOf<"addCultivation">["arguments"][]>()
  for (const step of steps) {
    if (step.functionName !== "addCultivation") continue
    const { b_lu_id_source, b_id_source, b_lu_catalogue } = step.arguments
    legacy.set(b_lu_id_source, step.arguments)
    // The export makes up a grassland for mowings without one; that code says nothing
    if (b_id_source === null || step.warnings.includes("missing_grass")) continue
    if (isGrass(entryOf(b_lu_catalogue))) {
      const ofField = legacyGrassland.get(b_id_source) ?? []
      ofField.push(step.arguments)
      legacyGrassland.set(b_id_source, ofField)
    }
  }

  const fields = new Map<string, FieldInput & { b_name: string | null }>()
  for (const step of steps) {
    if (step.functionName !== "addField" || step.status === "invalid") continue
    const { b_id_source, b_name, b_start, b_end } = step.arguments
    fields.set(b_id_source, {
      b_id_source,
      b_name,
      start: amsterdamDate.format(new Date(b_start)),
      end: b_end === null ? null : amsterdamDate.format(new Date(b_end)),
      events: [],
      onceHarvests: new Map(),
    })
  }

  for (const [index, step] of steps.entries()) {
    // A grazing without a number of animals needs grassland too, once the user gives the number
    if (step.status === "invalid" && !lacksOnlyGrazingCount(step)) continue
    if (step.functionName === "addHarvest") {
      const { b_lu_id_source, b_lu_harvest_date: date } = step.arguments
      const cultivation = b_lu_id_source === null ? undefined : legacy.get(b_lu_id_source)
      const field = fields.get(cultivation?.b_id_source ?? "")
      const entry = entryOf(cultivation?.b_lu_catalogue ?? null)
      if (!field || !entry || date === null) continue
      if (isGrass(entry)) {
        field.events.push({ index, kind: "mowings", start: date, end: date })
      } else if (entry.b_lu_harvestable === "once") {
        field.onceHarvests.set(`${yearOf(date)}|${entry.b_lu_catalogue}`, date)
      }
    } else if (step.functionName === "addGrazing") {
      const { b_id_source, l_grazing_start: start, l_grazing_end: end } = step.arguments
      const field = fields.get(b_id_source ?? "")
      if (field && start !== null && end !== null && start <= end) {
        field.events.push({ index, kind: "grazings", start, end })
      }
    }
  }

  /** The grassland for a year that the user calls grassland. */
  const grasslandIn = (b_id_source: string, year: number) => {
    const inPeriod = (from: string, to: string) =>
      legacyGrassland
        .get(b_id_source)
        ?.filter(
          ({ b_lu_start, b_lu_end }) =>
            b_lu_start !== null && b_lu_start <= to && (b_lu_end === null || b_lu_end >= from),
        )
        .map(({ b_lu_catalogue }) => entryOf(b_lu_catalogue))
        .find((entry) => entry !== undefined && isAvailable(entry, year))
    return (
      inPeriod(`${year}-${MAIN_WINDOW_START}`, `${year}-${MAIN_WINDOW_END}`) ??
      inPeriod(`${year}-01-01`, `${year}-12-31`) ??
      entryOf(DEFAULT_GRASSLAND)
    )
  }

  const conflicts: GrasslandConflict[] = []
  const placedByField = new Map<string, Placed[]>()
  const withoutGrassland = new Set<number>()
  for (const field of fields.values()) {
    const { b_id_source } = field
    const mainCrops = new Map<number, BrpCatalogueEntry>()
    for (const { year, b_lu_catalogue } of crops.get(b_id_source) ?? []) {
      const entry = entryOf(b_lu_catalogue)
      if (!entry || year > calendar || !isAvailable(entry, year)) continue
      // Grassland counts for a part of the year too, so it can be mown and grazed in that part
      const [from, to] = isGrass(entry) ? ["01-01", "12-31"] : [MAIN_WINDOW_START, MAIN_WINDOW_END]
      if (field.start > `${year}-${to}`) continue
      if (field.end !== null && field.end < `${year}-${from}`) continue
      mainCrops.set(year, entry)
    }

    let placed = placeCultivations(field, mainCrops, lastCatalogueYear)
    const byYear = new Map<number, GrasslandConflict>()
    for (const event of field.events) {
      for (const year of yearsWithoutGrass(event, placed)) {
        const main = mainCrops.get(year)
        // Nothing to ask in a year with grassland, after the last year that gets a crop, or in which
        // the field is not in use
        if (isGrass(main) || year > calendar || year < yearOf(field.start)) continue
        if (field.end !== null && year > yearOf(field.end)) continue
        const conflict = byYear.get(year) ?? {
          b_id_source,
          b_name: field.b_name,
          year,
          b_lu_catalogue: main?.b_lu_catalogue ?? null,
          b_lu_name: main?.b_lu_name ?? null,
          mowings: 0,
          grazings: 0,
        }
        conflict[event.kind]++
        byYear.set(year, conflict)
      }
    }
    conflicts.push(...[...byYear.values()].sort((a, b) => a.year - b.year))

    const confirmed = [...byYear.keys()].filter((year) => isGrassland(b_id_source, year))
    if (confirmed.length > 0) {
      for (const year of confirmed) {
        const grassland = grasslandIn(b_id_source, year)
        if (grassland) mainCrops.set(year, grassland)
      }
      const denied = new Set([...byYear.keys()].filter((year) => !confirmed.includes(year)))
      placed = placeCultivations(field, mainCrops, lastCatalogueYear, denied)
    }
    placedByField.set(b_id_source, placed)
    for (const event of field.events) {
      if (yearsWithoutGrass(event, placed).length > 0) withoutGrassland.add(event.index)
    }
  }

  /** The BRP cultivation that a harvest of a legacy cultivation belongs to. */
  const cultivationOfHarvest = (index: number, { arguments: harvest }: StepOf<"addHarvest">) => {
    const date = harvest.b_lu_harvest_date
    const cultivation =
      harvest.b_lu_id_source === null ? undefined : legacy.get(harvest.b_lu_id_source)
    if (date === null || !cultivation || withoutGrassland.has(index)) return undefined
    const mown = isGrass(entryOf(cultivation.b_lu_catalogue))
    return placedByField
      .get(cultivation.b_id_source ?? "")
      ?.find(({ entry, start, end }) =>
        mown
          ? isGrass(entry) && start <= date && (end === null || date <= end)
          : entry.b_lu_catalogue === cultivation.b_lu_catalogue &&
            (entry.b_lu_harvestable === "once"
              ? end === date
              : entry.b_lu_harvestable === "multiple" &&
                start <= date &&
                (end === null || date <= end)),
      )
  }

  const replaced = steps.flatMap((step, index): ImportFarmStep[] => {
    if (step.functionName === "addCultivation") return []
    if (step.functionName === "addField") {
      const { b_id_source } = step.arguments
      const placed = step.status === "invalid" ? [] : (placedByField.get(b_id_source) ?? [])
      return [
        step,
        ...placed.map(({ id, entry, start, end }): StepOf<"addCultivation"> => ({
          functionName: "addCultivation",
          status: "valid",
          warnings: [],
          arguments: {
            b_lu_id_source: id,
            b_id_source,
            b_lu_catalogue: entry.b_lu_catalogue,
            b_lu_start: start,
            b_lu_end: end,
            b_lu_variety: null,
            m_cropresidue: null,
          },
        })),
      ]
    }
    if (step.functionName === "addHarvest" && step.status !== "invalid") {
      const cultivation = cultivationOfHarvest(index, step)
      const linked = {
        ...step,
        arguments: { ...step.arguments, b_lu_id_source: cultivation?.id ?? null },
      }
      return [cultivation ? linked : withIssue(linked, "invalid", "no_matching_cultivation")]
    }
    if (step.functionName === "addGrazing" && withoutGrassland.has(index)) {
      return [withIssue(step, "invalid", "no_grassland")]
    }
    return [step]
  })
  return { steps: replaced, conflicts }
}
