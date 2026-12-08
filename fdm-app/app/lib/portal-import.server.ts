import { addSoilAnalysis, type FdmType, getFarm, getFields } from "@nmi-agro/fdm-core"
import * as service from "@nmi-agro/fdm-portal-import"
import { data } from "react-router"
import { getNmiApiKey, getSoilParameterEstimatesForGeometry } from "~/integrations/nmi.server"
import { serverConfig } from "./config.server"
import { handleActionError, handleLoaderError } from "./error"

const TIMEOUT_MS = 30000

/**
 * Whether the farm import from the NMI Portal is available in this environment.
 *
 * @returns True when `LEGACY_SERVICE_BASE_URL` is set.
 */
export function isPortalImportConfigured(): boolean {
  return serverConfig.integrations.portal_import !== undefined
}

/**
 * Throws a 404 response when the farm import from the NMI Portal is not configured, so its routes
 * don't exist in that environment.
 */
export function assertPortalImportConfigured() {
  if (!isPortalImportConfigured()) {
    throw data("Pagina niet gevonden", { status: 404, statusText: "Not Found" })
  }
}

function getErrorMessage(err: unknown) {
  if (err instanceof Error) {
    if (err instanceof Error && err.name === "TimeoutError") {
      return "Verzoek duurde te lang."
    }
    return err.message
  }
  return "De oorzaak is onbekend."
}

interface ErrorResult {
  result: "error"
  error: string
}
export type AppLookupResult =
  | {
      result: "none"
    }
  | {
      result: "already_imported"
      farm: Awaited<ReturnType<typeof getFarm>> | null
    }
  | ({
      result: "found"
    } & service.LookupResult)
  | ErrorResult
export async function lookupLegacyFarmOfUser(
  fdm: FdmType,
  principal_id: string,
): Promise<AppLookupResult> {
  try {
    const result = await service.lookupLegacyFarmOfUser(fdm, principal_id, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })

    if (result.result === "already_imported") {
      let farm: Awaited<ReturnType<typeof getFarm>> | null = null
      try {
        farm = await getFarm(fdm, principal_id, result.b_id_farm)
        // oxlint-disable-next-line no-unused-vars we just pretend that we don't know
      } catch (_ignored) {}
      return {
        result: "already_imported",
        farm: farm,
      }
    }

    return result
  } catch (err) {
    handleLoaderError(err)
    return {
      result: "error",
      error: getErrorMessage(err),
    }
  }
}

export type AppImportFarmResponse =
  | { result: "success"; data: service.ImportFarmResponse }
  | ErrorResult
export async function importLegacyFarmOfUser(
  fdm: FdmType,
  principal_id: string,
): Promise<AppImportFarmResponse> {
  try {
    return {
      result: "success",
      data: await service.importLegacyFarmOfUser(fdm, principal_id, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }),
    }
  } catch (err) {
    void handleActionError(err)
    return {
      result: "error",
      error: getErrorMessage(err),
    }
  }
}

export type AppRunImportStepsResponse = { result: "success"; b_id_farm: string } | ErrorResult

/** Progress of {@link runImportSteps}: the import steps first, then the soil estimates per field. */
export interface PortalImportProgress {
  phase: "import" | "estimates"
  completed: number
  total: number
}

/**
 * Counts the fields that will get NMI BodemSchat estimates: fields without an NMI soil analysis
 * of their own, and none when there is no NMI API key.
 */
function countFieldsNeedingEstimates(steps: service.ImportFarmStep[], hasApiKey: boolean) {
  if (!hasApiKey) return 0
  const fieldsWithEstimates = new Set<string>()
  for (const step of steps) {
    if (
      step.status !== "invalid" &&
      step.functionName === "addSoilAnalysis" &&
      step.arguments.a_source === "nl-other-nmi" &&
      step.arguments.b_id_source
    ) {
      fieldsWithEstimates.add(step.arguments.b_id_source)
    }
  }
  return steps.filter(
    (step) =>
      step.status !== "invalid" &&
      step.functionName === "addField" &&
      !fieldsWithEstimates.has(step.arguments.b_id_source),
  ).length
}

/**
 * Records at the NMI Portal that the user's legacy farm was imported into the given farm, so it is
 * not offered for import again. The import is already committed then, so a failure is reported
 * but not thrown.
 */
async function claimImportedFarm(fdm: FdmType, principal_id: string, b_id_farm: string) {
  try {
    await service.claimLegacyFarmOfUser(fdm, principal_id, b_id_farm, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (err) {
    // Expected when the user chose to import a duplicate: the first farm keeps the claim.
    if (err instanceof service.ClaimConflictError) return
    void handleActionError(err)
  }
}

/**
 * Runs the imported steps.
 *
 * After the import, the legacy farm is claimed for the new farm, so it is not offered again.
 * NMI BodemSchat estimates are added to the fields without an NMI soil analysis. Each can
 * fail; the other fields still get their estimates then.
 *
 * @param fdm FDM instance to add the farm to.
 * @param principal_id ID of the principal importing this farm.
 * @param steps Steps to import the farm, as returned from the NMI Portal farm export service.
 * @param onProgress Optional. Called after each import step and each field's soil estimate, with
 *   one total for both phases.
 * @returns the b_id_farm and result "success" on success. Result "error" and the error message on failure.
 */
export async function runImportSteps(
  fdm: FdmType,
  principal_id: string,
  steps: service.ImportFarmStep[],
  onProgress?: (progress: PortalImportProgress) => void,
): Promise<AppRunImportStepsResponse> {
  try {
    const nmiApiKey = getNmiApiKey()
    const expectedEstimates = countFieldsNeedingEstimates(steps, Boolean(nmiApiKey))

    const analysis = await service.runImportSteps(
      fdm,
      principal_id,
      steps,
      ({ completed, total }) =>
        onProgress?.({ phase: "import", completed, total: total + expectedEstimates }),
    )
    const importTotal = analysis.results.filter((r) => r.reason !== "invalid").length

    await claimImportedFarm(fdm, principal_id, analysis.b_id_farms[0])

    const fieldSourceIdToIdMap = new Map<string, string>()
    for (const result of analysis.results) {
      if (result.functionName === "addField" && result.outcome === "imported") {
        fieldSourceIdToIdMap.set(
          (steps[result.index].arguments as any).b_id_source,
          result.resource_id as string,
        )
      }
    }

    type ImportSoilAnalysisStep = service.ImportFarmStep & { functionName: "addSoilAnalysis" }
    const fieldsWithEstimates = analysis.results
      .filter((r) => {
        if (r.functionName !== "addSoilAnalysis" || r.outcome !== "imported") return false

        const step = steps[r.index] as ImportSoilAnalysisStep

        return (
          step.arguments.a_source === "nl-other-nmi" &&
          fieldSourceIdToIdMap.get(step.arguments.b_id_source ?? "")
        )
      })
      .map(
        (r) =>
          fieldSourceIdToIdMap.get(
            (steps[r.index] as ImportSoilAnalysisStep).arguments.b_id_source as string,
          ) as string,
      )

    const fieldsWithEstimatesSet = new Set(fieldsWithEstimates)

    const fieldStepsRequiringSoilEstimates = analysis.results.filter(
      (s) =>
        s.functionName === "addField" &&
        s.outcome === "imported" &&
        s.resource_id &&
        !fieldsWithEstimatesSet.has(s.resource_id),
    )

    if (nmiApiKey && fieldStepsRequiringSoilEstimates.length > 0) {
      // Fields skipped during the import need no estimate, so the total can be lower than expected.
      const total = importTotal + fieldStepsRequiringSoilEstimates.length
      let completed = importTotal
      const reportEstimate = () => {
        completed++
        onProgress?.({ phase: "estimates", completed, total })
      }

      const fields = new Map(
        await getFields(fdm, principal_id, analysis.b_id_farms[0]).then((fs) =>
          fs.map((f) => [f.b_id, f]),
        ),
      )

      const batchSize = 50
      for (
        let batchStart = 0;
        batchStart < fieldStepsRequiringSoilEstimates.length;
        batchStart += batchSize
      ) {
        const batch = fieldStepsRequiringSoilEstimates.slice(batchStart, batchStart + batchSize)
        const batchResults = await Promise.allSettled(
          batch.map(async (fieldStep) => {
            try {
              const field = fields.get(fieldStep.resource_id as string)
              if (!field || field.b_geometry === null) return
              const estimatesResponse = await getSoilParameterEstimatesForGeometry(
                fdm,
                field.b_geometry,
                nmiApiKey,
              )
              await addSoilAnalysis(
                fdm,
                principal_id,
                null,
                "nl-other-nmi",
                field.b_id,
                null,
                null,
                estimatesResponse,
              )
            } catch (err) {
              void handleActionError(err)
            } finally {
              reportEstimate()
            }
          }),
        )

        for (const result of batchResults) {
          if (result.status === "rejected") {
            void handleActionError(result.reason)
          }
        }
      }
    }

    return {
      result: "success",
      b_id_farm: analysis.b_id_farms[0],
    }
  } catch (err) {
    void handleActionError(err)
    return {
      result: "error",
      error: getErrorMessage(err),
    }
  }
}

/**
 * Takes only the steps for the given surrogate b_id_farm and tries to fix the incorrect ones, so fdm-portal-import will run most of the steps.
 *
 * @param b_id_farm_source surrogate ID of the farm whose steps to return.
 * @param steps all import steps. It might contain steps for multiple farms.
 */
export function autofixImportFarmSteps(
  b_id_farm_source: string,
  steps: service.ImportFarmResponse["steps"],
) {
  const knownFieldIds = new Set<string>()
  const knownCultivationIds = new Set<string>()
  const knownHerdIds = new Set<string>()

  const finalSteps: typeof steps = []

  for (const step of steps) {
    if (step.functionName === "addFarm" && b_id_farm_source === step.arguments.b_id_farm_source) {
      finalSteps.push(step)
    } else if (
      step.functionName === "enableFertilizerCatalogue" ||
      step.functionName === "enableCultivationCatalogue" ||
      step.functionName === "enableMeasureCatalogue" ||
      step.functionName === "enableAnimalCategoryCatalogue"
    ) {
      if (step.status !== "invalid") {
        finalSteps.push(step)
      }
    } else if (
      step.functionName === "createHerdWithAnimals" &&
      step.status !== "invalid" &&
      step.arguments.b_id_farm_source === b_id_farm_source
    ) {
      knownHerdIds.add(step.arguments.l_id_herd_source)
      finalSteps.push(step)
    } else if (step.functionName === "addField") {
      knownFieldIds.add(step.arguments.b_id_source)
      finalSteps.push(step)
    } else if (
      (step.functionName === "addDerogation" || step.functionName === "createHerdWithAnimals") &&
      step.status !== "invalid" &&
      step.arguments.b_id_farm_source === b_id_farm_source
    ) {
      finalSteps.push(step)
    } else if (
      step.functionName === "addGrazing" &&
      step.status !== "invalid" &&
      knownHerdIds.has(step.arguments.l_id_herd_source ?? "") &&
      knownFieldIds.has(step.arguments.b_id_source ?? "")
    ) {
      finalSteps.push(step)
    } else if (
      step.functionName === "addCultivation" &&
      step.status !== "invalid" &&
      knownFieldIds.has(step.arguments.b_id_source ?? "")
    ) {
      knownCultivationIds.add(step.arguments.b_lu_id_source)
      finalSteps.push(step)
    } else if (
      step.functionName === "addFertilizerApplication" ||
      step.functionName === "addMeasure" ||
      step.functionName === "addSoilAnalysis"
    ) {
      if (step.status !== "invalid" && knownFieldIds.has(step.arguments.b_id_source ?? "")) {
        finalSteps.push(step)
      }
    } else if (
      step.functionName === "addHarvest" &&
      step.status !== "invalid" &&
      knownCultivationIds.has(step.arguments.b_lu_id_source ?? "")
    ) {
      finalSteps.push(step)
    } else {
      if (step.status !== "invalid") {
        finalSteps.push(step)
      }
    }
  }

  return finalSteps
}
