import type {
  CatalogueCropProtectionItem,
  CatalogueCropProtectionSubstance,
  CatalogueCropProtectionUse,
  CatalogueCropProtectionUseCrop,
  CatalogueCropProtectionUseTarget,
} from "../cropprotection.types"
import type {
  CtgbAuthorisation,
  CtgbCropNode,
  CtgbDose,
  CtgbLabel,
  CtgbOrganismNode,
  CtgbSubstance,
  CtgbUse,
  CtgbUserType,
} from "./ctgb-api.types"
import { hashContent } from "../hash"
import { mapRestrictions } from "./ctgb-restrictions"

/** How long a product stays in the catalogue after the last day it could be used */
const MONTHS_KEPT_AFTER_LAST_USE = 18

/**
 * Longest period in which stocks may be used after the authorisation ended. Normally this is 18 months:
 * 6 for sale and 12 for use (article 46 of Regulation (EC) No 1107/2009). Ctgb sometimes gives more,
 * such as 21 months, so this has a wide margin.
 */
const MAX_MONTHS_USE_UP = 36

/** Ctgb id of the location "Onbedekt", the open field */
const OPEN_FIELD_LOCATION = 2

/** Dates from this year on are placeholders for "no end date", e.g. 7777-07-06 */
const FIRST_PLACEHOLDER_YEAR = 7000

const dutchDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Amsterdam",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/** An active substance with only the data from Ctgb. */
export type CtgbItemSubstance = Omit<
  CatalogueCropProtectionSubstance,
  "g_substance_priority_hazardous" | "g_substance_organic"
>

/** A use with only the data from Ctgb. */
export type CtgbItemUse = Omit<
  CatalogueCropProtectionUse,
  "g_use_crop_purpose" | "g_use_substance_max" | "hash"
>

/**
 * A product with only the data from Ctgb. The data from the reference files and the hashes are added
 * when the catalogue is read, so a correction there needs no new download.
 */
export interface CtgbItem extends Omit<
  CatalogueCropProtectionItem,
  "g_organic" | "substances" | "uses" | "hash"
> {
  substances: CtgbItemSubstance[]
  uses: CtgbItemUse[]
}

/** A number with a decimal comma, or a power for micro-organisms: "16,3", "1,5x10^8" or "3E10" */
const CONTENT = String.raw`(\d+(?:,\d+)?)(?:(?:x10\^|E)(\d+))?`
const CONTENT_NUMBER = new RegExp(`^${CONTENT}$`)
const CONTENT_RANGE = new RegExp(`^${CONTENT}\\s*-\\s*${CONTENT}$`)

/** Why a product is not in the catalogue. */
export type CtgbExclusionReason = "non-professional" | "no open-field use" | "expired"

/**
 * Converts a Ctgb timestamp to the calendar date in the Netherlands.
 *
 * Ctgb gives midnight in the Netherlands as a UTC time, so 2028-10-30T23:00Z is 31 October 2028.
 *
 * @param timestamp - Timestamp from the Ctgb API
 * @returns Date as `YYYY-MM-DD`; `null` when there is none, or when it is a placeholder for no end
 * @throws RangeError when the text is not a date: a wrong date must not turn into "no end date"
 */
export function toDutchDate(timestamp: string | undefined): string | null {
  if (!timestamp || Number(timestamp.slice(0, 4)) >= FIRST_PLACEHOLDER_YEAR) return null
  return dutchDate.format(new Date(timestamp))
}

/**
 * Gives the labels of a product for professional users.
 *
 * @param product - Product from the Ctgb API
 * @param period - `actual` for the current labels, `previous` for the earlier ones
 */
export function getProfessionalLabels(
  product: CtgbAuthorisation,
  period: "actual" | "previous",
): CtgbLabel[] {
  return (product.authorisation[period] ?? [])
    .filter(({ userType }) => isProfessional(userType))
    .flatMap(({ wCodings }) => wCodings ?? [])
}

/**
 * Gives the last day on which stocks may be used after the authorisation ended.
 *
 * Earlier labels have such a date too, while the product is still authorised. It then says nothing
 * about the product, so it only counts without a current label and after the expiry date.
 *
 * @param product - Product from the Ctgb API
 * @returns Date as `YYYY-MM-DD`, or `null` when there is no such period
 */
export function getUseUpEnd(product: CtgbAuthorisation): string | null {
  const expiry = toDutchDate(product.authorisation.expirationDate)
  if (!expiry || getProfessionalLabels(product, "actual").length) return null

  const lastDay = getProfessionalLabels(product, "previous")
    .map(({ graceUsageDate }) => toDutchDate(graceUsageDate))
    .filter((date) => date !== null)
    .sort()
    .at(-1)
  return lastDay && lastDay > expiry ? lastDay : null
}

/**
 * Gives the uses of a product that belong in the catalogue: for professional users, in the open
 * field.
 *
 * @param product - Product from the Ctgb API
 */
export function selectUses(product: CtgbAuthorisation): CtgbUse[] {
  return (product.uses ?? []).filter(
    ({ userType, targetLocations }) =>
      isProfessional(userType) && targetLocations?.some(({ id }) => id === OPEN_FIELD_LOCATION),
  )
}

/**
 * Gives the earliest day a product can have expired while it still belongs in the catalogue.
 *
 * Before the details of a product are downloaded, only its expiry date is known and not whether
 * stocks could be used after it. So this takes the longest use-up period.
 *
 * @param date - Day the data is downloaded, as `YYYY-MM-DD`
 */
export function getEarliestExpiry(date: string): string {
  return addMonths(date, -MAX_MONTHS_USE_UP - MONTHS_KEPT_AFTER_LAST_USE)
}

/**
 * Checks whether a product belongs in the catalogue.
 *
 * A product stays in the catalogue until 18 months after the last day it could be used, so that
 * earlier applications can still be recorded.
 *
 * @param product - Product from the Ctgb API
 * @param date - Day the data was downloaded, as `YYYY-MM-DD`
 * @returns Why the product is left out, or `null` when it belongs in the catalogue
 */
export function getExclusionReason(
  product: CtgbAuthorisation,
  date: string,
): CtgbExclusionReason | null {
  if (!isProfessional(product.userType)) return "non-professional"
  if (!selectUses(product).length) return "no open-field use"

  const expiry = toDutchDate(product.authorisation.expirationDate)
  const lastDay = expiry && (getUseUpEnd(product) ?? expiry)
  if (lastDay && date > addMonths(lastDay, MONTHS_KEPT_AFTER_LAST_USE)) return "expired"
  return null
}

/**
 * Translates a product from the Ctgb API to the fields of the catalogue.
 *
 * Copies of the same use or substance are removed. Values that cannot be read become `null` and are
 * reported, so that they are never mistaken for a real value.
 *
 * @param product - Product from the Ctgb API that belongs in the catalogue, see `getExclusionReason`
 * @returns The product, and a warning for each value that needs a check
 */
export async function mapAuthorisation(
  product: CtgbAuthorisation,
): Promise<{ item: CtgbItem; warnings: string[] }> {
  const warnings: string[] = []
  const id = `ctgb_${product.id}`
  const label = selectLabel(product)
  const { registrationNumber, expirationDate } = product.authorisation

  const item: CtgbItem = {
    g_id_catalogue: id,
    g_source: "ctgb",
    g_name: product.name.trim(),
    g_auth_number: registrationNumber?.nl ?? null,
    g_auth_type: product.authorisationType.type,
    g_outcome_types: (product.outcomeTypes ?? [])
      .map(({ descriptionNL }) => descriptionNL)
      .filter((name) => name !== undefined)
      .sort(),
    g_auth_start: toDutchDate(registrationNumber?.authorisationStartDate),
    g_auth_expiry: toDutchDate(expirationDate),
    g_auth_use_up_end: getUseUpEnd(product),
    g_label_url: label?.instructionOfUse?.document?.link ?? null,
    substances: mapSubstances(product, warnings),
    uses: await mapUses(product, id, toDutchDate(label?.authorisationStartDate), warnings),
  }
  return { item, warnings }
}

/**
 * Selects the label the uses come from: the newest current one with a PDF, or else the newest
 * current one. Without a current label, the same choice from the earlier labels.
 */
function selectLabel(product: CtgbAuthorisation): CtgbLabel | undefined {
  const current = getProfessionalLabels(product, "actual")
  const labels = current.length ? current : getProfessionalLabels(product, "previous")
  const withPdf = labels.filter(({ instructionOfUse }) => instructionOfUse?.document?.link)
  return (withPdf.length ? withPdf : labels).reduce<CtgbLabel | undefined>(
    (newest, label) =>
      !newest || (label.authorisationStartDate ?? "") > (newest.authorisationStartDate ?? "")
        ? label
        : newest,
    undefined,
  )
}

/**
 * Reports a product without a current label whose end date has not passed. Its uses and its link then
 * come from an earlier label, or it has no label at all, so a person has to check it at Ctgb.
 *
 * @param product - Product from the Ctgb API
 * @param date - Day the data was downloaded, as `YYYY-MM-DD`
 * @returns The warning, or `null` when nothing has to be checked
 */
export function getLabelWarning(product: CtgbAuthorisation, date: string): string | null {
  const expiry = toDutchDate(product.authorisation.expirationDate)
  if ((expiry && expiry < date) || getProfessionalLabels(product, "actual").length) return null
  return "no current label, while the end date has not passed"
}

function mapSubstances(product: CtgbAuthorisation, warnings: string[]): CtgbItemSubstance[] {
  const active = (product.compositions?.substances ?? []).filter(
    (substance) => substance.function?.isActiveSubstance,
  )
  // Some products list a substance twice, which would double the amount of active substance
  const substances = sortUnique(active.map((substance) => mapSubstance(substance, warnings)))
  if (substances.length < active.length) warnings.push("removed a copy of a substance")
  if (new Set(substances.map((s) => s.g_id_substance)).size < substances.length) {
    warnings.push("one substance with different contents")
  }
  return substances
}

function mapSubstance(
  { substance, concentration, concentrationUnit }: CtgbSubstance,
  warnings: string[],
): CtgbItemSubstance {
  const name = substance.nameNL?.trim() ?? ""
  if (!name) warnings.push(`substance ${substance.id} has no name`)

  const text = concentration?.trim() || null
  const content = text ? parseContent(text) : null
  if (!text || (content === null && !CONTENT_RANGE.test(text))) {
    warnings.push(`${name}: content "${text}" is not a number or a range`)
  }
  const cas = substance.casNumber?.trim()
  return {
    g_id_substance: String(substance.id),
    g_substance_name: name,
    g_substance_cas: cas && /^\d/.test(cas) ? cas : null,
    g_substance_content: content,
    g_substance_content_text: content === null ? text : null,
    g_substance_content_unit: concentrationUnit?.unitNL ?? null,
  }
}

/**
 * Reads the content of a substance as a number: "16,3" is 16.3 and "1,5x10^8" is 150 000 000.
 *
 * @returns `null` when the text is not one number, for example a range
 */
function parseContent(text: string): number | null {
  const [, digits, power = "0"] = CONTENT_NUMBER.exec(text) ?? []
  return digits ? Number(`${digits.replace(",", ".")}e${power}`) : null
}

/** Translates the uses, removes copies and gives each use a unique key. */
async function mapUses(
  product: CtgbAuthorisation,
  id: string,
  validFrom: string | null,
  warnings: string[],
): Promise<CtgbItemUse[]> {
  // Copies are compared after the translation: some differ only in fields that FDM does not have
  const uses = new Map<string, { name: string; summary: string; content: CtgbUseContent }>()
  for (const use of selectUses(product)) {
    const name = use.nameOfUse.name.trim()
    const { content, warnings: useWarnings } = mapUse(use)
    warnings.push(...useWarnings.map((warning) => `${name}: ${warning}`))
    if (!content.g_use_crops.length) {
      warnings.push(`${name}: left out, because it has no crop`)
      continue
    }
    const text = JSON.stringify([name, content])
    const summary = use.nameOfUse.usesSummaryNL?.trim() ?? ""
    const copy = uses.get(text)
    if (copy) warnings.push(`${name}: removed a copy`)
    // The first summary in the alphabet, because Ctgb does not always give the uses in the same order
    if (!copy || summary < copy.summary) uses.set(text, { name, summary, content })
  }

  const all = [...uses.values()].map((use) => {
    const isNameUnique = [...uses.values()].filter(({ name }) => name === use.name).length === 1
    return { ...use, label: isNameUnique ? use.name : `${use.name} ${use.summary}` }
  })
  const mapped = await Promise.all(
    all.map(async ({ name, label, content }) => {
      const isLabelUnique = all.filter((other) => other.label === label).length === 1
      const key = isLabelUnique ? label : `${name} ${await hashContent(content)}`
      return { g_use_key: `${id}_${key}`, ...content, g_use_valid_from: validFrom }
    }),
  )
  // Ctgb can give a use a name that looks like a name with a hash
  if (new Set(mapped.map((use) => use.g_use_key)).size < mapped.length) {
    throw new Error(`${id} has two uses with the same key`)
  }
  return mapped.sort((a, b) => (a.g_use_key < b.g_use_key ? -1 : 1))
}

type CtgbUseContent = Omit<CtgbItemUse, "g_use_key" | "g_use_valid_from">

function mapUse(use: CtgbUse): { content: CtgbUseContent; warnings: string[] } {
  const { restrictions, warnings } = mapRestrictions(use.restrictions)

  /** A maximum of zero would forbid the use, so it means that the value is missing. */
  const positive = (value: number | undefined, name: string): number | null => {
    if (value === 0) warnings.push(`${name} is 0`)
    return value || null
  }
  const dose = (value: CtgbDose | undefined, name: string) => {
    const amount = positive(value?.ratio, name)
    return { amount, unit: amount === null ? null : (value?.measure?.unitNL ?? null) }
  }

  /** Growth stages (BBCH) are texts from "0" to "99". */
  const growthStage = (value: string | undefined): number | null => {
    if (value === undefined) return null
    if (/^\d{1,2}$/.test(value.trim())) return Number(value)
    warnings.push(`growth stage "${value}" is not a number from 0 to 99`)
    return null
  }

  const { from, to } = use.growthStage ?? {}
  const { fromMonth, toMonth } = use.applicationTiming ?? {}
  const { perUse, perCropSeason } = use.amountOfApplications ?? {}
  let doseMax = dose(use.maximumProductDose, "maximum dose")
  let doseMaxSeason = dose(use.maximumProductDosePerCropSeason, "maximum dose per season")
  // One of the two is wrong, and only the label tells which one
  if (
    doseMax.unit === doseMaxSeason.unit &&
    (doseMax.amount ?? 0) > (doseMaxSeason.amount ?? Infinity)
  ) {
    warnings.push(`dose ${doseMax.amount} is above the maximum per season ${doseMaxSeason.amount}`)
    doseMax = { amount: null, unit: null }
    doseMaxSeason = { amount: null, unit: null }
  }

  let { min: waterMin = null, max: waterMax = null } = use.watervolumeScale ?? {}
  if (waterMin !== null && waterMax !== null && waterMin > waterMax) {
    warnings.push(`water volume from ${waterMin} to ${waterMax}`)
    waterMin = null
    waterMax = null
  }

  // Kept, because only the label tells whether 0 is a real value here
  if (use.minimumIntervalBetweenApplications === 0) warnings.push("minimum interval is 0 days")

  const content: CtgbUseContent = {
    g_use_crops: sortUnique(mapCrops(use.targetCrops)),
    g_use_targets: sortUnique(getSelected(use.targetOrganisms).map(mapTarget)),
    g_use_bbch_min: growthStage(from),
    g_use_bbch_max: growthStage(to),
    g_use_months: fromMonth && toMonth ? listMonths(fromMonth, toMonth) : null,
    g_use_dose_max: doseMax.amount,
    g_use_dose_unit: doseMax.unit,
    g_use_applications_max_cultivation: positive(perUse, "applications per crop cycle"),
    g_use_applications_max_12_months: positive(perCropSeason, "applications per 12 months"),
    g_use_dose_max_season: doseMaxSeason.amount,
    g_use_dose_max_season_unit: doseMaxSeason.unit,
    g_use_interval_min: use.minimumIntervalBetweenApplications ?? null,
    g_use_water_min: waterMin,
    g_use_water_max: waterMax,
    g_use_pre_harvest_interval: use.phiDays ?? null,
    g_use_remarks: use.remarks?.replace(/\r\n?/g, "\n").trim() || null,
    g_use_restrictions: sortUnique(restrictions),
  }
  return { content, warnings }
}

/**
 * Gives the crops at all levels of the tree that the use applies to, with the groups above them.
 *
 * A group is included when the label names the group. Some crops are only in the data as a group:
 * "Framboos" is a group with the items "Japanse wijnbes" and "Taybes".
 */
function mapCrops(
  nodes: CtgbCropNode[] = [],
  groups: string[] = [],
): CatalogueCropProtectionUseCrop[] {
  return nodes.flatMap(({ cropNL, groupNL, eppo, selected, complete, items }) => {
    const name = (cropNL ?? groupNL ?? "").trim()
    return [
      ...(selected || complete ? [{ name, groups, eppo: [...(eppo ?? [])].sort() }] : []),
      ...mapCrops(items, [...groups, name]),
    ]
  })
}

/** Uses the Dutch name; many organisms only have a scientific name. */
function mapTarget(node: CtgbOrganismNode): CatalogueCropProtectionUseTarget {
  const name =
    node.organismNL ?? node.groupNL ?? node.organismScientific ?? node.groupScientific ?? ""
  return { name: name.trim(), eppo: node.eppo ?? null }
}

/** Gives the selected nodes at all levels of the tree. */
function getSelected<T extends { selected?: boolean; items?: T[] }>(nodes: T[] = []): T[] {
  return nodes.flatMap((node) => [...(node.selected ? [node] : []), ...getSelected(node.items)])
}

/** Lists the months of a period, which can run over New Year: 10 to 3 is [10, 11, 12, 1, 2, 3]. */
function listMonths(from: number, to: number): number[] {
  const count = ((to - from + 12) % 12) + 1
  return Array.from({ length: count }, (_, index) => ((from - 1 + index) % 12) + 1)
}

/**
 * Sorts a list by its content, starting with the first field, and removes copies. Ctgb does not
 * always use the same order, and another order is not a change of the label.
 */
function sortUnique<T>(items: T[]): T[] {
  return [...new Map(items.map((item) => [JSON.stringify(item), item]))]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, item]) => item)
}

/** The user type "Both" includes professional users. */
function isProfessional(userType: CtgbUserType | undefined): boolean {
  return userType?.type !== "NonProfessional"
}

/** Adds a number of months; gives the last day of the month when the day does not exist. */
function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number)
  const lastDayOfMonth = new Date(Date.UTC(year, month + months, 0)).getUTCDate()
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDayOfMonth)))
    .toISOString()
    .slice(0, 10)
}
