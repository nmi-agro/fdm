import type { CropProtectionUsePurpose } from "@nmi-agro/fdm-data"
import type { SQL } from "drizzle-orm"
import { isUseForCropLink } from "@nmi-agro/fdm-data"
import {
  and,
  arrayOverlaps,
  asc,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm"
import type { PrincipalId } from "./authorization.types"
import type {
  CropProtectionAreaRule,
  CropProtectionProduct,
  CropProtectionSubstance,
  CropProtectionUse,
  CropProtectionUseWithTargets,
} from "./cropprotection.types"
import type { FdmType } from "./fdm.types"
import { checkPermission } from "./authorization"
import { toFdmDateString } from "./date"
import * as schema from "./db/schema"
import { handleError } from "./error"
import { groupBy } from "./group-by"

const products = schema.cropProtectionCatalogue
const uses = schema.cropProtectionCatalogueUses

/** The crop on the labels for land without a crop, such as for a herbicide before sowing */
const BARE_LAND = {
  g_crop_label_term: "Tijdelijk onbeteeld land",
  g_crop_label_group: "Tijdelijk onbeteeld terrein",
  g_crop_label_purpose: null,
  g_crop_eppo: null,
}

type CropLink = Parameters<typeof isUseForCropLink>[1]

/** Why no cultivation can be chosen for an application */
export type CropProtectionCultivationProblem =
  /** The given cultivation is not on this field */
  | "not_on_field"
  /** The given cultivation ended before the date */
  | "ended"
  /** There is no cultivation on the date or later: add the next one to the field first */
  | "none"
  /** There are several cultivations: give the one that is treated */
  | "several"

/**
 * No cultivation can be chosen for an application. The functions wrap it, so callers find it as the
 * `cause` of the error.
 */
export class CropProtectionCultivationError extends Error {
  constructor(public readonly problem: CropProtectionCultivationProblem) {
    super(`No cultivation can be chosen for the crop protection application: ${problem}`)
    this.name = "CropProtectionCultivationError"
  }
}

/**
 * Gives the crop protection products with a legal use on a cultivation of a field, on a date.
 *
 * Each product has its active substances and the uses for this cultivation, without the targets: see
 * {@link getCropProtectionUses} for these. A product is included when its authorisation, or the period
 * to use up stocks, includes the date.
 *
 * The uses are those of the label on the date. When FDM does not know a label that old, it gives the
 * first label it knows: `g_use_valid_from` is then later than the date.
 *
 * Before the first day of the cultivation, the uses for land that is temporarily bare are included too,
 * with `g_use_bare_land`. The label stays the binding text.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that reads the products; needs read access to the field
 * @param b_id - Field
 * @param date - Moment or day of the application, compared as a calendar day in Europe/Amsterdam
 * @param b_lu - Cultivation that is treated. Without it: the one on the field, or else the next one
 * @returns The products in the order of their name
 * @throws When the principal may not read the field, or when no cultivation can be chosen (a
 *   {@link CropProtectionCultivationError} as cause)
 *
 * @example
 * ```typescript
 * const products = await getCropProtectionProductsFromCatalogue(fdm, principal_id, b_id, new Date())
 * ```
 */
export async function getCropProtectionProductsFromCatalogue(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  date: Date,
  b_lu?: schema.cultivationsTypeSelect["b_lu"],
): Promise<CropProtectionProduct[]> {
  try {
    await checkPermission(
      fdm,
      "field",
      "read",
      b_id,
      principal_id,
      "getCropProtectionProductsFromCatalogue",
    )

    const rows = await selectUses(fdm, b_id, date, b_lu)
    const usesByProduct = groupBy(rows, ({ use }) => use.g_id_catalogue)
    const ids = [...usesByProduct.keys()]
    const {
      hash: _hash,
      created: _created,
      updated: _updated,
      ...columns
    } = getTableColumns(products)
    const [productRows, substances] = await Promise.all([
      fdm
        .select(columns)
        .from(products)
        .where(inArray(products.g_id_catalogue, ids))
        .orderBy(asc(products.g_name), asc(products.g_id_catalogue)),
      selectSubstances(fdm, ids),
    ])

    return productRows.map((product) => ({
      ...product,
      substances: substances.get(product.g_id_catalogue) ?? [],
      uses: (usesByProduct.get(product.g_id_catalogue) ?? []).map(({ use }) => use),
    }))
  } catch (err) {
    throw handleError(err, "Exception for getCropProtectionProductsFromCatalogue", {
      b_id,
      b_lu,
    })
  }
}

/**
 * Gives the legal uses of one crop protection product on a cultivation of a field, on a date, with
 * their targets.
 *
 * The choice of the cultivation and of the version of the label is the same as in
 * {@link getCropProtectionProductsFromCatalogue}.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that reads the uses; needs read access to the field
 * @param b_id - Field
 * @param g_id_catalogue - Product
 * @param date - Moment or day of the application, compared as a calendar day in Europe/Amsterdam
 * @param b_lu - Cultivation that is treated. Without it: the one on the field, or else the next one
 * @returns The uses; an empty list when the product has no use on this cultivation on the date
 * @throws When the principal may not read the field, or when no cultivation can be chosen (a
 *   {@link CropProtectionCultivationError} as cause)
 */
export async function getCropProtectionUses(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  g_id_catalogue: schema.cropProtectionCatalogueTypeSelect["g_id_catalogue"],
  date: Date,
  b_lu?: schema.cultivationsTypeSelect["b_lu"],
): Promise<CropProtectionUseWithTargets[]> {
  try {
    await checkPermission(fdm, "field", "read", b_id, principal_id, "getCropProtectionUses")

    const rows = await selectUses(fdm, b_id, date, b_lu, g_id_catalogue)
    const targetRows = await fdm
      .select({
        g_id_use_targets: schema.cropProtectionCatalogueUseTargets.g_id_use_targets,
        g_label_target_name: schema.cropProtectionLabelTargets.g_label_target_name,
        g_label_target_eppo: schema.cropProtectionLabelTargets.g_label_target_eppo,
      })
      .from(schema.cropProtectionCatalogueUseTargets)
      .innerJoin(
        schema.cropProtectionLabelTargets,
        sql`${schema.cropProtectionLabelTargets.g_id_label_target} = ANY(${schema.cropProtectionCatalogueUseTargets.g_id_label_targets})`,
      )
      .where(
        inArray(
          schema.cropProtectionCatalogueUseTargets.g_id_use_targets,
          rows.map((row) => row.g_id_use_targets),
        ),
      )
      .orderBy(
        sql`array_position(${schema.cropProtectionCatalogueUseTargets.g_id_label_targets}, ${schema.cropProtectionLabelTargets.g_id_label_target})`,
      )
    const targetsByList = groupBy(targetRows, (row) => row.g_id_use_targets)

    return rows.map(({ use, g_id_use_targets }) => ({
      ...use,
      targets: (targetsByList.get(g_id_use_targets) ?? []).map(
        ({ g_label_target_name, g_label_target_eppo }) => ({
          g_label_target_name,
          g_label_target_eppo,
        }),
      ),
    }))
  } catch (err) {
    throw handleError(err, "Exception for getCropProtectionUses", { b_id, b_lu, g_id_catalogue })
  }
}

/**
 * Gives the public rules on crop protection in the zones around drinking water wells, on a date.
 *
 * It gives all rules: it does not check whether the field is in such a zone.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that reads the rules; needs read access to the field
 * @param b_id - Field
 * @param date - Moment or day of the application, compared as a calendar day in Europe/Amsterdam
 * @returns The rules that apply on the date
 * @throws When the principal may not read the field
 */
export async function getCropProtectionAreaRulesForField(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  date: Date,
): Promise<CropProtectionAreaRule[]> {
  try {
    await checkPermission(
      fdm,
      "field",
      "read",
      b_id,
      principal_id,
      "getCropProtectionAreaRulesForField",
    )

    const rules = schema.cropProtectionAreaRules
    const day = toFdmDateString(date)
    const { created: _created, updated: _updated, ...columns } = getTableColumns(rules)
    return await fdm
      .select(columns)
      .from(rules)
      .where(
        and(
          lte(rules.g_rule_valid_from, day),
          or(isNull(rules.g_rule_valid_to), gte(rules.g_rule_valid_to, day)),
        ),
      )
      .orderBy(asc(rules.g_rule_source), asc(rules.g_area_type), asc(rules.g_rule_type))
  } catch (err) {
    throw handleError(err, "Exception for getCropProtectionAreaRulesForField", { b_id })
  }
}

/**
 * Gives the day on which the Ctgb data in the crop protection catalogue was downloaded. Later changes
 * of the labels are not in FDM.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that reads the date; needs read access to the field
 * @param b_id - Field
 * @returns The day as `YYYY-MM-DD`, or null when the catalogue has not been filled yet
 * @throws When the principal may not read the field
 */
export async function getCropProtectionCatalogueSyncDate(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
): Promise<string | null> {
  try {
    await checkPermission(
      fdm,
      "field",
      "read",
      b_id,
      principal_id,
      "getCropProtectionCatalogueSyncDate",
    )

    const [row] = await fdm
      .select({ g_source_date: schema.cropProtectionCatalogueSyncing.g_source_date })
      .from(schema.cropProtectionCatalogueSyncing)
      .where(eq(schema.cropProtectionCatalogueSyncing.g_source, "ctgb"))
    return row?.g_source_date ?? null
  } catch (err) {
    throw handleError(err, "Exception for getCropProtectionCatalogueSyncDate", { b_id })
  }
}

/** Reads the active substances of products, by product. The callers check the permission. */
export async function selectSubstances(
  fdm: FdmType,
  ids: string[],
): Promise<Map<string, CropProtectionSubstance[]>> {
  const table = schema.cropProtectionCatalogueSubstances
  const rows = await fdm
    .select()
    .from(table)
    .where(inArray(table.g_id_catalogue, ids))
    .orderBy(asc(table.g_substance_name), asc(table.g_id_product_substance))
  const substances = rows.map(
    ({
      g_id_product_substance: _id,
      created: _created,
      updated: _updated,
      g_id_catalogue,
      ...substance
    }) => ({ g_id_catalogue, substance }),
  )
  return new Map(
    [...groupBy(substances, (row) => row.g_id_catalogue)].map(([id, items]) => [
      id,
      items.map(({ substance }) => substance),
    ]),
  )
}

/** Reads the uses for a cultivation on a date. The callers check the permission. */
async function selectUses(
  fdm: FdmType,
  b_id: string,
  date: Date,
  b_lu?: string,
  g_id_catalogue?: string,
): Promise<{ use: CropProtectionUse; g_id_use_targets: string }[]> {
  const day = toFdmDateString(date)
  const cultivation = await selectCultivation(fdm, b_id, day, b_lu)
  const cropLinks = await fdm
    .select()
    .from(schema.cropProtectionCrops)
    .where(eq(schema.cropProtectionCrops.b_lu_catalogue, cultivation.b_lu_catalogue))
  const isForCrop = await buildCropCondition(fdm, cropLinks)
  const isForBareLand =
    day < cultivation.firstDay ? await buildCropCondition(fdm, [BARE_LAND]) : sql`false`

  // A product without a label that old gets the first label that is known
  const firstLabels = fdm
    .select({
      g_id_catalogue: uses.g_id_catalogue,
      firstDay: sql<string>`MIN(${uses.g_use_valid_from})`.as("first_day"),
    })
    .from(uses)
    // A version that was replaced by a correction ends before it starts, and never applied
    .where(or(isNull(uses.g_use_valid_to), gte(uses.g_use_valid_to, uses.g_use_valid_from)))
    .groupBy(uses.g_id_catalogue)
    .as("first_labels")
  const labelDay = sql`GREATEST(${firstLabels.firstDay}, ${day}::date)`
  const lastDay = sql`COALESCE(${products.g_auth_use_up_end}, ${products.g_auth_expiry})`

  const {
    g_id_use_crops: _crops,
    hash: _hash,
    created: _created,
    updated: _updated,
    ...columns
  } = getTableColumns(uses)
  const rows = await fdm
    .select({ ...columns, g_use_bare_land: sql<boolean>`NOT ${isForCrop}` })
    .from(uses)
    .innerJoin(products, eq(products.g_id_catalogue, uses.g_id_catalogue))
    .innerJoin(firstLabels, eq(firstLabels.g_id_catalogue, uses.g_id_catalogue))
    .innerJoin(
      schema.cropProtectionCatalogueUseCrops,
      eq(schema.cropProtectionCatalogueUseCrops.g_id_use_crops, uses.g_id_use_crops),
    )
    .where(
      and(
        g_id_catalogue === undefined ? undefined : eq(uses.g_id_catalogue, g_id_catalogue),
        or(isForCrop, isForBareLand),
        sql`${uses.g_use_valid_from} <= ${labelDay}`,
        or(isNull(uses.g_use_valid_to), sql`${uses.g_use_valid_to} >= ${labelDay}`),
        or(isNull(products.g_auth_start), lte(products.g_auth_start, day)),
        sql`(${lastDay} IS NULL OR ${lastDay} >= ${day}::date)`,
      ),
    )
    .orderBy(asc(uses.g_use_key))

  const table = schema.cropProtectionCatalogueUseRestrictions
  const restrictionRows = await fdm
    .select()
    .from(table)
    .where(
      inArray(
        table.g_id_use,
        rows.map((row) => row.g_id_use),
      ),
    )
    .orderBy(
      asc(table.g_use_restriction_location),
      asc(table.g_use_restriction_start),
      asc(table.g_use_restriction_sentence),
    )
  const restrictionsByUse = groupBy(restrictionRows, (row) => row.g_id_use)

  return rows.map(({ g_id_use_targets, ...use }) => ({
    g_id_use_targets,
    use: {
      ...use,
      restrictions: (restrictionsByUse.get(use.g_id_use) ?? []).map(
        ({
          g_id_use_restriction: _id,
          g_id_use: _use,
          created: _restrictionCreated,
          updated: _restrictionUpdated,
          ...restriction
        }) => restriction,
      ),
    },
  }))
}

/**
 * Chooses the cultivation that is treated: the given one, the one on the field on this day, or else
 * the next one. An application always belongs to a current or future cultivation.
 *
 * @param day - Calendar day as `YYYY-MM-DD`
 * @param b_lu - The given cultivation; it may start later than the next one
 * @param existing - Cultivation and day of an existing record. It keeps a cultivation that is on the
 *   field on the new day. It also keeps the next one, if that was a later one on the old day too
 */
export async function selectCultivation(
  fdm: FdmType,
  b_id: string,
  day: string,
  b_lu?: string,
  existing?: { b_lu: string; day: string },
): Promise<{ b_lu: string; b_lu_catalogue: string; firstDay: string }> {
  const rows = await fdm
    .select({
      b_lu: schema.cultivations.b_lu,
      b_lu_catalogue: schema.cultivations.b_lu_catalogue,
      b_lu_start: schema.cultivationStarting.b_lu_start,
      b_lu_end: schema.cultivationEnding.b_lu_end,
    })
    .from(schema.cultivationStarting)
    .innerJoin(schema.cultivations, eq(schema.cultivations.b_lu, schema.cultivationStarting.b_lu))
    .leftJoin(
      schema.cultivationEnding,
      eq(schema.cultivationEnding.b_lu, schema.cultivationStarting.b_lu),
    )
    .where(
      and(
        eq(schema.cultivationStarting.b_id, b_id),
        b_lu === undefined ? undefined : eq(schema.cultivationStarting.b_lu, b_lu),
      ),
    )
  if (b_lu !== undefined && rows.length === 0) {
    throw new CropProtectionCultivationError("not_on_field")
  }

  const candidates = rows
    .map(({ b_lu_start, b_lu_end, ...cultivation }) => ({
      ...cultivation,
      // Without a first day, the cultivation was always there
      firstDay: b_lu_start ? toFdmDateString(b_lu_start) : "",
      lastDay: b_lu_end ? toFdmDateString(b_lu_end) : null,
    }))
    .filter(({ lastDay }) => lastDay === null || lastDay >= day)
  if (candidates.length === 0) {
    throw new CropProtectionCultivationError(b_lu === undefined ? "none" : "ended")
  }

  const current = candidates.filter(({ firstDay }) => firstDay <= day)
  const later = candidates.filter(({ firstDay }) => firstDay > day)
  const nextDay = later.map(({ firstDay }) => firstDay).sort()[0]
  const next = later.filter(({ firstDay }) => firstDay === nextDay)
  const kept = [
    ...current,
    ...next.filter(({ firstDay }) => existing && firstDay > existing.day),
  ].find((cultivation) => cultivation.b_lu === existing?.b_lu)
  if (kept) return kept
  const chosen = current.length ? current : next
  if (chosen.length > 1) throw new CropProtectionCultivationError("several")
  return chosen[0]
}

/**
 * Builds the condition that a use is for one of the crops on the labels.
 *
 * The rule of fdm-data looks at one use at a time. Here it tells for each crop on the labels which
 * purposes match, so the database can compare the lists of all uses at once.
 */
async function buildCropCondition(fdm: FdmType, cropLinks: CropLink[]): Promise<SQL> {
  const crops = schema.cropProtectionLabelCrops
  const terms = cropLinks.flatMap(({ g_crop_label_term }) => g_crop_label_term ?? [])
  const labelCrops = await fdm.select().from(crops).where(inArray(crops.g_label_crop_name, terms))

  const purposes: (CropProtectionUsePurpose | null)[] = [
    null,
    "seed",
    "propagation",
    "production_and_propagation",
  ]
  const conditions = purposes.flatMap((g_use_crop_purpose) => {
    const ids = labelCrops
      .filter(({ g_label_crop_name: name, g_label_crop_groups: groups }) => {
        const use = { g_use_crops: [{ name, groups, eppo: [] }], g_use_crop_purpose }
        return cropLinks.some((link) => isUseForCropLink(use, link))
      })
      .map(({ g_id_label_crop }) => g_id_label_crop)
    if (ids.length === 0) return []
    return and(
      g_use_crop_purpose === null
        ? isNull(uses.g_use_crop_purpose)
        : eq(uses.g_use_crop_purpose, g_use_crop_purpose),
      arrayOverlaps(schema.cropProtectionCatalogueUseCrops.g_id_label_crops, ids),
    )
  })
  return sql`(${or(...conditions) ?? sql`false`})`
}
