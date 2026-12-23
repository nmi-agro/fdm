import {
  addSoilParameterEstimatesToField,
  getGeometryCentroid,
  getSoilParameterEstimates,
} from "@nmi-agro/fdm-calculator"
import { type FdmType, getCultivationsFromCatalogues, getFarm, getFields } from "@nmi-agro/fdm-core"
import * as service from "@nmi-agro/fdm-portal-import"
import { createHash } from "node:crypto"
import { data } from "react-router"
import isEmail from "validator/lib/isEmail"
import type { PortalImportFarmDetails } from "~/components/blocks/portal-import/farm-details"
import {
  PORTAL_IMPORT_KINDS,
  type PortalImportCounts,
  type PortalImportGrazingsWithoutCount,
  type PortalImportInvitation,
  type PortalImportKind,
  type PortalImportSummary,
} from "~/components/blocks/portal-import/run-import"
import { PORTAL_IMPORT_FLAG } from "~/hooks/use-portal-import-enabled"
import { getNmiApiKey } from "~/integrations/nmi.server"
import PostHogClient from "~/posthog.server"
import { captureEvent } from "./analytics.server"
import { serverConfig } from "./config.server"
import { handleActionError, handleLoaderError } from "./error"

/** How long a request to the NMI Portal export service may take. */
export const TIMEOUT_MS = 30000

/** Maximum number of simultaneous NMI API requests for the BRP crops of the fields. */
const BRP_CROPS_CONCURRENCY = 4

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

/** Message for a user who may not use the farm import from the NMI Portal. */
export const NOT_ENABLED_MESSAGE =
  "Het importeren uit NMI Portal is voor uw account nog niet beschikbaar."

/** Message for a user whose farm is being imported right now. */
export const IN_PROGRESS_MESSAGE =
  "Uw bedrijf wordt op dit moment al geïmporteerd. U vindt het straks bij uw bedrijven."

/**
 * Principals whose farm is being imported right now, so a reload or a second tab doesn't import the
 * farm a second time before the first import has claimed it. Kept in this server process only.
 */
const runningImports = new Set<string>()

/**
 * Marks the import of the user's farm as started, unless one is already running.
 *
 * @param principal_id ID of the user.
 * @returns `false` when an import of this user is already running; then nothing is marked.
 */
export function startPortalImport(principal_id: string): boolean {
  if (runningImports.has(principal_id)) return false
  runningImports.add(principal_id)
  return true
}

/** Marks the import of the user's farm as finished, whether it succeeded or not. */
export function finishPortalImport(principal_id: string) {
  runningImports.delete(principal_id)
}

/**
 * Whether the PostHog feature flag {@link PORTAL_IMPORT_FLAG} allows the import for the user. Without
 * PostHog, or when the flag is not set, it is on, like the entry points in the app. When PostHog
 * throws while evaluating the flag, the error is reported and it is off.
 *
 * @param principal_id ID of the user, which is also their PostHog distinct ID.
 */
export async function isPortalImportEnabledForUser(principal_id: string): Promise<boolean> {
  try {
    return (await PostHogClient()?.isFeatureEnabled(PORTAL_IMPORT_FLAG, principal_id)) ?? true
  } catch (err) {
    void handleActionError(err)
    return false
  }
}

/** Dutch messages for the error codes that fdm-portal-import throws. */
const ERROR_MESSAGES: Record<string, string> = {
  principal_not_found: "Uw account is niet gevonden.",
  organization_not_allowed: "Een organisatie kan geen bedrijf uit NMI Portal importeren.",
  email_not_verified: "Uw e-mailadres is nog niet bevestigd.",
  legacy_farm_not_found: "Er is geen bedrijf in NMI Portal gevonden bij uw e-mailadres.",
  invalid_backend_response: "NMI Portal gaf een onverwacht antwoord.",
  claim_conflict: "Dit bedrijf is al eerder geïmporteerd.",
  forbidden: "U heeft geen toestemming voor deze actie.",
  bad_request: "NMI Portal kon het verzoek niet verwerken.",
  unauthorized: "Er kon geen verbinding met NMI Portal worden gemaakt.",
  not_found: "NMI Portal kon het bedrijf niet vinden.",
  method_not_allowed: "NMI Portal kon het verzoek niet verwerken.",
  too_many_requests: "NMI Portal is op dit moment te druk. Probeer het later opnieuw.",
  lookup_reference_expired: "De lijst is verlopen. Laad de pagina opnieuw en probeer het nog eens.",
  farmer_already_imported: "Deze teler heeft het bedrijf inmiddels zelf geïmporteerd.",
  advisor_request_limited: "Deze teler kan nu niet opnieuw worden uitgenodigd.",
}

/** Whether the error, or an error in its cause chain, is a timeout or abort of the request. */
function isTimeout(err: unknown) {
  for (let current = err, depth = 0; current instanceof Error && depth < 10; depth++) {
    if (current.name === "TimeoutError" || current.name === "AbortError") return true
    current = current.cause
  }
  return false
}

/** A Dutch message for an error of the NMI Portal export service, without personal data. */
export function getErrorMessage(err: unknown) {
  const code = getErrorCode(err)
  if (code === "timeout") {
    return "NMI Portal gaf niet op tijd antwoord."
  }
  return Object.hasOwn(ERROR_MESSAGES, code) ? ERROR_MESSAGES[code] : "De oorzaak is onbekend."
}

/**
 * The error code of an error of the import, for analytics: `timeout`, the `code` of an error of
 * fdm-portal-import (such as `legacy_farm_not_found`), or `unknown`. It holds no message, so no
 * personal data.
 */
export function getErrorCode(err: unknown): string {
  if (isTimeout(err)) return "timeout"
  const code = err instanceof Error && "code" in err ? err.code : undefined
  return typeof code === "string" && /^[a-z_]+$/.test(code) ? code : "unknown"
}

interface ErrorResult {
  result: "error"
  error: string
}

/** A failed export or import: a Dutch message and the error code (see {@link getErrorCode}). */
interface ImportErrorResult extends ErrorResult {
  code: string
}
/**
 * Result of looking up the legacy farm of the user.
 *
 * - `none`: no legacy farm belongs to the user's email address.
 * - `already_imported`: the legacy farm was imported before, into `farm` when the user can read it.
 * - `found`: the legacy farm can be imported.
 * - `not_enabled`: the import is switched off for this user.
 * - `in_progress`: the farm of this user is being imported right now.
 * - `error`: the lookup failed; `error` is a Dutch message.
 */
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
  | { result: "not_enabled" }
  | { result: "in_progress" }
  | ErrorResult
export async function lookupLegacyFarmOfUser(
  fdm: FdmType,
  principal_id: string,
): Promise<AppLookupResult> {
  if (!(await isPortalImportEnabledForUser(principal_id))) {
    return { result: "not_enabled" }
  }
  if (runningImports.has(principal_id)) {
    return { result: "in_progress" }
  }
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

/**
 * Records a lookup of the user's NMI Portal farm in PostHog (`portal_import_lookup`), for the
 * funnel of the import. Only the result and, for a farm that can be imported, its number of years
 * and counts are sent; no name, email address or legacy identifier.
 *
 * @param principal_id - ID of the user, the PostHog distinct ID.
 * @param source - Where the farm was looked up: `offer` (the offers on `/farm` and `/farm/create`)
 *   or `page` (the import page).
 * @param lookup - Result of {@link lookupLegacyFarmOfUser}.
 */
export function captureLookup(
  principal_id: string,
  source: "offer" | "page",
  lookup: AppLookupResult,
) {
  captureEvent(principal_id, "portal_import_lookup", {
    source,
    result: lookup.result,
    ...(lookup.result === "found"
      ? {
          years: lookup.farm.b_years_farm.length,
          fields: lookup.farm.counts.fields,
          cultivations: lookup.farm.counts.cultivations,
          fertilizer_applications: lookup.farm.counts.fertilizer_applications,
          measures: lookup.farm.counts.measures,
          advisors: lookup.farm.counts.advisors,
        }
      : {}),
  })
}

/**
 * Says why the legacy farm of the user can't be imported, so the import is not started. A farm
 * that was already imported can't be imported again.
 *
 * @param lookup Result of {@link lookupLegacyFarmOfUser}.
 * @returns A Dutch message, or `undefined` when the farm was found and can be imported.
 */
export function getLookupRefusal(lookup: AppLookupResult): string | undefined {
  switch (lookup.result) {
    case "found":
      return undefined
    case "none":
      return "Er is geen bedrijf in NMI Portal gevonden bij uw e-mailadres."
    case "already_imported":
      return "U heeft uw bedrijf uit NMI Portal al geïmporteerd. Een bedrijf kunt u één keer importeren."
    case "not_enabled":
      return NOT_ENABLED_MESSAGE
    case "in_progress":
      return IN_PROGRESS_MESSAGE
    case "error":
      return lookup.error
  }
}

/** The step of the import that adds each kind of farm data the user is told about. */
const KIND_OF_STEP: Partial<Record<service.ImportFarmStep["functionName"], PortalImportKind>> = {
  addField: "fields",
  addCultivation: "cultivations",
  addHarvest: "harvests",
  addFertilizerApplicationInKgHa: "fertilizer_applications",
  addSoilAnalysis: "soil_analyses",
  addMeasure: "measures",
  addGrazing: "grazings",
}

/**
 * Counts the farm data that the given import steps add, per kind. NMI soil estimates are not
 * counted: they are created by the system and not shown as soil analyses.
 *
 * @param steps Import steps, whatever their status.
 * @returns The number of steps per kind.
 */
export function countImportItems(steps: service.ImportFarmStep[]): PortalImportCounts {
  const counts = Object.fromEntries(PORTAL_IMPORT_KINDS.map((kind) => [kind, 0])) as Record<
    PortalImportKind,
    number
  >
  for (const step of steps) {
    const kind = KIND_OF_STEP[step.functionName]
    if (!kind) continue
    if (step.functionName === "addSoilAnalysis" && step.arguments.a_source === "nl-other-nmi") {
      continue
    }
    counts[kind]++
  }
  return counts
}

/**
 * Summarizes an import for the user: what was added to the new farm and what was left out.
 *
 * Left out is every step of the farm that was not imported: invalid steps, steps whose field or
 * cultivation was left out, and steps that were skipped while running. Cultivations never count as
 * left out: those of NMI Portal are replaced by the BRP crops (see {@link prepareImportSteps}).
 *
 * @param b_id_farm_source Surrogate ID of the imported farm in the export.
 * @param steps All steps of the export as received, before revalidation, including the invalid
 *   ones and those of other farms. Revalidation clears the link of a step whose parent is invalid,
 *   so only the original links tell which farm such a step belongs to.
 * @param imported Counts of the steps that were imported, from {@link runImportSteps}.
 */
export function summarizePortalImport(
  b_id_farm_source: string,
  steps: service.ImportFarmStep[],
  imported: PortalImportCounts,
): Omit<PortalImportSummary, "failedFields"> {
  // Seen as valid, the farm keeps all of its own steps, also those that could not be imported.
  const asValid = steps.map((step) => ({ ...step, status: "valid" })) as service.ImportFarmStep[]
  const ofFarm = countImportItems(autofixImportFarmSteps(b_id_farm_source, asValid))
  const skipped = Object.fromEntries(
    PORTAL_IMPORT_KINDS.map((kind) => [
      kind,
      kind === "cultivations" ? 0 : Math.max(0, ofFarm[kind] - imported[kind]),
    ]),
  ) as PortalImportCounts
  return { imported, skipped }
}

export type AppImportFarmResponse =
  | { result: "success"; data: service.ImportFarmResponse }
  | ImportErrorResult
/**
 * Fetches the export of the legacy farm of the user.
 *
 * @param fdm FDM instance.
 * @param principal_id ID of the user who imports the farm.
 * @param grazingCount Number of animals, according to the user, of the grazings without one.
 */
export async function importLegacyFarmOfUser(
  fdm: FdmType,
  principal_id: string,
  grazingCount?: number,
): Promise<AppImportFarmResponse> {
  if (!(await isPortalImportEnabledForUser(principal_id))) {
    return { result: "error", error: NOT_ENABLED_MESSAGE, code: "not_enabled" }
  }
  try {
    return {
      result: "success",
      data: await service.importLegacyFarmOfUser(fdm, principal_id, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        default_grazing_count: grazingCount,
      }),
    }
  } catch (err) {
    void handleActionError(err)
    return {
      result: "error",
      error: getErrorMessage(err),
      code: getErrorCode(err),
    }
  }
}

export type AppRunImportStepsResponse =
  | { result: "success"; b_id_farm: string; imported: PortalImportCounts }
  | ImportErrorResult

/**
 * Progress of an import: the fields whose BRP crops are looked up first (`crops`, from
 * {@link prepareImportSteps}), then the import steps and the soil estimates per field (both from
 * {@link runImportSteps}).
 */
export interface PortalImportProgress {
  phase: "crops" | "import" | "estimates"
  completed: number
  total: number
}

/** Outcome of {@link prepareImportSteps}. */
export interface PreparedImport {
  /** The steps to run, of the chosen farm only. */
  steps: service.ImportFarmStep[]
  /** The fields and years with mowings or grazings but no grassland in the BRP. */
  conflicts: (service.GrasslandConflict & {
    /** Identifies the field and year, also in a later export (see {@link getGrasslandKey}). */
    key: string
  })[]
  /** The number of fields whose BRP crops could not be looked up. */
  failedFields: number
  /** The grazings that are left out only because they have no number of animals. */
  grazingsWithoutCount: PortalImportGrazingsWithoutCount
}

/**
 * Looks up the BRP crop per year of every field with a geometry. The same estimates give the
 * fields their soil data after the import, so the NMI API is asked once per field.
 *
 * @returns The crops per field; a field without an answer, or every field without an NMI API key,
 *   has none.
 */
async function getBrpCrops(
  fdm: FdmType,
  steps: service.ImportFarmStep[],
  onProgress?: (progress: PortalImportProgress) => void,
): Promise<{ crops: Map<string, service.BrpCrop[]>; failedFields: number }> {
  const crops = new Map<string, service.BrpCrop[]>()
  const nmiApiKey = getNmiApiKey()
  const fields = steps.flatMap((step) => {
    if (step.functionName !== "addField" || !step.arguments.b_geometry) return []
    const [a_lon, a_lat] = getGeometryCentroid(step.arguments.b_geometry as never)
    return [{ b_id_source: step.arguments.b_id_source, input: { a_lat, a_lon } }]
  })
  // Counts as failed, so the user hears that the fields get no crops
  if (!nmiApiKey) return { crops, failedFields: fields.length }
  let completed = 0
  const results = await Promise.allSettled(
    getSoilParameterEstimates
      .many(
        fdm,
        fields.map((field) => ({ ...field.input, nmiApiKey })),
        { concurrency: BRP_CROPS_CONCURRENCY },
      )
      .map((result) =>
        result.finally(() => {
          completed++
          onProgress?.({ phase: "crops", completed, total: fields.length })
        }),
      ),
  )

  let failedFields = 0
  for (const [index, result] of results.entries()) {
    if (result.status === "fulfilled") {
      crops.set(
        fields[index].b_id_source,
        result.value.cultivations.map(({ year, b_lu_brp }) => ({
          year,
          b_lu_catalogue: `nl_${b_lu_brp}`,
        })),
      )
    } else {
      // Reported once: when the NMI API is down, every field fails for the same reason
      if (failedFields === 0) void handleActionError(result.reason)
      failedFields++
    }
  }
  return { crops, failedFields }
}

/**
 * The surrogate ID of the farm to import: the first farm of the export that is valid.
 *
 * @returns The ID, or `undefined` when the export has no such farm.
 */
export function getFarmSource(steps: service.ImportFarmStep[]): string | undefined {
  for (const step of steps) {
    if (step.functionName === "addFarm" && step.status !== "invalid") {
      return step.arguments.b_id_farm_source
    }
  }
  return undefined
}

/**
 * Identifies a field in one year. The IDs of an export differ from those of the next one, and the
 * user answers the questions of one export for the import of another, so the key is a hash of what
 * stays the same: the geometry and the start of the field.
 */
function getGrasslandKey(
  field: Extract<service.ImportFarmStep, { functionName: "addField" }>["arguments"],
  year: number,
): string {
  return createHash("sha256")
    .update(JSON.stringify([field.b_geometry, field.b_start, year]))
    .digest("base64url")
}

/**
 * Prepares the export of a legacy farm for {@link runImportSteps}: keeps the steps of the chosen
 * farm, replaces the cultivations of NMI Portal by the BRP crops of each field up to the calendar
 * year, and validates the steps. A field and year without a BRP crop gets no cultivation.
 *
 * @param fdm FDM instance.
 * @param principal_id ID of the user who imports the farm.
 * @param b_id_farm_source Surrogate ID of the farm in the export.
 * @param steps All steps of the export.
 * @param calendar The last year that gets a BRP crop.
 * @param options `grassland`: the keys of the conflicts in which the field was grassland, according
 *   to the user; `onProgress`: called after each field whose crops were looked up.
 */
export async function prepareImportSteps(
  fdm: FdmType,
  principal_id: string,
  b_id_farm_source: string,
  steps: service.ImportFarmStep[],
  calendar: number,
  options: {
    grassland?: ReadonlySet<string>
    onProgress?: (progress: PortalImportProgress) => void
  } = {},
): Promise<PreparedImport> {
  const valid = autofixImportFarmSteps(b_id_farm_source, steps)
  const fieldIds = new Set(
    valid.flatMap((step) => (step.functionName === "addField" ? [step.arguments.b_id_source] : [])),
  )
  // Not imported without a number of animals, but the user is asked for it, and about their grassland
  const withoutCount = steps
    .filter(service.lacksOnlyGrazingCount)
    .filter((step) => fieldIds.has(step.arguments.b_id_source ?? ""))
  const ofFarm = [...valid, ...withoutCount]
  const [catalogue, { crops, failedFields }] = await Promise.all([
    getCultivationsFromCatalogues(fdm, ["brp"]),
    getBrpCrops(fdm, ofFarm, options.onProgress),
  ])
  const fields = new Map(
    ofFarm.flatMap((step) =>
      step.functionName === "addField" ? [[step.arguments.b_id_source, step.arguments]] : [],
    ),
  )
  const keyOf = (b_id_source: string, year: number) => {
    const field = fields.get(b_id_source)
    return field ? getGrasslandKey(field, year) : ""
  }
  const applied = service.applyBrpCultivations({
    steps: ofFarm,
    crops,
    catalogue,
    calendar,
    isGrassland: (b_id_source, year) => options.grassland?.has(keyOf(b_id_source, year)) ?? false,
  })
  const validated = await service.revalidateImportSteps(fdm, principal_id, applied.steps)
  return {
    steps: autofixImportFarmSteps(b_id_farm_source, validated),
    conflicts: applied.conflicts.map((conflict) => ({
      ...conflict,
      key: keyOf(conflict.b_id_source, conflict.year),
    })),
    failedFields,
    grazingsWithoutCount: {
      count: withoutCount.length,
      years: [
        ...new Set(withoutCount.map((step) => Number(step.arguments.l_grazing_start?.slice(0, 4)))),
      ].sort((a, b) => a - b),
    },
  }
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
    // Two imports that started before either was claimed: the first farm keeps the claim.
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
 * @returns On success, result "success", the b_id_farm and the number of imported items per kind
 *   (see {@link countImportItems}). Result "error" and the error message on failure.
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
    const imported = countImportItems(
      analysis.results.filter((r) => r.outcome === "imported").map((r) => steps[r.index]),
    )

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

      // The import is committed: when the fields can't be read, the estimates are skipped but the
      // import still succeeds.
      let fields: Map<string, Awaited<ReturnType<typeof getFields>>[number]>
      try {
        fields = new Map(
          (await getFields(fdm, principal_id, analysis.b_id_farms[0])).map((f) => [f.b_id, f]),
        )
      } catch (err) {
        void handleActionError(err)
        return { result: "success", b_id_farm: analysis.b_id_farms[0], imported }
      }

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
              await addSoilParameterEstimatesToField(
                fdm,
                principal_id,
                field.b_id,
                field.b_geometry,
                nmiApiKey,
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
      imported,
    }
  } catch (err) {
    void handleActionError(err)
    return {
      result: "error",
      error: getErrorMessage(err),
      code: getErrorCode(err),
    }
  }
}

/**
 * Replaces the farm details of the given farm's `addFarm` step with those the user confirmed, so
 * the new farm gets them instead of those of NMI Portal. The other steps are returned as they are.
 *
 * @param steps - Import steps, such as those of {@link autofixImportFarmSteps}.
 * @param b_id_farm_source - Surrogate ID of the imported farm in the export.
 * @param details - The validated farm details; an empty optional value is `null`.
 * @returns New steps; the input is not changed.
 */
export function withFarmDetails(
  steps: service.ImportFarmStep[],
  b_id_farm_source: string,
  details: PortalImportFarmDetails,
): service.ImportFarmStep[] {
  return steps.map((step) =>
    step.functionName === "addFarm" && step.arguments.b_id_farm_source === b_id_farm_source
      ? {
          ...step,
          arguments: {
            ...step.arguments,
            b_name_farm: details.b_name_farm,
            b_businessid_farm: details.b_businessid_farm,
            b_address_farm: details.b_address_farm,
            b_postalcode_farm: details.b_postalcode_farm,
          },
        }
      : step,
  )
}

/**
 * The advisors of the NMI Portal farm that the user can invite after the import: users only, by
 * email address, each address once (the first suggestion counts), and not the user themselves.
 * Each keeps the role they had in NMI Portal, except owner, which becomes advisor, so an
 * invitation never shares the farm onwards unless the user chooses it.
 *
 * @param suggestions - The invitation suggestions of the export.
 * @param ownEmail - Email address of the user who imports the farm.
 */
export function getPortalImportInvitations(
  suggestions: service.InvitationSuggestion[],
  ownEmail: string,
): PortalImportInvitation[] {
  const seen = new Set([ownEmail.trim().toLowerCase()])
  const invitations: PortalImportInvitation[] = []
  for (const suggestion of suggestions) {
    const email = suggestion.lookup.trim().toLowerCase()
    if (suggestion.type !== "user" || !isEmail(email) || seen.has(email)) continue
    seen.add(email)
    invitations.push({ email, role: suggestion.role === "owner" ? "advisor" : suggestion.role })
  }
  return invitations
}

/**
 * Takes only the steps of the given farm that can run, so fdm-portal-import runs the farm without
 * the other farms of the export.
 *
 * Invalid steps are dropped, and so are the steps of another farm and the steps whose field,
 * cultivation or herd is not kept, or comes after them in the steps. The animals that join or leave
 * a herd stay with their herd. The catalogue steps are
 * kept: they belong to no farm.
 *
 * @param b_id_farm_source surrogate ID of the farm whose steps to return.
 * @param steps all import steps. It might contain steps for multiple farms.
 * @returns the steps to run, in their original order.
 */
export function autofixImportFarmSteps(
  b_id_farm_source: string,
  steps: service.ImportFarmResponse["steps"],
) {
  const knownFieldIds = new Set<string>()
  const knownCultivationIds = new Set<string>()
  const knownHerdIds = new Set<string>()
  const isKnown = (ids: Set<string>, id: string | null) => id !== null && ids.has(id)

  const keep = (step: service.ImportFarmStep): boolean => {
    if (step.status === "invalid") return false
    switch (step.functionName) {
      case "addFarm":
      case "addDerogation":
        return step.arguments.b_id_farm_source === b_id_farm_source
      case "enableFertilizerCatalogue":
      case "enableCultivationCatalogue":
      case "enableMeasureCatalogue":
      case "enableAnimalCategoryCatalogue":
        return true
      case "addField":
        if (step.arguments.b_id_farm_source !== b_id_farm_source) return false
        knownFieldIds.add(step.arguments.b_id_source)
        return true
      case "addHerd":
        if (step.arguments.b_id_farm_source !== b_id_farm_source) return false
        knownHerdIds.add(step.arguments.l_id_herd_source)
        return true
      case "addAnimalsToHerd":
      case "removeAnimalsFromHerd":
        return isKnown(knownHerdIds, step.arguments.l_id_herd_source)
      case "addCultivation":
        if (!isKnown(knownFieldIds, step.arguments.b_id_source)) return false
        knownCultivationIds.add(step.arguments.b_lu_id_source)
        return true
      case "addFertilizerApplicationInKgHa":
      case "addMeasure":
      case "addSoilAnalysis":
        return isKnown(knownFieldIds, step.arguments.b_id_source)
      case "addHarvest":
        return isKnown(knownCultivationIds, step.arguments.b_lu_id_source)
      case "addGrazing":
        // Only an invalid grazing has no herd; the summary counts it as left out
        return (
          (step.arguments.l_id_herd_source === null ||
            isKnown(knownHerdIds, step.arguments.l_id_herd_source)) &&
          isKnown(knownFieldIds, step.arguments.b_id_source)
        )
    }
    // Every step type returns above; tsc reports a step type that is not handled here.
    const unhandled: never = step
    return unhandled
  }

  return steps.filter(keep)
}
