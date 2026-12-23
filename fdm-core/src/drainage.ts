import { asc, desc, eq, inArray, type SQL } from "drizzle-orm"
import type { PrincipalId } from "./authorization.types"
import type {
  Drainage,
  DrainageFlushing,
  DrainageLevel,
  DrainageProperties,
  SubpolderStatus,
} from "./drainage.types"
import type { FdmType } from "./fdm.types"
import type { Timeframe } from "./timeframe"
import { checkPermission } from "./authorization"
import { adjustEndDateAtYearStart, startOfDayInFdmTimeZone, toFdmDateString } from "./date"
import * as schema from "./db/schema"
import { handleError } from "./error"
import { lockFarmOf } from "./farm-scope"
import { createId } from "./id"

/**
 * Thrown when a change to a drainage, its level settings, its flushings or an onderbemaling
 * status breaks one of the rules of the data model, for example a second drainage on a field in
 * the same period. fdm-core wraps it with `handleError`; it is kept as the `cause`.
 */
export class DrainageRuleError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "DrainageRuleError"
  }
}

/**
 * Thrown when a drainage, level setting, flushing or onderbemaling status does not exist.
 * fdm-core wraps it with `handleError`; it is kept as the `cause`.
 */
export class DrainageNotFoundError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "DrainageNotFoundError"
  }
}

/** Drainage types whose outlet level can be set. */
const LEVEL_CONTROL_TYPES: ReadonlySet<string> = new Set(["controlled", "controlled_subirrigation"])

/** Properties of the construction of a drainage. */
const PROPERTY_KEYS = [
  "b_drain_depth",
  "b_drain_spacing",
  "b_drain_envelope",
  "b_drain_layout",
  "b_drain_diameter",
  "b_drain_slope",
  "b_drain_komo",
] as const satisfies readonly (keyof DrainageProperties)[]

/** Properties that mole drains cannot have, because they have no pipe. */
const PIPE_KEYS = ["b_drain_envelope", "b_drain_diameter", "b_drain_komo"] as const

/** Properties that must be greater than 0 when given. */
const POSITIVE_KEYS = [
  "b_drain_depth",
  "b_drain_spacing",
  "b_drain_diameter",
  "b_drain_slope",
] as const

/**
 * Returns whether a drainage drains the field: true for every type except `none`. Use this so
 * every consumer counts the same types as drained.
 *
 * @param drainage - The drainage, or an object with its type.
 * @returns `true` when the field is drained by it.
 */
export function isDrained(drainage: Pick<Drainage, "b_drain_type">): boolean {
  return drainage.b_drain_type !== "none"
}

/**
 * Returns whether the outlet level of a drainage type can be set (controlled drainage, with or
 * without subirrigation).
 *
 * @param b_drain_type - The drainage type.
 * @returns `true` when level settings can be recorded for this type.
 */
export function hasLevelControl(b_drain_type: schema.DrainageType): boolean {
  return LEVEL_CONTROL_TYPES.has(b_drain_type)
}

/**
 * Returns whether a field lay in an area with onderbemaling during a timeframe.
 *
 * A status holds from its date until the next status of the field; before the first status it is
 * unknown.
 *
 * @param statuses - The onderbemaling statuses of one field, in any order.
 * @param timeframe - The timeframe; omit it to consider every status.
 * @returns `true` when the field was in an onderbemaling area at any time in the timeframe, `false`
 *   when every known status in it is "no", and `undefined` when it is unknown for the whole
 *   timeframe.
 */
export function isSubpolder(
  statuses: Pick<SubpolderStatus, "b_subpolder" | "b_subpolder_date">[],
  timeframe?: Timeframe,
): boolean | undefined {
  const sorted = [...statuses].sort(
    (a, b) => a.b_subpolder_date.getTime() - b.b_subpolder_date.getTime(),
  )
  const effective = withPreviousInTimeframe(sorted, (s) => s.b_subpolder_date, timeframe)
  if (effective.some((s) => s.b_subpolder)) return true
  if (effective.length > 0) return false
  return undefined
}

// ─── Drainages ────────────────────────────────────────────────────────────────

/**
 * Records a drainage on a field.
 *
 * A field has at most one drainage at any date, `none` included. To record that the system
 * changed, use `replaceDrainage`.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id - The field.
 * @param b_drain_type - The drainage type; `none` records that the field is not drained.
 * @param properties - The construction of the drainage (empty means unknown), and its first and
 *   last day. `b_drain_start` omitted or `null` means present since an unknown date;
 *   `b_drain_end` is the last day (inclusive, Europe/Amsterdam).
 * @returns The ID of the new drainage.
 * @throws When the principal may not change the field, or a rule is broken (a `DrainageRuleError` as cause).
 */
export async function addDrainage(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  b_drain_type: schema.DrainageType,
  properties: DrainageProperties & {
    b_drain_start?: Date | null
    b_drain_end?: Date | null
  } = {},
): Promise<schema.drainagesTypeSelect["b_id_drain"]> {
  try {
    const start = properties.b_drain_start ?? null
    const end = properties.b_drain_end ?? null
    assertValidProperties(b_drain_type, properties)
    assertEndNotBeforeStart(start, end)

    await checkPermission(fdm, "field", "write", b_id, principal_id, "addDrainage")

    return await fdm.transaction(async (tx: FdmType) => {
      // Serialize with other changes on this farm, so the overlap check below holds
      await lockFarmOf(tx, { b_id })
      await assertNoOverlap(tx, b_id, toPeriod(start, end))
      const b_id_drain = createId()
      await insertDrainage(tx, b_id_drain, b_id, b_drain_type, properties, start, end)
      return b_id_drain
    })
  } catch (err) {
    throw handleError(err, "Exception for addDrainage", { b_id, b_drain_type })
  }
}

/**
 * Retrieves a drainage with all its level settings and flushings.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the drainage.
 * @param b_id_drain - The drainage.
 * @returns The drainage.
 * @throws When the drainage does not exist or the principal may not read its field.
 */
export async function getDrainage(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain: schema.drainagesTypeSelect["b_id_drain"],
): Promise<Drainage> {
  try {
    const b_id = await getFieldOfDrainage(fdm, b_id_drain)
    await checkPermission(fdm, "field", "read", b_id, principal_id, "getDrainage")

    const rows = await selectDrainageRows(fdm, eq(schema.drainages.b_id_drain, b_id_drain))
    const [drainage] = await withLevelsAndFlushings(fdm, rows)
    if (!drainage) throw new DrainageNotFoundError("Drainage does not exist")
    return drainage
  } catch (err) {
    throw handleError(err, "Exception for getDrainage", { b_id_drain })
  }
}

/**
 * Retrieves the drainages of a field, newest first.
 *
 * With a timeframe, only the drainages that are present at some time in it are returned, and of
 * each the level settings within the timeframe plus the last setting before its start, so the level
 * at its start is known. Flushings are always returned in full, newest first.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the drainages.
 * @param b_id - The field.
 * @param timeframe - Optional timeframe.
 * @returns The drainages of the field; empty when nothing is recorded (unknown).
 */
export async function getDrainages(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  timeframe?: Timeframe,
): Promise<Drainage[]> {
  try {
    await checkPermission(fdm, "field", "read", b_id, principal_id, "getDrainages")

    const rows = await selectDrainageRows(fdm, eq(schema.drainageInstalling.b_id, b_id))
    return await withLevelsAndFlushings(fdm, filterByTimeframe(rows, timeframe), timeframe)
  } catch (err) {
    throw handleError(err, "Exception for getDrainages", { b_id })
  }
}

/**
 * Retrieves the drainages of all fields of a farm, per field. See `getDrainages` for what is
 * returned per drainage.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the drainages.
 * @param b_id_farm - The farm.
 * @param timeframe - Optional timeframe.
 * @returns The drainages per field ID; fields without a record are absent.
 */
export async function getDrainagesForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  timeframe?: Timeframe,
): Promise<Map<schema.fieldsTypeSelect["b_id"], Drainage[]>> {
  try {
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "getDrainagesForFarm")

    const result = await selectDrainagesOfFarms(fdm, [b_id_farm], timeframe)
    return result.get(b_id_farm) ?? new Map()
  } catch (err) {
    throw handleError(err, "Exception for getDrainagesForFarm", { b_id_farm })
  }
}

/**
 * Retrieves the drainages of all fields of several farms at once, per farm and field.
 *
 * This is the multi-farm form of `getDrainagesForFarm`: it checks read access to all farms at once
 * and then reads the drainages of all farms together. The drainages of each farm are the same as
 * `getDrainagesForFarm` returns for that farm.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the drainages. Needs read access to every farm.
 * @param b_id_farms - The farms.
 * @param timeframe - Optional timeframe.
 * @returns The drainages per farm ID, then per field ID. Every requested farm is in the map;
 *   fields without a record are absent.
 * @throws When the principal may not read one of the farms.
 * @alpha
 */
export async function getDrainagesForFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farms: schema.farmsTypeSelect["b_id_farm"][],
  timeframe?: Timeframe,
): Promise<
  Map<schema.farmsTypeSelect["b_id_farm"], Map<schema.fieldsTypeSelect["b_id"], Drainage[]>>
> {
  try {
    const farmIds = [...new Set(b_id_farms)]
    if (farmIds.length === 0) return new Map()

    await checkPermission(fdm, "farm", "read", farmIds, principal_id, "getDrainagesForFarms")

    return await selectDrainagesOfFarms(fdm, farmIds, timeframe)
  } catch (err) {
    throw handleError(err, "Exception for getDrainagesForFarms", { b_id_farms })
  }
}

/**
 * Reads the drainages of the fields of the given farms, without a permission check. Callers check
 * read access to each farm first.
 *
 * @returns The drainages per farm and field; every given farm is in the map.
 */
async function selectDrainagesOfFarms(
  fdm: FdmType,
  b_id_farms: schema.farmsTypeSelect["b_id_farm"][],
  timeframe?: Timeframe,
): Promise<Map<string, Map<string, Drainage[]>>> {
  const result = new Map<string, Map<string, Drainage[]>>(
    b_id_farms.map((b_id_farm) => [b_id_farm, new Map()]),
  )
  const fields: { b_id: string; b_id_farm: string }[] = await fdm
    .select({ b_id: schema.fieldAcquiring.b_id, b_id_farm: schema.fieldAcquiring.b_id_farm })
    .from(schema.fieldAcquiring)
    .where(inArray(schema.fieldAcquiring.b_id_farm, b_id_farms))
  if (fields.length === 0) return result

  const rows = await selectDrainageRows(
    fdm,
    inArray(
      schema.drainageInstalling.b_id,
      fields.map((field) => field.b_id),
    ),
  )
  const drainages = await withLevelsAndFlushings(fdm, filterByTimeframe(rows, timeframe), timeframe)
  const byField = new Map<string, Drainage[]>()
  for (const drainage of drainages) {
    const list = byField.get(drainage.b_id)
    if (list) list.push(drainage)
    else byField.set(drainage.b_id, [drainage])
  }
  for (const { b_id, b_id_farm } of fields) {
    const ofField = byField.get(b_id)
    if (ofField) result.get(b_id_farm)?.set(b_id, ofField)
  }
  return result
}

/**
 * Corrects a drainage that was entered wrongly, or ends it. To record that the system changed,
 * use `replaceDrainage` instead.
 *
 * Only the properties that are given change; `null` clears a property (unknown) or, for
 * `b_drain_end`, records that the drainage is still in use.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_drain - The drainage.
 * @param properties - The properties to change.
 * @throws When the drainage does not exist, the principal may not change its field, or a rule is
 *   broken, for example a change to a type without level control while level settings exist.
 */
export async function updateDrainage(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain: schema.drainagesTypeSelect["b_id_drain"],
  properties: DrainageProperties & {
    b_drain_type?: schema.DrainageType
    b_drain_start?: Date | null
    b_drain_end?: Date | null
  },
): Promise<void> {
  try {
    const b_id = await getFieldOfDrainage(fdm, b_id_drain)
    await checkPermission(fdm, "field", "write", b_id, principal_id, "updateDrainage")

    await fdm.transaction(async (tx: FdmType) => {
      await lockFarmOf(tx, { b_id })
      const current = await getDrainageRow(tx, b_id_drain)

      const type = properties.b_drain_type ?? current.b_drain_type
      const merged = Object.fromEntries(
        PROPERTY_KEYS.map((key) => [
          key,
          properties[key] !== undefined ? properties[key] : current[key],
        ]),
      ) as Required<DrainageProperties>
      const start =
        properties.b_drain_start !== undefined ? properties.b_drain_start : current.b_drain_start
      const end =
        properties.b_drain_end !== undefined ? properties.b_drain_end : current.b_drain_end

      assertValidProperties(type, merged)
      assertEndNotBeforeStart(start, end)
      const period = toPeriod(start, end)
      await assertNoOverlap(tx, b_id, period, b_id_drain)
      await assertChildrenFit(tx, b_id_drain, type, merged.b_drain_depth ?? null, period)

      const updated = new Date()
      await tx
        .update(schema.drainages)
        .set({ b_drain_type: type, ...merged, updated })
        .where(eq(schema.drainages.b_id_drain, b_id_drain))
      if (properties.b_drain_start !== undefined) {
        await tx
          .update(schema.drainageInstalling)
          .set({ b_drain_start: properties.b_drain_start, updated })
          .where(eq(schema.drainageInstalling.b_id_drain, b_id_drain))
      }
      if (properties.b_drain_end === null) {
        await tx
          .delete(schema.drainageRemoving)
          .where(eq(schema.drainageRemoving.b_id_drain, b_id_drain))
      } else if (properties.b_drain_end !== undefined) {
        await setDrainageEnd(tx, b_id_drain, properties.b_drain_end)
      }
    })
  } catch (err) {
    throw handleError(err, "Exception for updateDrainage", { b_id_drain })
  }
}

/**
 * Records that the drainage system of a field changed, for example from `none` to `conventional`,
 * or a conversion to controlled drainage: the current drainage ends on the day before
 * `b_drain_start` and a new drainage starts on that date.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_drain - The current drainage.
 * @param b_drain_type - The type of the new drainage.
 * @param b_drain_start - The first day of the new drainage.
 * @param properties - The construction of the new drainage, and optionally its last day.
 * @returns The ID of the new drainage.
 * @throws When the current drainage starts on or after `b_drain_start`, has ended before it,
 *   has level settings or flushings on or after it, or another rule is broken.
 */
export async function replaceDrainage(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain: schema.drainagesTypeSelect["b_id_drain"],
  b_drain_type: schema.DrainageType,
  b_drain_start: Date,
  properties: DrainageProperties & { b_drain_end?: Date | null } = {},
): Promise<schema.drainagesTypeSelect["b_id_drain"]> {
  try {
    const end = properties.b_drain_end ?? null
    assertValidProperties(b_drain_type, properties)
    assertEndNotBeforeStart(b_drain_start, end)

    const b_id = await getFieldOfDrainage(fdm, b_id_drain)
    await checkPermission(fdm, "field", "write", b_id, principal_id, "replaceDrainage")

    return await fdm.transaction(async (tx: FdmType) => {
      await lockFarmOf(tx, { b_id })
      const current = await getDrainageRow(tx, b_id_drain)
      if (
        current.b_drain_start &&
        toFdmDateString(current.b_drain_start) >= toFdmDateString(b_drain_start)
      ) {
        throw new DrainageRuleError(
          "The new drainage must start after the start of the drainage it replaces",
        )
      }
      const currentPeriod = periodOf(current)
      if (currentPeriod.end !== null && currentPeriod.end < b_drain_start.getTime()) {
        throw new DrainageRuleError(
          "The drainage has already ended before this date; add a new drainage instead",
        )
      }

      // End the current drainage on the day before the new one starts
      const currentEnd = dayBefore(b_drain_start)
      await assertChildrenFit(
        tx,
        b_id_drain,
        current.b_drain_type,
        current.b_drain_depth,
        toPeriod(current.b_drain_start, currentEnd),
      )
      await setDrainageEnd(tx, b_id_drain, currentEnd)

      await assertNoOverlap(tx, b_id, toPeriod(b_drain_start, end))
      const b_id_drain_new = createId()
      await insertDrainage(tx, b_id_drain_new, b_id, b_drain_type, properties, b_drain_start, end)
      return b_id_drain_new
    })
  } catch (err) {
    throw handleError(err, "Exception for replaceDrainage", {
      b_id_drain,
      b_drain_type,
      b_drain_start,
    })
  }
}

/**
 * Deletes a drainage that was entered by mistake, with its level settings and flushings. To record
 * that a drainage was removed from the field, set its end with `updateDrainage` instead.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_drain - The drainage.
 */
export async function removeDrainage(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain: schema.drainagesTypeSelect["b_id_drain"],
): Promise<void> {
  try {
    const b_id = await getFieldOfDrainage(fdm, b_id_drain)
    await checkPermission(fdm, "field", "write", b_id, principal_id, "removeDrainage")

    await fdm.transaction(async (tx: FdmType) => {
      await deleteDrainages(tx, [b_id_drain])
    })
  } catch (err) {
    throw handleError(err, "Exception for removeDrainage", { b_id_drain })
  }
}

// ─── Level settings ───────────────────────────────────────────────────────────

/**
 * Records a level setting of controlled drainage: from `b_drain_level_date` on, the outlet is set
 * to `b_drain_level`, until the next setting or the end of the drainage.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_drain - The drainage; its type must be `controlled` or `controlled_subirrigation`.
 * @param b_drain_level_date - The date of the setting, within the period of the drainage.
 * @param b_drain_level - The outlet level, in cm below the surface; at least 0 and at most the
 *   drain depth when that is known.
 * @returns The ID of the level setting.
 */
export async function addDrainageLevel(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain: schema.drainagesTypeSelect["b_id_drain"],
  b_drain_level_date: Date,
  b_drain_level: number,
): Promise<schema.drainageLevelSettingTypeSelect["b_id_drain_level"]> {
  try {
    const b_id = await getFieldOfDrainage(fdm, b_id_drain)
    await checkPermission(fdm, "field", "write", b_id, principal_id, "addDrainageLevel")

    return await fdm.transaction(async (tx: FdmType) => {
      await lockFarmOf(tx, { b_id })
      const drainage = await getDrainageRow(tx, b_id_drain)
      assertValidLevel(drainage, b_drain_level_date, b_drain_level)
      await assertNoLevelOnSameDay(tx, b_id_drain, b_drain_level_date)

      const b_id_drain_level = createId()
      await tx.insert(schema.drainageLevelSetting).values({
        b_id_drain_level,
        b_id_drain,
        b_drain_level_date,
        b_drain_level,
      })
      return b_id_drain_level
    })
  } catch (err) {
    throw handleError(err, "Exception for addDrainageLevel", {
      b_id_drain,
      b_drain_level_date,
      b_drain_level,
    })
  }
}

/**
 * Corrects a level setting. Only the properties that are given change.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_drain_level - The level setting.
 * @param properties - The date and level to change.
 */
export async function updateDrainageLevel(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain_level: schema.drainageLevelSettingTypeSelect["b_id_drain_level"],
  properties: {
    b_drain_level_date?: Date
    b_drain_level?: number
  },
): Promise<void> {
  try {
    const level = await getLevelRow(fdm, b_id_drain_level)
    const b_id = await getFieldOfDrainage(fdm, level.b_id_drain)
    await checkPermission(fdm, "field", "write", b_id, principal_id, "updateDrainageLevel")

    await fdm.transaction(async (tx: FdmType) => {
      await lockFarmOf(tx, { b_id })
      // Read the setting again under the lock, so omitted values come from the latest version
      const current = await getLevelRow(tx, b_id_drain_level)
      const drainage = await getDrainageRow(tx, current.b_id_drain)
      const date = properties.b_drain_level_date ?? current.b_drain_level_date
      const value = properties.b_drain_level ?? current.b_drain_level
      assertValidLevel(drainage, date, value)
      await assertNoLevelOnSameDay(tx, current.b_id_drain, date, b_id_drain_level)

      await tx
        .update(schema.drainageLevelSetting)
        .set({ b_drain_level_date: date, b_drain_level: value, updated: new Date() })
        .where(eq(schema.drainageLevelSetting.b_id_drain_level, b_id_drain_level))
    })
  } catch (err) {
    throw handleError(err, "Exception for updateDrainageLevel", { b_id_drain_level })
  }
}

/**
 * Deletes a level setting.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_drain_level - The level setting.
 */
export async function removeDrainageLevel(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain_level: schema.drainageLevelSettingTypeSelect["b_id_drain_level"],
): Promise<void> {
  try {
    const level = await getLevelRow(fdm, b_id_drain_level)
    const b_id = await getFieldOfDrainage(fdm, level.b_id_drain)
    await checkPermission(fdm, "field", "write", b_id, principal_id, "removeDrainageLevel")

    await fdm
      .delete(schema.drainageLevelSetting)
      .where(eq(schema.drainageLevelSetting.b_id_drain_level, b_id_drain_level))
  } catch (err) {
    throw handleError(err, "Exception for removeDrainageLevel", { b_id_drain_level })
  }
}

/**
 * Retrieves a level setting.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the level setting.
 * @param b_id_drain_level - The level setting.
 * @returns The level setting.
 * @throws When the level setting does not exist or the principal may not read its field.
 */
export async function getDrainageLevel(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain_level: schema.drainageLevelSettingTypeSelect["b_id_drain_level"],
): Promise<DrainageLevel> {
  try {
    const level = await getLevelRow(fdm, b_id_drain_level)
    const b_id = await getFieldOfDrainage(fdm, level.b_id_drain)
    await checkPermission(fdm, "field", "read", b_id, principal_id, "getDrainageLevel")
    return level
  } catch (err) {
    throw handleError(err, "Exception for getDrainageLevel", { b_id_drain_level })
  }
}

// ─── Flushings ────────────────────────────────────────────────────────────────

/**
 * Records that the drains were flushed.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_drain - The drainage; not of type `none`.
 * @param b_drain_flushing_date - The date of the flushing, within the period of the drainage.
 * @returns The ID of the flushing.
 */
export async function addDrainageFlushing(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain: schema.drainagesTypeSelect["b_id_drain"],
  b_drain_flushing_date: Date,
): Promise<schema.drainageFlushingTypeSelect["b_id_drain_flushing"]> {
  try {
    const b_id = await getFieldOfDrainage(fdm, b_id_drain)
    await checkPermission(fdm, "field", "write", b_id, principal_id, "addDrainageFlushing")

    return await fdm.transaction(async (tx: FdmType) => {
      await lockFarmOf(tx, { b_id })
      const drainage = await getDrainageRow(tx, b_id_drain)
      assertValidFlushing(drainage, b_drain_flushing_date)
      await assertNoFlushingOnSameDay(tx, b_id_drain, b_drain_flushing_date)

      const b_id_drain_flushing = createId()
      await tx.insert(schema.drainageFlushing).values({
        b_id_drain_flushing,
        b_id_drain,
        b_drain_flushing_date,
      })
      return b_id_drain_flushing
    })
  } catch (err) {
    throw handleError(err, "Exception for addDrainageFlushing", {
      b_id_drain,
      b_drain_flushing_date,
    })
  }
}

/**
 * Corrects the date of a flushing.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_drain_flushing - The flushing.
 * @param properties - The date to change.
 */
export async function updateDrainageFlushing(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain_flushing: schema.drainageFlushingTypeSelect["b_id_drain_flushing"],
  properties: { b_drain_flushing_date?: Date },
): Promise<void> {
  try {
    const flushing = await getFlushingRow(fdm, b_id_drain_flushing)
    const b_id = await getFieldOfDrainage(fdm, flushing.b_id_drain)
    await checkPermission(fdm, "field", "write", b_id, principal_id, "updateDrainageFlushing")
    if (properties.b_drain_flushing_date === undefined) return

    const date = properties.b_drain_flushing_date
    await fdm.transaction(async (tx: FdmType) => {
      await lockFarmOf(tx, { b_id })
      const drainage = await getDrainageRow(tx, flushing.b_id_drain)
      assertValidFlushing(drainage, date)
      await assertNoFlushingOnSameDay(tx, flushing.b_id_drain, date, b_id_drain_flushing)

      await tx
        .update(schema.drainageFlushing)
        .set({ b_drain_flushing_date: date, updated: new Date() })
        .where(eq(schema.drainageFlushing.b_id_drain_flushing, b_id_drain_flushing))
    })
  } catch (err) {
    throw handleError(err, "Exception for updateDrainageFlushing", { b_id_drain_flushing })
  }
}

/**
 * Deletes a flushing.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_drain_flushing - The flushing.
 */
export async function removeDrainageFlushing(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain_flushing: schema.drainageFlushingTypeSelect["b_id_drain_flushing"],
): Promise<void> {
  try {
    const flushing = await getFlushingRow(fdm, b_id_drain_flushing)
    const b_id = await getFieldOfDrainage(fdm, flushing.b_id_drain)
    await checkPermission(fdm, "field", "write", b_id, principal_id, "removeDrainageFlushing")

    await fdm
      .delete(schema.drainageFlushing)
      .where(eq(schema.drainageFlushing.b_id_drain_flushing, b_id_drain_flushing))
  } catch (err) {
    throw handleError(err, "Exception for removeDrainageFlushing", { b_id_drain_flushing })
  }
}

/**
 * Retrieves a flushing.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the flushing.
 * @param b_id_drain_flushing - The flushing.
 * @returns The flushing.
 * @throws When the flushing does not exist or the principal may not read its field.
 */
export async function getDrainageFlushing(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_drain_flushing: schema.drainageFlushingTypeSelect["b_id_drain_flushing"],
): Promise<DrainageFlushing> {
  try {
    const flushing = await getFlushingRow(fdm, b_id_drain_flushing)
    const b_id = await getFieldOfDrainage(fdm, flushing.b_id_drain)
    await checkPermission(fdm, "field", "read", b_id, principal_id, "getDrainageFlushing")
    return flushing
  } catch (err) {
    throw handleError(err, "Exception for getDrainageFlushing", { b_id_drain_flushing })
  }
}

// ─── Onderbemaling ────────────────────────────────────────────────────────────

/**
 * Records whether a field lies in an area with onderbemaling from a date on. The status holds
 * until the next status of the field.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id - The field.
 * @param b_subpolder - `true` when the field lies in an onderbemaling area from this date on.
 * @param b_subpolder_date - The date from which the status holds; one status per field per day.
 * @returns The ID of the status.
 */
export async function addSubpolderStatus(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  b_subpolder: boolean,
  b_subpolder_date: Date,
): Promise<schema.fieldSubpolderSettingTypeSelect["b_id_subpolder"]> {
  try {
    await checkPermission(fdm, "field", "write", b_id, principal_id, "addSubpolderStatus")

    return await fdm.transaction(async (tx: FdmType) => {
      await lockFarmOf(tx, { b_id })
      await assertNoSubpolderStatusOnSameDay(tx, b_id, b_subpolder_date)

      const b_id_subpolder = createId()
      await tx.insert(schema.fieldSubpolderSetting).values({
        b_id_subpolder,
        b_id,
        b_subpolder,
        b_subpolder_date,
      })
      return b_id_subpolder
    })
  } catch (err) {
    throw handleError(err, "Exception for addSubpolderStatus", {
      b_id,
      b_subpolder,
      b_subpolder_date,
    })
  }
}

/**
 * Corrects an onderbemaling status. Only the properties that are given change.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_subpolder - The status.
 * @param properties - The status and date to change.
 */
export async function updateSubpolderStatus(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_subpolder: schema.fieldSubpolderSettingTypeSelect["b_id_subpolder"],
  properties: { b_subpolder?: boolean; b_subpolder_date?: Date },
): Promise<void> {
  try {
    const status = await getSubpolderRow(fdm, b_id_subpolder)
    await checkPermission(fdm, "field", "write", status.b_id, principal_id, "updateSubpolderStatus")

    await fdm.transaction(async (tx: FdmType) => {
      await lockFarmOf(tx, { b_id: status.b_id })
      // Read the status again under the lock, so omitted values come from the latest version
      const current = await getSubpolderRow(tx, b_id_subpolder)
      const date = properties.b_subpolder_date ?? current.b_subpolder_date
      await assertNoSubpolderStatusOnSameDay(tx, current.b_id, date, b_id_subpolder)

      await tx
        .update(schema.fieldSubpolderSetting)
        .set({
          b_subpolder: properties.b_subpolder ?? current.b_subpolder,
          b_subpolder_date: date,
          updated: new Date(),
        })
        .where(eq(schema.fieldSubpolderSetting.b_id_subpolder, b_id_subpolder))
    })
  } catch (err) {
    throw handleError(err, "Exception for updateSubpolderStatus", { b_id_subpolder })
  }
}

/**
 * Deletes an onderbemaling status.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the change.
 * @param b_id_subpolder - The status.
 */
export async function removeSubpolderStatus(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_subpolder: schema.fieldSubpolderSettingTypeSelect["b_id_subpolder"],
): Promise<void> {
  try {
    const status = await getSubpolderRow(fdm, b_id_subpolder)
    await checkPermission(fdm, "field", "write", status.b_id, principal_id, "removeSubpolderStatus")

    await fdm
      .delete(schema.fieldSubpolderSetting)
      .where(eq(schema.fieldSubpolderSetting.b_id_subpolder, b_id_subpolder))
  } catch (err) {
    throw handleError(err, "Exception for removeSubpolderStatus", { b_id_subpolder })
  }
}

/**
 * Retrieves the onderbemaling statuses of a field, oldest first.
 *
 * With a timeframe, the statuses within it are returned plus the last status before its start, so
 * the status at its start is known. Use `isSubpolder` to summarize them.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the statuses.
 * @param b_id - The field.
 * @param timeframe - Optional timeframe.
 * @returns The statuses; empty when nothing is recorded (unknown).
 */
export async function getSubpolderStatuses(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  timeframe?: Timeframe,
): Promise<SubpolderStatus[]> {
  try {
    await checkPermission(fdm, "field", "read", b_id, principal_id, "getSubpolderStatuses")

    const rows: SubpolderStatus[] = await fdm
      .select(subpolderColumns)
      .from(schema.fieldSubpolderSetting)
      .where(eq(schema.fieldSubpolderSetting.b_id, b_id))
      .orderBy(asc(schema.fieldSubpolderSetting.b_subpolder_date))
    return withPreviousInTimeframe(rows, (row) => row.b_subpolder_date, timeframe)
  } catch (err) {
    throw handleError(err, "Exception for getSubpolderStatuses", { b_id })
  }
}

/**
 * Retrieves an onderbemaling status.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the status.
 * @param b_id_subpolder - The status.
 * @returns The status.
 * @throws When the status does not exist or the principal may not read its field.
 */
export async function getSubpolderStatus(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_subpolder: schema.fieldSubpolderSettingTypeSelect["b_id_subpolder"],
): Promise<SubpolderStatus> {
  try {
    const status = await getSubpolderRow(fdm, b_id_subpolder)
    await checkPermission(fdm, "field", "read", status.b_id, principal_id, "getSubpolderStatus")
    return status
  } catch (err) {
    throw handleError(err, "Exception for getSubpolderStatus", { b_id_subpolder })
  }
}

/**
 * Deletes every drainage and onderbemaling status of a field. Only for `removeField`, which checks
 * the permission first.
 *
 * @param tx - The transaction.
 * @param b_id - The field.
 */
export async function removeDrainageDataOfField(
  tx: FdmType,
  b_id: schema.fieldsTypeSelect["b_id"],
): Promise<void> {
  const rows = await tx
    .select({ b_id_drain: schema.drainageInstalling.b_id_drain })
    .from(schema.drainageInstalling)
    .where(eq(schema.drainageInstalling.b_id, b_id))
  await deleteDrainages(
    tx,
    rows.map((row: { b_id_drain: string }) => row.b_id_drain),
  )
  await tx.delete(schema.fieldSubpolderSetting).where(eq(schema.fieldSubpolderSetting.b_id, b_id))
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const drainageColumns = {
  b_id_drain: schema.drainages.b_id_drain,
  b_id: schema.drainageInstalling.b_id,
  b_drain_type: schema.drainages.b_drain_type,
  b_drain_depth: schema.drainages.b_drain_depth,
  b_drain_spacing: schema.drainages.b_drain_spacing,
  b_drain_envelope: schema.drainages.b_drain_envelope,
  b_drain_layout: schema.drainages.b_drain_layout,
  b_drain_diameter: schema.drainages.b_drain_diameter,
  b_drain_slope: schema.drainages.b_drain_slope,
  b_drain_komo: schema.drainages.b_drain_komo,
  b_drain_start: schema.drainageInstalling.b_drain_start,
  b_drain_end: schema.drainageRemoving.b_drain_end,
  created: schema.drainages.created,
  updated: schema.drainages.updated,
}

const levelColumns = {
  b_id_drain_level: schema.drainageLevelSetting.b_id_drain_level,
  b_id_drain: schema.drainageLevelSetting.b_id_drain,
  b_drain_level_date: schema.drainageLevelSetting.b_drain_level_date,
  b_drain_level: schema.drainageLevelSetting.b_drain_level,
  created: schema.drainageLevelSetting.created,
  updated: schema.drainageLevelSetting.updated,
}

const flushingColumns = {
  b_id_drain_flushing: schema.drainageFlushing.b_id_drain_flushing,
  b_id_drain: schema.drainageFlushing.b_id_drain,
  b_drain_flushing_date: schema.drainageFlushing.b_drain_flushing_date,
  created: schema.drainageFlushing.created,
  updated: schema.drainageFlushing.updated,
}

const subpolderColumns = {
  b_id_subpolder: schema.fieldSubpolderSetting.b_id_subpolder,
  b_id: schema.fieldSubpolderSetting.b_id,
  b_subpolder: schema.fieldSubpolderSetting.b_subpolder,
  b_subpolder_date: schema.fieldSubpolderSetting.b_subpolder_date,
  created: schema.fieldSubpolderSetting.created,
  updated: schema.fieldSubpolderSetting.updated,
}

/** A drainage as stored, with its end date as entered (not adjusted). */
type DrainageRow = Omit<Drainage, "levels" | "flushings">

/** A period in milliseconds; `null` is unbounded. The end is the last millisecond of the last day. */
interface Period {
  start: number | null
  end: number | null
}

async function selectDrainageRows(tx: FdmType, where: SQL): Promise<DrainageRow[]> {
  return (await tx
    .select(drainageColumns)
    .from(schema.drainages)
    .innerJoin(
      schema.drainageInstalling,
      eq(schema.drainageInstalling.b_id_drain, schema.drainages.b_id_drain),
    )
    .leftJoin(
      schema.drainageRemoving,
      eq(schema.drainageRemoving.b_id_drain, schema.drainages.b_id_drain),
    )
    .where(where)) as DrainageRow[]
}

async function getDrainageRow(
  tx: FdmType,
  b_id_drain: schema.drainagesTypeSelect["b_id_drain"],
): Promise<DrainageRow> {
  const [row] = await selectDrainageRows(tx, eq(schema.drainages.b_id_drain, b_id_drain))
  if (!row) throw new DrainageNotFoundError("Drainage does not exist")
  return row
}

async function getFieldOfDrainage(
  tx: FdmType,
  b_id_drain: schema.drainagesTypeSelect["b_id_drain"],
): Promise<schema.fieldsTypeSelect["b_id"]> {
  const rows = await tx
    .select({ b_id: schema.drainageInstalling.b_id })
    .from(schema.drainageInstalling)
    .where(eq(schema.drainageInstalling.b_id_drain, b_id_drain))
    .limit(1)
  if (rows.length === 0) throw new DrainageNotFoundError("Drainage does not exist")
  return rows[0].b_id
}

async function getLevelRow(
  tx: FdmType,
  b_id_drain_level: schema.drainageLevelSettingTypeSelect["b_id_drain_level"],
): Promise<DrainageLevel> {
  const rows: DrainageLevel[] = await tx
    .select(levelColumns)
    .from(schema.drainageLevelSetting)
    .where(eq(schema.drainageLevelSetting.b_id_drain_level, b_id_drain_level))
    .limit(1)
  if (rows.length === 0) throw new DrainageNotFoundError("Drainage level setting does not exist")
  return rows[0]
}

async function getFlushingRow(
  tx: FdmType,
  b_id_drain_flushing: schema.drainageFlushingTypeSelect["b_id_drain_flushing"],
): Promise<DrainageFlushing> {
  const rows: DrainageFlushing[] = await tx
    .select(flushingColumns)
    .from(schema.drainageFlushing)
    .where(eq(schema.drainageFlushing.b_id_drain_flushing, b_id_drain_flushing))
    .limit(1)
  if (rows.length === 0) throw new DrainageNotFoundError("Drainage flushing does not exist")
  return rows[0]
}

async function getSubpolderRow(
  tx: FdmType,
  b_id_subpolder: schema.fieldSubpolderSettingTypeSelect["b_id_subpolder"],
): Promise<SubpolderStatus> {
  const rows: SubpolderStatus[] = await tx
    .select(subpolderColumns)
    .from(schema.fieldSubpolderSetting)
    .where(eq(schema.fieldSubpolderSetting.b_id_subpolder, b_id_subpolder))
    .limit(1)
  if (rows.length === 0) throw new DrainageNotFoundError("Onderbemaling status does not exist")
  return rows[0]
}

async function insertDrainage(
  tx: FdmType,
  b_id_drain: string,
  b_id: string,
  b_drain_type: schema.DrainageType,
  properties: DrainageProperties,
  start: Date | null,
  end: Date | null,
): Promise<void> {
  await tx.insert(schema.drainages).values({
    b_id_drain,
    b_drain_type,
    b_drain_depth: properties.b_drain_depth ?? null,
    b_drain_spacing: properties.b_drain_spacing ?? null,
    b_drain_envelope: properties.b_drain_envelope ?? null,
    b_drain_layout: properties.b_drain_layout ?? null,
    b_drain_diameter: properties.b_drain_diameter ?? null,
    b_drain_slope: properties.b_drain_slope ?? null,
    b_drain_komo: properties.b_drain_komo ?? null,
  })
  await tx.insert(schema.drainageInstalling).values({
    b_id_drain,
    b_id,
    b_drain_start: start,
  })
  if (end) {
    await tx.insert(schema.drainageRemoving).values({ b_id_drain, b_drain_end: end })
  }
}

async function setDrainageEnd(tx: FdmType, b_id_drain: string, end: Date): Promise<void> {
  await tx
    .insert(schema.drainageRemoving)
    .values({ b_id_drain, b_drain_end: end })
    .onConflictDoUpdate({
      target: schema.drainageRemoving.b_id_drain,
      set: { b_drain_end: end, updated: new Date() },
    })
}

async function deleteDrainages(tx: FdmType, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  await tx
    .delete(schema.drainageLevelSetting)
    .where(inArray(schema.drainageLevelSetting.b_id_drain, ids))
  await tx.delete(schema.drainageFlushing).where(inArray(schema.drainageFlushing.b_id_drain, ids))
  await tx.delete(schema.drainageRemoving).where(inArray(schema.drainageRemoving.b_id_drain, ids))
  await tx
    .delete(schema.drainageInstalling)
    .where(inArray(schema.drainageInstalling.b_id_drain, ids))
  await tx.delete(schema.drainages).where(inArray(schema.drainages.b_id_drain, ids))
}

/** Adds the level settings and flushings to drainage rows, adjusts the end date and sorts them. */
async function withLevelsAndFlushings(
  tx: FdmType,
  rows: DrainageRow[],
  timeframe?: Timeframe,
): Promise<Drainage[]> {
  if (rows.length === 0) return []
  const ids = rows.map((row) => row.b_id_drain)
  const [levels, flushings]: [DrainageLevel[], DrainageFlushing[]] = await Promise.all([
    tx
      .select(levelColumns)
      .from(schema.drainageLevelSetting)
      .where(inArray(schema.drainageLevelSetting.b_id_drain, ids))
      .orderBy(asc(schema.drainageLevelSetting.b_drain_level_date)),
    tx
      .select(flushingColumns)
      .from(schema.drainageFlushing)
      .where(inArray(schema.drainageFlushing.b_id_drain, ids))
      .orderBy(desc(schema.drainageFlushing.b_drain_flushing_date)),
  ])

  return rows
    .map((row) => ({
      ...row,
      b_drain_end: row.b_drain_end ? adjustEndDateAtYearStart(row.b_drain_end) : null,
      levels: withPreviousInTimeframe(
        levels.filter((level) => level.b_id_drain === row.b_id_drain),
        (level) => level.b_drain_level_date,
        timeframe,
      ),
      flushings: flushings.filter((flushing) => flushing.b_id_drain === row.b_id_drain),
    }))
    .sort(
      // Newest first; a drainage present since an unknown date is the oldest
      (a, b) =>
        (b.b_drain_start?.getTime() ?? Number.NEGATIVE_INFINITY) -
        (a.b_drain_start?.getTime() ?? Number.NEGATIVE_INFINITY),
    )
}

/**
 * Keeps the items (sorted oldest first) dated within the timeframe, plus the last item before its
 * start: the one that still holds at the start, unless an item takes effect exactly at the start.
 */
function withPreviousInTimeframe<T>(
  items: T[],
  dateOf: (item: T) => Date,
  timeframe?: Timeframe,
): T[] {
  const start = timeframe?.start?.getTime()
  const end = timeframe?.end?.getTime()
  const result: T[] = []
  let previous: T | undefined
  for (const item of items) {
    const time = dateOf(item).getTime()
    if (end !== undefined && time > end) continue
    if (start !== undefined && time < start) {
      previous = item
      continue
    }
    result.push(item)
  }
  // An item on the first day of the timeframe replaces the earlier one for the whole timeframe
  const startsAtStart =
    !!timeframe?.start &&
    result.length > 0 &&
    toFdmDateString(dateOf(result[0])) === toFdmDateString(timeframe.start)
  return previous === undefined || startsAtStart ? result : [previous, ...result]
}

function filterByTimeframe(rows: DrainageRow[], timeframe?: Timeframe): DrainageRow[] {
  if (!timeframe?.start && !timeframe?.end) return rows
  const range: Period = {
    start: timeframe.start?.getTime() ?? null,
    end: timeframe.end?.getTime() ?? null,
  }
  return rows.filter((row) => periodsOverlap(periodOf(row), range))
}

/** Returns the start of the calendar day before a date (Europe/Amsterdam). */
function dayBefore(date: Date): Date {
  const [year, month, day] = toFdmDateString(date).split("-").map(Number)
  return startOfDayInFdmTimeZone(year, month, day - 1)
}

/** Returns the last millisecond of the calendar day of a date (Europe/Amsterdam). */
function endOfDay(date: Date): number {
  const [year, month, day] = toFdmDateString(date).split("-").map(Number)
  return startOfDayInFdmTimeZone(year, month, day + 1).getTime() - 1
}

/** Returns the first millisecond of the calendar day of a date (Europe/Amsterdam). */
function startOfDay(date: Date): number {
  const [year, month, day] = toFdmDateString(date).split("-").map(Number)
  return startOfDayInFdmTimeZone(year, month, day).getTime()
}

/**
 * The period of a drainage, in whole calendar days: from the start of its first day to the end
 * of its last day, so a date on either day counts, whatever its time of day.
 */
function toPeriod(start: Date | null, end: Date | null): Period {
  return {
    start: start ? startOfDay(start) : null,
    end: end ? endOfDay(adjustEndDateAtYearStart(end)) : null,
  }
}

function periodOf(row: Pick<DrainageRow, "b_drain_start" | "b_drain_end">): Period {
  return toPeriod(row.b_drain_start, row.b_drain_end)
}

function periodsOverlap(a: Period, b: Period): boolean {
  const aStart = a.start ?? Number.NEGATIVE_INFINITY
  const aEnd = a.end ?? Number.POSITIVE_INFINITY
  const bStart = b.start ?? Number.NEGATIVE_INFINITY
  const bEnd = b.end ?? Number.POSITIVE_INFINITY
  return aStart <= bEnd && bStart <= aEnd
}

function isWithinPeriod(date: Date, period: Period): boolean {
  const time = date.getTime()
  return (
    (period.start === null || time >= period.start) && (period.end === null || time <= period.end)
  )
}

function assertValidProperties(type: schema.DrainageType, properties: DrainageProperties): void {
  const isGiven = (value: unknown) => value !== null && value !== undefined
  if (type === "none" && PROPERTY_KEYS.some((key) => isGiven(properties[key]))) {
    throw new DrainageRuleError("A field without drainage ('none') has no drainage properties")
  }
  if (type === "mole" && PIPE_KEYS.some((key) => isGiven(properties[key]))) {
    throw new DrainageRuleError("Mole drains have no envelope, diameter or KOMO quality mark")
  }
  for (const key of POSITIVE_KEYS) {
    const value = properties[key]
    if (isGiven(value) && !((value as number) > 0)) {
      throw new DrainageRuleError(`${key} must be greater than 0`)
    }
  }
}

function assertEndNotBeforeStart(start: Date | null, end: Date | null): void {
  if (start && end && endOfDay(adjustEndDateAtYearStart(end)) < start.getTime()) {
    throw new DrainageRuleError("b_drain_end cannot be earlier than b_drain_start")
  }
}

async function assertNoOverlap(
  tx: FdmType,
  b_id: string,
  period: Period,
  excludeId?: string,
): Promise<void> {
  const rows = await selectDrainageRows(tx, eq(schema.drainageInstalling.b_id, b_id))
  for (const row of rows) {
    if (row.b_id_drain === excludeId) continue
    if (periodsOverlap(periodOf(row), period)) {
      throw new DrainageRuleError(
        "The field already has a drainage in this period; replace or end that drainage first",
      )
    }
  }
}

/** Checks that the level settings and flushings of a drainage still fit after a change. */
async function assertChildrenFit(
  tx: FdmType,
  b_id_drain: string,
  type: schema.DrainageType,
  depth: number | null,
  period: Period,
): Promise<void> {
  const [levels, flushings]: [DrainageLevel[], DrainageFlushing[]] = await Promise.all([
    tx
      .select(levelColumns)
      .from(schema.drainageLevelSetting)
      .where(eq(schema.drainageLevelSetting.b_id_drain, b_id_drain)),
    tx
      .select(flushingColumns)
      .from(schema.drainageFlushing)
      .where(eq(schema.drainageFlushing.b_id_drain, b_id_drain)),
  ])
  if (levels.length > 0 && !hasLevelControl(type)) {
    throw new DrainageRuleError(
      "The drainage has level settings, which only controlled drainage has; delete them first",
    )
  }
  if (flushings.length > 0 && type === "none") {
    throw new DrainageRuleError("The drainage has flushings; delete them first")
  }
  for (const level of levels) {
    if (!isWithinPeriod(level.b_drain_level_date, period)) {
      throw new DrainageRuleError("A level setting lies outside the period of the drainage")
    }
    if (depth !== null && level.b_drain_level > depth) {
      throw new DrainageRuleError("A level setting lies below the drain depth")
    }
  }
  for (const flushing of flushings) {
    if (!isWithinPeriod(flushing.b_drain_flushing_date, period)) {
      throw new DrainageRuleError("A flushing lies outside the period of the drainage")
    }
  }
}

function assertValidLevel(drainage: DrainageRow, date: Date, level: number): void {
  if (!hasLevelControl(drainage.b_drain_type)) {
    throw new DrainageRuleError("Only controlled drainage has level settings")
  }
  if (!isWithinPeriod(date, periodOf(drainage))) {
    throw new DrainageRuleError("The level setting lies outside the period of the drainage")
  }
  if (!(level >= 0)) {
    throw new DrainageRuleError("The level cannot lie above the surface")
  }
  if (drainage.b_drain_depth !== null && level > drainage.b_drain_depth) {
    throw new DrainageRuleError("The level cannot lie below the drain depth")
  }
}

function assertValidFlushing(drainage: DrainageRow, date: Date): void {
  if (drainage.b_drain_type === "none") {
    throw new DrainageRuleError("A field without drainage has no flushings")
  }
  if (!isWithinPeriod(date, periodOf(drainage))) {
    throw new DrainageRuleError("The flushing lies outside the period of the drainage")
  }
}

async function assertNoLevelOnSameDay(
  tx: FdmType,
  b_id_drain: string,
  date: Date,
  excludeId?: string,
): Promise<void> {
  const levels: DrainageLevel[] = await tx
    .select(levelColumns)
    .from(schema.drainageLevelSetting)
    .where(eq(schema.drainageLevelSetting.b_id_drain, b_id_drain))
  const day = toFdmDateString(date)
  if (
    levels.some(
      (level) =>
        level.b_id_drain_level !== excludeId && toFdmDateString(level.b_drain_level_date) === day,
    )
  ) {
    throw new DrainageRuleError("The drainage already has a level setting on this date")
  }
}

async function assertNoFlushingOnSameDay(
  tx: FdmType,
  b_id_drain: string,
  date: Date,
  excludeId?: string,
): Promise<void> {
  const flushings: DrainageFlushing[] = await tx
    .select(flushingColumns)
    .from(schema.drainageFlushing)
    .where(eq(schema.drainageFlushing.b_id_drain, b_id_drain))
  const day = toFdmDateString(date)
  if (
    flushings.some(
      (flushing) =>
        flushing.b_id_drain_flushing !== excludeId &&
        toFdmDateString(flushing.b_drain_flushing_date) === day,
    )
  ) {
    throw new DrainageRuleError("The drainage was already flushed on this date")
  }
}

async function assertNoSubpolderStatusOnSameDay(
  tx: FdmType,
  b_id: string,
  date: Date,
  excludeId?: string,
): Promise<void> {
  const statuses: SubpolderStatus[] = await tx
    .select(subpolderColumns)
    .from(schema.fieldSubpolderSetting)
    .where(eq(schema.fieldSubpolderSetting.b_id, b_id))
  const day = toFdmDateString(date)
  if (
    statuses.some(
      (status) =>
        status.b_id_subpolder !== excludeId && toFdmDateString(status.b_subpolder_date) === day,
    )
  ) {
    throw new DrainageRuleError("The field already has an onderbemaling status on this date")
  }
}
