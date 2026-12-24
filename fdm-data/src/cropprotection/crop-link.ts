import type {
  CatalogueCropProtectionUse,
  CatalogueCropProtectionUseCrop,
  CropProtectionCropLinkItem,
  CropProtectionUsePurpose,
} from "./cropprotection.types"

/** Parts of a BRP name that tell the purpose of the crop, with the group on the labels for it */
const PURPOSE_GROUPS: Record<string, string> = {
  graszaad: "Graszaadteelt",
  groenbemesting: "Groenbemesters",
}
/** Parts of a BRP name that do not change which crop on the label it is */
const IGNORED_PARTS = new Set(["productie", "vanggewas"])

type CropLinkTarget = Pick<
  CropProtectionCropLinkItem,
  "g_crop_label_term" | "g_crop_label_group" | "g_crop_label_purpose" | "g_crop_eppo"
>

/** Remarks for a crop grown for seed; "zaadproductie" is the normal product of flax and caraway */
const SEED = /zaadteelt/i
/** Remarks for young plants; "preiplantgoed" does not count, because labels only name it to exclude it */
const PROPAGATION = /vermeerder|opkweek|\(plantgoed\)|^toepassingsgebied:.*\bplantgoed\b/i
/** Remarks for the normal product and young plants together, e.g. "productie en vermeerdering" */
const PRODUCTION_AND_PROPAGATION = /productie en (vermeerder|opkweek)/i
/**
 * "asperge teelt, opkweek en vermeerdering": the only use with this text has other crops than
 * asparagus in the Ctgb data, so it is not clear for which crops the young plants are allowed
 */
const UNCLEAR_PROPAGATION = /\bteelt, opkweek/i

/**
 * Tells whether a use is for a crop grown for seed or for young plants.
 *
 * Most labels show this in the name of the crop, e.g. "Groentenzaadteelt". Some give the normal crop
 * and name the purpose at the start of the remarks: "Toepassingsgebied: pastinaak voor zaadteelt".
 *
 * @returns The purpose in the remarks; null when there is none or when the crop names show it
 */
export function getCropPurpose({
  g_use_crops,
  g_use_remarks,
}: Pick<
  CatalogueCropProtectionUse,
  "g_use_crops" | "g_use_remarks"
>): CropProtectionUsePurpose | null {
  // The first line says what the use is for; other crops can be named further on
  const [firstLine] = (g_use_remarks ?? "").split("\n")
  const isInCropName = (text: RegExp) =>
    g_use_crops.some(({ name, groups }) => [name, ...groups].some((item) => text.test(item)))

  if (SEED.test(firstLine)) return isInCropName(SEED) ? null : "seed"
  if (!PROPAGATION.test(firstLine) || UNCLEAR_PROPAGATION.test(firstLine)) return null
  if (isInCropName(PROPAGATION)) return null
  return PRODUCTION_AND_PROPAGATION.test(firstLine) ? "production_and_propagation" : "propagation"
}

/** Tells whether a use applies to the cultivation of a link. */
export function isUseForCropLink(
  use: Pick<CatalogueCropProtectionUse, "g_use_crops" | "g_use_crop_purpose">,
  link: CropLinkTarget,
): boolean {
  const { g_crop_label_term: term, g_crop_label_group: group } = link
  if (term === null || group === null) return false
  const isPurpose =
    use.g_use_crop_purpose === "production_and_propagation"
      ? link.g_crop_label_purpose !== "seed"
      : use.g_use_crop_purpose === link.g_crop_label_purpose
  if (!isPurpose) return false
  return use.g_use_crops.some(({ name, groups }) => name === term && groups.includes(group))
}

/**
 * Looks for the crop on the labels with the same name as a cultivation in the BRP list.
 *
 * The name is turned around first ("tarwe, winter-" is "wintertarwe"), and plural and singular
 * count as the same name. There is no result when the name can mean two things on the labels, such
 * as a crop for seed and a green manure, and the BRP name does not tell which one. A person then
 * has to choose.
 *
 * @param name - Dutch name of the cultivation in the BRP list
 * @param labelCrops - Crops on the labels
 */
export function matchCrop(
  name: string,
  labelCrops: CatalogueCropProtectionUseCrop[],
): CropLinkTarget | null {
  const [crop, ...parts] = name
    .replace(/\([^)]*\)/g, "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && !IGNORED_PARTS.has(part))
  if (!crop) return null
  let cropName = crop
  let purpose: string | undefined
  for (const part of parts) {
    if (part in PURPOSE_GROUPS) purpose = PURPOSE_GROUPS[part]
    else if (part.endsWith("-")) cropName = part.slice(0, -1) + cropName
    // "klaver, rode"
    else if (/^\p{L}+$/u.test(part)) cropName = `${part} ${cropName}`
    else return null
  }

  const key = toComparable(cropName)
  const found = labelCrops.filter(
    (labelCrop) =>
      toComparable(labelCrop.name) === key && (!purpose || labelCrop.groups.includes(purpose)),
  )
  const [first] = found
  if (!first || found.some((labelCrop) => labelCrop.name !== first.name)) return null
  // Crops with the same first two groups have the same meaning
  const area = first.groups.slice(0, 2).join()
  if (!purpose && found.some(({ groups }) => groups.slice(0, 2).join() !== area)) return null
  const sharedGroups = first.groups.filter((item) =>
    found.every(({ groups }) => groups.includes(item)),
  )
  const group = purpose ?? sharedGroups.at(-1)
  if (!group) return null
  return {
    g_crop_label_term: first.name,
    g_crop_label_group: group,
    g_crop_label_purpose: null,
    g_crop_eppo: getCropEppo(first.name, labelCrops),
  }
}

/**
 * Gives the EPPO code of a crop on the labels. Ctgb does not always fill in the same code, so this
 * is the code that is used most.
 *
 * @returns The code, or null when Ctgb has none or only gives lists of codes
 */
export function getCropEppo(
  name: string,
  labelCrops: CatalogueCropProtectionUseCrop[],
): string | null {
  const counts = new Map<string, number>()
  for (const { name: other, eppo } of labelCrops) {
    if (other !== name || eppo.length !== 1) continue
    counts.set(eppo[0], (counts.get(eppo[0]) ?? 0) + 1)
  }
  return [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))[0]?.[0] ?? null
}

/** Removes the differences between names that do not matter: "Uien" and "ui", "bonen" and "boon". */
function toComparable(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z]/g, "")
    .replace(/(en|s)$/, "")
    .replace(/([a-z])\1/g, "$1")
    .replace(/v$/, "f")
    .replace(/z$/, "s")
}
