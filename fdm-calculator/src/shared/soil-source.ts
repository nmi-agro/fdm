import type { CurrentSoilData } from "@nmi-agro/fdm-core"

/**
 * Source code (`a_source`) of NMI BodemSchat soil estimates. These values are estimated from
 * public soil and field data, not measured by a laboratory, so results that rely on them are
 * less certain than results based on a soil analysis.
 */
export const NMI_ESTIMATE_SOURCE = "nl-other-nmi"

/** Whether the current soil data of a field is measured, estimated or missing. */
export type SoilStatus = "estimated" | "measured" | "missing"

/**
 * Classifies the current soil data of a field: `measured` when a source other than the NMI
 * estimate ({@link NMI_ESTIMATE_SOURCE}) contributes, `estimated` when only that estimate
 * contributes, and `missing` without any soil data.
 *
 * @param currentSoilData - The current soil data of the field, or an empty list.
 * @returns The soil status of the field.
 */
export function getSoilStatus(currentSoilData: CurrentSoilData | []): SoilStatus {
  if (currentSoilData.length === 0) return "missing"

  const sources = new Set(
    currentSoilData.flatMap((item) => item.sources.map((source) => source.a_source)),
  )
  if (Array.from(sources).some((source) => source !== NMI_ESTIMATE_SOURCE)) return "measured"
  if (sources.has(NMI_ESTIMATE_SOURCE)) return "estimated"
  return "missing"
}
