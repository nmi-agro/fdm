import { and, asc, desc, eq, gte, isNotNull, isNull, lte, ne, or, type SQL } from "drizzle-orm"
import type { PrincipalId } from "./authorization.types"
import type { FdmType } from "./fdm.types"
import type { Measure, MeasureCatalogue, MeasureCatalogueDetails } from "./measure.types"
import type { Timeframe } from "./timeframe"
import { checkPermission } from "./authorization"
import { adjustEndDateAtYearStart, toFdmDateString } from "./date"
import * as schema from "./db/schema"
import { handleError } from "./error"
import { createId } from "./id"

/** Columns of `measures_catalogue` returned as a {@link MeasureCatalogue}. */
const measureCatalogueColumns = {
  m_id: schema.measuresCatalogue.m_id,
  m_source: schema.measuresCatalogue.m_source,
  m_name: schema.measuresCatalogue.m_name,
  m_description: schema.measuresCatalogue.m_description,
  m_summary: schema.measuresCatalogue.m_summary,
  m_source_url: schema.measuresCatalogue.m_source_url,
  m_conflicts: schema.measuresCatalogue.m_conflicts,
  m_stage_applicability: schema.measuresCatalogue.m_stage_applicability,
  m_effect_costs: schema.measuresCatalogue.m_effect_costs,
  m_effect_type: schema.measuresCatalogue.m_effect_type,
  m_impacts_score: schema.measuresCatalogue.m_impacts_score,
  m_applicability: schema.measuresCatalogue.m_applicability,
  m_effect_size: schema.measuresCatalogue.m_effect_size,
  m_external_ids: schema.measuresCatalogue.m_external_ids,
  m_available_start: schema.measuresCatalogue.m_available_start,
  m_available_end: schema.measuresCatalogue.m_available_end,
}

/** Columns of a recorded measure returned as a {@link Measure}. */
const measureColumns = {
  b_id_measure: schema.measures.b_id_measure,
  m_id: schema.measuresCatalogue.m_id,
  b_id: schema.measureAdopting.b_id,
  m_start: schema.measureAdopting.m_start,
  m_end: schema.measureAdopting.m_end,
  m_name: schema.measuresCatalogue.m_name,
  m_summary: schema.measuresCatalogue.m_summary,
  m_conflicts: schema.measuresCatalogue.m_conflicts,
  m_stage_applicability: schema.measuresCatalogue.m_stage_applicability,
  m_available_start: schema.measuresCatalogue.m_available_start,
  m_available_end: schema.measuresCatalogue.m_available_end,
}

/**
 * Thrown when a measure is recorded with a start date on which the measure is not available in
 * the catalogue. Its message is written for the user of the API: it names the measure, the date
 * and the availability period.
 */
export class MeasureNotAvailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "MeasureNotAvailableError"
  }
}

/** The availability period of a measure in the catalogue. */
type MeasureAvailability = Pick<MeasureCatalogue, "m_available_start" | "m_available_end">

/**
 * Checks whether a measure is available on a date.
 *
 * A measure is available from `m_available_start` up to and including `m_available_end`, both
 * calendar dates. A missing date means there is no limit on that side. The date is compared as
 * its calendar date in Europe/Amsterdam.
 *
 * @param measure The availability period of the measure, e.g. a {@link MeasureCatalogue}.
 * @param date The date to check.
 * @returns `true` when the measure is available on the date.
 *
 * @example
 * ```ts
 * isMeasureAvailableOn({ m_available_start: "1970-01-01", m_available_end: null }, new Date()) // true
 * ```
 */
export function isMeasureAvailableOn(measure: MeasureAvailability, date: Date): boolean {
  const day = toFdmDateString(date)
  return isInAvailability(measure, day, day)
}

/**
 * Checks whether a measure is available in a calendar year, that is on at least one day of it.
 *
 * A measure that was set to inactive has an end date in the past, so it is not available in any
 * later year.
 *
 * @param measure The availability period of the measure, e.g. a {@link MeasureCatalogue}.
 * @param year The calendar year, e.g. 2026.
 * @returns `true` when the availability period overlaps the year.
 *
 * @example
 * ```ts
 * isMeasureAvailableInYear({ m_available_start: "1970-01-01", m_available_end: "1970-01-02" }, 2026) // false
 * ```
 */
export function isMeasureAvailableInYear(measure: MeasureAvailability, year: number): boolean {
  const { first, last } = yearBounds(year)
  return isInAvailability(measure, first, last)
}

/**
 * Whether the availability period overlaps the days `first` to `last` (`YYYY-MM-DD`). A period
 * that ends before it starts is empty, so it overlaps nothing.
 */
function isInAvailability(measure: MeasureAvailability, first: string, last: string): boolean {
  const { m_available_start: start, m_available_end: end } = measure
  if (start && end && start > end) return false
  return (!start || start <= last) && (!end || end >= first)
}

/** The first and last day of a calendar year as `YYYY-MM-DD`. */
function yearBounds(year: number): { first: string; last: string } {
  const y = String(year).padStart(4, "0")
  return { first: `${y}-01-01`, last: `${y}-12-31` }
}

/**
 * Throws a {@link MeasureNotAvailableError} when the measure is not available on `m_start`.
 *
 * @param m_id The catalogue ID of the measure.
 * @param availability The availability period of the measure in the catalogue.
 * @param m_start The start date of the recorded measure.
 */
function assertMeasureAvailableOn(
  m_id: string,
  availability: MeasureAvailability,
  m_start: Date,
): void {
  if (isMeasureAvailableOn(availability, m_start)) return
  const from = availability.m_available_start ?? "the start"
  const until = availability.m_available_end ?? "no end date"
  throw new MeasureNotAvailableError(
    `Measure ${m_id} is not available on ${toFdmDateString(m_start)}: it is available from ${from} until ${until}.`,
  )
}

/**
 * Throws if adding/updating a measure for `(b_id, m_id)` would create an
 * overlapping time window with an existing instance of the same catalogue item
 * on the same field.
 *
 * Two windows [A_start, A_end] and [B_start, B_end] overlap when:
 *   A_start ≤ B_end  AND  A_end ≥ B_start
 * A NULL end date means the measure is ongoing (doorlopend / end = ∞).
 *
 * @param excludeId Optional `b_id_measure` to skip (used during updates so a
 *   measure is not compared against itself).
 */
async function assertNoMeasureOverlap(
  fdm: FdmType,
  b_id: schema.fieldsTypeSelect["b_id"],
  m_id: schema.measuresCatalogueTypeSelect["m_id"],
  m_start: Date,
  m_end: Date | null | undefined,
  excludeId?: schema.measuresTypeSelect["b_id_measure"],
): Promise<void> {
  const existing = await fdm
    .select({
      b_id_measure: schema.measures.b_id_measure,
      m_start: schema.measureAdopting.m_start,
      m_end: schema.measureAdopting.m_end,
    })
    .from(schema.measures)
    .innerJoin(
      schema.measureAdopting,
      eq(schema.measureAdopting.b_id_measure, schema.measures.b_id_measure),
    )
    .where(
      and(
        eq(schema.measureAdopting.b_id, b_id),
        eq(schema.measures.m_id, m_id),
        excludeId ? ne(schema.measures.b_id_measure, excludeId) : undefined,
      ),
    )

  // Compare with end dates on 1 January adjusted to 31 December of the previous year
  const newEnd = m_end ? adjustEndDateAtYearStart(m_end) : m_end
  for (const row of existing) {
    const existStart = row.m_start
    const existEnd = row.m_end ? adjustEndDateAtYearStart(row.m_end) : null // null = doorlopend (∞)

    if (!existStart) continue

    // A_start ≤ B_end  (null B_end = ∞, so condition is always true)
    const newStartBeforeExistEnd = existEnd === null || m_start.getTime() <= existEnd.getTime()
    // A_end ≥ B_start  (null A_end = ∞, so condition is always true)
    const newEndAfterExistStart = newEnd == null || newEnd.getTime() >= existStart.getTime()

    if (newStartBeforeExistEnd && newEndAfterExistStart) {
      throw new Error(
        `Measure "${m_id}" already exists for this field with an overlapping time window`,
      )
    }
  }
}

/**
 * Creates a measure instance and applies it to a field in a single transaction.
 *
 * `m_end` is the last day the measure is applied (inclusive), interpreted as a calendar date in
 * Europe/Amsterdam. It is stored as entered. When the measure is read, a date on 1 January is
 * returned as the end of 31 December of the previous year, so that a measure ended "on 1 January"
 * is not part of that new calendar year. See `adjustEndDateAtYearStart`.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The ID of the principal making the request.
 * @param b_id The ID of the field to apply the measure to.
 * @param m_id The catalogue ID of the measure (e.g. "bln_BM1").
 * @param m_start The start date of the measure.
 * @param m_end The optional last day the measure is applied (inclusive, Europe/Amsterdam). A date on 1 January is treated as 31 December of the previous year. Omit or pass undefined for doorlopend (ongoing).
 * @returns A Promise resolving to the new `b_id_measure`.
 * @throws A {@link MeasureNotAvailableError} as `cause` when the measure is not available on
 *   `m_start` in the catalogue.
 */
export async function addMeasure(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  m_id: schema.measuresCatalogueTypeSelect["m_id"],
  m_start: Date,
  m_end?: Date,
): Promise<string> {
  return insertMeasure(fdm, principal_id, b_id, m_id, m_start, m_end, "addMeasure", true)
}

/**
 * Creates a measure instance and applies it to a field, like {@link addMeasure}, but without
 * checking that the measure is available on `m_start` in the catalogue.
 *
 * Use it only to record a measure that was taken before, when it was still available: for
 * example a measure from an earlier system whose catalogue entry has since been set to inactive.
 * Everything else is checked as in {@link addMeasure}: the permission on the field, the measure
 * catalogue being enabled on the farm, the end date, and overlap with the same measure on the
 * field.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The ID of the principal making the request.
 * @param b_id The ID of the field to apply the measure to.
 * @param m_id The catalogue ID of the measure (e.g. "bln_BM1").
 * @param m_start The start date of the measure.
 * @param m_end The optional last day the measure is applied (inclusive, Europe/Amsterdam). A date on 1 January is treated as 31 December of the previous year. Omit or pass undefined for doorlopend (ongoing).
 * @returns A Promise resolving to the new `b_id_measure`.
 */
export async function addMeasureWithAvailabilityUnchecked(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  m_id: schema.measuresCatalogueTypeSelect["m_id"],
  m_start: Date,
  m_end?: Date,
): Promise<string> {
  return insertMeasure(
    fdm,
    principal_id,
    b_id,
    m_id,
    m_start,
    m_end,
    "addMeasureWithAvailabilityUnchecked",
    false,
  )
}

/**
 * Shared body of {@link addMeasure} and {@link addMeasureWithAvailabilityUnchecked}. Checks the
 * permission itself; `checkAvailability` only decides whether the availability is checked.
 */
async function insertMeasure(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  m_id: schema.measuresCatalogueTypeSelect["m_id"],
  m_start: Date,
  m_end: Date | undefined,
  caller: "addMeasure" | "addMeasureWithAvailabilityUnchecked",
  checkAvailability: boolean,
): Promise<string> {
  if (m_end !== undefined && adjustEndDateAtYearStart(m_end).getTime() < m_start.getTime()) {
    throw new Error("m_end cannot be earlier than m_start")
  }
  try {
    await checkPermission(fdm, "field", "write", b_id, principal_id, caller)

    // Verify the catalogue is enabled for the farm this field belongs to
    const fieldFarm = await fdm
      .select({ b_id_farm: schema.fieldAcquiring.b_id_farm })
      .from(schema.fieldAcquiring)
      .where(eq(schema.fieldAcquiring.b_id, b_id))
      .limit(1)
    const catalogueSource = await fdm
      .select({
        m_source: schema.measuresCatalogue.m_source,
        m_available_start: schema.measuresCatalogue.m_available_start,
        m_available_end: schema.measuresCatalogue.m_available_end,
      })
      .from(schema.measuresCatalogue)
      .where(eq(schema.measuresCatalogue.m_id, m_id))
      .limit(1)
    if (catalogueSource.length === 0) {
      throw new Error(`Measure catalogue item not found: ${m_id}`)
    }
    if (checkAvailability) assertMeasureAvailableOn(m_id, catalogueSource[0], m_start)
    if (fieldFarm.length > 0) {
      const enabled = await fdm
        .select()
        .from(schema.measureCatalogueEnabling)
        .where(
          and(
            eq(schema.measureCatalogueEnabling.b_id_farm, fieldFarm[0].b_id_farm),
            eq(schema.measureCatalogueEnabling.m_source, catalogueSource[0].m_source),
          ),
        )
        .limit(1)
      if (enabled.length === 0) {
        throw new Error(
          `Measure catalogue "${catalogueSource[0].m_source}" is not enabled for this farm`,
        )
      }
    }

    const b_id_measure = createId()
    await assertNoMeasureOverlap(fdm, b_id, m_id, m_start, m_end ?? null)
    await fdm.transaction(async (tx) => {
      await tx.insert(schema.measures).values({ b_id_measure, m_id })
      await tx.insert(schema.measureAdopting).values({
        b_id,
        b_id_measure,
        m_start,
        m_end: m_end ?? null,
      })
    })
    return b_id_measure
  } catch (err) {
    throw handleError(err, `Exception for ${caller}`, {
      b_id,
      m_id,
      m_start,
      m_end,
    })
  }
}

/**
 * Fetches a single measure (joined with catalogue data) by its instance ID.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The ID of the principal making the request.
 * @param b_id_measure The instance ID of the measure.
 * @returns A Promise resolving to the {@link Measure}.
 */
export async function getMeasure(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_measure: schema.measuresTypeSelect["b_id_measure"],
): Promise<Measure> {
  try {
    // Resolve b_id for permission check
    const applying = await fdm
      .select({ b_id: schema.measureAdopting.b_id })
      .from(schema.measureAdopting)
      .where(eq(schema.measureAdopting.b_id_measure, b_id_measure))
      .limit(1)

    if (applying.length === 0) {
      throw new Error("Measure does not exist")
    }

    await checkPermission(fdm, "field", "read", applying[0].b_id, principal_id, "getMeasure")

    const rows = await fdm
      .select(measureColumns)
      .from(schema.measures)
      .innerJoin(
        schema.measureAdopting,
        eq(schema.measureAdopting.b_id_measure, schema.measures.b_id_measure),
      )
      .innerJoin(schema.measuresCatalogue, eq(schema.measures.m_id, schema.measuresCatalogue.m_id))
      .where(eq(schema.measures.b_id_measure, b_id_measure))
      .limit(1)

    if (rows.length === 0) {
      throw new Error("Measure does not exist")
    }

    return adjustMeasureEnd(rows[0]) as Measure
  } catch (err) {
    throw handleError(err, "Exception for getMeasure", { b_id_measure })
  }
}

/**
 * Fetches all measures applied to a specific field, optionally filtered by timeframe.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The ID of the principal making the request.
 * @param b_id The field ID.
 * @param timeframe Optional timeframe to filter measures (overlap logic).
 * @returns A Promise resolving to an array of {@link Measure}.
 */
export async function getMeasures(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: schema.fieldsTypeSelect["b_id"],
  timeframe?: Timeframe,
): Promise<Measure[]> {
  try {
    await checkPermission(fdm, "field", "read", b_id, principal_id, "getMeasures")

    const timeframeCondition = buildMeasureTimeframeCondition(timeframe)

    const rows = await fdm
      .select(measureColumns)
      .from(schema.measures)
      .innerJoin(
        schema.measureAdopting,
        eq(schema.measureAdopting.b_id_measure, schema.measures.b_id_measure),
      )
      .innerJoin(schema.measuresCatalogue, eq(schema.measures.m_id, schema.measuresCatalogue.m_id))
      .where(
        timeframeCondition
          ? and(eq(schema.measureAdopting.b_id, b_id), timeframeCondition)
          : eq(schema.measureAdopting.b_id, b_id),
      )
      .orderBy(desc(schema.measureAdopting.m_start), asc(schema.measuresCatalogue.m_name))

    return filterMeasuresEndedBefore(rows.map(adjustMeasureEnd), timeframe) as Measure[]
  } catch (err) {
    throw handleError(err, "Exception for getMeasures", { b_id })
  }
}

/**
 * Fetches measures for all fields in a farm. Returns a Map keyed by `b_id`.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The ID of the principal making the request.
 * @param b_id_farm The farm ID.
 * @param timeframe Optional timeframe to filter measures.
 * @returns A Promise resolving to a `Map<b_id, Measure[]>`.
 */
export async function getMeasuresForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  timeframe?: Timeframe,
): Promise<Map<string, Measure[]>> {
  try {
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "getMeasuresForFarm")

    const timeframeCondition = buildMeasureTimeframeCondition(timeframe)

    const rows = await fdm
      .select(measureColumns)
      .from(schema.measures)
      .innerJoin(
        schema.measureAdopting,
        eq(schema.measureAdopting.b_id_measure, schema.measures.b_id_measure),
      )
      .innerJoin(schema.measuresCatalogue, eq(schema.measures.m_id, schema.measuresCatalogue.m_id))
      .innerJoin(schema.fieldAcquiring, eq(schema.fieldAcquiring.b_id, schema.measureAdopting.b_id))
      .where(
        timeframeCondition
          ? and(eq(schema.fieldAcquiring.b_id_farm, b_id_farm), timeframeCondition)
          : eq(schema.fieldAcquiring.b_id_farm, b_id_farm),
      )
      .orderBy(desc(schema.measureAdopting.m_start), asc(schema.measuresCatalogue.m_name))

    const result = new Map<string, Measure[]>()
    for (const row of filterMeasuresEndedBefore(rows.map(adjustMeasureEnd), timeframe)) {
      if (!row.b_id) continue
      const existing = result.get(row.b_id)
      if (existing) {
        existing.push(row as Measure)
      } else {
        result.set(row.b_id, [row as Measure])
      }
    }
    return result
  } catch (err) {
    throw handleError(err, "Exception for getMeasuresForFarm", {
      b_id_farm,
    })
  }
}

/**
 * Returns the entries from the `measures_catalogue` table, optionally only those available in a
 * calendar year.
 *
 * No permission check is performed — the catalogue is not per-user data.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param year Optional calendar year. When given, only the measures available on at least one day
 *   of that year are returned (see `isMeasureAvailableInYear`); measures that were set to
 *   inactive are left out. Omit it to get the whole catalogue.
 * @returns A Promise resolving to an array of {@link MeasureCatalogue}.
 */
export async function getMeasuresFromCatalogue(
  fdm: FdmType,
  year?: number,
): Promise<MeasureCatalogue[]> {
  try {
    let where: SQL | undefined
    if (typeof year === "number") {
      const { first, last } = yearBounds(year)
      where = and(
        or(
          isNull(schema.measuresCatalogue.m_available_start),
          lte(schema.measuresCatalogue.m_available_start, last),
        ),
        or(
          isNull(schema.measuresCatalogue.m_available_end),
          gte(schema.measuresCatalogue.m_available_end, first),
        ),
        // A period that ends before it starts is empty, as in `isMeasureAvailableInYear`
        or(
          isNull(schema.measuresCatalogue.m_available_start),
          isNull(schema.measuresCatalogue.m_available_end),
          lte(schema.measuresCatalogue.m_available_start, schema.measuresCatalogue.m_available_end),
        ),
      )
    }
    const rows = await fdm
      .select(measureCatalogueColumns)
      .from(schema.measuresCatalogue)
      .where(where)
      .orderBy(asc(schema.measuresCatalogue.m_source), asc(schema.measuresCatalogue.m_name))

    return rows as MeasureCatalogue[]
  } catch (err) {
    throw handleError(err, "Exception for getMeasuresFromCatalogue", { year })
  }
}

/**
 * Returns a single entry from the `measures_catalogue` table, including when it was
 * created and last changed by a catalogue sync.
 *
 * No permission check is performed — the catalogue is not per-user data.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param m_id The catalogue ID of the measure (e.g. "bln_BM1").
 * @returns A Promise resolving to the {@link MeasureCatalogueDetails}, or `undefined` when no
 *   catalogue entry exists for `m_id`.
 */
export async function getMeasureFromCatalogue(
  fdm: FdmType,
  m_id: schema.measuresCatalogueTypeSelect["m_id"],
): Promise<MeasureCatalogueDetails | undefined> {
  try {
    const rows = await fdm
      .select({
        ...measureCatalogueColumns,
        created: schema.measuresCatalogue.created,
        updated: schema.measuresCatalogue.updated,
      })
      .from(schema.measuresCatalogue)
      .where(eq(schema.measuresCatalogue.m_id, m_id))
      .limit(1)

    return rows[0] as MeasureCatalogueDetails | undefined
  } catch (err) {
    throw handleError(err, "Exception for getMeasureFromCatalogue", { m_id })
  }
}

/**
 * Updates the start and/or end date of an existing measure.
 * Pass `m_end = null` to clear the end date (doorlopend).
 *
 * `m_end` is stored as entered. When the measure is read, a date on 1 January is returned as the
 * end of 31 December of the previous year. See `adjustEndDateAtYearStart`.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The ID of the principal making the request.
 * @param b_id_measure The instance ID of the measure.
 * @param m_start Optional new start date.
 * @param m_end Optional new last day the measure is applied (inclusive, Europe/Amsterdam). Pass `null` to clear it (doorlopend).
 */
export async function updateMeasure(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_measure: schema.measuresTypeSelect["b_id_measure"],
  m_start?: Date,
  m_end?: Date | null,
): Promise<void> {
  try {
    const applying = await fdm
      .select({
        b_id: schema.measureAdopting.b_id,
        m_start: schema.measureAdopting.m_start,
        m_end: schema.measureAdopting.m_end,
      })
      .from(schema.measureAdopting)
      .where(eq(schema.measureAdopting.b_id_measure, b_id_measure))
      .limit(1)

    if (applying.length === 0) {
      throw new Error("Measure does not exist")
    }

    await checkPermission(fdm, "field", "write", applying[0].b_id, principal_id, "updateMeasure")

    const effectiveStart = m_start ?? applying[0].m_start ?? undefined
    const effectiveEnd = m_end !== undefined ? m_end : applying[0].m_end
    if (
      effectiveStart &&
      effectiveEnd instanceof Date &&
      adjustEndDateAtYearStart(effectiveEnd).getTime() < effectiveStart.getTime()
    ) {
      throw new Error("m_end cannot be earlier than m_start")
    }

    // Fetch m_id and its availability for the checks
    const measureRow = await fdm
      .select({
        m_id: schema.measures.m_id,
        m_available_start: schema.measuresCatalogue.m_available_start,
        m_available_end: schema.measuresCatalogue.m_available_end,
      })
      .from(schema.measures)
      .innerJoin(schema.measuresCatalogue, eq(schema.measures.m_id, schema.measuresCatalogue.m_id))
      .where(eq(schema.measures.b_id_measure, b_id_measure))
      .limit(1)
    if (measureRow.length > 0) {
      // Only a new start date is checked, so a measure that is no longer available can still be ended
      const storedStart = applying[0].m_start ? toFdmDateString(applying[0].m_start) : null
      if (m_start !== undefined && toFdmDateString(m_start) !== storedStart) {
        assertMeasureAvailableOn(measureRow[0].m_id, measureRow[0], m_start)
      }
      await assertNoMeasureOverlap(
        fdm,
        applying[0].b_id,
        measureRow[0].m_id,
        effectiveStart ?? new Date(0),
        effectiveEnd instanceof Date ? effectiveEnd : null,
        b_id_measure,
      )
    }

    const updates: Partial<schema.measureAdoptingTypeInsert> = {
      updated: new Date(),
    }
    if (m_start !== undefined) updates.m_start = m_start
    if (m_end !== undefined) updates.m_end = m_end

    await fdm
      .update(schema.measureAdopting)
      .set(updates)
      .where(eq(schema.measureAdopting.b_id_measure, b_id_measure))
  } catch (err) {
    throw handleError(err, "Exception for updateMeasure", {
      b_id_measure,
      m_start,
      m_end,
    })
  }
}

/**
 * Deletes a measure instance and its `measure_adopting` row.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The ID of the principal making the request.
 * @param b_id_measure The instance ID of the measure to remove.
 */
export async function removeMeasure(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_measure: schema.measuresTypeSelect["b_id_measure"],
): Promise<void> {
  try {
    const applying = await fdm
      .select({ b_id: schema.measureAdopting.b_id })
      .from(schema.measureAdopting)
      .where(eq(schema.measureAdopting.b_id_measure, b_id_measure))
      .limit(1)

    if (applying.length === 0) {
      throw new Error("Measure does not exist")
    }

    await checkPermission(fdm, "field", "write", applying[0].b_id, principal_id, "removeMeasure")

    await fdm.transaction(async (tx) => {
      await tx
        .delete(schema.measureAdopting)
        .where(eq(schema.measureAdopting.b_id_measure, b_id_measure))
      await tx.delete(schema.measures).where(eq(schema.measures.b_id_measure, b_id_measure))
    })
  } catch (err) {
    throw handleError(err, "Exception for removeMeasure", { b_id_measure })
  }
}

/**
 * Builds a SQL condition for filtering measures based on a timeframe overlap.
 *
 * A measure ended on 1 January may still match the next calendar year here. Such measures are
 * removed after their end date is adjusted, see {@link filterMeasuresEndedBefore}.
 *
 * A measure overlaps a timeframe if:
 * 1. It has an end date AND (starts within, ends within, or spans the timeframe)
 * 2. It has no end date (doorlopend) AND its start is on or before the timeframe's end
 *
 * @param timeframe An object with optional `start` and `end` Date properties.
 * @returns A Drizzle-ORM SQL condition, or `undefined` if the timeframe is not provided.
 */
export const buildMeasureTimeframeCondition = (
  timeframe: Timeframe | undefined,
): SQL | undefined => {
  if (!timeframe?.start || !timeframe?.end) {
    return undefined
  }

  return or(
    // Case 1: Measure has an end date and overlaps with the timeframe
    and(
      isNotNull(schema.measureAdopting.m_end),
      or(
        // Measure starts within the timeframe
        and(
          gte(schema.measureAdopting.m_start, timeframe.start),
          lte(schema.measureAdopting.m_start, timeframe.end),
        ),
        // Measure ends within the timeframe
        and(
          gte(schema.measureAdopting.m_end, timeframe.start),
          lte(schema.measureAdopting.m_end, timeframe.end),
        ),
        // Measure spans the entire timeframe
        and(
          lte(schema.measureAdopting.m_start, timeframe.start),
          gte(schema.measureAdopting.m_end, timeframe.end),
        ),
      ),
    ),
    // Case 2: Measure has no end date and its start is on or before the timeframe's end
    and(isNull(schema.measureAdopting.m_end), lte(schema.measureAdopting.m_start, timeframe.end)),
  )
}

/**
 * Returns a copy of a measure row with an end date on 1 January adjusted to the end of 31 December
 * of the previous year. See `adjustEndDateAtYearStart`.
 *
 * @param row A measure row with an `m_end`.
 * @returns The measure row with the adjusted `m_end`.
 */
function adjustMeasureEnd<T extends { m_end: Date | null }>(row: T): T {
  return { ...row, m_end: row.m_end ? adjustEndDateAtYearStart(row.m_end) : row.m_end }
}

/**
 * Removes measures that, after adjusting their end date, ended before the start of the timeframe.
 *
 * @param rows Measure rows with an adjusted `m_end`.
 * @param timeframe The timeframe used to select the measures.
 * @returns The measures that overlap the timeframe.
 */
function filterMeasuresEndedBefore<T extends { m_end: Date | null }>(
  rows: T[],
  timeframe: Timeframe | undefined,
): T[] {
  if (!timeframe?.start || !timeframe?.end) {
    return rows
  }
  const start = timeframe.start
  return rows.filter((row) => !(row.m_end && row.m_end < start))
}
