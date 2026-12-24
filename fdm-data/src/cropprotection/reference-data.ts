import type { CtgbItem, CtgbItemUse } from "./catalogues/ctgb-map"
import type { CatalogueCropProtectionItem } from "./cropprotection.types"
import { getCropPurpose } from "./crop-link"
import labelCorrections from "./label-corrections.json"
import organicSubstances from "./organic-substances.json"
import prioritySubstances from "./priority-substances.json"
import substanceCaps from "./substance-caps.json"

/** Functions of a product, as in `g_outcome_types`, for which a substance counts as a herbicide */
const HERBICIDE_FUNCTIONS = ["Onkruidbestrijdingsmiddel", "Doodspuitmiddel"]

/** Units of a content that counts living units or activity, which only micro-organisms have */
const MICRO_ORGANISM_UNIT = /^(CFU|SP|GV|IU|PIB)\//

const CAS_NUMBER = /\d+-\d{2}-\d/g

const organicById = new Map(
  organicSubstances.substances.flatMap((row) => row.g_id_substance.map((id) => [id, row] as const)),
)
const correctionByUse = new Map(labelCorrections.uses.map((row) => [row.g_use_key, row]))
const priorityCas = new Set(prioritySubstances.substances.flatMap(({ cas }) => cas))

/**
 * Adds the data that Ctgb does not give: whether the substances are allowed in organic farming,
 * whether they are priority hazardous substances, the maximum amount per 12 months, and whether a use
 * is only for a crop grown for seed or young plants. Also corrects the values that differ from the label.
 *
 * @param item - Product with only the data from Ctgb
 * @returns The product with all fields of the catalogue, except the hashes
 */
export function addReferenceData(item: CtgbItem): CatalogueCropProtectionItem {
  const isHerbicide = item.g_outcome_types.some((type) => HERBICIDE_FUNCTIONS.includes(type))
  const substances = item.substances.map((substance) => ({
    ...substance,
    g_substance_priority_hazardous: isPriorityHazardous(
      substance.g_substance_cas,
      substance.g_substance_content_unit,
    ),
    g_substance_organic: isOrganic(
      substance.g_id_substance,
      substance.g_substance_content_unit,
      isHerbicide,
    ),
  }))

  const substanceMax = getSubstanceMax(item)
  return {
    ...item,
    g_organic: combineOrganic(substances.map((substance) => substance.g_substance_organic)),
    substances,
    uses: item.uses.map(correctUse).map((use) => ({
      ...use,
      g_use_crop_purpose: getCropPurpose(use),
      g_use_substance_max: substanceMax,
    })),
  }
}

/**
 * Replaces the values of a use that Ctgb filled in differently from the label, such as 14 kg/ha for
 * 0.14 kg/ha. A value is only replaced while Ctgb still gives the wrong one.
 */
function correctUse(use: CtgbItemUse): CtgbItemUse {
  const row = correctionByUse.get(use.g_use_key)
  if (!row) return use
  const { ctgb, label, crops_not_on_label: otherCrops = [] } = row
  const current = Object.fromEntries(
    Object.keys(ctgb).map((key) => [key, use[key as keyof CtgbItemUse]]),
  )
  if (JSON.stringify(current) !== JSON.stringify(ctgb)) return use
  return {
    ...use,
    ...label,
    g_use_crops: use.g_use_crops.filter(({ name }) => !otherCrops.includes(name)),
  }
}

/**
 * Whether Annex I of Regulation (EU) 2021/1165 allows a substance. A substance that is not in the
 * list is not allowed. Micro-organisms are allowed as a group (point 3 of the annex).
 *
 * The `condition` in the file is information for the person who maintains it. Ctgb does not give the
 * origin of a substance, so a condition about the origin cannot be checked here.
 *
 * Basic substances may not be used as a herbicide either, but `except_herbicide` is `false` for
 * them: one product covers all uses of the substance. Vinegar, for example, is allowed to treat seed
 * and not against weeds, so this has to be checked for each use, with its targets.
 */
function isOrganic(id: string, unit: string | null, isHerbicide: boolean): boolean | null {
  const row = organicById.get(id)
  if (!row) return MICRO_ORGANISM_UNIT.test(unit ?? "")
  if (row.except_herbicide && isHerbicide) return false
  return row.status === "allowed" ? true : null
}

/** One substance that is not allowed is enough to exclude the product. */
function combineOrganic(substances: (boolean | null)[]): boolean | null {
  if (!substances.length) return null
  if (substances.includes(false)) return false
  return substances.includes(null) ? null : true
}

/**
 * Whether a substance is in the list of priority hazardous substances. A Ctgb text can hold several
 * CAS numbers, for example for a mixture.
 *
 * @returns `null` without a CAS number, because the substance cannot be compared then. The list has
 * no micro-organisms, so these are always `false`.
 */
function isPriorityHazardous(cas: string | null, unit: string | null): boolean | null {
  if (MICRO_ORGANISM_UNIT.test(unit ?? "")) return false
  const numbers = cas?.match(CAS_NUMBER)
  return numbers ? numbers.some((number) => priorityCas.has(number)) : null
}

/**
 * Maximum for all products with the same substance together. Only for a product whose label was read
 * and gives this maximum.
 */
function getSubstanceMax(item: CtgbItem): number | null {
  const cap = findCap(item)
  return cap?.labels.some((number) => number === item.g_auth_number)
    ? cap.g_use_substance_max
    : null
}

/** Only for a product with one active substance: otherwise it is not clear which one it is about. */
function findCap({ substances }: CtgbItem) {
  if (substances.length !== 1) return undefined
  return substanceCaps.substances.find((row) => row.g_id_substance === substances[0].g_id_substance)
}

/**
 * Gives the products that may have a maximum amount of active substance on their label, because other
 * products with the same substance have one, while nobody has read the label yet. Read it and add the
 * product to `labels` or `except_products` in `substance-caps.json`.
 */
export function findUnreadSubstanceMax(items: CtgbItem[]): CtgbItem[] {
  return items.filter((item) => {
    const cap = findCap(item)
    if (!cap || cap.labels.some((number) => number === item.g_auth_number)) return false
    return !cap.except_products.some((id) => id === item.g_id_catalogue)
  })
}
