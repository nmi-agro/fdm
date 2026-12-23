import type { NutrientAdviceCut } from "./types"

/** A harvested or planned grassland cut, with its dry matter yield when known. */
export interface GrasslandCut {
  /** Date of the cut. */
  date: Date
  /** Dry matter yield of the cut (kg DS/ha), or `null` when unknown. */
  dmYield: number | null
}

/** The nutrient advice of one cut, for the cut weight (yield class) that follows from its yield. */
export type CutAdviceForYield = NutrientAdviceCut & {
  /** Date of the cut. */
  date: Date
}

/**
 * Classifies the cut weight (snedezwaarte) of a grassland cut from its dry matter yield
 * (kg DS/ha), following the standard Dutch yield classes for grassland.
 *
 * @param dmYield - Dry matter yield of the cut (kg DS/ha).
 * @returns The yield class: `VLG` (≤ 1,000), `LG` (< 1,500), `G` (< 2,000), `LM` (< 2,500), `M` (≤ 3,000) or `HM` (> 3,000).
 */
export function classifyYieldClass(dmYield: number): NutrientAdviceCut["yieldclass"] {
  if (dmYield <= 1000) return "VLG" // Zeer licht weiden
  if (dmYield < 1500) return "LG" // Licht weiden
  if (dmYield < 2000) return "G" // Normaal weiden
  if (dmYield < 2500) return "LM" // Licht maaien
  if (dmYield <= 3000) return "M" // Normaal maaien
  return "HM" // Zwaar maaien
}

/**
 * Selects the nutrient advice per cut for the cuts of a grassland field with a known dry matter
 * yield. The per-cut advice comes in a variant per yield class; the yield of a cut decides which
 * variant applies. The cuts of the year are matched by order: the first cut by date is cut 1 of
 * the advice, and so on.
 *
 * @param cuts - The per-cut advice of the field, with a variant per yield class.
 * @param harvests - The harvested or planned cuts of the field in the year.
 * @returns The advice per cut, for the cuts with a known yield and a matching variant, in cut order.
 */
export function selectCutAdviceForYield(
  cuts: NutrientAdviceCut[],
  harvests: GrasslandCut[],
): CutAdviceForYield[] {
  const cutNumbers = [...new Set(cuts.map((cut) => cut.cut))].sort((a, b) => a - b)
  const sortedHarvests = [...harvests].sort((a, b) => a.date.getTime() - b.date.getTime())
  const result: CutAdviceForYield[] = []
  for (const [index, cutNumber] of cutNumbers.entries()) {
    const harvest = sortedHarvests[index]
    if (!harvest || harvest.dmYield == null) continue
    const yieldclass = classifyYieldClass(harvest.dmYield)
    const advice = cuts.find((cut) => cut.cut === cutNumber && cut.yieldclass === yieldclass)
    if (advice) result.push({ ...advice, date: harvest.date })
  }
  return result
}
