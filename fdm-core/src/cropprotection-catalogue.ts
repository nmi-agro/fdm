/**
 * Brings the crop protection catalogue of fdm-data into the database.
 *
 * An application points to the version of a use that was on the label on its date. So a use never
 * changes: the old version is closed and a new one is added.
 */
import type {
  CatalogueCropProtection,
  CatalogueCropProtectionItem,
  CatalogueCropProtectionName,
  CatalogueCropProtectionUse,
  CropProtectionAreaRuleItem,
  CropProtectionCropLinkItem,
} from "@nmi-agro/fdm-data"
import type { PgTable } from "drizzle-orm/pg-core"
import {
  getCropProtectionAreaRules,
  getCropProtectionCatalogue,
  getCropProtectionCatalogueDate,
  getCropProtectionCropLinks,
  getCropProtectionVersion,
} from "@nmi-agro/fdm-data"
import { eq, inArray, sql } from "drizzle-orm"
import { createHash } from "node:crypto"
import type { FdmType } from "./fdm.types"
import * as schema from "./db/schema"
import { handleError } from "./error"
import { createId } from "./id"

/** PostgreSQL allows 65,535 values per statement, and a use has almost 30 */
const BATCH_SIZE = 1000

/** The crop protection data of one source, as fdm-data gives it. */
export interface CropProtectionData {
  source: CatalogueCropProtectionName
  /** Day on which the source was downloaded, as `YYYY-MM-DD` */
  sourceDate: string
  /** Version of the content; goes up with every change */
  version: number
  /** The products and uses, each with a hash */
  products: CatalogueCropProtection
  cropLinks: CropProtectionCropLinkItem[]
  areaRules: CropProtectionAreaRuleItem[]
}

type UseVersion = Pick<
  schema.cropProtectionCatalogueUsesTypeSelect,
  "g_id_use" | "g_id_catalogue" | "g_use_key" | "g_use_valid_from" | "g_use_valid_to" | "hash"
>
type StoredProduct = Pick<
  schema.cropProtectionCatalogueTypeSelect,
  "g_id_catalogue" | "g_auth_expiry" | "g_auth_use_up_end" | "g_label_start" | "hash"
>

/** Changes in the versions of the uses. */
interface UseChanges {
  /** Last day of the versions that end, by `g_id_use` */
  closed: Map<string, string>
  added: { g_id_catalogue: string; use: CatalogueCropProtectionUse; g_use_valid_from: string }[]
}

/**
 * Synchronises the crop protection catalogue, the crop links and the area rules of fdm-data. Loading
 * the catalogue takes about a second, so this only happens when fdm-data has a newer version.
 */
export async function syncCropProtectionCatalogue(fdm: FdmType): Promise<void> {
  const source = "ctgb"
  const version = getCropProtectionVersion()
  try {
    const last = await getLastSync(fdm, source)
    if (last && last.g_source_version >= version) return
  } catch (err) {
    throw handleError(err, "Exception for syncCropProtectionCatalogue")
  }
  await syncCropProtectionData(fdm, {
    source,
    sourceDate: await getCropProtectionCatalogueDate(source),
    version,
    products: await getCropProtectionCatalogue(source),
    cropLinks: getCropProtectionCropLinks(),
    areaRules: getCropProtectionAreaRules(),
  })
}

/** Gives the date and version of the data that is in the database; undefined before the first sync. */
async function getLastSync(
  fdm: FdmType,
  source: CatalogueCropProtectionName,
): Promise<schema.cropProtectionCatalogueSyncingTypeSelect | undefined> {
  const syncing = schema.cropProtectionCatalogueSyncing
  const [last] = await fdm.select().from(syncing).where(eq(syncing.g_source, source))
  return last
}

/**
 * Synchronises the given crop protection data. A second run with the same data changes nothing.
 *
 * - Data that is older than the database is ignored. That happens when an earlier release is put
 *   back; it would close uses that are still on the label.
 * - A product that is not in the data any more keeps its row, because an application can point to it.
 * - The crop links and area rules are replaced, because nothing points to them.
 *
 * The cultivations of the crop links must be in the database already.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param data The data of one source.
 */
export async function syncCropProtectionData(
  fdm: FdmType,
  data: CropProtectionData,
): Promise<void> {
  try {
    await fdm.transaction(async (tx) => {
      // Two syncs at the same time, such as two deploys, run one after the other
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cropprotection_catalogue'))`)

      const syncing = schema.cropProtectionCatalogueSyncing
      const last = await getLastSync(tx, data.source)
      if (last && last.g_source_version > data.version) return

      const catalogue = schema.cropProtectionCatalogue
      const uses = schema.cropProtectionCatalogueUses
      const storedProducts = await tx
        .select({
          g_id_catalogue: catalogue.g_id_catalogue,
          g_auth_expiry: catalogue.g_auth_expiry,
          g_auth_use_up_end: catalogue.g_auth_use_up_end,
          g_label_start: catalogue.g_label_start,
          hash: catalogue.hash,
        })
        .from(catalogue)
        .where(eq(catalogue.g_source, data.source))
      const storedUses = await tx
        .select({
          g_id_use: uses.g_id_use,
          g_id_catalogue: uses.g_id_catalogue,
          g_use_key: uses.g_use_key,
          g_use_valid_from: uses.g_use_valid_from,
          g_use_valid_to: uses.g_use_valid_to,
          hash: uses.hash,
        })
        .from(uses)
        .innerJoin(catalogue, eq(uses.g_id_catalogue, catalogue.g_id_catalogue))
        .where(eq(catalogue.g_source, data.source))

      await saveProducts(tx, data, storedProducts)
      await saveUses(
        tx,
        compareUses(data, storedProducts, storedUses, last?.g_source_date === data.sourceDate),
      )
      await replaceCropLinks(tx, data.cropLinks)
      await replaceAreaRules(tx, data.areaRules)

      const values = { g_source_date: data.sourceDate, g_source_version: data.version }
      if (!last) {
        await tx.insert(syncing).values({ g_source: data.source, ...values })
      } else if (last.g_source_version !== data.version || last.g_source_date !== data.sourceDate) {
        await tx
          .update(syncing)
          .set({ ...values, updated: new Date() })
          .where(eq(syncing.g_source, data.source))
      }
    })
  } catch (err) {
    throw handleError(err, "Exception for syncCropProtectionData", {
      source: data.source,
      version: data.version,
    })
  }
}

/**
 * Compares the uses in the data with the stored versions.
 *
 * | Change                      | Last day of the old version   | First day of the new version |
 * | --------------------------- | ----------------------------- | ---------------------------- |
 * | New label, use changed      | the day before the new label  | start of the new label       |
 * | New label, use not on it    | the day before the new label  | –                            |
 * | Same label, use changed     | the day before its first day  | first day of the old version |
 * | Same label, use not on it   | the day before its first day  | –                            |
 * | Product withdrawn           | the day before the download   | –                            |
 * | Product ended               | last day of the product       | –                            |
 * | Use is new or returns       | –                             | start of the label           |
 *
 * A change without a new label, or a product that is gone from the same download, is a correction. The old version was never right, so it ends before it
 * starts and applies on no date.
 *
 * @param isSameDownload Whether the data comes from the same download as the last sync
 */
function compareUses(
  { products, sourceDate }: CropProtectionData,
  storedProducts: StoredProduct[],
  storedUses: UseVersion[],
  isSameDownload: boolean,
): UseChanges {
  const closed: UseChanges["closed"] = new Map()
  const added: UseChanges["added"] = []
  const labelStarts = new Map(storedProducts.map((row) => [row.g_id_catalogue, row.g_label_start]))
  const versionsByProduct = groupBy(storedUses, (version) => version.g_id_catalogue)

  /** Ends a version. Without a day, or with a day before it starts, it applies on no date. */
  const close = (version: UseVersion, lastDay: string | null) => {
    const dayBeforeStart = getDayBefore(version.g_use_valid_from)
    const end = lastDay && lastDay > dayBeforeStart ? lastDay : dayBeforeStart
    closed.set(version.g_id_use, end)
  }

  for (const product of products) {
    const { g_id_catalogue } = product
    const labelStart = getLabelStart(product, sourceDate)
    const lastLabelStart = labelStarts.get(g_id_catalogue)
    const isNewLabel = !lastLabelStart || labelStart > lastLabelStart
    const lastDay = isNewLabel ? getDayBefore(labelStart) : null

    const versionsByKey = groupBy(
      versionsByProduct.get(g_id_catalogue) ?? [],
      (version) => version.g_use_key,
    )
    for (const use of product.uses) {
      const versions = versionsByKey.get(use.g_use_key) ?? []
      versionsByKey.delete(use.g_use_key)
      const current = versions.find((version) => version.g_use_valid_to === null)
      if (current && current.hash === use.hash) continue
      if (current) close(current, lastDay)

      const isCorrection = current && !isNewLabel
      added.push({
        g_id_catalogue,
        use,
        g_use_valid_from: isCorrection
          ? current.g_use_valid_from
          : getFirstFreeDay(labelStart, versions, closed),
      })
    }
    for (const version of [...versionsByKey.values()].flat()) {
      if (version.g_use_valid_to === null) close(version, lastDay)
    }
  }

  const inData = new Set(products.map((product) => product.g_id_catalogue))
  for (const product of storedProducts) {
    if (inData.has(product.g_id_catalogue)) continue
    // A product that ended before the download keeps its own end date
    const productEnd = product.g_auth_use_up_end ?? product.g_auth_expiry
    const dayBeforeDownload = getDayBefore(sourceDate)
    const lastDay = productEnd && productEnd < dayBeforeDownload ? productEnd : dayBeforeDownload
    for (const version of versionsByProduct.get(product.g_id_catalogue) ?? []) {
      if (version.g_use_valid_to === null) close(version, isSameDownload ? null : lastDay)
    }
  }
  return { closed, added }
}

/** Gives the first day, from a given day, on which no earlier version of the use applied. */
function getFirstFreeDay(
  day: string,
  versions: UseVersion[],
  closed: UseChanges["closed"],
): string {
  let first = day
  for (const version of versions) {
    const end = closed.get(version.g_id_use) ?? version.g_use_valid_to
    // A version that ends before it starts never applied
    if (end && end >= version.g_use_valid_from && end >= first) first = addDays(end, 1)
  }
  return first
}

/**
 * Gives the start of the current label, which is the same for all uses of a product. Without it, the
 * start of the authorisation is used, or else the day of the download.
 */
function getLabelStart(product: CatalogueCropProtectionItem, sourceDate: string): string {
  return product.uses[0]?.g_use_valid_from ?? product.g_auth_start ?? sourceDate
}

/** Adds new products and updates the ones that changed, with their substances. */
async function saveProducts(
  tx: FdmType,
  { products, sourceDate }: CropProtectionData,
  storedProducts: StoredProduct[],
): Promise<void> {
  const stored = new Map(storedProducts.map((row) => [row.g_id_catalogue, row]))
  const newProducts: schema.cropProtectionCatalogueTypeInsert[] = []
  const substances: schema.cropProtectionCatalogueSubstancesTypeInsert[] = []
  const catalogue = schema.cropProtectionCatalogue
  const substanceTable = schema.cropProtectionCatalogueSubstances

  for (const product of products) {
    const { uses: _uses, substances: productSubstances, ...fields } = product
    const { g_id_catalogue } = fields
    const row = { ...fields, g_label_start: getLabelStart(product, sourceDate) }
    const last = stored.get(g_id_catalogue)
    if (last && last.hash === row.hash && last.g_label_start === row.g_label_start) continue

    if (last) {
      await tx
        .update(catalogue)
        .set({ ...row, updated: new Date() })
        .where(eq(catalogue.g_id_catalogue, g_id_catalogue))
      await tx.delete(substanceTable).where(eq(substanceTable.g_id_catalogue, g_id_catalogue))
    } else {
      newProducts.push(row)
    }
    for (const substance of productSubstances) {
      substances.push({ ...substance, g_id_product_substance: createId(), g_id_catalogue })
    }
  }
  await insertInBatches(tx, catalogue, newProducts)
  await insertInBatches(tx, substanceTable, substances)
}

/** Closes and adds versions of uses, with their restrictions and their lists of crops and targets. */
async function saveUses(tx: FdmType, { closed, added }: UseChanges): Promise<void> {
  const useTable = schema.cropProtectionCatalogueUses
  // First close, because a use can have only one current version
  const versionsByLastDay = groupBy([...closed], ([, lastDay]) => lastDay)
  for (const [g_use_valid_to, versions] of versionsByLastDay) {
    await tx
      .update(useTable)
      .set({ g_use_valid_to, updated: new Date() })
      .where(
        inArray(
          useTable.g_id_use,
          versions.map(([g_id_use]) => g_id_use),
        ),
      )
  }

  const cropLists = new SharedLists(
    ({ name, groups }: CatalogueCropProtectionUse["g_use_crops"][number]) => [name, groups],
  )
  const targetLists = new SharedLists(
    ({ name, eppo }: CatalogueCropProtectionUse["g_use_targets"][number]) => [name, eppo],
  )
  const uses: schema.cropProtectionCatalogueUsesTypeInsert[] = []
  const restrictions: schema.cropProtectionCatalogueUseRestrictionsTypeInsert[] = []
  for (const { g_id_catalogue, use, g_use_valid_from } of added) {
    const { g_use_crops, g_use_targets, g_use_restrictions, ...fields } = use
    const g_id_use = createId()
    uses.push({
      ...fields,
      g_id_use,
      g_id_catalogue,
      g_id_use_crops: cropLists.add(g_use_crops),
      g_id_use_targets: targetLists.add(g_use_targets),
      g_use_valid_from,
    })
    for (const restriction of g_use_restrictions) {
      restrictions.push({
        g_id_use_restriction: createId(),
        g_id_use,
        g_use_restriction_category: restriction.category,
        g_use_restriction_location: restriction.location,
        g_use_restriction_type: restriction.type,
        g_use_restriction_start: restriction.start,
        g_use_restriction_end: restriction.end,
        g_use_restriction_sentence: restriction.sentence,
      })
    }
  }

  await insertShared(
    tx,
    schema.cropProtectionLabelCrops,
    [...cropLists.items].map(([g_id_label_crop, { name, groups }]) => ({
      g_id_label_crop,
      g_label_crop_name: name,
      g_label_crop_groups: groups,
    })),
  )
  await insertShared(
    tx,
    schema.cropProtectionLabelTargets,
    [...targetLists.items].map(([g_id_label_target, { name, eppo }]) => ({
      g_id_label_target,
      g_label_target_name: name,
      g_label_target_eppo: eppo,
    })),
  )
  await insertShared(
    tx,
    schema.cropProtectionCatalogueUseCrops,
    [...cropLists.lists].map(([g_id_use_crops, g_id_label_crops]) => ({
      g_id_use_crops,
      g_id_label_crops,
    })),
  )
  await insertShared(
    tx,
    schema.cropProtectionCatalogueUseTargets,
    [...targetLists.lists].map(([g_id_use_targets, g_id_label_targets]) => ({
      g_id_use_targets,
      g_id_label_targets,
    })),
  )
  await insertInBatches(tx, useTable, uses)
  await insertInBatches(tx, schema.cropProtectionCatalogueUseRestrictions, restrictions)
}

/**
 * Collects lists, so that each list and each item in it is stored once. The id is a hash of the
 * content, so the same content has the same id in every sync.
 */
class SharedLists<T> {
  readonly items = new Map<string, T>()
  readonly lists = new Map<string, string[]>()
  /** fdm-data gives uses with the same list the same array, which saves most of the work */
  private readonly idsByList = new Map<T[], string>()

  /** @param getContent Gives the parts of an item that are stored */
  constructor(private readonly getContent: (item: T) => unknown) {}

  /** Adds a list and returns its id. */
  add(list: T[]): string {
    const known = this.idsByList.get(list)
    if (known) return known
    const itemIds = new Set<string>()
    for (const item of list) {
      const itemId = getContentId(this.getContent(item))
      this.items.set(itemId, item)
      itemIds.add(itemId)
    }
    const id = getContentId([...itemIds])
    this.lists.set(id, [...itemIds])
    this.idsByList.set(list, id)
    return id
  }
}

/** Replaces the links between cultivations and crops on the labels when one of them changed. */
async function replaceCropLinks(
  tx: FdmType,
  cropLinks: CropProtectionCropLinkItem[],
): Promise<void> {
  const table = schema.cropProtectionCrops
  const rows = cropLinks.map(({ checked, ...link }) => ({ ...link, g_crop_checked: checked }))
  const stored = await tx
    .select({
      b_lu_catalogue: table.b_lu_catalogue,
      g_crop_label_term: table.g_crop_label_term,
      g_crop_label_group: table.g_crop_label_group,
      g_crop_label_purpose: table.g_crop_label_purpose,
      g_crop_eppo: table.g_crop_eppo,
      g_crop_checked: table.g_crop_checked,
    })
    .from(table)
  if (hasSameRows(rows, stored)) return
  await tx.delete(table)
  await insertInBatches(
    tx,
    table,
    rows.map((row) => ({ ...row, g_id_crop_link: createId() })),
  )
}

/** Replaces the rules for the zones around drinking water wells when one of them changed. */
async function replaceAreaRules(
  tx: FdmType,
  areaRules: CropProtectionAreaRuleItem[],
): Promise<void> {
  const table = schema.cropProtectionAreaRules
  const stored = await tx
    .select({
      g_rule_source: table.g_rule_source,
      g_area_type: table.g_area_type,
      g_rule_type: table.g_rule_type,
      g_rule_substances: table.g_rule_substances,
      g_rule_url: table.g_rule_url,
      g_rule_valid_from: table.g_rule_valid_from,
      g_rule_valid_to: table.g_rule_valid_to,
    })
    .from(table)
  if (hasSameRows(areaRules, stored)) return
  await tx.delete(table)
  await insertInBatches(
    tx,
    table,
    areaRules.map((row) => ({ ...row, g_id_rule: createId() })),
  )
}

/** Whether two lists have the same rows, in any order. */
function hasSameRows(a: object[], b: object[]): boolean {
  const toText = (rows: object[]) =>
    rows
      .map((row) =>
        JSON.stringify(Object.entries(row).sort(([keyA], [keyB]) => (keyA < keyB ? -1 : 1))),
      )
      .sort()
      .join("\n")
  return toText(a) === toText(b)
}

async function insertInBatches<T extends PgTable>(
  tx: FdmType,
  table: T,
  rows: T["$inferInsert"][],
): Promise<void> {
  for (const batch of getBatches(rows)) await tx.insert(table).values(batch)
}

/** Inserts crops, targets or lists of them. One that is already there has the same content. */
async function insertShared<T extends PgTable>(
  tx: FdmType,
  table: T,
  rows: T["$inferInsert"][],
): Promise<void> {
  for (const batch of getBatches(rows)) await tx.insert(table).values(batch).onConflictDoNothing()
}

function getBatches<T>(rows: T[]): T[][] {
  return Array.from({ length: Math.ceil(rows.length / BATCH_SIZE) }, (_, index) =>
    rows.slice(index * BATCH_SIZE, (index + 1) * BATCH_SIZE),
  )
}

function groupBy<T, K>(items: T[], getKey: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const key = getKey(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}

/** The short hashes of fdm-data could give two lists the same id, so this one is long. */
function getContentId(content: unknown): string {
  return createHash("sha256").update(JSON.stringify(content)).digest("hex")
}

function getDayBefore(day: string): string {
  return addDays(day, -1)
}

/** Adds days to a calendar day, as `YYYY-MM-DD`. */
function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
