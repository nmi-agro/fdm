import {
  addCultivation,
  addDerogation,
  addFarm,
  addField,
  addFertilizer,
  addFertilizerApplication,
  addGrazing,
  addHarvest,
  addMeasure,
  addSoilAnalysis,
  createHerdWithAnimals,
  enableAnimalCategoryCatalogue,
  enableCultivationCatalogue,
  enableFertilizerCatalogue,
  enableMeasureCatalogue,
  type FdmType,
} from "@nmi-agro/fdm-core"
import { handleError } from "./error"
import { type ImportFarmStep, soilParameterDescriptions } from "./schemas"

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
  /**
   * `imported`: the step ran. `skipped`: the step was not run, see `reason`. `failed`: fdm-core
   * rejected the step or something else went wrong, see `reason`.
   */
  outcome: "imported" | "skipped" | "failed"
  /**
   * Why the step was skipped (`invalid` when its status is invalid, `missing_parent` when the
   * farm, field, cultivation or herd it belongs to was not imported) or the message of the error.
   */
  reason?: string
}

/** Outcome of {@link runImportSteps}. */
export type RunImportStepsResult = {
  /** Id of the new FDM farm. */
  b_id_farm: string
  /** One entry per given step, in the same order. */
  results: ImportStepResult[]
}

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

/** Drops the entries that are `null`, so fdm-core falls back on its defaults. */
function withoutNulls<T extends Record<string, unknown>>(record: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => value !== null),
  ) as Partial<T>
}

/**
 * Runs the import steps in fdm-core, in the given order, and links the steps through the
 * obfuscated ids of the export.
 *
 * Only `valid` and `corrected` steps are run, so if you really want to have some invalid entries
 * imported, change them to `corrected` first. A step is skipped when something it belongs to
 * (its farm, field, cultivation or herd) was not imported. A step that fdm-core rejects is
 * reported as failed and the following steps still run. The steps are not run in one
 * transaction, so a failure leaves the other steps imported.
 *
 * Not every argument that fdm-core needs is in the steps:
 *
 * - The catalogue steps have no arguments. They enable the `brp` cultivation, `baat`
 *   fertilizer, `bln` measure and `rvo` animal category catalogues on the farm that was added
 *   last.
 * - A fertilizer application picks its fertilizer once per farm, without amount or date, then
 *   applies it.
 * - Dates in `YYYY-MM-DD` format are read as midnight UTC.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be
 *   created with {@link createFdmServer} of fdm-core.
 * @param principal_id - The user who imports the farm. The user becomes the owner of the farm.
 * @param steps - The import steps after the user has verified them. Their ids only need to be
 *   consistent within these steps.
 * @returns The id of the new farm and the outcome of each step.
 * @throws If the farm cannot be added, because nothing can be imported without it.
 */
export async function runImportSteps(
  fdm: FdmType,
  principal_id: string,
  steps: ImportFarmStep[],
): Promise<RunImportStepsResult> {
  try {
    const farms = new Map<string, string>()
    const fields = new Map<string, { b_id: string; b_id_farm: string; b_start: Date }>()
    const cultivations = new Map<string, string>()
    const herds = new Map<string, { l_id_herd: string }>()
    const fertilizers = new Map<string, string>()
    let currentFarm: string | undefined

    /** The farm of the catalogue steps, which have no arguments. */
    function lastFarm(): string {
      if (currentFarm === undefined) throw new MissingParentError("The farm was not imported.")
      return currentFarm
    }

    async function run(step: ImportFarmStep): Promise<void> {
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
          currentFarm = b_id_farm
          return
        }
        case "addDerogation": {
          const a = step.arguments
          await addDerogation(
            fdm,
            principal_id,
            created(farms, a.b_id_farm_source, "farm"),
            a.b_derogation_year,
          )
          return
        }
        case "enableCultivationCatalogue":
          await enableCultivationCatalogue(fdm, principal_id, lastFarm(), CULTIVATION_CATALOGUE)
          return
        case "enableFertilizerCatalogue":
          await enableFertilizerCatalogue(fdm, principal_id, lastFarm(), FERTILIZER_CATALOGUE)
          return
        case "enableMeasureCatalogue":
          await enableMeasureCatalogue(fdm, principal_id, lastFarm(), MEASURE_CATALOGUE)
          return
        case "enableAnimalCategoryCatalogue":
          await enableAnimalCategoryCatalogue(
            fdm,
            principal_id,
            lastFarm(),
            ANIMAL_CATEGORY_CATALOGUE,
          )
          return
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
          return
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
          return
        }
        case "addHarvest": {
          const a = step.arguments
          await addHarvest(
            fdm,
            principal_id,
            created(cultivations, a.b_lu_id_source, "cultivation"),
            new Date(required(a.b_lu_harvest_date, "b_lu_harvest_date")),
            withoutNulls(a.properties),
          )
          return
        }
        case "addFertilizerApplication": {
          const a = step.arguments
          const field = created(fields, a.b_id_source, "field")
          const p_id_catalogue = required(a.p_id_catalogue, "p_id_catalogue")

          const pickKey = `${field.b_id_farm}|${p_id_catalogue}`
          let p_id = fertilizers.get(pickKey)
          if (p_id === undefined) {
            p_id = await addFertilizer(
              fdm,
              principal_id,
              p_id_catalogue,
              field.b_id_farm,
              null,
              null,
            )
            fertilizers.set(pickKey, p_id)
          }

          await addFertilizerApplication(
            fdm,
            principal_id,
            field.b_id,
            p_id,
            required(a.p_app_amount_display, "p_app_amount_display"),
            required(a.p_app_method, "p_app_method"),
            new Date(required(a.p_app_date, "p_app_date")),
          )
          return
        }
        case "addMeasure": {
          const a = step.arguments
          const field = created(fields, a.b_id_source, "field")
          await addMeasure(
            fdm,
            principal_id,
            field.b_id,
            required(a.m_id_catalogue, "m_id_catalogue"),
            new Date(required(a.m_start, "m_start")),
            a.m_end === null ? undefined : new Date(a.m_end),
          )
          return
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

          await addSoilAnalysis(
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
          return
        }
        case "createHerdWithAnimals": {
          const a = step.arguments
          const b_id_farm = created(farms, a.b_id_farm_source, "farm")
          const { l_id_herd } = await createHerdWithAnimals(
            fdm,
            principal_id,
            b_id_farm,
            {
              l_herd_name: a.l_herd_name,
              l_id_category: a.l_id_category,
              l_start: new Date(a.l_start),
            },
            a.count,
            { l_arriving_date: new Date(a.l_arriving_date) },
          )
          herds.set(a.l_id_herd_source, { l_id_herd })
          return
        }
        case "addGrazing": {
          const a = step.arguments
          const field = created(fields, a.b_id_source, "field")
          const herd = created(herds, a.l_id_herd_source, "herd")
          await addGrazing(
            fdm,
            principal_id,
            herd.l_id_herd,
            new Date(required(a.l_grazing_start, "l_grazing_start")),
            {
              b_id: field.b_id,
              l_grazing_end: new Date(required(a.l_grazing_end, "l_grazing_end")),
            },
          )
          return
        }
      }
    }

    const results: ImportStepResult[] = []

    for (const [index, step] of steps.entries()) {
      const base = { index, functionName: step.functionName }

      if (step.status === "invalid") {
        results.push({ ...base, outcome: "skipped", reason: "invalid" })
        continue
      }

      try {
        await run(step)
        results.push({ ...base, outcome: "imported" })
      } catch (err) {
        if (step.functionName === "addFarm") {
          throw handleError(err, "Exception for runImportSteps: the farm could not be added")
        }

        if (err instanceof MissingParentError) {
          results.push({ ...base, outcome: "skipped", reason: "missing_parent" })
        } else {
          results.push({
            ...base,
            outcome: "failed",
            reason: err instanceof Error ? err.message : "Unknown error",
          })
        }
      }
    }

    const b_id_farm = currentFarm
    if (b_id_farm === undefined) {
      throw handleError(
        new Error("The steps do not add a farm."),
        "Exception for runImportSteps: no farm was imported",
      )
    }

    return { b_id_farm, results }
  } catch (err) {
    throw handleError(err, "Exception for runImportSteps")
  }
}
