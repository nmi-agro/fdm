import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, inject, it } from "vitest"
import type { FdmServerType } from "./fdm-server.types"
import * as schema from "./db/schema"
import {
  addDrainage,
  addDrainageFlushing,
  addDrainageLevel,
  addSubpolderStatus,
  DrainageNotFoundError,
  getDrainage,
  getDrainageFlushing,
  getDrainageLevel,
  getDrainages,
  getDrainagesForFarm,
  getDrainagesForFarms,
  getSubpolderStatus,
  getSubpolderStatuses,
  isDrained,
  isSubpolder,
  removeDrainage,
  removeDrainageFlushing,
  removeDrainageLevel,
  removeSubpolderStatus,
  replaceDrainage,
  updateDrainage,
  updateDrainageFlushing,
  updateDrainageLevel,
  updateSubpolderStatus,
} from "./drainage"
import { addFarm } from "./farm"
import { createFdmServer } from "./fdm-server"
import { addField, removeField } from "./field"
import { createId } from "./id"

const GEOMETRY = {
  type: "Polygon" as const,
  coordinates: [
    [
      [30, 10],
      [40, 40],
      [20, 40],
      [10, 20],
      [30, 10],
    ],
  ],
}

/** The calendar year 2025 in Europe/Amsterdam. */
const YEAR_2025 = {
  start: new Date("2024-12-31T23:00:00Z"),
  end: new Date("2025-12-31T22:59:59.999Z"),
}

/** Returns the message of the error that fdm-core wrapped, or of the error itself. */
async function rejectionMessage(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (err) {
    const error = err as Error & { cause?: Error }
    return error.cause?.message ?? error.message
  }
  throw new Error("Expected the promise to reject")
}

describe("Drainage Data Model", () => {
  let fdm: FdmServerType
  let principal_id: string
  let b_id_farm: string
  let b_id: string

  beforeEach(async () => {
    fdm = createFdmServer(
      inject("host"),
      inject("port"),
      inject("user"),
      inject("password"),
      inject("database"),
    )
    principal_id = createId()
    b_id_farm = await addFarm(fdm, principal_id, "Test Farm", createId(), "Address", "1234AB")
    b_id = await addField(
      fdm,
      principal_id,
      b_id_farm,
      "Drained field",
      createId(),
      GEOMETRY,
      new Date("2020-01-01"),
      "nl_01",
    )
  })

  describe("drainages", () => {
    it("adds and reads a drainage with its properties", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled", {
        b_drain_start: new Date("2024-03-01"),
        b_drain_depth: 110,
        b_drain_spacing: 8,
        b_drain_envelope: "coconut",
        b_drain_layout: "composite",
        b_drain_diameter: 60,
        b_drain_slope: 2,
        b_drain_komo: true,
      })

      const drainage = await getDrainage(fdm, principal_id, b_id_drain)
      expect(drainage).toMatchObject({
        b_id_drain,
        b_id,
        b_drain_type: "controlled",
        b_drain_depth: 110,
        b_drain_spacing: 8,
        b_drain_envelope: "coconut",
        b_drain_layout: "composite",
        b_drain_diameter: 60,
        b_drain_slope: 2,
        b_drain_komo: true,
        b_drain_end: null,
        levels: [],
        flushings: [],
      })
      expect(drainage.b_drain_start).toEqual(new Date("2024-03-01"))
      expect(isDrained(drainage)).toBe(true)
    })

    it("records 'none' with an unknown start date", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "none")
      const drainage = await getDrainage(fdm, principal_id, b_id_drain)
      expect(drainage.b_drain_start).toBeNull()
      expect(isDrained(drainage)).toBe(false)
    })

    it("reads the drainages of a field and of a farm by timeframe", async () => {
      const old = await addDrainage(fdm, principal_id, b_id, "conventional", {
        b_drain_start: new Date("2015-01-01"),
        b_drain_end: new Date("2025-01-01"), // 1 January: ended in 2024
      })
      const current = await replaceDrainage(
        fdm,
        principal_id,
        (await addDrainage(fdm, principal_id, b_id, "conventional", {
          b_drain_start: new Date("2025-01-01"),
        })) as string,
        "controlled",
        new Date("2025-06-01"),
      )

      const inYear = await getDrainages(fdm, principal_id, b_id, YEAR_2025)
      expect(inYear.map((d) => d.b_id_drain)).not.toContain(old)
      expect(inYear[0].b_id_drain).toBe(current)
      expect(inYear).toHaveLength(2)

      const all = await getDrainages(fdm, principal_id, b_id)
      expect(all).toHaveLength(3)
      expect(all[2].b_id_drain).toBe(old)
      expect(all[2].b_drain_end?.toISOString()).toBe("2024-12-31T22:59:59.999Z")

      const byField = await getDrainagesForFarm(fdm, principal_id, b_id_farm, YEAR_2025)
      expect(byField.get(b_id)).toHaveLength(2)
    })

    it("returns nothing for a field without records (unknown)", async () => {
      expect(await getDrainages(fdm, principal_id, b_id)).toEqual([])
      expect((await getDrainagesForFarm(fdm, principal_id, b_id_farm)).size).toBe(0)
    })

    it("reads the drainages of several farms at once, per farm and field", async () => {
      const otherFarm = await addFarm(fdm, principal_id, "Other", createId(), "Address", "1234AB")
      const otherField = await addField(
        fdm,
        principal_id,
        otherFarm,
        "Other field",
        createId(),
        GEOMETRY,
        new Date("2020-01-01"),
        "nl_01",
      )
      const emptyFarm = await addFarm(fdm, principal_id, "Empty", createId(), "Address", "1234AB")
      const drain = await addDrainage(fdm, principal_id, b_id, "conventional", {
        b_drain_start: new Date("2024-01-01"),
        b_drain_depth: 90,
      })
      const otherDrain = await addDrainage(fdm, principal_id, otherField, "controlled", {
        b_drain_start: new Date("2024-01-01"),
        b_drain_depth: 110,
      })
      await addDrainageLevel(fdm, principal_id, otherDrain, new Date("2025-04-01"), 60)
      // Ended before 2025: outside the timeframe
      await addDrainage(fdm, principal_id, otherField, "conventional", {
        b_drain_start: new Date("2010-01-01"),
        b_drain_end: new Date("2023-12-31"),
      })

      const byFarm = await getDrainagesForFarms(
        fdm,
        principal_id,
        [b_id_farm, otherFarm, emptyFarm, b_id_farm],
        YEAR_2025,
      )
      expect([...byFarm.keys()].sort()).toEqual([b_id_farm, otherFarm, emptyFarm].sort())
      expect(
        byFarm
          .get(b_id_farm)
          ?.get(b_id)
          ?.map((d) => d.b_id_drain),
      ).toEqual([drain])
      const ofOtherField = byFarm.get(otherFarm)?.get(otherField) ?? []
      expect(ofOtherField.map((d) => d.b_id_drain)).toEqual([otherDrain])
      expect(ofOtherField[0].levels.map((l) => l.b_drain_level)).toEqual([60])
      expect(byFarm.get(emptyFarm)?.size).toBe(0)
      // The same drainages as the single-farm read
      expect(byFarm.get(otherFarm)).toEqual(
        await getDrainagesForFarm(fdm, principal_id, otherFarm, YEAR_2025),
      )
      expect((await getDrainagesForFarms(fdm, principal_id, [])).size).toBe(0)
    })

    it("reports a missing record with a DrainageNotFoundError", async () => {
      const missing = createId()
      // Each read starts only when it is awaited, so no rejection goes unhandled in between
      for (const read of [
        () => getDrainage(fdm, principal_id, missing),
        () => getDrainageLevel(fdm, principal_id, missing),
        () => getDrainageFlushing(fdm, principal_id, missing),
        () => getSubpolderStatus(fdm, principal_id, missing),
      ]) {
        await expect(read()).rejects.toMatchObject({
          cause: expect.any(DrainageNotFoundError),
        })
      }
    })

    it("refuses a second drainage in the same period", async () => {
      await addDrainage(fdm, principal_id, b_id, "none")
      expect(
        await rejectionMessage(
          addDrainage(fdm, principal_id, b_id, "conventional", {
            b_drain_start: new Date("2025-01-01"),
          }),
        ),
      ).toContain("already has a drainage")
    })

    it("allows a drainage after an ended one", async () => {
      await addDrainage(fdm, principal_id, b_id, "conventional", {
        b_drain_end: new Date("2024-12-31"),
      })
      await expect(
        addDrainage(fdm, principal_id, b_id, "controlled", {
          b_drain_start: new Date("2025-01-01"),
        }),
      ).resolves.toBeTypeOf("string")
    })

    it("refuses properties for 'none' and pipe properties for mole drains", async () => {
      expect(
        await rejectionMessage(
          addDrainage(fdm, principal_id, b_id, "none", { b_drain_depth: 100 }),
        ),
      ).toContain("no drainage properties")
      expect(
        await rejectionMessage(
          addDrainage(fdm, principal_id, b_id, "mole", { b_drain_envelope: "coconut" }),
        ),
      ).toContain("Mole drains")
      expect(
        await rejectionMessage(
          addDrainage(fdm, principal_id, b_id, "mole", { b_drain_komo: false }),
        ),
      ).toContain("Mole drains")
      await expect(
        addDrainage(fdm, principal_id, b_id, "mole", {
          b_drain_depth: 60,
          b_drain_spacing: 2,
        }),
      ).resolves.toBeTypeOf("string")
    })

    it("refuses values that are not greater than 0", async () => {
      expect(
        await rejectionMessage(
          addDrainage(fdm, principal_id, b_id, "conventional", { b_drain_spacing: 0 }),
        ),
      ).toContain("b_drain_spacing must be greater than 0")
      expect(
        await rejectionMessage(
          addDrainage(fdm, principal_id, b_id, "conventional", { b_drain_slope: -1 }),
        ),
      ).toContain("b_drain_slope must be greater than 0")
    })

    it("refuses an end before the start", async () => {
      expect(
        await rejectionMessage(
          addDrainage(fdm, principal_id, b_id, "conventional", {
            b_drain_start: new Date("2025-06-01"),
            b_drain_end: new Date("2025-05-31"),
          }),
        ),
      ).toContain("cannot be earlier")
    })

    it("updates properties, ends and reopens a drainage", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "conventional", {
        b_drain_depth: 100,
      })
      await updateDrainage(fdm, principal_id, b_id_drain, {
        b_drain_depth: null,
        b_drain_spacing: 10,
        b_drain_end: new Date("2025-10-01"),
      })
      let drainage = await getDrainage(fdm, principal_id, b_id_drain)
      expect(drainage.b_drain_depth).toBeNull()
      expect(drainage.b_drain_spacing).toBe(10)
      expect(drainage.b_drain_end).toEqual(new Date("2025-10-01"))

      await updateDrainage(fdm, principal_id, b_id_drain, { b_drain_end: null })
      drainage = await getDrainage(fdm, principal_id, b_id_drain)
      expect(drainage.b_drain_end).toBeNull()
    })

    it("refuses an update that overlaps another drainage", async () => {
      const first = await addDrainage(fdm, principal_id, b_id, "conventional", {
        b_drain_end: new Date("2024-12-31"),
      })
      await addDrainage(fdm, principal_id, b_id, "controlled", {
        b_drain_start: new Date("2025-01-01"),
      })
      expect(
        await rejectionMessage(
          updateDrainage(fdm, principal_id, first, { b_drain_end: new Date("2025-03-01") }),
        ),
      ).toContain("already has a drainage")
    })

    it("replaces a drainage: the current one ends the day before", async () => {
      const current = await addDrainage(fdm, principal_id, b_id, "none")
      const next = await replaceDrainage(
        fdm,
        principal_id,
        current,
        "conventional",
        new Date("2025-04-01T00:00:00+02:00"),
        { b_drain_depth: 90 },
      )

      const ended = await getDrainage(fdm, principal_id, current)
      expect(ended.b_drain_end?.toISOString()).toBe("2025-03-30T22:00:00.000Z")
      const added = await getDrainage(fdm, principal_id, next)
      expect(added.b_drain_type).toBe("conventional")
      expect(added.b_drain_depth).toBe(90)
    })

    it("refuses a replacement that starts before the current drainage", async () => {
      const current = await addDrainage(fdm, principal_id, b_id, "conventional", {
        b_drain_start: new Date("2025-04-01"),
      })
      expect(
        await rejectionMessage(
          replaceDrainage(fdm, principal_id, current, "controlled", new Date("2025-03-01")),
        ),
      ).toContain("must start after")
    })

    it("refuses a replacement that would leave level settings after the end", async () => {
      const current = await addDrainage(fdm, principal_id, b_id, "controlled")
      await addDrainageLevel(fdm, principal_id, current, new Date("2025-05-01"), 50)
      expect(
        await rejectionMessage(
          replaceDrainage(fdm, principal_id, current, "conventional", new Date("2025-04-01")),
        ),
      ).toContain("outside the period")
    })

    it("removes a drainage with its level settings and flushings", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled")
      await addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-03-01"), 40)
      await addDrainageFlushing(fdm, principal_id, b_id_drain, new Date("2025-02-01"))
      await updateDrainage(fdm, principal_id, b_id_drain, {
        b_drain_end: new Date("2025-12-31"),
      })

      await removeDrainage(fdm, principal_id, b_id_drain)
      await expect(getDrainage(fdm, principal_id, b_id_drain)).rejects.toThrow()
      const levels = await fdm
        .select()
        .from(schema.drainageLevelSetting)
        .where(eq(schema.drainageLevelSetting.b_id_drain, b_id_drain))
      expect(levels).toHaveLength(0)
    })
  })

  describe("level settings", () => {
    it("adds, corrects and removes level settings", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled_subirrigation", {
        b_drain_depth: 120,
      })
      const spring = await addDrainageLevel(
        fdm,
        principal_id,
        b_id_drain,
        new Date("2025-04-01"),
        30,
      )
      await addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-10-01"), 90)
      await updateDrainageLevel(fdm, principal_id, spring, { b_drain_level: 40 })
      expect(await getDrainageLevel(fdm, principal_id, spring)).toMatchObject({
        b_id_drain,
        b_drain_level: 40,
        b_drain_level_date: new Date("2025-04-01"),
      })

      let drainage = await getDrainage(fdm, principal_id, b_id_drain)
      expect(drainage.levels.map((l) => l.b_drain_level)).toEqual([40, 90])

      await removeDrainageLevel(fdm, principal_id, spring)
      drainage = await getDrainage(fdm, principal_id, b_id_drain)
      expect(drainage.levels).toHaveLength(1)
      await expect(
        updateDrainageLevel(fdm, principal_id, spring, { b_drain_level: 50 }),
      ).rejects.toThrow()
    })

    it("keeps an earlier correction when another correction leaves that value out", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled")
      const level = await addDrainageLevel(
        fdm,
        principal_id,
        b_id_drain,
        new Date("2025-04-01"),
        30,
      )
      await Promise.all([
        updateDrainageLevel(fdm, principal_id, level, {
          b_drain_level_date: new Date("2025-05-01"),
        }),
        updateDrainageLevel(fdm, principal_id, level, { b_drain_level: 40 }),
      ])
      expect(await getDrainageLevel(fdm, principal_id, level)).toMatchObject({
        b_drain_level: 40,
        b_drain_level_date: new Date("2025-05-01"),
      })
    })

    it("includes the last earlier setting, so the level at the start of a year is known", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled")
      await addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2024-04-01"), 30)
      await addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2024-10-01"), 80)
      await addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-04-01"), 35)
      await addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2026-04-01"), 30)

      const [drainage] = await getDrainages(fdm, principal_id, b_id, YEAR_2025)
      expect(drainage.levels.map((l) => l.b_drain_level)).toEqual([80, 35])
    })

    it("refuses level settings on a type without level control", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "conventional")
      expect(
        await rejectionMessage(
          addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-04-01"), 30),
        ),
      ).toContain("Only controlled drainage")
    })

    it("accepts a level on the first day, whatever its time of day", async () => {
      // Started at 02:00 Amsterdam time (midnight UTC); the level at midnight Amsterdam time
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled", {
        b_drain_start: new Date("2025-04-01T00:00:00Z"),
      })
      await expect(
        addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-03-31T22:00:00Z"), 30),
      ).resolves.toEqual(expect.any(String))
    })

    it("refuses a level outside the period, above the surface or below the drains", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled", {
        b_drain_start: new Date("2025-01-01"),
        b_drain_end: new Date("2025-12-31"),
        b_drain_depth: 100,
      })
      expect(
        await rejectionMessage(
          addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2026-02-01"), 30),
        ),
      ).toContain("outside the period")
      expect(
        await rejectionMessage(
          addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-04-01"), -5),
        ),
      ).toContain("above the surface")
      expect(
        await rejectionMessage(
          addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-04-01"), 120),
        ),
      ).toContain("below the drain depth")
      // The last day of the drainage is part of its period
      await expect(
        addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-12-31T12:00:00Z"), 100),
      ).resolves.toBeTypeOf("string")
    })

    it("refuses two settings on the same day", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled")
      await addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-04-01"), 30)
      expect(
        await rejectionMessage(
          addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-04-01"), 40),
        ),
      ).toContain("already has a level setting")
    })

    it("refuses a type change to a type without level control while settings exist", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled")
      await addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-04-01"), 30)
      expect(
        await rejectionMessage(
          updateDrainage(fdm, principal_id, b_id_drain, { b_drain_type: "conventional" }),
        ),
      ).toContain("level settings")
      await expect(
        updateDrainage(fdm, principal_id, b_id_drain, {
          b_drain_type: "controlled_subirrigation",
        }),
      ).resolves.toBeUndefined()
    })
  })

  describe("flushings", () => {
    it("adds, corrects and removes flushings, newest first", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "conventional")
      const first = await addDrainageFlushing(fdm, principal_id, b_id_drain, new Date("2018-03-01"))
      await addDrainageFlushing(fdm, principal_id, b_id_drain, new Date("2024-03-01"))
      await updateDrainageFlushing(fdm, principal_id, first, {
        b_drain_flushing_date: new Date("2019-03-01"),
      })
      expect(await getDrainageFlushing(fdm, principal_id, first)).toMatchObject({
        b_id_drain,
        b_drain_flushing_date: new Date("2019-03-01"),
      })

      let drainage = await getDrainage(fdm, principal_id, b_id_drain)
      expect(drainage.flushings.map((f) => f.b_drain_flushing_date)).toEqual([
        new Date("2024-03-01"),
        new Date("2019-03-01"),
      ])

      await removeDrainageFlushing(fdm, principal_id, first)
      drainage = await getDrainage(fdm, principal_id, b_id_drain)
      expect(drainage.flushings).toHaveLength(1)
    })

    it("refuses a flushing outside the period or for 'none'", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "conventional", {
        b_drain_start: new Date("2020-01-01"),
      })
      expect(
        await rejectionMessage(
          addDrainageFlushing(fdm, principal_id, b_id_drain, new Date("2019-06-01")),
        ),
      ).toContain("outside the period")

      const none = await addDrainage(
        fdm,
        principal_id,
        await addField(
          fdm,
          principal_id,
          b_id_farm,
          "Other",
          createId(),
          GEOMETRY,
          new Date("2020-01-01"),
          "nl_01",
        ),
        "none",
      )
      expect(
        await rejectionMessage(
          addDrainageFlushing(fdm, principal_id, none, new Date("2025-06-01")),
        ),
      ).toContain("no flushings")
    })
  })

  describe("onderbemaling", () => {
    it("adds, corrects and removes statuses", async () => {
      const id = await addSubpolderStatus(fdm, principal_id, b_id, true, new Date("2020-01-01"))
      await updateSubpolderStatus(fdm, principal_id, id, { b_subpolder: false })
      expect(await getSubpolderStatus(fdm, principal_id, id)).toMatchObject({
        b_id,
        b_subpolder: false,
      })
      let statuses = await getSubpolderStatuses(fdm, principal_id, b_id)
      expect(statuses).toHaveLength(1)
      expect(statuses[0].b_subpolder).toBe(false)

      await removeSubpolderStatus(fdm, principal_id, id)
      statuses = await getSubpolderStatuses(fdm, principal_id, b_id)
      expect(statuses).toEqual([])
    })

    it("refuses two statuses on the same day", async () => {
      await addSubpolderStatus(fdm, principal_id, b_id, true, new Date("2025-01-01"))
      expect(
        await rejectionMessage(
          addSubpolderStatus(fdm, principal_id, b_id, false, new Date("2025-01-01T12:00:00Z")),
        ),
      ).toContain("already has an onderbemaling status")
    })

    it("takes the status at the start of a year from the last earlier status", async () => {
      await addSubpolderStatus(fdm, principal_id, b_id, false, new Date("2010-01-01"))
      await addSubpolderStatus(fdm, principal_id, b_id, true, new Date("2018-05-01"))
      await addSubpolderStatus(fdm, principal_id, b_id, false, new Date("2025-07-01"))

      const statuses = await getSubpolderStatuses(fdm, principal_id, b_id, YEAR_2025)
      expect(statuses.map((s) => s.b_subpolder)).toEqual([true, false])
      expect(isSubpolder(statuses, YEAR_2025)).toBe(true)
    })

    it("summarizes a year as true, false or unknown", () => {
      const status = (b_subpolder: boolean, date: string) => ({
        b_subpolder,
        b_subpolder_date: new Date(date),
      })
      // A change during the year
      expect(
        isSubpolder([status(false, "2020-01-01"), status(true, "2025-06-01")], YEAR_2025),
      ).toBe(true)
      // Only "no"
      expect(isSubpolder([status(false, "2020-01-01")], YEAR_2025)).toBe(false)
      // No status, or only after the year
      expect(isSubpolder([], YEAR_2025)).toBeUndefined()
      expect(isSubpolder([status(true, "2026-01-01")], YEAR_2025)).toBeUndefined()
      // A status from 1 January replaces the earlier one for the whole year
      expect(
        isSubpolder([status(true, "2020-01-01"), status(false, "2025-01-01")], YEAR_2025),
      ).toBe(false)
    })

    it("leaves out the earlier status when a status starts on the first day of the year", async () => {
      await addSubpolderStatus(fdm, principal_id, b_id, true, new Date("2020-01-01"))
      await addSubpolderStatus(fdm, principal_id, b_id, false, new Date("2025-01-01"))

      const statuses = await getSubpolderStatuses(fdm, principal_id, b_id, YEAR_2025)
      expect(statuses.map((s) => s.b_subpolder)).toEqual([false])
      expect(isSubpolder(statuses, YEAR_2025)).toBe(false)
    })

    it("refuses to correct a status that was removed", async () => {
      const id = await addSubpolderStatus(fdm, principal_id, b_id, true, new Date("2020-01-01"))
      await removeSubpolderStatus(fdm, principal_id, id)
      await expect(
        updateSubpolderStatus(fdm, principal_id, id, { b_subpolder: false }),
      ).rejects.toThrow()
    })
  })

  describe("removeField", () => {
    it("also removes the drainages and onderbemaling statuses of the field", async () => {
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled")
      await addDrainageLevel(fdm, principal_id, b_id_drain, new Date("2025-04-01"), 30)
      await addDrainageFlushing(fdm, principal_id, b_id_drain, new Date("2025-02-01"))
      await addSubpolderStatus(fdm, principal_id, b_id, true, new Date("2025-01-01"))

      await removeField(fdm, principal_id, b_id)

      const drainages = await fdm
        .select()
        .from(schema.drainages)
        .where(eq(schema.drainages.b_id_drain, b_id_drain))
      const statuses = await fdm
        .select()
        .from(schema.fieldSubpolderSetting)
        .where(eq(schema.fieldSubpolderSetting.b_id, b_id))
      expect(drainages).toHaveLength(0)
      expect(statuses).toHaveLength(0)
    })
  })

  describe("permissions", () => {
    it("refuses every function to a principal without access to the field", async () => {
      const other = createId()
      const b_id_drain = await addDrainage(fdm, principal_id, b_id, "controlled")
      const level = await addDrainageLevel(
        fdm,
        principal_id,
        b_id_drain,
        new Date("2025-04-01"),
        30,
      )
      const flushing = await addDrainageFlushing(
        fdm,
        principal_id,
        b_id_drain,
        new Date("2025-02-01"),
      )
      const status = await addSubpolderStatus(fdm, principal_id, b_id, true, new Date("2025-01-01"))
      const denied = "Principal does not have permission to perform this action"

      const calls: (() => Promise<unknown>)[] = [
        () => addDrainage(fdm, other, b_id, "none"),
        () => getDrainage(fdm, other, b_id_drain),
        () => getDrainages(fdm, other, b_id),
        () => getDrainagesForFarm(fdm, other, b_id_farm),
        () => getDrainagesForFarms(fdm, other, [b_id_farm]),
        () => updateDrainage(fdm, other, b_id_drain, { b_drain_depth: 100 }),
        () => replaceDrainage(fdm, other, b_id_drain, "conventional", new Date("2026-01-01")),
        () => removeDrainage(fdm, other, b_id_drain),
        () => addDrainageLevel(fdm, other, b_id_drain, new Date("2025-05-01"), 40),
        () => updateDrainageLevel(fdm, other, level, { b_drain_level: 40 }),
        () => removeDrainageLevel(fdm, other, level),
        () => getDrainageLevel(fdm, other, level),
        () => getDrainageFlushing(fdm, other, flushing),
        () => getSubpolderStatus(fdm, other, status),
        () => addDrainageFlushing(fdm, other, b_id_drain, new Date("2025-03-01")),
        () =>
          updateDrainageFlushing(fdm, other, flushing, {
            b_drain_flushing_date: new Date("2025-03-01"),
          }),
        () => removeDrainageFlushing(fdm, other, flushing),
        () => addSubpolderStatus(fdm, other, b_id, false, new Date("2025-06-01")),
        () => updateSubpolderStatus(fdm, other, status, { b_subpolder: false }),
        () => removeSubpolderStatus(fdm, other, status),
        () => getSubpolderStatuses(fdm, other, b_id),
      ]
      for (const call of calls) {
        await expect(call()).rejects.toThrow(denied)
      }

      // Nothing changed
      const drainage = await getDrainage(fdm, principal_id, b_id_drain)
      expect(drainage.levels).toHaveLength(1)
      expect(drainage.flushings).toHaveLength(1)
    })
  })
})
