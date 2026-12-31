/**
 * The records of crop protection treatments. This module stores what the user did; it does not check
 * whether the label allows it.
 */
import type { CropProtectionUsePurpose } from "@nmi-agro/fdm-data"
import type { SQL } from "drizzle-orm"
import type * as GeoJSON from "geojson"
import { isUseForCropLink } from "@nmi-agro/fdm-data"
import { and, asc, count, desc, eq, inArray, isNotNull, max, sql } from "drizzle-orm"
import type { PrincipalId } from "./authorization.types"
import type {
  CropProtectionApplication,
  CropProtectionApplicationChanges,
  CropProtectionApplicationInput,
  CropProtectionZone,
} from "./cropprotection.types"
import type { FdmType } from "./fdm.types"
import type { Timeframe } from "./timeframe"
import { checkPermission } from "./authorization"
import { selectCultivation, selectSubstances } from "./cropprotection"
import { toFdmDateString } from "./date"
import * as schema from "./db/schema"
import { handleError } from "./error"
import { getFarmOf, lockFarm, lockFarmOf } from "./farm-scope"
import { groupBy } from "./group-by"
import { createId } from "./id"
import { withTimeframe } from "./timeframe"
import { areaHa, clippedZone, geographyArea, normalizeZone, treatedAreaHa } from "./zone"

const applications = schema.cropProtectionApplying
const uses = schema.cropProtectionCatalogueUses

/** The values of a record that the user gives, without a value that is missing */
type ApplicationValues = Omit<
  schema.cropProtectionApplyingTypeSelect,
  "g_app_id" | "g_app_pass" | "g_app_geometry_zone" | "created" | "updated"
> & { g_app_geometry_zone: GeoJSON.MultiPolygon | null }

/**
 * Records one treatment: one row for each field and product. All rows get the same `g_app_pass`, so a
 * tank mix of 2 products on 3 fields gives 6 rows. Either all rows are stored, or none.
 *
 * - The fields belong to one farm. Each row can have its own crop, dose and treated part.
 * - A row belongs to the given cultivation, or else to the one on the field on that day, or else to the
 *   next one.
 * - With a use, the unit of the dose is the unit on the label, and the targets are names of that use.
 *   Other targets go in `g_app_target_note`.
 * - Without a zone and an area, the whole field was treated.
 *
 * It does not check the treatment against the label: a row without a use, or with a dose that is too
 * high, is stored too. Checking the label is the responsibility of the user.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that records the treatment; needs write access to all fields
 * @param rows - The treated fields and products
 * @returns The ids of the records, in the order of the rows
 * @throws When the principal may not change a field, or a value is not valid. When no cultivation can
 *   be chosen, the cause is a {@link CropProtectionCultivationError}
 *
 * @example
 * ```typescript
 * const g_app_date = new Date("2026-06-10")
 * const product = { g_id_catalogue: "ctgb_14709", g_id_use, g_app_dose: 0.6, g_app_date }
 * await addCropProtectionApplications(fdm, principal_id, [
 *   { b_id: field1, ...product },
 *   { b_id: field2, ...product, g_app_area: 1.5 },
 * ])
 * ```
 */
export async function addCropProtectionApplications(
  fdm: FdmType,
  principal_id: PrincipalId,
  rows: CropProtectionApplicationInput[],
): Promise<schema.cropProtectionApplyingTypeSelect["g_app_id"][]> {
  if (rows.length === 0) return []
  try {
    return await fdm.transaction(async (tx) => {
      const fields = [...new Set(rows.map(({ b_id }) => b_id))]
      await checkPermission(
        tx,
        "field",
        "write",
        fields,
        principal_id,
        "addCropProtectionApplications",
      )
      // The farm of a field never changes, so it can be read before the lock
      const farms = new Set<string | undefined>()
      for (const b_id of fields) farms.add(await getFarmOf(tx, { b_id }))
      const [b_id_farm] = farms
      if (farms.size !== 1 || !b_id_farm) {
        throw new Error("The fields of a crop protection treatment must belong to one farm")
      }
      await lockFarm(tx, b_id_farm)

      const g_app_pass = createId()
      const records = []
      for (const row of rows) {
        const values = await checkValues(tx, {
          b_id: row.b_id,
          g_id_catalogue: row.g_id_catalogue,
          g_id_use: row.g_id_use ?? null,
          g_app_date: row.g_app_date,
          g_app_start: row.g_app_start ?? null,
          g_app_dose: row.g_app_dose ?? null,
          g_app_dose_unit: row.g_app_dose_unit ?? null,
          g_app_water: row.g_app_water ?? null,
          g_app_area: row.g_app_area ?? null,
          g_app_geometry_zone:
            normalizeZone(row.g_app_geometry_zone, "g_app_geometry_zone") ?? null,
          g_app_bbch: row.g_app_bbch ?? null,
          g_app_target: row.g_app_target ?? null,
          g_app_target_note: row.g_app_target_note ?? null,
        })
        const { b_lu } = await selectCultivation(
          tx,
          row.b_id,
          toFdmDateString(row.g_app_date),
          row.b_lu,
        )
        records.push({ ...values, b_lu, g_app_id: createId(), g_app_pass })
      }
      await tx.insert(applications).values(records)

      const ids = records.map(({ g_app_id }) => g_app_id)
      await assertZonesOnField(tx, ids)
      return ids
    })
  } catch (err) {
    throw handleError(err, "Exception for addCropProtectionApplications", {
      b_ids: rows.map(({ b_id }) => b_id),
      g_id_catalogue: rows.map(({ g_id_catalogue }) => g_id_catalogue),
    })
  }
}

/**
 * Gives one record of a crop protection treatment.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that reads the record
 * @param g_app_id - Record
 * @returns The record with its product, substances, crop and treated area
 * @throws When the record does not exist or the principal may not read it
 */
export async function getCropProtectionApplication(
  fdm: FdmType,
  principal_id: PrincipalId,
  g_app_id: schema.cropProtectionApplyingTypeSelect["g_app_id"],
): Promise<CropProtectionApplication> {
  try {
    await checkPermission(
      fdm,
      "cropprotection_application",
      "read",
      g_app_id,
      principal_id,
      "getCropProtectionApplication",
    )
    const [application] = await selectApplications(fdm, eq(applications.g_app_id, g_app_id))
    if (!application) throw new Error("Crop protection application not found")
    return application
  } catch (err) {
    throw handleError(err, "Exception for getCropProtectionApplication", { g_app_id })
  }
}

/**
 * Gives the records of crop protection treatments on a field, newest first.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that reads the records; needs read access to the field
 * @param b_id - Field
 * @param timeframe - Optional period of the date of the treatment
 * @returns The records with their product, substances, crop and treated area
 * @throws When the principal may not read the field
 */
export async function getCropProtectionApplications(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  timeframe?: Timeframe,
): Promise<CropProtectionApplication[]> {
  try {
    await checkPermission(fdm, "field", "read", b_id, principal_id, "getCropProtectionApplications")
    return await selectApplications(
      fdm,
      withTimeframe(eq(applications.b_id, b_id), applications.g_app_date, timeframe),
    )
  } catch (err) {
    throw handleError(err, "Exception for getCropProtectionApplications", { b_id })
  }
}

/**
 * Gives the records of crop protection treatments on all fields of a farm, newest first.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that reads the records; needs read access to the farm
 * @param b_id_farm - Farm
 * @param timeframe - Optional period of the date of the treatment
 * @returns The records with their product, substances, crop and treated area
 * @throws When the principal may not read the farm
 */
export async function getCropProtectionApplicationsForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  timeframe?: Timeframe,
): Promise<CropProtectionApplication[]> {
  try {
    await checkPermission(
      fdm,
      "farm",
      "read",
      b_id_farm,
      principal_id,
      "getCropProtectionApplicationsForFarm",
    )
    const fields = fdm
      .select({ b_id: schema.fieldAcquiring.b_id })
      .from(schema.fieldAcquiring)
      .where(eq(schema.fieldAcquiring.b_id_farm, b_id_farm))
    return await selectApplications(
      fdm,
      withTimeframe(inArray(applications.b_id, fields), applications.g_app_date, timeframe),
    )
  } catch (err) {
    throw handleError(err, "Exception for getCropProtectionApplicationsForFarm", { b_id_farm })
  }
}

/**
 * Changes a record of a crop protection treatment. The new values replace the old ones, which are not
 * kept. Other records of the same treatment do not change.
 *
 * A value that is not given stays the same, and `null` makes it empty. The rules of
 * {@link addCropProtectionApplications} apply to the result, and also:
 *
 * - With another date or field and no `b_lu`, the record keeps its cultivation when that is on the
 *   field on the new date. A treatment for the next cultivation stays with it, as long as it is still
 *   the next one. Otherwise the cultivation is chosen again.
 * - The use does not change with the date or the product. With another product, also give its use, or
 *   `null`.
 * - When the new use has another unit, also give the dose.
 * - To go from a zone to an area or back, make the other one `null`.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that changes the record; for another field, it needs write access to
 *   that field too
 * @param g_app_id - Record
 * @param changes - The values to change
 * @throws When the record does not exist, the principal may not change it, or a value is not valid
 */
export async function updateCropProtectionApplication(
  fdm: FdmType,
  principal_id: PrincipalId,
  g_app_id: schema.cropProtectionApplyingTypeSelect["g_app_id"],
  changes: CropProtectionApplicationChanges,
): Promise<void> {
  try {
    await fdm.transaction(async (tx) => {
      const b_id_farm = await lockApplication(
        tx,
        principal_id,
        g_app_id,
        "updateCropProtectionApplication",
      )
      const [existing] = await tx
        .select()
        .from(applications)
        .where(eq(applications.g_app_id, g_app_id))
      if (!existing) throw new Error("Crop protection application not found")

      const b_id = changes.b_id ?? existing.b_id
      if (b_id !== existing.b_id) {
        await checkPermission(
          tx,
          "field",
          "write",
          b_id,
          principal_id,
          "updateCropProtectionApplication",
        )
        if ((await getFarmOf(tx, { b_id })) !== b_id_farm) {
          throw new Error("The new field belongs to another farm")
        }
      }

      const zone = normalizeZone(changes.g_app_geometry_zone, "g_app_geometry_zone")
      const g_app_date = changes.g_app_date ?? existing.g_app_date
      const values = await checkValues(tx, {
        b_id,
        g_id_catalogue: changes.g_id_catalogue ?? existing.g_id_catalogue,
        g_id_use: change(changes.g_id_use, existing.g_id_use),
        g_app_date,
        g_app_start: change(changes.g_app_start, existing.g_app_start),
        g_app_dose: change(changes.g_app_dose, existing.g_app_dose),
        // A new dose without a unit is in the unit of the label, not in the unit of the old dose
        g_app_dose_unit: change(
          changes.g_app_dose_unit,
          changes.g_app_dose === undefined ? existing.g_app_dose_unit : null,
        ),
        g_app_water: change(changes.g_app_water, existing.g_app_water),
        g_app_area: change(changes.g_app_area, existing.g_app_area),
        g_app_geometry_zone: change(
          zone,
          existing.g_app_geometry_zone as GeoJSON.MultiPolygon | null,
        ),
        g_app_bbch: change(changes.g_app_bbch, existing.g_app_bbch),
        g_app_target: change(changes.g_app_target, existing.g_app_target),
        g_app_target_note: change(changes.g_app_target_note, existing.g_app_target_note),
      })

      let { b_lu } = existing
      const day = toFdmDateString(g_app_date)
      const oldDay = toFdmDateString(existing.g_app_date)
      const isMoved = b_id !== existing.b_id || day !== oldDay
      if (changes.b_lu || isMoved) {
        const cultivation = await selectCultivation(tx, b_id, day, changes.b_lu, {
          b_lu: existing.b_lu,
          day: oldDay,
        })
        b_lu = cultivation.b_lu
      }

      await tx
        .update(applications)
        .set({ ...values, b_lu, updated: new Date() })
        .where(eq(applications.g_app_id, g_app_id))
      // The boundary of the field can have changed, so an old zone is not checked again
      if (zone || b_id !== existing.b_id) await assertZonesOnField(tx, [g_app_id])
    })
  } catch (err) {
    throw handleError(err, "Exception for updateCropProtectionApplication", {
      g_app_id,
      changed: Object.keys(changes),
    })
  }
}

/**
 * Removes a record of a crop protection treatment that was a mistake. Other records of the same
 * treatment stay.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that removes the record
 * @param g_app_id - Record
 * @throws When the record does not exist or the principal may not change it
 */
export async function removeCropProtectionApplication(
  fdm: FdmType,
  principal_id: PrincipalId,
  g_app_id: schema.cropProtectionApplyingTypeSelect["g_app_id"],
): Promise<void> {
  try {
    await fdm.transaction(async (tx) => {
      await lockApplication(tx, principal_id, g_app_id, "removeCropProtectionApplication")
      await tx.delete(applications).where(eq(applications.g_app_id, g_app_id))
    })
  } catch (err) {
    throw handleError(err, "Exception for removeCropProtectionApplication", { g_app_id })
  }
}

/**
 * Lists the zones that were drawn earlier for crop protection on a field, so they can be used again.
 * Equal zones are listed once; the zone that was used last comes first.
 *
 * @param fdm - The FDM instance providing the connection to the database
 * @param principal_id - Principal that reads the zones; needs read access to the field
 * @param b_id - Field
 * @param limit - Maximum number of zones
 * @returns The zones with their area within the field
 * @throws When the principal may not read the field
 */
export async function getCropProtectionZonesForField(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  limit = 20,
): Promise<CropProtectionZone[]> {
  try {
    await checkPermission(
      fdm,
      "field",
      "read",
      b_id,
      principal_id,
      "getCropProtectionZonesForField",
    )
    const zone = applications.g_app_geometry_zone
    const firstZone = sql`(ARRAY_AGG(${zone}))[1]`
    const lastUsed = max(applications.g_app_date)
    const rows = await fdm
      .select({
        zone: sql<string>`ST_AsGeoJSON(${firstZone})`,
        area: sql<number>`${areaHa(clippedZone(firstZone, schema.fields.b_geometry))}::FLOAT`,
        last_used: lastUsed,
        usage_count: count(),
      })
      .from(applications)
      .innerJoin(schema.fields, eq(schema.fields.b_id, applications.b_id))
      .where(and(eq(applications.b_id, b_id), isNotNull(zone)))
      .groupBy(sql`ST_AsBinary(${zone})`, schema.fields.b_id)
      .orderBy(desc(lastUsed))
      .limit(limit)
    return rows.map((row) => ({
      g_app_geometry_zone: JSON.parse(row.zone) as GeoJSON.MultiPolygon,
      g_app_area_treated: row.area,
      // Each group has at least one record, and every record has a date
      last_used: row.last_used as Date,
      usage_count: row.usage_count,
    }))
  } catch (err) {
    throw handleError(err, "Exception for getCropProtectionZonesForField", { b_id })
  }
}

/** The new value of a column: `undefined` keeps the old one, `null` makes it empty. */
function change<T>(value: T | null | undefined, existing: T | null): T | null {
  return value === undefined ? existing : value
}

/** Checks the permission to change a record, and takes the lock of its farm. */
async function lockApplication(
  tx: FdmType,
  principal_id: PrincipalId,
  g_app_id: string,
  origin: string,
): Promise<string | undefined> {
  await checkPermission(tx, "cropprotection_application", "write", g_app_id, principal_id, origin)
  const [record] = await tx
    .select({ b_id: applications.b_id })
    .from(applications)
    .where(eq(applications.g_app_id, g_app_id))
  if (!record) throw new Error("Crop protection application not found")
  // A record only moves to a field of the same farm, so its farm can be read before the lock
  return await lockFarmOf(tx, { b_id: record.b_id })
}

/**
 * Checks the values of a record, and fills in the unit of the dose from the use.
 *
 * @throws When a value is not valid, or when the use is not one of the product
 */
async function checkValues(
  tx: FdmType,
  values: Omit<ApplicationValues, "b_lu">,
): Promise<Omit<ApplicationValues, "b_lu">> {
  if (!(values.g_app_date instanceof Date) || Number.isNaN(values.g_app_date.getTime())) {
    throw new Error("g_app_date must be a valid date")
  }
  if (
    values.g_app_start !== null &&
    !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(values.g_app_start)
  ) {
    throw new Error("g_app_start must be a time, such as 21:30")
  }
  for (const key of ["g_app_dose", "g_app_water", "g_app_area"] as const) {
    const value = values[key]
    if (value !== null && !(Number.isFinite(value) && value > 0)) {
      throw new Error(`${key} must be greater than 0`)
    }
  }
  const { g_app_bbch } = values
  if (
    g_app_bbch !== null &&
    !(Number.isInteger(g_app_bbch) && g_app_bbch >= 0 && g_app_bbch <= 99)
  ) {
    throw new Error("g_app_bbch must be a whole number from 0 to 99")
  }
  if (values.g_app_geometry_zone && values.g_app_area !== null) {
    throw new Error("g_app_geometry_zone and g_app_area cannot both be set")
  }

  // An empty list or text has the same meaning as no value
  const g_app_target = values.g_app_target?.length ? values.g_app_target : null
  const g_app_target_note = values.g_app_target_note?.trim() || null
  const labelUnit = values.g_id_use
    ? await checkUse(tx, values.g_id_use, values.g_id_catalogue, g_app_target ?? [])
    : null
  if (!values.g_id_use) {
    const [product] = await tx
      .select({ g_id_catalogue: schema.cropProtectionCatalogue.g_id_catalogue })
      .from(schema.cropProtectionCatalogue)
      .where(eq(schema.cropProtectionCatalogue.g_id_catalogue, values.g_id_catalogue))
    if (!product) throw new Error("The crop protection product does not exist")
  }

  let g_app_dose_unit = values.g_app_dose_unit?.trim() || null
  if (values.g_app_dose === null) {
    g_app_dose_unit = null
  } else if (labelUnit && g_app_dose_unit && g_app_dose_unit !== labelUnit) {
    throw new Error(`The dose must be in the unit of the label: ${labelUnit}`)
  } else {
    g_app_dose_unit ??= labelUnit
    if (!g_app_dose_unit) {
      throw new Error("g_app_dose_unit is needed, because the label gives no unit")
    }
  }

  return { ...values, g_app_dose_unit, g_app_target, g_app_target_note }
}

/**
 * Checks that a use is one of the product, and that the targets are on it.
 *
 * @returns The unit of the dose on the label, or null when the label gives none
 */
async function checkUse(
  tx: FdmType,
  g_id_use: string,
  g_id_catalogue: string,
  targets: string[],
): Promise<string | null> {
  const [use] = await tx
    .select({
      g_id_catalogue: uses.g_id_catalogue,
      g_use_dose_unit: uses.g_use_dose_unit,
      targets: sql<string[]>`ARRAY(
        SELECT ${schema.cropProtectionLabelTargets.g_label_target_name}
        FROM ${schema.cropProtectionLabelTargets}
        WHERE ${schema.cropProtectionLabelTargets.g_id_label_target} = ANY(${schema.cropProtectionCatalogueUseTargets.g_id_label_targets})
      )`,
    })
    .from(uses)
    .innerJoin(
      schema.cropProtectionCatalogueUseTargets,
      eq(schema.cropProtectionCatalogueUseTargets.g_id_use_targets, uses.g_id_use_targets),
    )
    .where(eq(uses.g_id_use, g_id_use))
  if (use?.g_id_catalogue !== g_id_catalogue) {
    throw new Error("The use does not belong to this crop protection product")
  }
  if (targets.some((name) => !use.targets.includes(name))) {
    throw new Error("g_app_target must have targets of this use; put others in g_app_target_note")
  }
  return use.g_use_dose_unit
}

/** Checks that the zones of new or changed records are at least partly on their field. */
async function assertZonesOnField(tx: FdmType, ids: string[]): Promise<void> {
  const zone = applications.g_app_geometry_zone
  const [outside] = await tx
    .select({ g_app_id: applications.g_app_id })
    .from(applications)
    .innerJoin(schema.fields, eq(schema.fields.b_id, applications.b_id))
    .where(
      and(
        inArray(applications.g_app_id, ids),
        isNotNull(zone),
        sql`${geographyArea(clippedZone(zone, schema.fields.b_geometry))} = 0`,
      ),
    )
    .limit(1)
  if (outside) throw new Error("g_app_geometry_zone is outside the field")
}

/** Reads records with their product, substances, crop and treated area. The callers check access. */
async function selectApplications(
  fdm: FdmType,
  where: SQL | undefined,
): Promise<CropProtectionApplication[]> {
  const products = schema.cropProtectionCatalogue
  const rows = await fdm
    .select({
      g_app_id: applications.g_app_id,
      g_app_pass: applications.g_app_pass,
      b_id: applications.b_id,
      b_name: schema.fields.b_name,
      b_lu: applications.b_lu,
      b_lu_catalogue: schema.cultivations.b_lu_catalogue,
      b_lu_name: schema.cultivationsCatalogue.b_lu_name,
      g_id_catalogue: applications.g_id_catalogue,
      g_name: products.g_name,
      g_auth_number: products.g_auth_number,
      g_auth_type: products.g_auth_type,
      g_id_use: applications.g_id_use,
      g_app_date: applications.g_app_date,
      g_app_start: applications.g_app_start,
      g_app_dose: applications.g_app_dose,
      g_app_dose_unit: applications.g_app_dose_unit,
      g_app_water: applications.g_app_water,
      g_app_area: applications.g_app_area,
      g_app_geometry_zone: applications.g_app_geometry_zone,
      g_app_area_treated: treatedAreaHa(
        applications.g_app_geometry_zone,
        applications.g_app_area,
        schema.fields.b_geometry,
      ),
      g_app_bbch: applications.g_app_bbch,
      g_app_target: applications.g_app_target,
      g_app_target_note: applications.g_app_target_note,
      created: applications.created,
      updated: applications.updated,
    })
    .from(applications)
    .innerJoin(schema.fields, eq(schema.fields.b_id, applications.b_id))
    .innerJoin(schema.cultivations, eq(schema.cultivations.b_lu, applications.b_lu))
    .innerJoin(
      schema.cultivationsCatalogue,
      eq(schema.cultivationsCatalogue.b_lu_catalogue, schema.cultivations.b_lu_catalogue),
    )
    .innerJoin(products, eq(products.g_id_catalogue, applications.g_id_catalogue))
    .where(where)
    .orderBy(
      desc(applications.g_app_date),
      asc(applications.g_app_pass),
      asc(schema.fields.b_name),
      asc(products.g_name),
      asc(applications.g_app_id),
    )

  const substances = await selectSubstances(fdm, [
    ...new Set(rows.map(({ g_id_catalogue }) => g_id_catalogue)),
  ])
  const getEppo = await buildEppoLookup(fdm, rows)
  return rows.map((row) => ({
    ...row,
    g_app_geometry_zone: row.g_app_geometry_zone as GeoJSON.MultiPolygon | null,
    substances: substances.get(row.g_id_catalogue) ?? [],
    g_crop_eppo: getEppo(row),
  }))
}

type RecordedCrop = { b_lu_catalogue: string; g_id_use: string | null }

/**
 * Reads what is needed to give the EPPO codes of the crop of a record. A crop can have several links
 * to the labels, each with a code. Only those that match the recorded use count; when none matches,
 * or without a use, all links count.
 */
async function buildEppoLookup(
  fdm: FdmType,
  records: RecordedCrop[],
): Promise<(record: RecordedCrop) => string[]> {
  const links = schema.cropProtectionCrops
  const linkRows = await fdm
    .select()
    .from(links)
    .where(inArray(links.b_lu_catalogue, [...new Set(records.map((row) => row.b_lu_catalogue))]))
    .orderBy(asc(links.g_crop_eppo))
  const linksByCrop = groupBy(linkRows, (link) => link.b_lu_catalogue)

  const useCrops = schema.cropProtectionCatalogueUseCrops
  const labelCrops = schema.cropProtectionLabelCrops
  const cropRows = await fdm
    .select({
      g_id_use: uses.g_id_use,
      g_use_crop_purpose: uses.g_use_crop_purpose,
      name: labelCrops.g_label_crop_name,
      groups: labelCrops.g_label_crop_groups,
    })
    .from(uses)
    .innerJoin(useCrops, eq(useCrops.g_id_use_crops, uses.g_id_use_crops))
    .innerJoin(labelCrops, sql`${labelCrops.g_id_label_crop} = ANY(${useCrops.g_id_label_crops})`)
    .where(
      and(
        inArray(uses.g_id_use, [...new Set(records.flatMap(({ g_id_use }) => g_id_use ?? []))]),
        inArray(
          labelCrops.g_label_crop_name,
          linkRows.flatMap(({ g_crop_label_term }) => g_crop_label_term ?? []),
        ),
      ),
    )
  const cropsByUse = groupBy(cropRows, (crop) => crop.g_id_use)

  return ({ b_lu_catalogue, g_id_use }) => {
    const cropLinks = linksByCrop.get(b_lu_catalogue) ?? []
    const crops = (g_id_use && cropsByUse.get(g_id_use)) || []
    const use = {
      g_use_crops: crops.map(({ name, groups }) => ({ name, groups, eppo: [] })),
      g_use_crop_purpose: (crops[0]?.g_use_crop_purpose ?? null) as CropProtectionUsePurpose | null,
    }
    const matching = cropLinks.filter((link) => isUseForCropLink(use, link))
    return [
      ...new Set(
        (matching.length ? matching : cropLinks).flatMap((link) => link.g_crop_eppo ?? []),
      ),
    ]
  }
}
