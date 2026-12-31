import type { CatalogueCropProtectionName, CropProtectionCropLinkItem } from "@nmi-agro/fdm-data"
import { asc, eq } from "drizzle-orm"
import { beforeAll, beforeEach, describe, expect, inject, it } from "vitest"
import type { CropProtectionApplicationInput } from "./cropprotection.types"
import type { FdmType } from "./fdm.types"
import { grantRole } from "./authorization"
import { enableCultivationCatalogue } from "./catalogues"
import {
  addCropProtectionApplications,
  getCropProtectionApplication,
  getCropProtectionApplications,
  getCropProtectionApplicationsForFarm,
  getCropProtectionZonesForField,
  removeCropProtectionApplication,
  updateCropProtectionApplication,
} from "./cropprotection-application"
import { syncCropProtectionData } from "./cropprotection-catalogue"
import {
  addSquareField,
  createSquare,
  createTestProduct,
  createTestUse,
  runUndone,
} from "./cropprotection.test-helpers"
import { addCultivation, updateCultivation } from "./cultivation"
import * as schema from "./db/schema"
import { addFarm } from "./farm"
import { createFdmServer } from "./fdm-server"
import { createId } from "./id"

const POTATO = "nl_2014"
const WHEAT = "nl_233"
const june = new Date("2026-06-10")

let fdm: FdmType
let principal_id: string
let b_id_farm: string

/** What every test starts with: a field with potatoes and two products */
interface Setup {
  tx: FdmType
  b_id: string
  b_lu: string
  /** A product with the uses `liter`, `other` (in kg/ha) and `noUnit` */
  first: string
  second: string
  useIds: Record<"liter" | "other" | "noUnit" | "second", string>
}

beforeAll(async () => {
  fdm = createFdmServer(
    inject("host"),
    inject("port"),
    inject("user"),
    inject("password"),
    inject("database"),
  )
})

beforeEach(async () => {
  principal_id = createId()
  b_id_farm = await addFarm(fdm, principal_id, "Farm", createId(), "Street", "1234AB")
  await enableCultivationCatalogue(fdm, principal_id, b_id_farm, "brp")
})

const link = (
  g_crop_eppo: string,
  g_crop_label_purpose: CropProtectionCropLinkItem["g_crop_label_purpose"],
): CropProtectionCropLinkItem => ({
  b_lu_catalogue: POTATO,
  g_crop_label_term: "Testgewas",
  g_crop_label_group: "Testgroep",
  g_crop_label_purpose,
  g_crop_eppo,
  checked: true,
})

const addPotatoes = (tx: FdmType, b_id: string, start = "2026-04-15", end?: string) =>
  addCultivation(tx, principal_id, POTATO, b_id, new Date(start), end ? new Date(end) : undefined)

async function withSetup(test: (setup: Setup) => Promise<void>): Promise<void> {
  await runUndone(fdm, async (tx) => {
    const source = `test_${createId()}` as CatalogueCropProtectionName
    const [first, second] = [`${source}_1`, `${source}_2`]
    await syncCropProtectionData(tx, {
      source,
      sourceDate: "2026-12-24",
      version: 1,
      products: [
        createTestProduct(first, source, [
          createTestUse(`${first}_liter`, "2024-07-17", {
            g_use_targets: ["Zwam", "Mijt"].map((name) => ({ name, eppo: null })),
          }),
          createTestUse(`${first}_other`, "2024-07-17", { g_use_dose_unit: "kg/ha" }),
          createTestUse(`${first}_noUnit`, "2024-07-17", {
            g_use_dose_max: null,
            g_use_dose_unit: null,
            g_use_crop_purpose: "seed",
          }),
        ]),
        createTestProduct(second, source, [createTestUse(`${second}_second`, "2024-07-17")], {
          g_name: "Tweede middel",
          g_auth_number: "2",
        }),
      ],
      cropLinks: [link("SOLTU", null), link("SEEDX", "seed")],
      areaRules: [],
    })
    const uses = schema.cropProtectionCatalogueUses
    const useIds: Record<string, string> = {}
    for (const id of [first, second]) {
      const rows = await tx.select().from(uses).where(eq(uses.g_id_catalogue, id))
      for (const row of rows) useIds[row.g_use_key.slice(id.length + 1)] = row.g_id_use
    }
    const b_id = await addSquareField(tx, principal_id, b_id_farm)
    const b_lu = await addPotatoes(tx, b_id)
    await test({ tx, b_id, b_lu, first, second, useIds: useIds as Setup["useIds"] })
  })
}

/** Adds one record with only the given values. */
async function addOne(
  { tx, b_id, first }: Setup,
  values: Partial<CropProtectionApplicationInput> = {},
): Promise<string> {
  const [id] = await addCropProtectionApplications(tx, principal_id, [
    { b_id, g_id_catalogue: first, g_app_date: june, ...values },
  ])
  return id
}

const read = (tx: FdmType, id: string) => getCropProtectionApplication(tx, principal_id, id)

/** The message of the error inside the general error of the function. */
async function getCause(promise: Promise<unknown>): Promise<string | null> {
  return await promise.then(
    () => null,
    (error: Error) => (error.cause as Error).message,
  )
}

const countRows = async (tx: FdmType, b_id: string) =>
  (await getCropProtectionApplications(tx, principal_id, b_id)).length

describe("adding a treatment", () => {
  it("should give a row for each field and product, with one pass", async () => {
    await withSetup(async ({ tx, b_id, first, second, useIds }) => {
      const fields = [b_id]
      for (const _ of [1, 2]) {
        const field = await addSquareField(tx, principal_id, b_id_farm)
        await addPotatoes(tx, field)
        fields.push(field)
      }
      const ids = await addCropProtectionApplications(
        tx,
        principal_id,
        fields.flatMap((field) => [
          {
            b_id: field,
            g_id_catalogue: first,
            g_id_use: useIds.liter,
            g_app_date: june,
            g_app_dose: 0.6,
          },
          { b_id: field, g_id_catalogue: second, g_app_date: june },
        ]),
      )
      expect(ids).toHaveLength(6)
      const records = await getCropProtectionApplicationsForFarm(tx, principal_id, b_id_farm)
      expect(records.map(({ g_app_id }) => g_app_id).sort()).toEqual([...ids].sort())
      expect(new Set(records.map(({ g_app_pass }) => g_app_pass)).size).toBe(1)
      expect((await read(tx, ids[2])).b_id).toBe(fields[1])
    })
  })

  it("should store nothing when one row is wrong", async () => {
    await withSetup(async (setup) => {
      const { tx, b_id, first } = setup
      const row = { b_id, g_id_catalogue: first, g_app_date: june }
      await expect(
        addCropProtectionApplications(tx, principal_id, [row, { ...row, g_app_dose: -1 }]),
      ).rejects.toThrow("Exception for addCropProtectionApplications")
      expect(await countRows(tx, b_id)).toBe(0)
      expect(await addCropProtectionApplications(tx, principal_id, [])).toEqual([])
    })
  })

  it("should give all values back, with the product, substances and crop", async () => {
    await withSetup(async (setup) => {
      const { tx, b_id, b_lu, first, useIds } = setup
      const values = {
        g_id_use: useIds.liter,
        g_app_start: "21:30",
        g_app_dose: 0.6,
        g_app_water: 187.5,
        g_app_area: 1.25,
        g_app_bbch: 31,
        g_app_target: ["Mijt"],
        g_app_target_note: " Bladluis ",
      }
      const id = await addOne(setup, values)
      expect(await read(tx, id)).toMatchObject({
        ...values,
        b_id,
        b_lu,
        b_name: "Field",
        b_lu_catalogue: POTATO,
        g_id_catalogue: first,
        g_name: "Testmiddel",
        g_auth_number: "1",
        g_auth_type: "Regulier",
        g_app_date: june,
        g_app_start: "21:30:00",
        g_app_dose_unit: "L/ha",
        g_app_target_note: "Bladluis",
        g_app_area_treated: 1.25,
        g_app_geometry_zone: null,
        g_crop_eppo: ["SOLTU"],
        substances: [{ g_substance_name: "Teststof", g_substance_content: 75 }],
        updated: null,
      })
    })
  })

  it("should choose the cultivation of the date, or the next one", async () => {
    await withSetup(async (setup) => {
      const { tx, b_id, b_lu } = setup
      const next = await addPotatoes(tx, b_id, "2027-04-15")
      const empty = await addSquareField(tx, principal_id, b_id_farm)

      expect((await read(tx, await addOne(setup))).b_lu).toBe(b_lu)
      const early = await addOne(setup, { g_app_date: new Date("2026-03-01") })
      expect((await read(tx, early)).b_lu).toBe(b_lu)
      expect((await read(tx, await addOne(setup, { b_lu: next }))).b_lu).toBe(next)

      const several = addOne(setup, { g_app_date: new Date("2027-05-01") })
      expect(await getCause(several)).toContain("several")
      expect(await getCause(addOne(setup, { b_id: empty }))).toContain("none")
      expect(await getCause(addOne(setup, { b_id: empty, b_lu }))).toContain("not_on_field")
    })
  })

  it("should refuse fields of two farms", async () => {
    await withSetup(async ({ tx, b_id, first }) => {
      const otherFarm = await addFarm(tx, principal_id, "Other", createId(), "Street", "1234AB")
      const otherField = await addSquareField(tx, principal_id, otherFarm)
      const rows = [b_id, otherField].map((field) => ({
        b_id: field,
        g_id_catalogue: first,
        g_app_date: june,
      }))
      expect(await getCause(addCropProtectionApplications(tx, principal_id, rows))).toContain(
        "must belong to one farm",
      )
    })
  })

  it.each([
    [{ g_app_dose: 0, g_app_dose_unit: "L/ha" }, "g_app_dose must be greater than 0"],
    [{ g_app_dose: Number.NaN, g_app_dose_unit: "L/ha" }, "g_app_dose must be greater than 0"],
    [{ g_app_water: -5 }, "g_app_water must be greater than 0"],
    [{ g_app_area: 0 }, "g_app_area must be greater than 0"],
    [{ g_app_bbch: 100 }, "g_app_bbch must be"],
    [{ g_app_bbch: 12.5 }, "g_app_bbch must be"],
    [{ g_app_start: "25:00" }, "g_app_start must be a time"],
    [{ g_app_date: new Date("x") }, "g_app_date must be a valid date"],
    [{ g_app_dose: 1 }, "g_app_dose_unit is needed"],
    [{ g_id_catalogue: "unknown" }, "product does not exist"],
    [{ g_id_use: "unknown" }, "does not belong to this crop protection product"],
    [{ g_app_area: 1, g_app_geometry_zone: createSquare(5.3, 0.001) }, "cannot both be set"],
    [{ g_app_geometry_zone: createSquare(5.31, 0.001) }, "outside the field"],
  ])("should refuse %j", async (values, message) => {
    await withSetup(async (setup) => {
      expect(await getCause(addOne(setup, values))).toContain(message)
      expect(await countRows(setup.tx, setup.b_id)).toBe(0)
    })
  })
})

describe("the use on the label", () => {
  it("should belong to the product and give the unit", async () => {
    await withSetup(async (setup) => {
      const { tx, useIds } = setup
      expect(await getCause(addOne(setup, { g_id_use: useIds.second }))).toContain(
        "does not belong to this crop protection product",
      )
      const kilo = { g_id_use: useIds.liter, g_app_dose: 0.6, g_app_dose_unit: "kg/ha" }
      expect(await getCause(addOne(setup, kilo))).toContain("unit of the label: L/ha")

      const noUnit = { g_id_use: useIds.noUnit, g_app_dose: 2 }
      expect(await getCause(addOne(setup, noUnit))).toContain("g_app_dose_unit is needed")
      const id = await addOne(setup, { ...noUnit, g_app_dose_unit: "%" })
      expect(await read(tx, id)).toMatchObject({ g_app_dose_unit: "%", g_crop_eppo: ["SEEDX"] })
    })
  })

  it("should have the targets, and other targets go in the note", async () => {
    await withSetup(async (setup) => {
      const { tx, useIds } = setup
      const values = { g_id_use: useIds.liter, g_app_target: ["Zwam", "Bladluis"] }
      expect(await getCause(addOne(setup, values))).toContain("g_app_target_note")
      const id = await addOne(setup, { ...values, g_app_target: [], g_app_target_note: "Luis" })
      expect(await read(tx, id)).toMatchObject({ g_app_target: null, g_app_target_note: "Luis" })
    })
  })

  it("can be missing, or have a lower maximum than the dose", async () => {
    await withSetup(async (setup) => {
      const { tx, useIds } = setup
      const values = { g_app_dose: 100, g_app_dose_unit: "L/ha", g_app_target: ["Bladluis"] }
      expect(await read(tx, await addOne(setup, values))).toMatchObject({
        ...values,
        g_id_use: null,
        // Without a use, all links of the crop count
        g_crop_eppo: ["SEEDX", "SOLTU"],
      })
      const high = await addOne(setup, { g_id_use: useIds.liter, g_app_dose: 100 })
      expect((await read(tx, high)).g_app_dose).toBe(100)
    })
  })
})

describe("the treated area", () => {
  it("should be the field, the area or the zone within the field", async () => {
    await withSetup(async (setup) => {
      const { tx, b_id } = setup
      const getArea = async (values: Partial<CropProtectionApplicationInput>) =>
        (await read(tx, await addOne(setup, values))).g_app_area_treated ?? 0

      const whole = await getArea({})
      expect(whole).toBeCloseTo(3.05, 1)
      expect(await getArea({ g_app_area: 1.5 })).toBe(1.5)
      expect(await getArea({ g_app_area: 50 })).toBe(whole)
      const quarter = createSquare(5.3, 0.001)
      expect(await getArea({ g_app_geometry_zone: quarter })).toBeCloseTo(whole / 4, 1)
      // Half of this zone is west of the field
      expect(await getArea({ g_app_geometry_zone: createSquare(5.299, 0.002) })).toBeCloseTo(
        whole / 2,
        1,
      )
      await getArea({ g_app_geometry_zone: quarter, g_app_date: new Date("2026-06-20") })

      const zones = await getCropProtectionZonesForField(tx, principal_id, b_id)
      expect(zones).toHaveLength(2)
      expect(zones[0]).toMatchObject({
        g_app_geometry_zone: { type: "MultiPolygon", coordinates: [quarter.coordinates] },
        last_used: new Date("2026-06-20"),
        usage_count: 2,
      })
      expect(await getCropProtectionZonesForField(tx, principal_id, b_id, 1)).toHaveLength(1)
    })
  })
})

describe("reading the records", () => {
  it("should give the newest first, within the period", async () => {
    await withSetup(async (setup) => {
      const { tx, b_id } = setup
      for (const day of ["2026-06-10", "2026-07-10", "2026-05-10"]) {
        await addOne(setup, { g_app_date: new Date(day) })
      }
      const getDays = (records: { g_app_date: Date }[]) =>
        records.map(({ g_app_date }) => g_app_date.toISOString().slice(0, 10))
      const period = { start: new Date("2026-06-01"), end: new Date("2026-07-31") }
      expect(getDays(await getCropProtectionApplications(tx, principal_id, b_id))).toEqual([
        "2026-07-10",
        "2026-06-10",
        "2026-05-10",
      ])
      for (const records of [
        await getCropProtectionApplications(tx, principal_id, b_id, period),
        await getCropProtectionApplicationsForFarm(tx, principal_id, b_id_farm, period),
      ]) {
        expect(getDays(records)).toEqual(["2026-07-10", "2026-06-10"])
      }
    })
  })

  it("should follow a change of the crop of the cultivation", async () => {
    await withSetup(async (setup) => {
      const { tx, b_lu } = setup
      const id = await addOne(setup)
      await updateCultivation(tx, principal_id, b_lu, WHEAT)
      expect(await read(tx, id)).toMatchObject({ b_lu, b_lu_catalogue: WHEAT, g_crop_eppo: [] })
    })
  })
})

describe("changing a record", () => {
  const update = (
    tx: FdmType,
    id: string,
    changes: Parameters<typeof updateCropProtectionApplication>[3],
  ) => updateCropProtectionApplication(tx, principal_id, id, changes)

  it("should change the given values only, and only of this record", async () => {
    await withSetup(async (setup) => {
      const { tx, b_id, first, useIds } = setup
      const row = {
        b_id,
        g_id_catalogue: first,
        g_id_use: useIds.liter,
        g_app_date: june,
        g_app_dose: 0.6,
        g_app_start: "21:30",
        g_app_water: 300,
        g_app_target: ["Zwam"],
        g_app_geometry_zone: createSquare(5.3, 0.001),
      }
      const [id, other] = await addCropProtectionApplications(tx, principal_id, [row, row])
      const [before, otherBefore] = [await read(tx, id), await read(tx, other)]

      await update(tx, id, { g_app_dose: 0.5, g_app_water: null })
      expect(await read(tx, id)).toEqual({
        ...before,
        g_app_dose: 0.5,
        g_app_water: null,
        updated: expect.any(Date),
      })
      expect(await read(tx, other)).toEqual(otherBefore)

      await update(tx, id, { g_app_dose: null })
      expect(await read(tx, id)).toMatchObject({ g_app_dose: null, g_app_dose_unit: null })
    })
  })

  it("should check the result", async () => {
    await withSetup(async (setup) => {
      const { tx, second, useIds } = setup
      const id = await addOne(setup, {
        g_id_use: useIds.liter,
        g_app_dose: 0.6,
        g_app_area: 1,
      })
      const zone = createSquare(5.3, 0.001)
      expect(await getCause(update(tx, id, { g_app_geometry_zone: zone }))).toContain("both be set")
      await update(tx, id, { g_app_geometry_zone: zone, g_app_area: null })

      const outside = { g_app_geometry_zone: createSquare(5.31, 0.001) }
      expect(await getCause(update(tx, id, outside))).toContain("outside the field")

      // Another product needs its own use, and another unit a new dose
      expect(await getCause(update(tx, id, { g_id_catalogue: second }))).toContain("not belong")
      expect(await getCause(update(tx, id, { g_id_use: useIds.other }))).toContain("kg/ha")
      await update(tx, id, { g_id_use: useIds.other, g_app_dose: 2 })
      expect(await read(tx, id)).toMatchObject({ g_app_dose: 2, g_app_dose_unit: "kg/ha" })
      await update(tx, id, { g_id_catalogue: second, g_id_use: useIds.second, g_app_dose: 1 })
      expect(await read(tx, id)).toMatchObject({ g_name: "Tweede middel", g_app_dose_unit: "L/ha" })
    })
  })

  it("should keep the cultivation, or choose it again for another date", async () => {
    await withSetup(async (setup) => {
      const { tx, b_id, b_lu } = setup
      const previous = await addPotatoes(tx, b_id, "2025-04-15", "2025-09-20")
      const next = await addPotatoes(tx, b_id, "2027-04-15")
      const id = await addOne(setup)
      const getCultivation = async () => (await read(tx, id)).b_lu

      await update(tx, id, { g_app_date: new Date("2026-06-11") })
      expect(await getCultivation()).toBe(b_lu)
      await update(tx, id, { g_app_date: new Date("2025-06-11") })
      expect(await getCultivation()).toBe(previous)

      // The next crop was chosen on purpose, so it stays with a small change of the date
      await update(tx, id, { g_app_date: june, b_lu: next })
      await update(tx, id, { g_app_date: new Date("2026-06-11") })
      expect(await getCultivation()).toBe(next)
    })
  })

  it("should move to another field of the farm only", async () => {
    await withSetup(async (setup) => {
      const { tx } = setup
      const id = await addOne(setup)
      const field = await addSquareField(tx, principal_id, b_id_farm)
      expect(await getCause(update(tx, id, { b_id: field }))).toContain("none")
      const b_lu = await addPotatoes(tx, field)
      await update(tx, id, { b_id: field })
      expect(await read(tx, id)).toMatchObject({ b_id: field, b_lu })

      const otherFarm = await addFarm(tx, principal_id, "Other", createId(), "Street", "1234AB")
      const otherField = await addSquareField(tx, principal_id, otherFarm)
      expect(await getCause(update(tx, id, { b_id: otherField }))).toContain("another farm")
    })
  })
})

describe("removing a record", () => {
  it("should keep the other records of the treatment", async () => {
    await withSetup(async ({ tx, b_id, first }) => {
      const row = { b_id, g_id_catalogue: first, g_app_date: june }
      const [id, other] = await addCropProtectionApplications(tx, principal_id, [row, row])
      await removeCropProtectionApplication(tx, principal_id, id)
      const left = await tx
        .select({ g_app_id: schema.cropProtectionApplying.g_app_id })
        .from(schema.cropProtectionApplying)
        .where(eq(schema.cropProtectionApplying.b_id, b_id))
        .orderBy(asc(schema.cropProtectionApplying.g_app_id))
      expect(left).toEqual([{ g_app_id: other }])
      await expect(removeCropProtectionApplication(tx, principal_id, id)).rejects.toThrow()
    })
  })
})

describe("the permission", () => {
  it.each([
    ["nobody", null, false, false],
    ["a researcher", "researcher", true, false],
    ["an advisor", "advisor", true, true],
  ] as const)(
    "should follow the role on the farm for %s",
    async (_name, role, mayRead, mayWrite) => {
      await withSetup(async (setup) => {
        const { tx, b_id, first } = setup
        const user = createId()
        if (role) await grantRole(tx, "farm", role, b_id_farm, user)
        const id = await addOne(setup, { g_app_geometry_zone: createSquare(5.3, 0.001) })
        const row = { b_id, g_id_catalogue: first, g_app_date: june }

        const isAllowed = (promise: Promise<unknown>) =>
          promise.then(
            () => true,
            (error: Error) => {
              expect(error.message).toBe(
                "Principal does not have permission to perform this action",
              )
              return false
            },
          )
        expect(await isAllowed(getCropProtectionApplication(tx, user, id))).toBe(mayRead)
        expect(await isAllowed(getCropProtectionApplications(tx, user, b_id))).toBe(mayRead)
        expect(await isAllowed(getCropProtectionApplicationsForFarm(tx, user, b_id_farm))).toBe(
          mayRead,
        )
        expect(await isAllowed(getCropProtectionZonesForField(tx, user, b_id))).toBe(mayRead)
        expect(await isAllowed(addCropProtectionApplications(tx, user, [row]))).toBe(mayWrite)
        expect(
          await isAllowed(updateCropProtectionApplication(tx, user, id, { g_app_bbch: 12 })),
        ).toBe(mayWrite)
        expect(await isAllowed(removeCropProtectionApplication(tx, user, id))).toBe(mayWrite)
      })
    },
  )
})
