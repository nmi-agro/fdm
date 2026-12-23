import type { ImportFarmStep } from "./schemas"

const COUNT_WARNINGS = new Set(["missing_grazing_count", "invalid_grazing_count"])

/**
 * Whether the step is a grazing that is `invalid` only because the legacy portal has no number of
 * animals for it. Ask the user for the number and pass it as `default_grazing_count` to
 * `importLegacyFarmOfUser`: the new export has these grazings with that number.
 *
 * @param step - A step of the export.
 * @returns `true` for a grazing with a field and dates that only lacks its number of animals.
 */
export function lacksOnlyGrazingCount(
  step: ImportFarmStep,
): step is Extract<ImportFarmStep, { functionName: "addGrazing" }> {
  return (
    step.functionName === "addGrazing" &&
    step.status === "invalid" &&
    step.arguments.b_id_source !== null &&
    step.arguments.l_grazing_start !== null &&
    step.arguments.l_grazing_end !== null &&
    step.warnings.some((warning) => COUNT_WARNINGS.has(warning)) &&
    step.warnings.every(
      (warning) => COUNT_WARNINGS.has(warning) || warning === "missing_cattle_type",
    )
  )
}
