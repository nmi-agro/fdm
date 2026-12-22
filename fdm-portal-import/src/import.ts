import {
  addCultivation,
  addDerogation,
  addFarm,
  addField,
  addFertilizer,
  addAnimalsToHerd,
  addFertilizerApplicationInKgHa,
  addGrazing,
  addHarvest,
  addHerd,
  addMeasure,
  addMeasureWithAvailabilityUnchecked,
  addSoilAnalysis,
  enableAnimalCategoryCatalogue,
  enableCultivationCatalogue,
  enableFertilizerCatalogue,
  enableMeasureCatalogue,
  type FdmType,
  getCultivation,
  getFertilizersFromCatalogue,
  getHarvests,
  getMeasureFromCatalogue,
  removeAnimalsFromHerd,
  removeHarvest,
} from "@nmi-agro/fdm-core"
import { handleError } from "./error"
import { type ImportFarmStep, soilParameterDescriptions } from "./schemas"
import {
  assertCatalogueSteps,
  CATALOGUE_STEPS,
  type CatalogueStepName,
  isInactiveMeasure,
} from "./validation"

/** Cultivation catalogue that the `enableCultivationCatalogue` step enables. */
const CULTIVATION_CATALOGUE = "brp"
/** Fertilizer catalogue that the `enableFertilizerCatalogue` step enables. */
const FERTILIZER_CATALOGUE = "baat"
/** Measure catalogue that the `enableMeasureCatalogue` step enables. */
const MEASURE_CATALOGUE = "bln"
/** Animal category catalogue that the `enableAnimalCategoryCatalogue` step enables. */
const ANIMAL_CATEGORY_CATALOGUE = "rvo"

/** What happened to one step. */
export type ImportStepResult = {
  /** Position of the step in the given steps. */
  index: number
  functionName: ImportFarmStep["functionName"]
  /** `imported`: the step ran. `skipped`: the step was not run, see `reason`. */
  outcome: "imported" | "skipped"
  /** Created resource ID */
  resource_id?: string
  /**
   * Why the step was skipped: `invalid` when its status is invalid, `missing_parent` when the
   * farm, field, cultivation or herd it belongs to was not imported.
   */
  reason?: string
}

/** Outcome of {@link runImportSteps}. */
export type RunImportStepsResult = {
  /** Ids of the new FDM farms, in the order of their `addFarm` steps. */
  b_id_farms: string[]
  /** One entry per given step, in the same order. */
  results: ImportStepResult[]
}

/** Progress of {@link runImportSteps}, reported after each step that runs. */
export type ImportProgress = {
  /** Number of steps handled so far, imported or skipped because their parent is missing. */
  completed: number
  /** Number of steps that will run: all steps that are not `invalid`. */
  total: number
}

/** Receives the progress of {@link runImportSteps}. */
export type OnImportProgress = (progress: ImportProgress) => void

/** Thrown inside a step when the thing it belongs to has not been imported. */
class MissingParentError extends Error {}

/** Thrown inside a step when an argument that is only `null` on invalid steps is `null`. */
class MissingArgumentError extends Error {}

/** Returns the value, or throws when it is `null`. */
function required<T>(value: T | null | undefined, name: string): T {
  if (value === null || value === undefined) {
    throw new MissingArgumentError(`Argument ${name} is missing.`)
  }
  return value
}

/** Looks up what an earlier step created. */
function created<T>(map: Map<string, T>, id: string | null, kind: string): T {
  const value = id === null ? undefined : map.get(id)
  if (value === undefined) throw new MissingParentError(`The ${kind} was not imported.`)
  return value
}

/** Drops the entries that are `null` or `undefined`, so fdm-core falls back on its defaults. */
function withoutNulls<T extends Record<string, unknown>>(record: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => value !== null && value !== undefined),
  ) as Partial<T>
}

/**
 * Runs the import steps in fdm-core, in the given order, and links the steps through the
 * obfuscated ids of the export.
 *
 * All steps run in one database transaction: either the whole import is committed, or nothing is.
 *
 * Only `valid` and `corrected` steps are run, so if you really want to have some invalid entries
 * imported, change them to `corrected` first. A step is skipped when something it belongs to
 * (its farm, field, cultivation or herd) was not imported, for example because that step was
 * invalid. Any other error, such as fdm-core rejecting a step or a required argument that is
 * `null`, aborts the import and rolls the transaction back.
 *
 * Not every argument that fdm-core needs is in the steps:
 *
 * - The catalogue steps have no arguments. They enable the `brp` cultivation, `baat`
 *   fertilizer, `bln` measure and `rvo` animal category catalogues on every farm of the import as
 *   the farm is added, wherever the catalogue step is placed in the steps. All four must be
 *   present and not `invalid`, or nothing is run (code `invalid_backend_response`).
 * - Each farm gets every fertilizer of its enabled fertilizer catalogues as it is added, as a
 *   farm created in fdm-app does. A fertilizer application applies the farm's fertilizer with
 *   that catalogue code; it is skipped when the farm has no such fertilizer.
 * - A harvest of a cultivation that is harvested once first removes the harvest that fdm-core
 *   added on the end date of the cultivation, or an earlier harvest step. The cultivation then
 *   ends on the date of this harvest.
 * - A measure that was set to inactive in the catalogue (its availability ends before 1980) is
 *   recorded without checking its availability, with `addMeasureWithAvailabilityUnchecked`.
 * - Dates in `YYYY-MM-DD` format are read as midnight UTC.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be
 *   created with {@link createFdmServer} of fdm-core.
 * @param principal_id - The user who imports the farm. The user becomes the owner of the farm.
 * @param steps - The import steps after the user has verified them. Their ids only need to be
 *   consistent within these steps.
 * @param onProgress - Optional. Called after each step that runs, so a caller can show progress.
 *   The progress is reported inside the transaction: the import can still fail and roll back
 *   after the last call.
 * @returns The ids of the new farms and the outcome of each step.
 * @throws An error with code `invalid_backend_response` if the steps do not enable every
 *   catalogue. Otherwise if
 *   a step fails or the steps do not add a farm; the error names the step. Nothing has been
 *   imported then.
 */
export async function runImportSteps(
  fdm: FdmType,
  principal_id: string,
  steps: ImportFarmStep[],
  onProgress?: OnImportProgress,
): Promise<RunImportStepsResult> {
  try {
    return await fdm.transaction((tx) =>
      runImportStepsInTransaction(tx, principal_id, steps, onProgress),
    )
  } catch (err) {
    throw handleError(err, "Exception for runImportSteps")
  }
}

/**
 * Runs the steps with the given database handle, which is a transaction. The functions of
 * fdm-core that open their own transaction become savepoints inside it.
 */
async function runImportStepsInTransaction(
  fdm: FdmType,
  principal_id: string,
  steps: ImportFarmStep[],
  onProgress?: OnImportProgress,
): Promise<RunImportStepsResult> {
  const farms = new Map<string, string>()
  const fields = new Map<string, { b_id: string; b_id_farm: string; b_start: Date }>()
  const cultivations = new Map<string, string>()
  const herds = new Map<string, { l_id_herd: string }>()
  const fertilizers = new Map<string, string>()
  /** Ids of the new farms, in the order they were added. */
  const farmIds: string[] = []

  /** How each catalogue step, which has no arguments, enables its catalogue on a farm. */
  const enablers = {
    enableCultivationCatalogue: (b_id_farm: string) =>
      enableCultivationCatalogue(fdm, principal_id, b_id_farm, CULTIVATION_CATALOGUE),
    enableFertilizerCatalogue: (b_id_farm: string) =>
      enableFertilizerCatalogue(fdm, principal_id, b_id_farm, FERTILIZER_CATALOGUE),
    enableMeasureCatalogue: (b_id_farm: string) =>
      enableMeasureCatalogue(fdm, principal_id, b_id_farm, MEASURE_CATALOGUE),
    enableAnimalCategoryCatalogue: (b_id_farm: string) =>
      enableAnimalCategoryCatalogue(fdm, principal_id, b_id_farm, ANIMAL_CATEGORY_CATALOGUE),
  } satisfies Record<CatalogueStepName, (b_id_farm: string) => Promise<void>>

  // Every catalogue step must be there, also when the steps were not revalidated. They are all
  // enabled on each farm as it is added, so a step that needs a catalogue (a measure, for
  // example) finds it enabled wherever the catalogue step is placed, and a catalogue step given
  // twice enables its catalogue only once per farm.
  assertCatalogueSteps(steps)

  async function run(step: ImportFarmStep): Promise<string | undefined> {
    switch (step.functionName) {
      case "addFarm": {
        const a = step.arguments
        const b_id_farm = await addFarm(
          fdm,
          principal_id,
          a.b_name_farm,
          a.b_businessid_farm,
          a.b_address_farm,
          a.b_postalcode_farm,
        )
        farms.set(a.b_id_farm_source, b_id_farm)
        farmIds.push(b_id_farm)
        for (const catalogue of CATALOGUE_STEPS) await enablers[catalogue](b_id_farm)

        // Like a farm created in fdm-app, the farm starts with every fertilizer of its enabled
        // catalogues. One at a time: they share the connection of the transaction.
        for (const { p_id_catalogue } of await getFertilizersFromCatalogue(
          fdm,
          principal_id,
          b_id_farm,
        )) {
          const p_id = await addFertilizer(fdm, principal_id, p_id_catalogue, b_id_farm, null, null)
          fertilizers.set(`${b_id_farm}|${p_id_catalogue}`, p_id)
        }
        return b_id_farm
      }
      case "addDerogation": {
        const a = step.arguments
        return await addDerogation(
          fdm,
          principal_id,
          created(farms, a.b_id_farm_source, "farm"),
          a.b_derogation_year,
        )
      }
      case "enableCultivationCatalogue":
      case "enableFertilizerCatalogue":
      case "enableMeasureCatalogue":
      case "enableAnimalCategoryCatalogue":
        // Already enabled on every farm when it was added, see `addFarm`.
        return undefined
      case "addField": {
        const a = step.arguments
        const b_id_farm = created(farms, a.b_id_farm_source, "farm")
        const b_start = new Date(a.b_start)
        const b_id = await addField(
          fdm,
          principal_id,
          b_id_farm,
          a.b_name ?? "",
          a.b_id_source_rvo,
          required(a.b_geometry, "b_geometry") as never,
          b_start,
          a.b_acquiring_method,
          a.b_end === null ? undefined : new Date(a.b_end),
          a.b_bufferstrip,
        )
        fields.set(a.b_id_source, { b_id, b_id_farm, b_start })
        return b_id
      }
      case "addCultivation": {
        const a = step.arguments
        const field = created(fields, a.b_id_source, "field")
        const b_lu = await addCultivation(
          fdm,
          principal_id,
          required(a.b_lu_catalogue, "b_lu_catalogue"),
          field.b_id,
          new Date(required(a.b_lu_start, "b_lu_start")),
          a.b_lu_end === null ? undefined : new Date(a.b_lu_end),
          a.m_cropresidue,
          a.b_lu_variety ?? undefined,
        )
        cultivations.set(a.b_lu_id_source, b_lu)
        return b_lu
      }
      case "addHarvest": {
        const a = step.arguments
        const b_lu = created(cultivations, a.b_lu_id_source, "cultivation")

        // fdm-core adds a harvest on the end date of a cultivation that is harvested once, and
        // refuses a second one. Remove it, which clears the end date, so this harvest replaces
        // it and ends the cultivation on its own date.
        const { b_lu_harvestable } = await getCultivation(fdm, principal_id, b_lu)
        if (b_lu_harvestable === "once") {
          for (const harvest of await getHarvests(fdm, principal_id, b_lu)) {
            await removeHarvest(fdm, principal_id, harvest.b_id_harvesting)
          }
        }

        return await addHarvest(
          fdm,
          principal_id,
          b_lu,
          new Date(required(a.b_lu_harvest_date, "b_lu_harvest_date")),
          withoutNulls(a.properties),
        )
      }
      case "addFertilizerApplicationInKgHa": {
        const a = step.arguments
        const field = created(fields, a.b_id_source, "field")
        const p_id_catalogue = required(a.p_id_catalogue, "p_id_catalogue")
        // Added with the farm, see `addFarm`.
        const p_id = created(fertilizers, `${field.b_id_farm}|${p_id_catalogue}`, "fertilizer")

        return await addFertilizerApplicationInKgHa(
          fdm,
          principal_id,
          field.b_id,
          p_id,
          required(a.p_app_amount, "p_app_amount"),
          required(a.p_app_method, "p_app_method"),
          new Date(required(a.p_app_date, "p_app_date")),
        )
      }
      case "addMeasure": {
        const a = step.arguments
        const field = created(fields, a.b_id_source, "field")
        const m_id = required(a.m_id_catalogue, "m_id_catalogue")
        // The legacy portal recorded an inactive measure while it was still available, so its
        // availability is not checked. Looked up here, because the steps come back from fdm-app.
        const entry = await getMeasureFromCatalogue(fdm, m_id)
        const add =
          entry && isInactiveMeasure(entry) ? addMeasureWithAvailabilityUnchecked : addMeasure
        return await add(
          fdm,
          principal_id,
          field.b_id,
          m_id,
          new Date(required(a.m_start, "m_start")),
          a.m_end === null ? undefined : new Date(a.m_end),
        )
      }
      case "addSoilAnalysis": {
        const a = step.arguments
        const field = created(fields, a.b_id_source, "field")
        const a_date = new Date(required(a.a_date, "a_date"))
        const parameters = Object.fromEntries(
          Object.keys(soilParameterDescriptions).map((code) => [
            code,
            (a as Record<string, unknown>)[code],
          ]),
        )

        return await addSoilAnalysis(
          fdm,
          principal_id,
          a_date,
          a.a_source as never,
          field.b_id,
          a.a_depth_lower,
          a.b_sampling_date === null ? a_date : new Date(a.b_sampling_date),
          withoutNulls(parameters) as never,
          a.a_depth_upper,
        )
      }
      case "addHerd": {
        const a = step.arguments
        const l_id_herd = await addHerd(
          fdm,
          principal_id,
          created(farms, a.b_id_farm_source, "farm"),
          {
            l_herd_name: a.l_herd_name,
            l_id_category: a.l_id_category,
            l_start: new Date(a.l_start),
          },
        )
        herds.set(a.l_id_herd_source, { l_id_herd })
        return l_id_herd
      }
      case "addAnimalsToHerd": {
        const a = step.arguments
        const herd = created(herds, a.l_id_herd_source, "herd")
        await addAnimalsToHerd(fdm, principal_id, herd.l_id_herd, a.count, {
          l_arriving_date: new Date(a.l_arriving_date),
        })
        return undefined
      }
      case "removeAnimalsFromHerd": {
        const a = step.arguments
        const herd = created(herds, a.l_id_herd_source, "herd")
        await removeAnimalsFromHerd(fdm, principal_id, herd.l_id_herd, a.count, {
          l_leaving_date: new Date(a.l_leaving_date),
        })
        return undefined
      }
      case "addGrazing": {
        const a = step.arguments
        const field = created(fields, a.b_id_source, "field")
        const herd = created(herds, a.l_id_herd_source, "herd")
        return await addGrazing(
          fdm,
          principal_id,
          herd.l_id_herd,
          new Date(required(a.l_grazing_start, "l_grazing_start")),
          {
            b_id: field.b_id,
            l_grazing_end: new Date(required(a.l_grazing_end, "l_grazing_end")),
          },
        )
      }
    }

    // Every step type returns above; tsc reports a step type that is not handled here.
    const unhandled: never = step
    throw new Error(`Unknown step ${(unhandled as ImportFarmStep).functionName}.`)
  }

  const results: ImportStepResult[] = []
  const total = steps.filter((step) => step.status !== "invalid").length
  let completed = 0

  for (const [index, step] of steps.entries()) {
    const base = { index, functionName: step.functionName }

    if (step.status === "invalid") {
      results.push({ ...base, outcome: "skipped", reason: "invalid" })
      continue
    }

    try {
      const resource_id = await run(step)
      results.push({ ...base, outcome: "imported", resource_id })
    } catch (err) {
      if (!(err instanceof MissingParentError)) {
        // Rethrowing makes the database roll back everything that was imported so far.
        throw handleError(
          err,
          `Exception for runImportSteps: step ${index} (${step.functionName}) failed, nothing was imported`,
        )
      }

      results.push({ ...base, outcome: "skipped", reason: "missing_parent" })
    }

    completed++
    onProgress?.({ completed, total })
  }

  if (farmIds.length === 0) {
    throw handleError(
      new Error("The steps do not add a farm."),
      "Exception for runImportSteps: no farm was imported",
    )
  }

  return { b_id_farms: farmIds, results }
}
