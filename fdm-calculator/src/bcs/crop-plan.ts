import type { OmCropCategory } from "./index"
import { findHoofdteelt } from "../shared/hoofdteelt"

/** Minimal cultivation shape required to derive crop plan fractions. */
export interface CultivationForCropPlan {
  b_lu_catalogue: string
  /** b_lu_croprotation from the cultivations catalogue. */
  b_lu_croprotation?: string | null
  b_lu_start?: Date | string | null
  b_lu_end?: Date | string | null
}

/** Derived crop plan fractions and metadata used for pH and OM BCS scoring. */
export interface CropPlanFractions {
  d_cp_starch: number
  d_cp_potato: number
  d_cp_sugarbeet: number
  d_cp_grass: number
  d_cp_mais: number
  b_lu_is_clover: boolean
  om_crop_category: OmCropCategory
}

/** Maps b_lu_croprotation to the d_cp_* bucket it counts towards. */
const ROTATION_TO_BUCKET: Partial<
  Record<
    string,
    keyof Pick<
      CropPlanFractions,
      "d_cp_starch" | "d_cp_potato" | "d_cp_sugarbeet" | "d_cp_grass" | "d_cp_mais"
    >
  >
> = {
  starch: "d_cp_starch",
  potato: "d_cp_potato",
  sugarbeet: "d_cp_sugarbeet",
  grass: "d_cp_grass",
  clover: "d_cp_grass",
  alfalfa: "d_cp_grass",
  nature: "d_cp_grass",
  maize: "d_cp_mais",
}

const GRASS_ROTATION_TYPES = new Set(["grass", "clover", "alfalfa"])

/**
 * Number of calendar years in the crop plan, up to and including the BCS year.
 *
 * Assumption, without a public source: five years covers a common arable rotation, and lets a
 * field that was converted from long-term grassland count as arable land after three years.
 */
const CROP_PLAN_YEARS = 5

/**
 * Derives crop plan fractions (d_cp_*) and crop category from cultivation history.
 *
 * Uses `findHoofdteelt` to identify the main crop (hoofdteelt) of each of the last
 * `CROP_PLAN_YEARS` calendar years, up to and including `bcsYear`, so a cultivation that started
 * in an earlier year counts in each year in which it is still the main crop.
 *
 * Catch crops (croprotation "catchcrop") are never the main crop here: they often have no end
 * date, and would otherwise count in every later year without a recorded crop.
 *
 * d_cp_* = years with that crop as hoofdteelt / years with any hoofdteelt (0–1)
 *
 * Years without a hoofdteelt are left out of the fractions: they are not treated as fallow
 * (groene braak), which would count as grass.
 *
 * `om_crop_category` is based on the hoofdteelt of `bcsYear` itself, and is "akkerbouw" when
 * that year has none.
 * `b_lu_is_clover` is true when the bcsYear hoofdteelt has croprotation "clover".
 *
 * @param cultivations - Cultivation history of the field; cultivations without a start date are skipped.
 * @param bcsYear - Calendar year of the soil condition assessment.
 * @returns The crop plan fractions (0–1) and the crop category of `bcsYear`.
 */
export function deriveCropPlanFractions(
  cultivations: CultivationForCropPlan[],
  bcsYear: number,
): CropPlanFractions {
  const empty: CropPlanFractions = {
    d_cp_starch: 0,
    d_cp_potato: 0,
    d_cp_sugarbeet: 0,
    d_cp_grass: 0,
    d_cp_mais: 0,
    b_lu_is_clover: false,
    om_crop_category: "akkerbouw",
  }

  if (cultivations.length === 0) return empty

  const cultivationsForHoofdteelt = cultivations
    .filter((c) => c.b_lu_croprotation !== "catchcrop")
    .map((c) => ({
      ...c,
      b_lu_catalogue: c.b_lu_catalogue,
      b_lu_start: c.b_lu_start ? new Date(c.b_lu_start) : null,
      b_lu_end: c.b_lu_end ? new Date(c.b_lu_end) : null,
    }))

  const counts = {
    d_cp_starch: 0,
    d_cp_potato: 0,
    d_cp_sugarbeet: 0,
    d_cp_grass: 0,
    d_cp_mais: 0,
  }
  let bcsYearRotation: string | null = null
  let totalYears = 0

  for (let year = bcsYear - CROP_PLAN_YEARS + 1; year <= bcsYear; year++) {
    const hoofdteelt = findHoofdteelt(cultivationsForHoofdteelt, year, true)
    if (!hoofdteelt) continue
    totalYears++
    const rotation = hoofdteelt.b_lu_croprotation ?? null
    const bucket = rotation ? ROTATION_TO_BUCKET[rotation] : undefined
    if (bucket) counts[bucket]++
    if (year === bcsYear) bcsYearRotation = rotation
  }

  if (totalYears === 0) return empty

  let om_crop_category: OmCropCategory = "akkerbouw"
  if (bcsYearRotation && GRASS_ROTATION_TYPES.has(bcsYearRotation)) {
    om_crop_category = "grasland"
  } else if (bcsYearRotation === "maize") {
    om_crop_category = "mais"
  } else if (bcsYearRotation === "nature") {
    om_crop_category = "natuur"
  }

  return {
    d_cp_starch: counts.d_cp_starch / totalYears,
    d_cp_potato: counts.d_cp_potato / totalYears,
    d_cp_sugarbeet: counts.d_cp_sugarbeet / totalYears,
    d_cp_grass: counts.d_cp_grass / totalYears,
    d_cp_mais: counts.d_cp_mais / totalYears,
    b_lu_is_clover: bcsYearRotation === "clover",
    om_crop_category,
  }
}
