import type { CatalogueMeasureItem } from "@nmi-agro/fdm-data"
import { eq, inArray } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, inject, it } from "vitest"
import type { FdmServerType } from "./fdm-server.types"
import type { FdmType } from "./fdm.types"
import { enableMeasureCatalogue, syncMeasuresCatalogueArray } from "./catalogues"
import { adjustEndDateAtYearStart } from "./date"
import * as schema from "./db/schema"
import { addFarm, removeFarm } from "./farm"
import { createFdmServer } from "./fdm-server"
import { addField, removeField } from "./field"
import { createId } from "./id"
import {
  addMeasure,
  addMeasureWithAvailabilityUnchecked,
  getMeasure,
  getMeasureFromCatalogue,
  getMeasures,
  getMeasuresForFarm,
  getMeasuresFromCatalogue,
  isMeasureAvailableInYear,
  isMeasureAvailableOn,
  removeMeasure,
  updateMeasure,
} from "./measure"

const TEST_CATALOGUE_ITEM = {
  m_id: "bln_BM1",
  m_source: "bln",
  m_name: "Toedienen compost",
  m_description: "Toevoeging van compost verbetert de bodemstructuur.",
  m_summary: "Compost toedienen",
  m_source_url: "https://example.com/BM1",
  m_conflicts: ["bln_BM2"],
}

const TEST_CATALOGUE_ITEM_2 = {
  m_id: "bln_BM2",
  m_source: "bln",
  m_name: "Aanleg groenbemester",
  m_description: null,
  m_summary: "Groenbemester inzaaien",
  m_source_url: null,
  m_conflicts: ["bln_BM1"],
}

describe("Measure Data Model", () => {
  let fdm: FdmServerType
  let b_id_farm: string
  let b_id: string
  let principal_id: string

  beforeEach(async () => {
    const host = inject("host")
    const port = inject("port")
    const user = inject("user")
    const password = inject("password")
    const database = inject("database")
    fdm = createFdmServer(host, port, user, password, database)
    principal_id = createId()

    b_id_farm = await addFarm(fdm, principal_id, "Test Farm", "123456", "123 Farm Lane", "12345")

    b_id = await addField(
      fdm,
      principal_id,
      b_id_farm,
      "test field",
      "test source",
      {
        type: "Polygon",
        coordinates: [
          [
            [30, 10],
            [40, 40],
            [20, 40],
            [10, 20],
            [30, 10],
          ],
        ],
      },
      new Date("2023-01-01"),
      "nl_01",
      new Date("2023-12-31"),
    )

    // Seed catalogue entries required by most tests
    await syncMeasuresCatalogueArray(fdm, [TEST_CATALOGUE_ITEM, TEST_CATALOGUE_ITEM_2])
    // Enable the 'bln' catalogue for the test farm
    await enableMeasureCatalogue(fdm, principal_id, b_id_farm, "bln")
  })

  afterAll(async () => {
    // No cleanup needed — each test runs against a fresh isolated database
  })

  describe("getMeasuresFromCatalogue", () => {
    it("should return seeded catalogue entries", async () => {
      const catalogue = await getMeasuresFromCatalogue(fdm)
      expect(catalogue.length).toBeGreaterThanOrEqual(2)
      const ids = catalogue.map((c) => c.m_id)
      expect(ids).toContain("bln_BM1")
      expect(ids).toContain("bln_BM2")
    })

    it("should return entries ordered by source then name", async () => {
      const catalogue = await getMeasuresFromCatalogue(fdm)
      // Aanleg groenbemester < Toedienen compost alphabetically
      const idx1 = catalogue.findIndex((c) => c.m_id === "bln_BM2")
      const idx2 = catalogue.findIndex((c) => c.m_id === "bln_BM1")
      expect(idx1).toBeLessThan(idx2)
    })
  })

  describe("getMeasureFromCatalogue", () => {
    it("should return a single catalogue entry with timestamps", async () => {
      const entry = await getMeasureFromCatalogue(fdm, "bln_BM1")
      expect(entry).toBeDefined()
      expect(entry?.m_id).toBe("bln_BM1")
      expect(entry?.m_name).toBe(TEST_CATALOGUE_ITEM.m_name)
      expect(entry?.m_description).toBe(TEST_CATALOGUE_ITEM.m_description)
      expect(entry?.m_summary).toBe(TEST_CATALOGUE_ITEM.m_summary)
      expect(entry?.m_source_url).toBe(TEST_CATALOGUE_ITEM.m_source_url)
      expect(entry?.m_conflicts).toEqual(["bln_BM2"])
      expect(entry?.created).toBeInstanceOf(Date)
    })

    it("should return undefined for an unknown m_id", async () => {
      const entry = await getMeasureFromCatalogue(fdm, `bln_unknown_${createId()}`)
      expect(entry).toBeUndefined()
    })
  })

  describe("addMeasure", () => {
    it("should create a measure and return b_id_measure", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-03-01"),
      )
      expect(typeof b_id_measure).toBe("string")
      expect(b_id_measure.length).toBeGreaterThan(0)
    })

    it("should insert rows into measures and measure_adopting", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-03-01"),
        new Date("2023-12-31"),
      )

      const measureRow = await fdm
        .select()
        .from(schema.measures)
        .where(eq(schema.measures.b_id_measure, b_id_measure))
        .limit(1)
      expect(measureRow.length).toBe(1)
      expect(measureRow[0].m_id).toBe("bln_BM1")

      const applyingRow = await fdm
        .select()
        .from(schema.measureAdopting)
        .where(eq(schema.measureAdopting.b_id_measure, b_id_measure))
        .limit(1)
      expect(applyingRow.length).toBe(1)
      expect(applyingRow[0].b_id).toBe(b_id)
      expect(applyingRow[0].m_start).toEqual(new Date("2023-03-01"))
      expect(applyingRow[0].m_end).toEqual(new Date("2023-12-31"))
    })

    it("should set m_end to null when not provided (doorlopend)", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-03-01"),
      )
      const rows = await fdm
        .select({ m_end: schema.measureAdopting.m_end })
        .from(schema.measureAdopting)
        .where(eq(schema.measureAdopting.b_id_measure, b_id_measure))
        .limit(1)
      expect(rows[0].m_end).toBeNull()
    })

    it("should throw for unknown m_id (FK violation)", async () => {
      await expect(
        addMeasure(fdm, principal_id, b_id, "bln_UNKNOWN", new Date("2023-03-01")),
      ).rejects.toThrow()
    })

    it("should throw when m_end is earlier than m_start", async () => {
      await expect(
        addMeasure(
          fdm,
          principal_id,
          b_id,
          "bln_BM1",
          new Date("2023-12-31"),
          new Date("2023-01-01"),
        ),
      ).rejects.toThrow("m_end cannot be earlier than m_start")
    })

    it("should allow the same m_id twice on the same field when windows do NOT overlap", async () => {
      // First half of the year
      await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-01-01"),
        new Date("2023-06-30"),
      )
      // Second half — adjacent but not overlapping
      await expect(
        addMeasure(
          fdm,
          principal_id,
          b_id,
          "bln_BM1",
          new Date("2023-07-01"),
          new Date("2023-12-31"),
        ),
      ).resolves.toBeTruthy()
    })

    it("should throw when the same m_id is added with an overlapping window", async () => {
      await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-01-01"),
        new Date("2023-09-30"),
      )
      await expect(
        addMeasure(
          fdm,
          principal_id,
          b_id,
          "bln_BM1",
          new Date("2023-06-01"),
          new Date("2023-12-31"),
        ),
      ).rejects.toMatchObject({
        cause: {
          message: expect.stringContaining("overlapping time window"),
        },
      })
    })

    it("should throw when an existing doorlopend measure of the same m_id is present", async () => {
      // doorlopend (no end date) — overlaps everything after its start
      await addMeasure(fdm, principal_id, b_id, "bln_BM1", new Date("2023-01-01"))
      await expect(
        addMeasure(
          fdm,
          principal_id,
          b_id,
          "bln_BM1",
          new Date("2023-06-01"),
          new Date("2023-12-31"),
        ),
      ).rejects.toMatchObject({
        cause: {
          message: expect.stringContaining("overlapping time window"),
        },
      })
    })

    it("should throw when the catalogue is not enabled for the farm", async () => {
      const other_farm = await addFarm(
        fdm,
        principal_id,
        "Other Farm",
        "999999",
        "999 Other Lane",
        "99999",
      )
      const other_field = await addField(
        fdm,
        principal_id,
        other_farm,
        "other field",
        "test source",
        {
          type: "Polygon",
          coordinates: [
            [
              [30, 10],
              [40, 40],
              [20, 40],
              [10, 20],
              [30, 10],
            ],
          ],
        },
        new Date("2023-01-01"),
        "nl_01",
        new Date("2023-12-31"),
      )
      await expect(
        addMeasure(fdm, principal_id, other_field, "bln_BM1", new Date("2023-03-01")),
      ).rejects.toMatchObject({
        cause: { message: expect.stringContaining("not enabled") },
      })
    })
  })

  describe("getMeasure", () => {
    it("should return joined measure data", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-03-01"),
        new Date("2023-12-31"),
      )

      const measure = await getMeasure(fdm, principal_id, b_id_measure)

      expect(measure.b_id_measure).toBe(b_id_measure)
      expect(measure.m_id).toBe("bln_BM1")
      expect(measure.b_id).toBe(b_id)
      expect(measure.m_name).toBe("Toedienen compost")
      expect(measure.m_summary).toBe("Compost toedienen")
      expect(measure.m_conflicts).toEqual(["bln_BM2"])
      expect(measure.m_start).toEqual(new Date("2023-03-01"))
      expect(measure.m_end).toEqual(new Date("2023-12-31"))
    })

    it("should throw when b_id_measure does not exist", async () => {
      await expect(getMeasure(fdm, principal_id, "nonexistent")).rejects.toThrow()
    })
  })

  describe("getMeasures", () => {
    it("should return all measures for a field", async () => {
      await addMeasure(fdm, principal_id, b_id, "bln_BM1", new Date("2023-03-01"))
      await addMeasure(fdm, principal_id, b_id, "bln_BM2", new Date("2023-05-01"))

      const measures = await getMeasures(fdm, principal_id, b_id)
      expect(measures.length).toBe(2)
    })

    it("should filter by timeframe — exclude measures outside range", async () => {
      // Measure with end date within timeframe
      await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-03-01"),
        new Date("2023-06-30"),
      )
      // Doorlopend measure that starts before timeframe end
      await addMeasure(fdm, principal_id, b_id, "bln_BM2", new Date("2022-01-01"))

      const measures = await getMeasures(fdm, principal_id, b_id, {
        start: new Date("2023-01-01"),
        end: new Date("2023-12-31"),
      })
      expect(measures.length).toBe(2)
    })

    it("should return empty array when no measures match timeframe", async () => {
      await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2020-01-01"),
        new Date("2020-12-31"),
      )

      const measures = await getMeasures(fdm, principal_id, b_id, {
        start: new Date("2023-01-01"),
        end: new Date("2023-12-31"),
      })
      expect(measures.length).toBe(0)
    })

    it.each([
      ["31 December, UTC midnight", "2025-12-31T00:00:00.000Z"],
      ["31 December, Amsterdam midnight", "2025-12-30T23:00:00.000Z"],
      ["1 January, UTC midnight", "2026-01-01T00:00:00.000Z"],
      ["1 January, Amsterdam midnight", "2025-12-31T23:00:00.000Z"],
    ])("should include a measure ending on %s in 2025 but not in 2026", async (_label, m_end) => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2025-03-01T00:00:00.000Z"),
        new Date(m_end),
      )

      const measure = await getMeasure(fdm, principal_id, b_id_measure)
      expect(measure.m_end).toEqual(adjustEndDateAtYearStart(new Date(m_end)))

      const timeframes = {
        "2025 (UTC)": [new Date("2025-01-01T00:00:00.000Z"), new Date("2025-12-31T23:59:59.999Z")],
        "2025 (Europe/Amsterdam)": [
          new Date("2024-12-31T23:00:00.000Z"),
          new Date("2025-12-31T22:59:59.999Z"),
        ],
        "2026 (UTC)": [new Date("2026-01-01T00:00:00.000Z"), new Date("2026-12-31T23:59:59.999Z")],
        "2026 (Europe/Amsterdam)": [
          new Date("2025-12-31T23:00:00.000Z"),
          new Date("2026-12-31T22:59:59.999Z"),
        ],
      }
      for (const [name, [start, end]] of Object.entries(timeframes)) {
        const measures = await getMeasures(fdm, principal_id, b_id, { start, end })
        const ids = measures.map((m) => m.b_id_measure)
        if (name.startsWith("2025")) {
          expect(ids, name).toContain(b_id_measure)
        } else {
          expect(ids, name).not.toContain(b_id_measure)
        }
      }
    })

    it("should allow a measure to start on 1 January when the previous one ends on 1 January", async () => {
      await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2025-01-01T00:00:00.000Z"),
        new Date("2026-01-01T00:00:00.000Z"),
      )
      await expect(
        addMeasure(fdm, principal_id, b_id, "bln_BM1", new Date("2026-01-01T00:00:00.000Z")),
      ).resolves.toBeTypeOf("string")
    })
  })

  describe("getMeasuresForFarm", () => {
    it("should return a Map keyed by b_id", async () => {
      await addMeasure(fdm, principal_id, b_id, "bln_BM1", new Date("2023-03-01"))

      const map = await getMeasuresForFarm(fdm, principal_id, b_id_farm)
      expect(map).toBeInstanceOf(Map)
      expect(map.has(b_id)).toBe(true)
      expect(map.get(b_id)?.length).toBe(1)
    })

    it("should accumulate multiple measures per field in the Map", async () => {
      await addMeasure(fdm, principal_id, b_id, "bln_BM1", new Date("2023-03-01"))
      await addMeasure(fdm, principal_id, b_id, "bln_BM2", new Date("2023-05-01"))

      const map = await getMeasuresForFarm(fdm, principal_id, b_id_farm)
      expect(map.get(b_id)?.length).toBe(2)
    })

    it("should return empty Map when farm has no measures", async () => {
      const map = await getMeasuresForFarm(fdm, principal_id, b_id_farm)
      expect(map).toBeInstanceOf(Map)
      expect(map.size).toBe(0)
    })

    it("should filter by timeframe", async () => {
      // Measure within timeframe
      await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-03-01"),
        new Date("2023-06-30"),
      )
      // Measure outside timeframe
      await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM2",
        new Date("2020-01-01"),
        new Date("2020-12-31"),
      )

      const map = await getMeasuresForFarm(fdm, principal_id, b_id_farm, {
        start: new Date("2023-01-01"),
        end: new Date("2023-12-31"),
      })
      expect(map.get(b_id)?.length).toBe(1)
      expect(map.get(b_id)?.[0].m_id).toBe("bln_BM1")
    })
  })

  describe("updateMeasure", () => {
    it("should store m_end as entered and adjust it when read", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2025-03-01T00:00:00.000Z"),
      )

      await updateMeasure(
        fdm,
        principal_id,
        b_id_measure,
        undefined,
        new Date("2026-01-01T00:00:00.000Z"),
      )

      const measure = await getMeasure(fdm, principal_id, b_id_measure)
      expect(measure.m_end?.toISOString()).toBe("2025-12-31T22:59:59.999Z")

      const stored = await fdm
        .select({ m_end: schema.measureAdopting.m_end })
        .from(schema.measureAdopting)
        .where(eq(schema.measureAdopting.b_id_measure, b_id_measure))
      expect(stored[0].m_end?.toISOString()).toBe("2026-01-01T00:00:00.000Z")
    })

    it("should update start date", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-03-01"),
      )

      await updateMeasure(fdm, principal_id, b_id_measure, new Date("2023-04-01"))

      const measure = await getMeasure(fdm, principal_id, b_id_measure)
      expect(measure.m_start).toEqual(new Date("2023-04-01"))
    })

    it("should clear m_end when passed null (doorlopend)", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-03-01"),
        new Date("2023-12-31"),
      )

      await updateMeasure(fdm, principal_id, b_id_measure, undefined, null)

      const measure = await getMeasure(fdm, principal_id, b_id_measure)
      expect(measure.m_end).toBeNull()
    })

    it("should throw for unknown b_id_measure", async () => {
      await expect(updateMeasure(fdm, principal_id, "nonexistent")).rejects.toThrow()
    })

    it("should throw when m_end is earlier than m_start", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-03-01"),
      )
      await expect(
        updateMeasure(fdm, principal_id, b_id_measure, undefined, new Date("2023-01-01")),
      ).rejects.toMatchObject({
        cause: { message: "m_end cannot be earlier than m_start" },
      })
    })

    it("should throw when update would create an overlap with a sibling measure", async () => {
      // Add first instance: Jan–Jun
      await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-01-01"),
        new Date("2023-06-30"),
      )
      // Add second instance: Aug–Dec (non-overlapping so far)
      const b_id_measure2 = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-08-01"),
        new Date("2023-12-31"),
      )
      // Now try to extend the second instance back into the first window
      await expect(
        updateMeasure(fdm, principal_id, b_id_measure2, new Date("2023-04-01")),
      ).rejects.toMatchObject({
        cause: {
          message: expect.stringContaining("overlapping time window"),
        },
      })
    })

    it("should allow updating own window without a sibling", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-01-01"),
        new Date("2023-06-30"),
      )
      // Shift the window — no sibling, must succeed
      await expect(
        updateMeasure(
          fdm,
          principal_id,
          b_id_measure,
          new Date("2023-02-01"),
          new Date("2023-09-30"),
        ),
      ).resolves.toBeUndefined()
    })
  })

  describe("removeMeasure", () => {
    it("should delete both measures and measure_adopting rows", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        "bln_BM1",
        new Date("2023-03-01"),
      )

      await removeMeasure(fdm, principal_id, b_id_measure)

      const measureRows = await fdm
        .select()
        .from(schema.measures)
        .where(eq(schema.measures.b_id_measure, b_id_measure))
      expect(measureRows.length).toBe(0)

      const applyingRows = await fdm
        .select()
        .from(schema.measureAdopting)
        .where(eq(schema.measureAdopting.b_id_measure, b_id_measure))
      expect(applyingRows.length).toBe(0)
    })

    it("should throw for unknown b_id_measure", async () => {
      await expect(removeMeasure(fdm, principal_id, "nonexistent")).rejects.toThrow()
    })
  })

  describe("availability", () => {
    // Unique IDs, because the catalogue is shared between the test files
    let inactive: CatalogueMeasureItem
    let ending: CatalogueMeasureItem
    let starting: CatalogueMeasureItem

    beforeEach(async () => {
      const suffix = createId()
      const base = { m_source: "bln", m_description: null, m_summary: null, m_source_url: null }
      inactive = {
        ...base,
        m_id: `bln_inactive_${suffix}`,
        m_name: "Inactief",
        m_conflicts: null,
        m_available_start: "1970-01-01",
        m_available_end: "1970-01-02",
      }
      ending = {
        ...base,
        m_id: `bln_ending_${suffix}`,
        m_name: "Eindigt halverwege 2023",
        m_conflicts: null,
        m_available_start: "1970-01-01",
        m_available_end: "2023-06-30",
      }
      starting = {
        ...base,
        m_id: `bln_starting_${suffix}`,
        m_name: "Begint halverwege 2023",
        m_conflicts: null,
        m_available_start: "2023-07-01",
        m_available_end: null,
      }
      await syncMeasuresCatalogueArray(fdm, [inactive, ending, starting])
    })

    it("should return the availability period of a catalogue entry", async () => {
      const entry = await getMeasureFromCatalogue(fdm, ending.m_id)
      expect(entry?.m_available_start).toBe("1970-01-01")
      expect(entry?.m_available_end).toBe("2023-06-30")
    })

    it("should return only the measures available in a year", async () => {
      const ids2023 = (await getMeasuresFromCatalogue(fdm, 2023)).map((c) => c.m_id)
      expect(ids2023).toContain(ending.m_id)
      expect(ids2023).toContain(starting.m_id)
      expect(ids2023).toContain("bln_BM1") // no availability period
      expect(ids2023).not.toContain(inactive.m_id)

      const ids2024 = (await getMeasuresFromCatalogue(fdm, 2024)).map((c) => c.m_id)
      expect(ids2024).toContain(starting.m_id)
      expect(ids2024).not.toContain(ending.m_id)

      const ids2022 = (await getMeasuresFromCatalogue(fdm, 2022)).map((c) => c.m_id)
      expect(ids2022).toContain(ending.m_id)
      expect(ids2022).not.toContain(starting.m_id)

      const all = (await getMeasuresFromCatalogue(fdm)).map((c) => c.m_id)
      expect(all).toEqual(expect.arrayContaining([inactive.m_id, ending.m_id, starting.m_id]))
    })

    it("should leave out a measure whose period ends before it starts", async () => {
      const reversed: CatalogueMeasureItem = {
        ...starting,
        m_id: `bln_reversed_${createId()}`,
        m_name: "Omgekeerde periode",
        m_available_start: "2023-12-01",
        m_available_end: "2023-01-01",
      }
      await syncMeasuresCatalogueArray(fdm, [reversed])
      const ids2023 = (await getMeasuresFromCatalogue(fdm, 2023)).map((c) => c.m_id)
      expect(ids2023).not.toContain(reversed.m_id)
    })

    it("should reject a measure that is not available on its start date", async () => {
      await expect(
        addMeasure(fdm, principal_id, b_id, inactive.m_id, new Date("2023-03-01")),
      ).rejects.toMatchObject({ cause: { name: "MeasureNotAvailableError" } })
      await expect(
        addMeasure(fdm, principal_id, b_id, ending.m_id, new Date("2023-07-01")),
      ).rejects.toMatchObject({
        cause: {
          message: `Measure ${ending.m_id} is not available on 2023-07-01: it is available from 1970-01-01 until 2023-06-30.`,
        },
      })
      await expect(
        addMeasure(fdm, principal_id, b_id, starting.m_id, new Date("2023-06-30")),
      ).rejects.toMatchObject({ cause: { name: "MeasureNotAvailableError" } })
    })

    it("should record a measure that is not available when its availability is unchecked", async () => {
      const b_id_measure = await addMeasureWithAvailabilityUnchecked(
        fdm,
        principal_id,
        b_id,
        inactive.m_id,
        new Date("2023-03-01"),
        new Date("2023-10-31"),
      )

      const measure = await getMeasure(fdm, principal_id, b_id_measure)
      expect(measure.m_id).toBe(inactive.m_id)
      expect(measure.m_start).toEqual(new Date("2023-03-01"))
      expect(measure.m_end).toEqual(new Date("2023-10-31"))
    })

    it("should still check the rest when the availability is unchecked", async () => {
      await addMeasureWithAvailabilityUnchecked(
        fdm,
        principal_id,
        b_id,
        inactive.m_id,
        new Date("2023-03-01"),
      )
      // The same measure in an overlapping period
      await expect(
        addMeasureWithAvailabilityUnchecked(
          fdm,
          principal_id,
          b_id,
          inactive.m_id,
          new Date("2024-03-01"),
        ),
      ).rejects.toThrow("Exception for addMeasureWithAvailabilityUnchecked")
      // An end date before the start date
      await expect(
        addMeasureWithAvailabilityUnchecked(
          fdm,
          principal_id,
          b_id,
          inactive.m_id,
          new Date("2023-03-01"),
          new Date("2023-02-01"),
        ),
      ).rejects.toThrow("m_end cannot be earlier than m_start")
      // No write permission on the field
      await expect(
        addMeasureWithAvailabilityUnchecked(
          fdm,
          createId(),
          b_id,
          inactive.m_id,
          new Date("2022-03-01"),
        ),
      ).rejects.toThrow("Principal does not have permission to perform this action")
    })

    it("should accept a start date on the first or last day of the availability", async () => {
      await expect(
        addMeasure(fdm, principal_id, b_id, ending.m_id, new Date("2023-06-30")),
      ).resolves.toBeTypeOf("string")
      await expect(
        addMeasure(fdm, principal_id, b_id, starting.m_id, new Date("2023-07-01")),
      ).resolves.toBeTypeOf("string")
    })

    it("should return the availability period with a recorded measure", async () => {
      await addMeasure(fdm, principal_id, b_id, ending.m_id, new Date("2023-03-01"))
      const measures = await getMeasures(fdm, principal_id, b_id)
      const measure = measures.find((m) => m.m_id === ending.m_id)
      expect(measure?.m_available_start).toBe("1970-01-01")
      expect(measure?.m_available_end).toBe("2023-06-30")
    })

    it("should reject a new start date outside the availability", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        ending.m_id,
        new Date("2023-03-01"),
      )
      await expect(
        updateMeasure(fdm, principal_id, b_id_measure, new Date("2023-08-01")),
      ).rejects.toMatchObject({ cause: { name: "MeasureNotAvailableError" } })
    })

    it("should still let a measure that is no longer available be ended", async () => {
      const b_id_measure = await addMeasure(
        fdm,
        principal_id,
        b_id,
        ending.m_id,
        new Date("2023-03-01"),
      )
      // The measure is set to inactive after it was recorded
      await syncMeasuresCatalogueArray(fdm, [{ ...ending, m_available_end: "1970-01-02" }])
      const entry = await getMeasureFromCatalogue(fdm, ending.m_id)
      expect(entry?.m_available_end).toBe("1970-01-02")

      await updateMeasure(
        fdm,
        principal_id,
        b_id_measure,
        new Date("2023-03-01"),
        new Date("2023-10-31"),
      )
      const measure = await getMeasure(fdm, principal_id, b_id_measure)
      expect(measure.m_end).toEqual(new Date("2023-10-31"))
    })
  })
})

describe("isMeasureAvailableInYear", () => {
  it.each([
    ["no availability period", null, null, true],
    ["always available", "1970-01-01", null, true],
    ["set to inactive", "1970-01-01", "1970-01-02", false],
    ["ends on the last day of the previous year", "1970-01-01", "2025-12-31", false],
    ["ends on the first day of the year", "1970-01-01", "2026-01-01", true],
    ["starts on the last day of the year", "2026-12-31", null, true],
    ["starts in the next year", "2027-01-01", null, false],
    ["no start, ends in the year", null, "2026-06-30", true],
    ["ends before it starts", "2026-12-01", "2026-01-01", false],
  ])("%s", (_label, m_available_start, m_available_end, expected) => {
    expect(isMeasureAvailableInYear({ m_available_start, m_available_end }, 2026)).toBe(expected)
  })
})

describe("isMeasureAvailableOn", () => {
  const measure = { m_available_start: "2026-01-01", m_available_end: "2026-12-31" }

  it("should include the first and the last day", () => {
    expect(isMeasureAvailableOn(measure, new Date("2026-01-01T00:00:00+01:00"))).toBe(true)
    expect(isMeasureAvailableOn(measure, new Date("2026-12-31T23:59:59+01:00"))).toBe(true)
  })

  it("should compare the calendar date in Europe/Amsterdam", () => {
    // 31 December 2025 23:30 UTC is already 1 January 2026 in Europe/Amsterdam
    expect(isMeasureAvailableOn(measure, new Date("2025-12-31T23:30:00Z"))).toBe(true)
    // 31 December 2026 23:30 UTC is 1 January 2027 in Europe/Amsterdam
    expect(isMeasureAvailableOn(measure, new Date("2026-12-31T23:30:00Z"))).toBe(false)
  })
})

describe("FdmType compatibility", () => {
  it("should accept FdmType (not just FdmServerType) for getMeasure", async () => {
    const host = inject("host")
    const port = inject("port")
    const user = inject("user")
    const password = inject("password")
    const database = inject("database")
    const fdm: FdmType = createFdmServer(host, port, user, password, database)
    // Just check that the function signature accepts FdmType
    await expect(getMeasure(fdm, "any", "nonexistent")).rejects.toThrow()
  })
})

describe("Measure cascade deletion", () => {
  let fdm: FdmServerType
  let principal_id: string
  let b_id_farm: string
  let b_id: string

  beforeEach(async () => {
    const host = inject("host")
    const port = inject("port")
    const user = inject("user")
    const password = inject("password")
    const database = inject("database")
    fdm = createFdmServer(host, port, user, password, database)
    principal_id = "test_principal"
    b_id_farm = await addFarm(fdm, principal_id, "Test Farm", "123456", "Addr", "1234AB")
    b_id = await addField(
      fdm,
      principal_id,
      b_id_farm,
      "Test Field",
      "acquiring",
      {
        type: "Polygon",
        coordinates: [
          [
            [30, 10],
            [40, 40],
            [20, 40],
            [10, 20],
            [30, 10],
          ],
        ],
      },
      new Date("2023-01-01"),
      "nl_01",
    )
    await syncMeasuresCatalogueArray(fdm, [
      {
        m_id: "bln_DEL1",
        m_source: "bln",
        m_name: "Del Measure",
        m_description: null,
        m_summary: null,
        m_source_url: null,
        m_conflicts: null,
      },
    ])
    await enableMeasureCatalogue(fdm, principal_id, b_id_farm, "bln")
    await addMeasure(fdm, principal_id, b_id, "bln_DEL1", new Date("2023-01-01"), undefined)
  })

  it("should delete measures when the field is removed", async () => {
    await removeField(fdm, principal_id, b_id)

    const applyingAfter = await fdm
      .select()
      .from(schema.measureAdopting)
      .where(eq(schema.measureAdopting.b_id, b_id))
    expect(applyingAfter).toHaveLength(0)

    const measuresAfter = await fdm
      .select()
      .from(schema.measures)
      .innerJoin(
        schema.measureAdopting,
        eq(schema.measures.b_id_measure, schema.measureAdopting.b_id_measure),
      )
      .where(eq(schema.measureAdopting.b_id, b_id))
    expect(measuresAfter).toHaveLength(0)
  })

  it("should delete measures when the farm is removed", async () => {
    // Capture the measure_adopting rows for our field before deletion
    const applyingBefore = await fdm
      .select({ b_id_measure: schema.measureAdopting.b_id_measure })
      .from(schema.measureAdopting)
      .where(eq(schema.measureAdopting.b_id, b_id))
    expect(applyingBefore.length).toBeGreaterThan(0)
    const measureIds = applyingBefore.map((r) => r.b_id_measure)

    await removeFarm(fdm, principal_id, b_id_farm)

    const measuresAfter = await fdm
      .select()
      .from(schema.measures)
      .where(inArray(schema.measures.b_id_measure, measureIds))
    expect(measuresAfter).toHaveLength(0)
  })
})
