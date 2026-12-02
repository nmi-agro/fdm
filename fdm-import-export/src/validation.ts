import {
  FdmType,
  getAnimalCategoriesFromCatalogues,
  getCultivationsFromCatalogues,
  getFertilizersFromCatalogues,
  getMeasuresFromCatalogue,
} from "@nmi-agro/fdm-core"
import z from "zod"
import type { ExportFarmStep, ImportFarmStep } from "./schemas"
import { makeError } from "./error"

/** Thrown when the backend returns something unexpected. */
const InvalidBackendResponseError = makeError(
  500,
  "invalid_backend_response",
  "The legacy portal export service returned an invalid response.",
)

/** Parses the response from the legacy portal export service with the schema. */
export async function parseResponseBody<T>(schema: z.ZodType<T>, response: Response): Promise<T> {
  if (response.headers.get("Content-Type") !== "application/json") {
    throw new InvalidBackendResponseError()
  }

  let parsedBody: unknown
  try {
    parsedBody = await response.json()
  } catch (err) {
    throw new InvalidBackendResponseError(undefined, { cause: err })
  }

  const body = schema.safeParse(parsedBody)

  if (body.error) {
    throw new InvalidBackendResponseError(undefined, { cause: body.error })
  }

  return body.data
}

export async function revalidateImportSteps() {}

/**
 * Validates whether a farm exists for each field, a field exists for each
 * cultivation, fertilizer application, grazing, measure, and that a cultivation
 * exists for each harvest.
 *
 * Entries that fail validation become invalid and the parent ID is set to null.
 */
function validateImportStepLinkage(steps: ImportFarmStep[]): ImportFarmStep[] {}

/**
 * Validates that each cultivation exists in the catalogue and the catalogue b_lu_ya
 * contains the cultivation's years.
 *
 * Entries that have an unknown cultivation catalogue code become invalid and
 * "unknown_cultivation" is added to their warnings.'
 *
 *  Entries that have an unknown cultivation catalogue code become invalid and
 * "invalid_end_date" is added to their warnings.
 */
async function validateImportedCultivations(
  fdm: FdmType,
  steps: ImportFarmStep[],
): ImportFarmStep[] {
  const cultivationsCatalogue = await getCultivationsFromCatalogues(fdm, ["brp"])
}

/**
 * Validates that each fertilizer exists in the catalogue and the displayed
 * application amount, when converted to kg/ha, is less than 100000 kg/ha.
 *
 * Entries that have an unknown fertilizer become invalid and "unknown_fertilizer"
 * is added to their warnings.
 *
 * Entries that have an amount too big become corrected and the amount is set to the
 * display value equivalent to 100000 kg/ha.
 */
async function validateImportedFertilizerApplications(
  fdm: FdmType,
  steps: ImportFarmStep[],
): ImportFarmStep[] {
  const fertilizersCatalogue = await getFertilizersFromCatalogues(fdm, [], ["baat"])
}

/**
 * Validates that each measure exists in the catalogue and it doesn't conflict
 * with measures on the same field.
 *
 * Entries that have an unknown measure or invalid ordering of start and end dates
 * become invalid and "unknown_measure" is added to their warnings.
 *
 * Entries that conflict with each other are both marked invalid and the warning
 * "conflicting_measure" is added to its warnings.
 */
async function validateImportedMeasures(fdm: FdmType, steps: ImportFarmStep[]): ImportFarmStep[] {
  const measuresCatalogue = await getMeasuresFromCatalogue(fdm)
}

/**
 * Validates that each herd's animal category exists in the catalogue.
 *
 * Entries that have an unknown category catalogue code are marked invalid and
 * "unknown_cattle_type" is added to their warnings.
 *
 * Entries that conflict with each other are both marked invalid and the warning
 * "conflicting_measure" is added to its warnings.
 */
async function validateImportedHerds(fdm: FdmType, steps: ImportFarmStep[]): ImportFarmStep[] {
  const animalCategoriesCatalogue = await getAnimalCategoriesFromCatalogues(fdm, ["rvo"])
}

/**
 * Validates that each soil analysis has the required parameters for an
 * NMI BodemSchat estimate.
 *
 * Entries that have missing parameters are marked invalid and
 * "missing_soil_parameter" is added to its warnings.
 */
async function validateImportedSoilAnalyses(
  fdm: FdmType,
  steps: ImportFarmStep[],
): ImportFarmStep[] {
  const animalCategoriesCatalogue = await getAnimalCategoriesFromCatalogues(fdm, ["rvo"])
}
