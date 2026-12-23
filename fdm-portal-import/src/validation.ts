import {
  type FdmType,
  getAnimalCategoriesFromCatalogues,
  getCultivationsFromCatalogues,
  getFertilizersFromPublicCatalogues,
  getDefaultsForHarvestParameters,
  getMeasuresFromCatalogue,
  P_APP_AMOUNT_MAX,
} from "@nmi-agro/fdm-core"
import { area } from "@turf/area"
import z from "zod"
import type { ImportFarmStep } from "./schemas"
import { handleError, makeError } from "./error"
import { overrideFarmName } from "./util"

/** Thrown when the backend returns something unexpected. */
const InvalidBackendResponseError = makeError(
  500,
  "invalid_backend_response",
  "The legacy portal export service returned an invalid response.",
)

/** Parses the response from the legacy portal export service with the schema. */
export async function parseResponseBody<T>(schema: z.ZodType<T>, response: Response): Promise<T> {
  // The media type is case-insensitive and may have parameters, such as `; charset=utf-8`.
  const mediaType = response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase()
  if (mediaType !== "application/json") {
    throw new InvalidBackendResponseError()
  }

  let parsedBody: unknown
  try {
    parsedBody = await response.json()
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      // This can happen if the body had started arriving and then the request was aborted.
      throw err
    }
    // No cause: the parser error can quote part of the response body.
    throw new InvalidBackendResponseError()
  }

  const body = schema.safeParse(parsedBody)

  if (body.error) {
    throw new InvalidBackendResponseError(undefined, { cause: body.error })
  }

  return body.data
}

type StepName = ImportFarmStep["functionName"]

/** The catalogue steps that every import must contain, each at least once and not `invalid`. */
export const CATALOGUE_STEPS = [
  "enableCultivationCatalogue",
  "enableFertilizerCatalogue",
  "enableMeasureCatalogue",
  "enableAnimalCategoryCatalogue",
] as const satisfies readonly StepName[]

/** One of {@link CATALOGUE_STEPS}. */
export type CatalogueStepName = (typeof CATALOGUE_STEPS)[number]

/**
 * Throws an `invalid_backend_response` error unless every catalogue step is present and not
 * `invalid`. A catalogue step has no arguments, so unlike other steps it can't be marked invalid
 * on its own: an export without it is broken, and the import can't run.
 *
 * @param steps - The import steps.
 * @throws An error with code `invalid_backend_response` naming the missing catalogue steps.
 */
export function assertCatalogueSteps(steps: ImportFarmStep[]): void {
  const present = new Set(
    steps.filter((step) => step.status !== "invalid").map((step) => step.functionName),
  )
  const missing = CATALOGUE_STEPS.filter((name) => !present.has(name))
  if (missing.length > 0) {
    throw new InvalidBackendResponseError(
      `The import steps do not enable every catalogue, missing: ${missing.join(", ")}.`,
    )
  }
}
type StepOf<N extends StepName> = Extract<ImportFarmStep, { functionName: N }>
type StepStatus = ImportFarmStep["status"]

/** Catalogue entries that the validation looks up. Only the fields that are used are required. */
export type ImportCatalogues = {
  cultivations: {
    b_lu_catalogue: string
    b_lu_ya: number[] | null
    b_lu_harvestable: "none" | "once" | "multiple"
  }[]
  fertilizers: { p_id_catalogue: string }[]
  measures: {
    m_id: string
    m_conflicts: string[] | null
    /** Effects per score, to choose between conflicting measures; missing or `null` for none. */
    m_effect_size?: { conditions: unknown[]; impacts: { value: number }[] }[] | null
    /** First day the measure is available (`YYYY-MM-DD`); missing or `null` for no limit. */
    m_available_start?: string | null
    /** Last day the measure is available (`YYYY-MM-DD`, inclusive); missing or `null` for no limit. */
    m_available_end?: string | null
  }[]
  animalCategories: { l_id_category: string }[]
}

/**
 * Soil parameters that an NMI BodemSchat estimate (`a_source` is `nl-other-nmi`) must have. An
 * estimate without them is of no use for the calculations that fall back on it.
 */
export const REQUIRED_ESTIMATE_SOIL_PARAMETERS = [
  "a_som_loi",
  "a_clay_mi",
  "a_silt_mi",
  "a_n_rt",
  "a_ph_cc",
  "b_soiltype_agr",
] as const

/** Source code of NMI BodemSchat estimates. */
const ESTIMATE_SOIL_SOURCE = "nl-other-nmi"

/**
 * Returns a copy of the step with the status and warning applied. `invalid` outranks `corrected`,
 * which outranks `valid`; a warning is never added twice.
 */
export function withIssue<T extends ImportFarmStep>(
  step: T,
  status: Exclude<StepStatus, "valid">,
  warning: string,
): T {
  const nextStatus: StepStatus =
    step.status === "invalid" || status === "invalid" ? "invalid" : "corrected"

  return {
    ...step,
    status: nextStatus,
    warnings: step.warnings.includes(warning) ? step.warnings : [...step.warnings, warning],
  }
}

/** Marks a step with a link to a field invalid and sets the link to null. */
function unlinkField<T extends ImportFarmStep & { arguments: { b_id_source: string | null } }>(
  step: T,
  warning: string,
): T {
  return withIssue(
    { ...step, arguments: { ...step.arguments, b_id_source: null } },
    "invalid",
    warning,
  )
}

/** Applies `fn` to the steps with the given function name and leaves the others as they are. */
function mapSteps<N extends StepName>(
  steps: ImportFarmStep[],
  name: N,
  fn: (step: StepOf<N>) => ImportFarmStep,
): ImportFarmStep[] {
  return steps.map((step) => (step.functionName === name ? fn(step as StepOf<N>) : step))
}

/**
 * Validates whether a farm exists for each derogation and field, a field exists for each cultivation, fertilizer
 * application, soil analysis, grazing and measure, a farm exists for each herd, a herd exists for
 * each grazing and each change of its animals, and a cultivation exists for each harvest. A parent
 * only exists when it comes earlier in the steps, because the steps are run in order, and it is not
 * invalid itself.
 *
 * Entries that fail validation become invalid and the parent ID is set to null. A field,
 * derogation or herd has no nullable farm ID, and an animal change no nullable herd ID, so they
 * only become invalid. Parents are judged on their status as given, so run
 * the other validations first: an invalid cultivation then invalidates its harvests too. A grazing
 * of a herd on a field of another farm becomes invalid with `field_of_other_farm` and keeps both
 * ids.
 *
 * Warnings: `unknown_farm`, `invalid_farm`, `unknown_field`, `invalid_field`, `unknown_herd`,
 * `invalid_herd`, `invalid_cultivation`, `field_of_other_farm`.
 *
 * @param steps - Steps to validate.
 * @returns The steps, with the failing ones replaced by invalid copies.
 */
export function validateImportStepLinkage(steps: ImportFarmStep[]): ImportFarmStep[] {
  const farms = new Map<string, StepStatus>()
  const fields = new Map<string, StepStatus>()
  const cultivations = new Map<string, StepStatus>()
  const herds = new Map<string, StepStatus>()
  // Farm of each field and herd, so a grazing can be checked to stay on one farm.
  const fieldFarms = new Map<string, string>()
  const herdFarms = new Map<string, string>()

  /**
   * Checks the link to a parent; returns the warning when the parent is missing or invalid. A link
   * that an earlier pass already set to null and reported is not reported again, so that running
   * this validation twice gives the same result.
   */
  function check(
    step: ImportFarmStep,
    parents: Map<string, StepStatus>,
    id: string | null,
    kind: string,
  ): string | undefined {
    if (
      id === null &&
      step.status === "invalid" &&
      step.warnings.some((w) => w === `unknown_${kind}` || w === `invalid_${kind}`)
    ) {
      return undefined
    }
    const parent = id === null ? undefined : parents.get(id)
    if (parent === undefined) return `unknown_${kind}`
    if (parent === "invalid") return `invalid_${kind}`
    return undefined
  }

  const result: ImportFarmStep[] = []

  for (const step of steps) {
    let next: ImportFarmStep = step

    switch (step.functionName) {
      case "addFarm":
        farms.set(step.arguments.b_id_farm_source, step.status)
        break
      case "addDerogation": {
        // Like a field, a derogation has no nullable farm id, so it only becomes invalid.
        const warning = check(step, farms, step.arguments.b_id_farm_source, "farm")
        if (warning) next = withIssue(step, "invalid", warning)
        break
      }
      case "addField": {
        const warning = check(step, farms, step.arguments.b_id_farm_source, "farm")
        if (warning) next = withIssue(step, "invalid", warning)
        fields.set(step.arguments.b_id_source, next.status)
        fieldFarms.set(step.arguments.b_id_source, step.arguments.b_id_farm_source)
        break
      }
      case "addCultivation": {
        const warning = check(step, fields, step.arguments.b_id_source, "field")
        if (warning) {
          next = withIssue(
            { ...step, arguments: { ...step.arguments, b_id_source: null } },
            "invalid",
            warning,
          )
        }
        cultivations.set(step.arguments.b_lu_id_source, next.status)
        break
      }
      case "addHarvest": {
        const warning = check(step, cultivations, step.arguments.b_lu_id_source, "cultivation")
        if (warning) {
          next = withIssue(
            { ...step, arguments: { ...step.arguments, b_lu_id_source: null } },
            "invalid",
            // The schema names this warning for harvests whatever is wrong with the cultivation.
            "invalid_cultivation",
          )
        }
        break
      }
      case "addFertilizerApplicationInKgHa":
      case "addMeasure":
      case "addSoilAnalysis": {
        const warning = check(step, fields, step.arguments.b_id_source, "field")
        if (warning) next = unlinkField(step, warning)
        break
      }
      case "addHerd": {
        const warning = check(step, farms, step.arguments.b_id_farm_source, "farm")
        if (warning) next = withIssue(step, "invalid", warning)
        herds.set(step.arguments.l_id_herd_source, next.status)
        herdFarms.set(step.arguments.l_id_herd_source, step.arguments.b_id_farm_source)
        break
      }
      case "addAnimalsToHerd":
      case "removeAnimalsFromHerd": {
        // Like a field, the herd id of an animal change is not nullable, so it only becomes invalid.
        const warning = check(step, herds, step.arguments.l_id_herd_source, "herd")
        if (warning) next = withIssue(step, "invalid", warning)
        break
      }
      case "addGrazing": {
        let grazing: typeof step = step
        const fieldWarning = check(step, fields, step.arguments.b_id_source, "field")
        if (fieldWarning) {
          grazing = withIssue(
            { ...grazing, arguments: { ...grazing.arguments, b_id_source: null } },
            "invalid",
            fieldWarning,
          )
        }
        const herdWarning = check(step, herds, step.arguments.l_id_herd_source, "herd")
        if (herdWarning) {
          grazing = withIssue(
            { ...grazing, arguments: { ...grazing.arguments, l_id_herd_source: null } },
            "invalid",
            herdWarning,
          )
        }
        // fdm-core refuses a herd grazing a field of another farm.
        const { b_id_source, l_id_herd_source } = step.arguments
        if (
          !fieldWarning &&
          !herdWarning &&
          b_id_source !== null &&
          l_id_herd_source !== null &&
          fieldFarms.get(b_id_source) !== herdFarms.get(l_id_herd_source)
        ) {
          grazing = withIssue(grazing, "invalid", "field_of_other_farm")
        }
        next = grazing
        break
      }
      default:
        break
    }

    result.push(next)
  }

  return result
}

/** Calendar year of a `YYYY-MM-DD` date. */
export function yearOf(date: string): number {
  return Number.parseInt(date.slice(0, 4), 10)
}

/**
 * Replaces the default farm name of the legacy portal ("Farm 1", ignoring case and surrounding
 * whitespace) with the default farm name of FDM. The step is marked `corrected` with
 * `default_name_overridden`. Other names are kept.
 */
export function validateImportedFarms(steps: ImportFarmStep[]): ImportFarmStep[] {
  return mapSteps(steps, "addFarm" as const, (step) => {
    const overriddenName = overrideFarmName(step.arguments.b_name_farm)
    if (overriddenName !== step.arguments.b_name_farm) {
      return withIssue(
        { ...step, arguments: { ...step.arguments, b_name_farm: overriddenName } },
        "corrected",
        "default_name_overridden",
      )
    }

    return step
  })
}

/**
 * Keeps the largest part of each field that consists of several separate parts (a MultiPolygon),
 * because fdm-core stores one polygon per field. The step is marked `corrected`, with
 * `field_parts_dropped` when parts were left out. Other fields are kept.
 */
export function validateImportedFields(steps: ImportFarmStep[]): ImportFarmStep[] {
  return mapSteps(steps, "addField", (step) => {
    const { b_geometry } = step.arguments
    if (b_geometry?.type !== "MultiPolygon" || b_geometry.coordinates.length === 0) return step

    const [largest, ...others] = b_geometry.coordinates
      .map((coordinates) => ({ type: "Polygon" as const, coordinates }))
      .sort((x, y) => area(y) - area(x))
    const next = { ...step, arguments: { ...step.arguments, b_geometry: largest } }
    return others.length > 0 ? withIssue(next, "corrected", "field_parts_dropped") : next
  })
}

/**
 * Validates that each cultivation exists in the catalogue, that its end date is after its start
 * date and that the catalogue entry is available (`b_lu_ya`) in each year of the cultivation.
 * An entry without `b_lu_ya` is available in every year.
 *
 * Entries with an unknown catalogue code become invalid and "unknown_cultivation" is added to their
 * warnings. Entries whose end date is not after the start date become invalid and
 * "invalid_end_date" is added. Entries that are not available in each of their years become invalid and
 * "cultivation_not_valid_in_year" is added.
 *
 * @param steps - Steps to validate.
 * @param catalogue - Cultivation catalogue entries (the `brp` catalogue).
 * @returns The steps, with the failing cultivations replaced by invalid copies.
 */
export function validateImportedCultivations(
  steps: ImportFarmStep[],
  catalogue: ImportCatalogues["cultivations"],
): ImportFarmStep[] {
  const byCode = new Map(catalogue.map((entry) => [entry.b_lu_catalogue, entry]))

  return mapSteps(steps, "addCultivation", (step) => {
    const { b_lu_catalogue, b_lu_start, b_lu_end } = step.arguments
    // A missing code or start date has been reported by the export when the step is invalid.
    const entry = b_lu_catalogue === null ? undefined : byCode.get(b_lu_catalogue)

    if (!entry) return withIssue(step, "invalid", "unknown_cultivation")

    let next = step
    if (b_lu_start === null) return next

    // fdm-core requires the end date to be after the start date.
    if (b_lu_end !== null && b_lu_end <= b_lu_start) {
      next = withIssue(next, "invalid", "invalid_end_date")
    }

    const startYear = yearOf(b_lu_start)
    const endYear = b_lu_end !== null && b_lu_end > b_lu_start ? yearOf(b_lu_end) : startYear
    const years = entry.b_lu_ya

    if (years && years.length > 0) {
      // Every year of the cultivation is listed when the distinct listed years within the period
      // are as many as the years of the period. This does not iterate over the period.
      const listed = new Set(years.filter((year) => year >= startYear && year <= endYear))
      if (listed.size !== endYear - startYear + 1) {
        next = withIssue(next, "invalid", "cultivation_not_valid_in_year")
      }
    }

    return next
  })
}

/**
 * Sets the end date of each cultivation that can only be harvested once and that has its own
 * harvest step to the date of that harvest, because the cultivation ends on that date when it is
 * imported: the runner replaces the harvest that fdm-core adds on the end date with the harvest
 * step, which ends the cultivation. When a cultivation has several harvest steps, the last one
 * replaces the others.
 *
 * Only a harvest that is not invalid, has a date and comes after its cultivation counts, so the end
 * date only follows a harvest that will be imported. When the harvest date differs from the end
 * date, the cultivation becomes corrected and "cultivation_ended_by_harvest" is added to its
 * warnings. Cultivations that are invalid or have an unknown catalogue code are left as they are.
 *
 * A harvest dated before the start date of its cultivation (of any kind) becomes invalid and
 * "invalid_harvest_date" is added, because fdm-core refuses it. It does not count for the end date:
 * when no other harvest of the cultivation counts, the end date is kept.
 *
 * Run it before {@link validateImportedCultivations}, so the end date that this sets is checked
 * against the start date and the available years of the cultivation.
 *
 * @param steps - Steps to validate.
 * @param catalogue - Cultivation catalogue entries (the `brp` catalogue).
 * @returns The steps, with the cultivations that end on another date replaced by corrected copies
 *   and the harvests before their cultivation by invalid copies.
 */
export function validateImportedHarvests(
  steps: ImportFarmStep[],
  catalogue: ImportCatalogues["cultivations"],
): ImportFarmStep[] {
  const harvestable = new Map(
    catalogue.map((entry) => [entry.b_lu_catalogue, entry.b_lu_harvestable]),
  )

  // Start date of each cultivation, by its id.
  const starts = new Map<string, string | null>()
  // Position of each cultivation that is harvested once, by its id.
  const once = new Map<string, number>()
  // Date of the last harvest step per position of such a cultivation.
  const harvestDates = new Map<number, string>()
  // Positions of the harvests dated before the start of their cultivation.
  const tooEarly = new Set<number>()

  for (const [index, step] of steps.entries()) {
    if (step.status === "invalid") continue

    if (step.functionName === "addCultivation") {
      const { b_lu_id_source, b_lu_catalogue, b_lu_start } = step.arguments
      starts.set(b_lu_id_source, b_lu_start)
      if (b_lu_catalogue !== null && harvestable.get(b_lu_catalogue) === "once") {
        once.set(b_lu_id_source, index)
      }
    } else if (step.functionName === "addHarvest") {
      const { b_lu_id_source, b_lu_harvest_date } = step.arguments
      if (b_lu_id_source === null || b_lu_harvest_date === null) continue

      // fdm-core refuses a harvest before the start of its cultivation.
      const start = starts.get(b_lu_id_source)
      if (start != null && b_lu_harvest_date < start) {
        tooEarly.add(index)
        continue
      }

      const cultivation = once.get(b_lu_id_source)
      if (cultivation !== undefined) harvestDates.set(cultivation, b_lu_harvest_date)
    }
  }

  return steps.map((step, index) => {
    if (tooEarly.has(index)) return withIssue(step, "invalid", "invalid_harvest_date")

    const harvestDate = harvestDates.get(index)
    if (
      harvestDate === undefined ||
      step.functionName !== "addCultivation" ||
      step.arguments.b_lu_end === harvestDate
    ) {
      return step
    }

    return withIssue(
      { ...step, arguments: { ...step.arguments, b_lu_end: harvestDate } },
      "corrected",
      "cultivation_ended_by_harvest",
    )
  })
}

/**
 * Fills in the harvest parameters that a harvest leaves `null` with the defaults of its
 * cultivation in the catalogue, as fdm-core's `getDefaultsForHarvestParameters` derives them from
 * the catalogue's yield and dry matter content. A parameter that the harvest has is kept.
 *
 * Only harvests that are not invalid and whose cultivation comes earlier in the steps, is not
 * invalid and has a catalogue code in the catalogue are filled in; the others are left as they
 * are. The status and warnings of a harvest don't change: the defaults are what fdm-app also
 * proposes for a new harvest. Run {@link validateImportStepLinkage} and
 * {@link validateImportedCultivations} first, so harvests that won't be imported are skipped.
 *
 * @param steps - Steps to fill in.
 * @param catalogue - Cultivation catalogue entries (the `brp` catalogue).
 * @returns The steps, with the harvests that got a default replaced by filled-in copies.
 */
export function fillImportedHarvestDefaults(
  steps: ImportFarmStep[],
  catalogue: Parameters<typeof getDefaultsForHarvestParameters>[1],
): ImportFarmStep[] {
  const known = new Set(catalogue.map((entry) => entry.b_lu_catalogue))
  // Catalogue code of each cultivation that is not invalid, by its id.
  const codes = new Map<string, string>()
  // Default harvest parameters per catalogue code, computed once per code.
  const defaultsByCode = new Map<string, Record<string, number>>()

  return steps.map((step) => {
    if (step.status === "invalid") return step

    if (step.functionName === "addCultivation") {
      const { b_lu_id_source, b_lu_catalogue } = step.arguments
      if (b_lu_catalogue !== null && known.has(b_lu_catalogue)) {
        codes.set(b_lu_id_source, b_lu_catalogue)
      }
      return step
    }
    if (step.functionName !== "addHarvest") return step

    const code =
      step.arguments.b_lu_id_source === null ? undefined : codes.get(step.arguments.b_lu_id_source)
    if (code === undefined) return step

    let defaults = defaultsByCode.get(code)
    if (!defaults) {
      defaults = getDefaultsForHarvestParameters(code, catalogue) as Record<string, number>
      defaultsByCode.set(code, defaults)
    }

    const properties: Record<string, number | null> = { ...step.arguments.properties }
    let filled = false
    for (const [parameter, value] of Object.entries(defaults)) {
      if (properties[parameter] == null && value != null) {
        properties[parameter] = value
        filled = true
      }
    }
    if (!filled) return step

    return {
      ...step,
      arguments: {
        ...step.arguments,
        properties: properties as StepOf<"addHarvest">["arguments"]["properties"],
      },
    }
  })
}

/**
 * Validates that each fertilizer exists in the catalogue and that the applied amount in kg/ha is
 * greater than 0 and at most 100000 kg/ha (the maximum that fdm-core accepts).
 *
 * Entries that have an unknown fertilizer become invalid and "unknown_fertilizer" is added to
 * their warnings. Entries with an amount that is missing, not a finite number or not greater than
 * 0 become invalid and "invalid_amount" is added.
 *
 * Entries that have an amount above the maximum become corrected, "amount_too_high" is added and
 * the amount is set to 100000 kg/ha.
 *
 * @param steps - Steps to validate.
 * @param catalogue - Fertilizer catalogue entries (the `baat` catalogue).
 * @returns The steps, with the failing applications replaced by invalid or corrected copies.
 */
export function validateImportedFertilizerApplications(
  steps: ImportFarmStep[],
  catalogue: ImportCatalogues["fertilizers"],
): ImportFarmStep[] {
  const codes = new Set(catalogue.map((entry) => entry.p_id_catalogue))

  return mapSteps(steps, "addFertilizerApplicationInKgHa", (step) => {
    const { p_id_catalogue, p_app_amount: amount } = step.arguments

    if (p_id_catalogue === null || !codes.has(p_id_catalogue)) {
      return withIssue(step, "invalid", "unknown_fertilizer")
    }
    if (amount === null || !Number.isFinite(amount) || !(amount > 0)) {
      return withIssue(step, "invalid", "invalid_amount")
    }
    if (amount <= P_APP_AMOUNT_MAX) return step

    return withIssue(
      { ...step, arguments: { ...step.arguments, p_app_amount: P_APP_AMOUNT_MAX } },
      "corrected",
      "amount_too_high",
    )
  })
}

/**
 * The end date of a measure as fdm-core reads it: an end date on 1 January is the last day of the
 * year before, so a measure that ends on 1 January doesn't overlap one that starts that day.
 */
function measureEnd(m_end: string): string {
  if (m_end.slice(5) !== "01-01") return m_end
  return `${String(yearOf(m_end) - 1).padStart(4, "0")}-12-31`
}

/** Outcome of {@link clipToAvailability}. */
type MeasureAvailabilityCheck =
  | { kind: "available" }
  | { kind: "clipped"; m_start: string; m_end: string | null }
  | { kind: "not_available" }

/**
 * Compares the period of a measure with the availability period of its catalogue entry. Both
 * periods include their first and last day; a missing date means no limit on that side. `m_end`
 * is read as fdm-core reads it (see {@link measureEnd}).
 *
 * @returns `available` when the measure lies within the availability period, `clipped` with the
 *   part of the period that does when only part of it does, and `not_available` otherwise.
 */
function clipToAvailability(
  m_start: string,
  m_end: string | null,
  availability: ImportCatalogues["measures"][number],
): MeasureAvailabilityCheck {
  const from = availability.m_available_start ?? null
  const until = availability.m_available_end ?? null
  const end = m_end === null ? null : measureEnd(m_end)

  // An availability period that ends before it starts is empty, as in fdm-core.
  if (from !== null && until !== null && from > until) return { kind: "not_available" }
  // Dates are YYYY-MM-DD, so they compare as strings.
  const overlaps =
    (until === null || m_start <= until) && (from === null || end === null || end >= from)
  if (!overlaps) return { kind: "not_available" }

  const startsEarly = from !== null && m_start < from
  const endsLate = until !== null && (end === null || end > until)
  if (!startsEarly && !endsLate) return { kind: "available" }

  const clippedStart = startsEarly ? from : m_start
  const clippedEnd = endsLate ? until : m_end
  // An end date on 1 January ends the year before, so a clipped period can end before it starts
  // (a measure available up to and including 1 January only). fdm-core can't record that day.
  if (clippedEnd !== null && measureEnd(clippedEnd) < clippedStart) {
    return { kind: "not_available" }
  }
  return { kind: "clipped", m_start: clippedStart, m_end: clippedEnd }
}

/**
 * Validates that each measure exists in the catalogue, that it has a start date that is not after
 * its end date, and that it doesn't conflict with measures on the same field.
 *
 * Entries that have an unknown measure become invalid and "unknown_measure" is added to their
 * warnings. Entries without a start date become invalid and "missing_start_date" is added. Entries
 * that end before they start become invalid and "invalid_end_date" is added.
 *
 * Entries whose period doesn't overlap the availability period of the measure in the catalogue,
 * such as those of a withdrawn measure, are left as they are: they are imported as history and
 * don't count in the scores. Entries whose period overlaps it only in part become corrected: their
 * start and end dates are clipped to the availability period and "measure_time_period_clipped" is
 * added. An entry without end date is clipped to the last day of availability when the measure has
 * one.
 *
 * Of entries that conflict with each other (one lists the other in `m_conflicts`, or both are the
 * same measure) while both are applied on a common day, the one with the most effect is kept: the
 * largest sum of its base effects on the scores in the catalogue (see {@link getBaseEffect}). With
 * the same effect, the first one is kept, so of a measure that was recorded twice one remains. The
 * others are marked invalid and "conflicting_measure" is added to their warnings. An entry that is not available in its period
 * conflicts only with the same measure, because it doesn't count. An entry without end date is
 * applied until the end of time. As in fdm-core, an end date on 1 January counts as 31 December of
 * the year before. Measures that are already invalid, or that have no field, don't take part, so run
 * {@link validateImportStepLinkage} first to leave out the measures of a missing or invalid field.
 *
 * @param steps - Steps to validate.
 * @param catalogue - Measure catalogue entries.
 * @returns The steps, with the failing measures replaced by invalid copies and the clipped
 *   measures by corrected copies.
 */
export function validateImportedMeasures(
  steps: ImportFarmStep[],
  catalogue: ImportCatalogues["measures"],
): ImportFarmStep[] {
  const byId = new Map(catalogue.map((entry) => [entry.m_id, entry]))

  const checked = mapSteps(steps, "addMeasure", (step) => {
    const { m_id_catalogue, m_start, m_end } = step.arguments
    const entry = m_id_catalogue === null ? undefined : byId.get(m_id_catalogue)
    let next = step
    if (entry === undefined) {
      next = withIssue(next, "invalid", "unknown_measure")
    }
    if (m_start === null) {
      next = withIssue(next, "invalid", "missing_start_date")
    } else if (m_end !== null && measureEnd(m_end) < m_start) {
      next = withIssue(next, "invalid", "invalid_end_date")
    }
    // The period can only be compared with the availability when both are sound.
    if (entry === undefined || m_start === null || next.warnings.includes("invalid_end_date")) {
      return next
    }

    const availability = clipToAvailability(m_start, m_end, entry)
    if (availability.kind === "clipped") {
      return withIssue(
        {
          ...next,
          arguments: {
            ...next.arguments,
            m_start: availability.m_start,
            m_end: availability.m_end,
          },
        },
        "corrected",
        "measure_time_period_clipped",
      )
    }
    return next
  })

  /** A measure that can still conflict; `end` is already adjusted with {@link measureEnd}. */
  type Candidate = {
    id: string
    start: string
    end: string | null
    available: boolean
    effect: number
  }

  // The measures per field that can still conflict, by position in the steps.
  const perField = new Map<string, Map<number, Candidate>>()
  for (const [index, step] of checked.entries()) {
    if (step.functionName !== "addMeasure" || step.status === "invalid") continue
    const { b_id_source, m_id_catalogue, m_start, m_end } = step.arguments
    if (b_id_source === null || m_id_catalogue === null || m_start === null) continue
    const entry = byId.get(m_id_catalogue)
    if (entry === undefined) continue
    const candidates = perField.get(b_id_source) ?? new Map<number, Candidate>()
    candidates.set(index, {
      id: m_id_catalogue,
      start: m_start,
      end: m_end === null ? null : measureEnd(m_end),
      available: clipToAvailability(m_start, m_end, entry).kind !== "not_available",
      effect: getBaseEffect(entry),
    })
    perField.set(b_id_source, candidates)
  }

  /**
   * Whether two candidates conflict and are applied on a common day. The same measure conflicts
   * with itself, because fdm-core refuses the same measure twice on a field in overlapping periods.
   * Different measures conflict only when both are available, because only then both count.
   */
  function conflict(x: Candidate, y: Candidate): boolean {
    const listed =
      x.id === y.id ||
      (x.available &&
        y.available &&
        ((byId.get(x.id)?.m_conflicts ?? []).includes(y.id) ||
          (byId.get(y.id)?.m_conflicts ?? []).includes(x.id)))
    if (!listed) return false
    // Dates are YYYY-MM-DD, so they compare as strings. Both ends are inclusive.
    return (x.end === null || y.start <= x.end) && (y.end === null || x.start <= y.end)
  }

  // Per field, the measures with the most effect go first (the sort keeps the order of the steps for
  // the same effect); a measure that conflicts with one that is kept already is dropped.
  const dropped = new Set<number>()
  for (const candidates of perField.values()) {
    const kept: Candidate[] = []
    for (const [index, candidate] of [...candidates].sort(([, x], [, y]) => y.effect - x.effect)) {
      if (kept.some((other) => conflict(candidate, other))) dropped.add(index)
      else kept.push(candidate)
    }
  }

  return checked.map((step, index) =>
    dropped.has(index) ? withIssue(step, "invalid", "conflicting_measure") : step,
  )
}

/**
 * Sums the base effects of a measure on all scores in the catalogue. The effects that only apply
 * under conditions, such as a soil type or phosphate status, are left out, because these are not
 * known yet during the import.
 */
function getBaseEffect(entry: ImportCatalogues["measures"][number]): number {
  return (entry.m_effect_size ?? [])
    .filter((block) => block.conditions.length === 0)
    .flatMap((block) => block.impacts)
    .reduce((sum, impact) => sum + impact.value, 0)
}

/**
 * Validates that each herd's animal category exists in the catalogue.
 *
 * Entries that have an unknown category catalogue code are marked invalid and
 * "unknown_cattle_type" is added to their warnings. Run {@link validateImportStepLinkage}
 * afterwards to invalidate the grazings and animal changes of such a herd.
 *
 * @param steps - Steps to validate.
 * @param catalogue - Animal category catalogue entries (the `rvo` catalogue).
 * @returns The steps, with the herds with an unknown category replaced by invalid copies.
 */
export function validateImportedHerds(
  steps: ImportFarmStep[],
  catalogue: ImportCatalogues["animalCategories"],
): ImportFarmStep[] {
  const ids = new Set(catalogue.map((entry) => entry.l_id_category))

  return mapSteps(steps, "addHerd", (step) =>
    ids.has(step.arguments.l_id_category)
      ? step
      : withIssue(step, "invalid", "unknown_cattle_type"),
  )
}

/**
 * Validates that each NMI BodemSchat estimate has the required parameters
 * ({@link REQUIRED_ESTIMATE_SOIL_PARAMETERS}). Analyses from other sources are not checked: a
 * laboratory reports the parameters it measured.
 *
 * Entries that have missing parameters are marked invalid and "missing_soil_parameter" is added to
 * their warnings.
 *
 * @param steps - Steps to validate.
 * @returns The steps, with the incomplete estimates replaced by invalid copies.
 */
export function validateImportedSoilAnalyses(steps: ImportFarmStep[]): ImportFarmStep[] {
  return mapSteps(steps, "addSoilAnalysis", (step) => {
    if (step.arguments.a_source !== ESTIMATE_SOIL_SOURCE) return step

    const missing = REQUIRED_ESTIMATE_SOIL_PARAMETERS.some(
      (parameter) => step.arguments[parameter] == null,
    )
    return missing ? withIssue(step, "invalid", "missing_soil_parameter") : step
  })
}

/**
 * Validates the steps of an export against the FDM catalogues, and the links between the steps.
 * Nothing is thrown for invalid data: the steps are marked `invalid` or `corrected`, with a
 * warning, so the user can review them. The exception is a missing catalogue step, which no step
 * can be marked for: then an `invalid_backend_response` error is thrown. A harvest parameter that a harvest leaves `null` gets the
 * default of its cultivation in the `brp` catalogue (see {@link fillImportedHarvestDefaults}).
 *
 * The fertilizers are checked against the whole `baat` catalogue, which the import enables on the
 * new farm, also when the principal has no farm with that catalogue yet.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with
 * {@link createFdmServer} of fdm-core.
 * @param _principal_id - The user who imports the farm. The checks only read catalogues, which are
 *   the same for every principal, so they don't depend on it.
 * @param steps - The steps of the export.
 * @returns A copy of the validated steps array, in the same order.
 * @throws An error with code `invalid_backend_response` if the steps don't enable every
 *   catalogue.
 */
export async function revalidateImportSteps(
  fdm: FdmType,
  _principal_id: string,
  steps: ImportFarmStep[],
): Promise<ImportFarmStep[]> {
  try {
    assertCatalogueSteps(steps)

    const [cultivations, fertilizers, measures, animalCategories] = await Promise.all([
      getCultivationsFromCatalogues(fdm, ["brp"]),
      // The import enables this catalogue on the new farm, which doesn't exist yet.
      getFertilizersFromPublicCatalogues(fdm, ["baat"]),
      getMeasuresFromCatalogue(fdm),
      getAnimalCategoriesFromCatalogues(fdm, ["rvo"]),
    ])

    // Independent of the other checks.
    let result = validateImportedFarms(steps)
    result = validateImportedFields(result)
    // Before the cultivations, so the cultivation check sees the end date that the harvests give.
    result = validateImportedHarvests(result, cultivations)
    result = validateImportedCultivations(result, cultivations)
    result = validateImportedFertilizerApplications(result, fertilizers)
    // Before the measures, so a measure of a missing, later or invalid field can't conflict.
    result = validateImportStepLinkage(result)
    result = validateImportedMeasures(result, measures)
    result = validateImportedHerds(result, animalCategories)
    result = validateImportedSoilAnalyses(result)

    // So that a parent that was invalidated above invalidates its children.
    result = validateImportStepLinkage(result)

    // Last, so only the harvests that will be imported get the defaults.
    return fillImportedHarvestDefaults(result, cultivations)
  } catch (err) {
    throw handleError(err, "Exception for revalidateImportSteps")
  }
}
