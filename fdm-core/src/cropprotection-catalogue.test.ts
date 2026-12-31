import type {
  CatalogueCropProtectionItem,
  CatalogueCropProtectionName,
  CatalogueCropProtectionUse,
} from "@nmi-agro/fdm-data"
import { getCropProtectionCatalogue } from "@nmi-agro/fdm-data"
import { asc, eq, inArray, sql } from "drizzle-orm"
import { beforeAll, beforeEach, describe, expect, inject, it } from "vitest"
import type { CropProtectionData } from "./cropprotection-catalogue"
import type { FdmType } from "./fdm.types"
import { syncCatalogues } from "./catalogues"
import { syncCropProtectionCatalogue, syncCropProtectionData } from "./cropprotection-catalogue"
import * as schema from "./db/schema"
import { createFdmServer } from "./fdm-server"
import { createId } from "./id"

const uses = schema.cropProtectionCatalogueUses
const products = schema.cropProtectionCatalogue

let fdm: FdmType
/** The source and the product get a new name in every test */
let source: CatalogueCropProtectionName
let id: string

beforeAll(async () => {
  fdm = createFdmServer(
    inject("host"),
    inject("port"),
    inject("user"),
    inject("password"),
    inject("database"),
  )
  await syncCatalogues(fdm)
}, 60_000)

beforeEach(() => {
  source = `test_${createId()}` as CatalogueCropProtectionName
  id = `${source}_1`
})

const withHash = <T extends object>(content: T) => ({ ...content, hash: JSON.stringify(content) })

/** A use on a label; the hash leaves out the key and the start of the label, as in fdm-data. */
function use(
  key: string,
  g_use_valid_from: string | null,
  changes: Partial<CatalogueCropProtectionUse> = {},
): CatalogueCropProtectionUse {
  return {
    ...withHash({
      g_use_crops: [{ name: "Testgewas", groups: ["Testgroep"], eppo: ["TESTX"] }],
      g_use_crop_purpose: null,
      g_use_targets: [{ name: "Testschimmel", eppo: null }],
      g_use_bbch_min: 0,
      g_use_bbch_max: 89,
      g_use_months: [11, 12, 1],
      g_use_dose_max: 0.75,
      g_use_dose_unit: "L/ha",
      g_use_applications_max_cultivation: 4,
      g_use_applications_max_12_months: null,
      g_use_dose_max_season: null,
      g_use_dose_max_season_unit: null,
      g_use_interval_min: 7,
      g_use_water_min: 187.5,
      g_use_water_max: 500,
      g_use_pre_harvest_interval: 3,
      g_use_remarks: null,
      g_use_restrictions: [],
      g_use_substance_max: null,
      ...changes,
    }),
    g_use_key: `${id}_${key}`,
    g_use_valid_from,
  }
}

function product(
  productUses: CatalogueCropProtectionUse[],
  changes: Partial<CatalogueCropProtectionItem> = {},
): CatalogueCropProtectionItem {
  return {
    ...withHash({
      g_id_catalogue: id,
      g_source: source,
      g_name: "Testmiddel",
      g_auth_number: "1",
      g_auth_type: "Regulier",
      g_outcome_types: ["Schimmelbestrijdingsmiddel"],
      g_auth_start: "2020-01-01",
      g_auth_expiry: "2030-12-31",
      g_auth_use_up_end: null,
      g_label_url: null,
      g_organic: null,
      substances: [
        {
          g_id_substance: "1",
          g_substance_name: "Teststof",
          g_substance_cas: null,
          g_substance_content: 75,
          g_substance_content_text: null,
          g_substance_content_unit: "G/L",
          g_substance_priority_hazardous: null,
          g_substance_organic: null,
        },
      ],
      ...changes,
    }),
    uses: productUses,
  }
}

/** Runs a test in a transaction that is undone, so the real catalogue in the database stays. */
async function undone(test: (tx: FdmType) => Promise<void>): Promise<void> {
  const undo = new Error("undo")
  await fdm
    .transaction(async (tx) => {
      await test(tx)
      throw undo
    })
    .catch((error: unknown) => {
      if (error !== undo) throw error
    })
}

const sync = async (
  tx: FdmType,
  version: number,
  sourceDate: string,
  catalogue: CatalogueCropProtectionItem[],
  changes: Partial<CropProtectionData> = {},
) => {
  await syncCropProtectionData(tx, {
    source,
    sourceDate,
    version,
    products: catalogue,
    cropLinks: [],
    areaRules: [],
    ...changes,
  })
}

/** The versions of the uses as "key dose: first day - last day", in the order of their dates. */
async function getVersions(tx: FdmType): Promise<string[]> {
  const rows = await tx
    .select()
    .from(uses)
    .where(eq(uses.g_id_catalogue, id))
    .orderBy(asc(uses.g_use_key), asc(uses.g_use_valid_from), asc(uses.g_use_valid_to))
  return rows.map((row) =>
    `${row.g_use_key.slice(id.length + 1)} ${row.g_use_dose_max}: ${row.g_use_valid_from} - ${row.g_use_valid_to ?? ""}`.trim(),
  )
}

describe("versions of a use", () => {
  const firstLabel = "2024-07-17"
  const newLabel = "2027-09-01"

  it("should change nothing in a second run", async () => {
    await undone(async (tx) => {
      const catalogue = [product([use("A", firstLabel), use("B", firstLabel)])]
      await sync(tx, 1, "2026-12-24", catalogue)
      const before = await tx.select().from(uses).where(eq(uses.g_id_catalogue, id))
      await sync(tx, 1, "2026-12-24", catalogue)
      expect(await tx.select().from(uses).where(eq(uses.g_id_catalogue, id))).toEqual(before)
      expect(await getVersions(tx)).toEqual(["A 0.75: 2024-07-17 -", "B 0.75: 2024-07-17 -"])
      const [row] = await tx.select().from(products).where(eq(products.g_id_catalogue, id))
      expect(row.updated).toBeNull()
    })
  })

  it("should add a version only for the uses that changed on a new label", async () => {
    await undone(async (tx) => {
      await sync(tx, 1, "2026-12-24", [product([use("A", firstLabel), use("B", firstLabel)])])
      await sync(tx, 2, "2027-10-01", [
        product([use("A", newLabel, { g_use_dose_max: 0.5 }), use("B", newLabel)]),
      ])
      expect(await getVersions(tx)).toEqual([
        "A 0.75: 2024-07-17 - 2027-08-31",
        "A 0.5: 2027-09-01 -",
        "B 0.75: 2024-07-17 -",
      ])
      const [row] = await tx.select().from(products).where(eq(products.g_id_catalogue, id))
      expect(row.g_label_start).toBe(newLabel)
    })
  })

  it("should replace a version from its first day when the same label is corrected", async () => {
    await undone(async (tx) => {
      await sync(tx, 1, "2026-12-24", [product([use("A", firstLabel, { g_use_dose_max: 14 })])])
      const [wrong] = await tx.select().from(uses).where(eq(uses.g_id_catalogue, id))
      // The use did not change on the new label, so its version keeps the first start
      await sync(tx, 2, "2027-10-01", [product([use("A", newLabel, { g_use_dose_max: 14 })])])
      await sync(tx, 3, "2027-10-01", [product([use("A", newLabel, { g_use_dose_max: 0.14 })])])
      expect(await getVersions(tx)).toEqual([
        "A 14: 2024-07-17 - 2024-07-16",
        "A 0.14: 2024-07-17 -",
      ])
      // An application can still point to the wrong version
      expect(await tx.select().from(uses).where(eq(uses.g_id_use, wrong.g_id_use))).toHaveLength(1)
    })
  })

  it("should close a use that is not on the new label", async () => {
    await undone(async (tx) => {
      await sync(tx, 1, "2026-12-24", [product([use("A", firstLabel), use("B", firstLabel)])])
      await sync(tx, 2, "2027-10-01", [product([use("A", newLabel)])])
      expect(await getVersions(tx)).toEqual([
        "A 0.75: 2024-07-17 -",
        "B 0.75: 2024-07-17 - 2027-08-31",
      ])
    })
  })

  it("should replace a use that a correction splits", async () => {
    await undone(async (tx) => {
      await sync(tx, 1, "2026-12-24", [product([use("A", firstLabel)])])
      await sync(tx, 2, "2026-12-24", [product([use("A_1", firstLabel), use("A_2", firstLabel)])])
      expect(await getVersions(tx)).toEqual([
        "A 0.75: 2024-07-17 - 2024-07-16",
        "A_1 0.75: 2024-07-17 -",
        "A_2 0.75: 2024-07-17 -",
      ])
    })
  })

  it("should add a version for a use that returns, after the last one ended", async () => {
    await undone(async (tx) => {
      const catalogue = [product([use("A", firstLabel)])]
      await sync(tx, 1, "2026-12-24", catalogue)
      await sync(tx, 2, "2027-02-01", [])
      expect(await getVersions(tx)).toEqual(["A 0.75: 2024-07-17 - 2027-01-31"])
      await sync(tx, 3, "2027-03-01", catalogue)
      expect(await getVersions(tx)).toEqual([
        "A 0.75: 2024-07-17 - 2027-01-31",
        "A 0.75: 2027-02-01 -",
      ])
    })
  })

  it("should not count a version that never applied when a use returns", async () => {
    await undone(async (tx) => {
      const [a, b] = [use("A", firstLabel), use("B", firstLabel)]
      await sync(tx, 1, "2026-12-24", [product([a, b])])
      await sync(tx, 2, "2026-12-24", [product([a])])
      await sync(tx, 3, "2026-12-24", [product([a, b])])
      expect(await getVersions(tx)).toEqual([
        "A 0.75: 2024-07-17 -",
        "B 0.75: 2024-07-17 - 2024-07-16",
        "B 0.75: 2024-07-17 -",
      ])
    })
  })

  it("should ignore older data, also with the same download date", async () => {
    await undone(async (tx) => {
      const wrong = [product([use("A", firstLabel, { g_use_dose_max: 14 })])]
      await sync(tx, 1, "2026-12-24", wrong)
      await sync(tx, 2, "2026-12-24", [product([use("A", firstLabel)])])
      const versions = await getVersions(tx)
      await sync(tx, 1, "2026-12-24", wrong)
      expect(await getVersions(tx)).toEqual(versions)
      const syncing = schema.cropProtectionCatalogueSyncing
      const [row] = await tx.select().from(syncing).where(eq(syncing.g_source, source))
      expect(row).toMatchObject({ g_source_date: "2026-12-24", g_source_version: 2 })
    })
  })

  it.each([
    ["withdrawn before its end date", "2027-02-01", "2030-12-31", null, "2027-01-31"],
    ["without an end date", "2027-02-01", null, null, "2027-01-31"],
    ["that a correction removes", "2026-12-24", "2030-12-31", null, "2024-07-16"],
    ["that ended and that a correction removes", "2026-12-24", "2026-06-30", null, "2024-07-16"],
    ["with a normal end", "2027-02-01", "2026-12-31", null, "2026-12-31"],
    ["in its period to use up stocks", "2027-02-01", "2026-12-31", "2027-06-30", "2027-01-31"],
  ])(
    "should keep a product %s",
    async (_, sourceDate, g_auth_expiry, g_auth_use_up_end, lastDay) => {
      await undone(async (tx) => {
        const item = product([use("A", firstLabel)], { g_auth_expiry, g_auth_use_up_end })
        await sync(tx, 1, "2026-12-24", [item])
        await sync(tx, 2, sourceDate, [])
        await sync(tx, 2, sourceDate, [])
        expect(await getVersions(tx)).toEqual([`A 0.75: 2024-07-17 - ${lastDay}`])
        expect(
          await tx.select().from(products).where(eq(products.g_id_catalogue, id)),
        ).toHaveLength(1)
      })
    },
  )

  it("should use the start of the authorisation for a label without a start", async () => {
    await undone(async (tx) => {
      const item = product([use("A", null)], { g_auth_number: null, g_auth_expiry: null })
      await sync(tx, 1, "2026-12-24", [item])
      expect(await getVersions(tx)).toEqual(["A 0.75: 2020-01-01 -"])
    })
  })
})

describe("content of the catalogue", () => {
  it("should replace the substances of a product that changed", async () => {
    await undone(async (tx) => {
      const item = product([use("A", "2024-07-17")])
      const [substance] = item.substances
      await sync(tx, 1, "2026-12-24", [{ ...item, substances: [substance, substance] }])
      const table = schema.cropProtectionCatalogueSubstances
      const read = async () => await tx.select().from(table).where(eq(table.g_id_catalogue, id))
      expect(await read()).toHaveLength(2)
      expect((await read())[0].g_substance_priority_hazardous).toBeNull()

      await sync(tx, 2, "2026-12-24", [
        product(item.uses, { g_name: "Andere naam", substances: [substance] }),
      ])
      expect(await read()).toHaveLength(1)
      const [row] = await tx.select().from(products).where(eq(products.g_id_catalogue, id))
      expect(row.g_name).toBe("Andere naam")
      expect(row.updated).not.toBeNull()
    })
  })

  it("should store the same lists once, and keep the restrictions", async () => {
    await undone(async (tx) => {
      const g_use_restrictions = [
        {
          category: "Grondwater",
          location: "in Nederland",
          type: "condition" as const,
          start: "09-01",
          end: "02-29",
          sentence: "Niet gebruiken van 1 september tot 1 maart.",
        },
        {
          category: "Grondwater",
          location: "in Nederland",
          type: "condition" as const,
          start: null,
          end: null,
          sentence: "Lees het etiket.",
        },
      ]
      await sync(tx, 1, "2026-12-24", [
        product([use("A", "2024-07-17"), use("B", "2024-07-17", { g_use_restrictions })]),
      ])
      const [a, b] = await tx
        .select()
        .from(uses)
        .where(eq(uses.g_id_catalogue, id))
        .orderBy(asc(uses.g_use_key))
      expect(a.g_id_use_crops).toBe(b.g_id_use_crops)
      expect(a.g_id_use_targets).toBe(b.g_id_use_targets)
      expect(a.g_use_water_min).toBe(187.5)
      expect(a.g_use_months).toEqual([11, 12, 1])

      const table = schema.cropProtectionCatalogueUseRestrictions
      const restrictions = await tx
        .select()
        .from(table)
        .where(inArray(table.g_id_use, [a.g_id_use, b.g_id_use]))
      expect(restrictions.map((row) => [row.g_id_use, row.g_use_restriction_end])).toEqual(
        expect.arrayContaining([
          [b.g_id_use, "02-29"],
          [b.g_id_use, null],
        ]),
      )
      expect(restrictions).toHaveLength(2)
    })
  })

  it("should replace the crop links and the area rules", async () => {
    await undone(async (tx) => {
      const link = {
        b_lu_catalogue: "nl_233",
        g_crop_label_term: "Testgewas",
        g_crop_label_group: "Testgroep",
        g_crop_label_purpose: null,
        g_crop_eppo: null,
        checked: true,
      }
      const rule = {
        g_rule_source: "national",
        g_area_type: "groundwater_protection_area" as const,
        g_rule_type: "ban_substances" as const,
        g_rule_substances: null,
        g_rule_url: "https://example.com",
        g_rule_valid_from: "2024-01-01",
        g_rule_valid_to: null,
      }
      await sync(tx, 1, "2026-12-24", [], { cropLinks: [link], areaRules: [rule] })
      const links = await tx.select().from(schema.cropProtectionCrops)
      const rules = await tx.select().from(schema.cropProtectionAreaRules)
      expect(links).toMatchObject([{ g_crop_label_term: "Testgewas", g_crop_checked: true }])
      expect(rules).toMatchObject([{ g_rule_substances: null }])

      // The same content keeps the same rows
      await sync(tx, 2, "2026-12-24", [], { cropLinks: [link], areaRules: [rule] })
      expect(await tx.select().from(schema.cropProtectionCrops)).toEqual(links)
      expect(await tx.select().from(schema.cropProtectionAreaRules)).toEqual(rules)
    })
  })

  it("should store nothing when one part fails", async () => {
    await undone(async (tx) => {
      const twice = [product([use("A", "2024-07-17"), use("A", "2024-07-17")])]
      await expect(sync(tx, 1, "2026-12-24", twice)).rejects.toThrow(
        "Exception for syncCropProtectionData",
      )
      expect(await tx.select().from(products).where(eq(products.g_id_catalogue, id))).toHaveLength(
        0,
      )
    })
  })
})

describe("the catalogue of fdm-data", () => {
  it("should have every product and use, with its crops", async () => {
    const catalogue = await getCropProtectionCatalogue("ctgb")
    const current = await fdm
      .select({ g_use_key: uses.g_use_key, hash: uses.hash })
      .from(uses)
      .innerJoin(products, eq(products.g_id_catalogue, uses.g_id_catalogue))
      .where(sql`${products.g_source} = 'ctgb' and ${uses.g_use_valid_to} is null`)
    const hashes = new Map(current.map((row) => [row.g_use_key, row.hash]))
    const catalogueUses = catalogue.flatMap((item) => item.uses)
    expect(catalogueUses.filter((item) => hashes.get(item.g_use_key) !== item.hash)).toEqual([])

    const dagonis = catalogue.find((item) => item.g_name === "Dagonis")
    const potato = dagonis?.uses.find((item) => item.g_use_key === "ctgb_14709_WG 01")
    const crops = await fdm
      .select({ name: schema.cropProtectionLabelCrops.g_label_crop_name })
      .from(uses)
      .innerJoin(
        schema.cropProtectionCatalogueUseCrops,
        eq(uses.g_id_use_crops, schema.cropProtectionCatalogueUseCrops.g_id_use_crops),
      )
      .innerJoin(
        schema.cropProtectionLabelCrops,
        sql`${schema.cropProtectionLabelCrops.g_id_label_crop} = any(${schema.cropProtectionCatalogueUseCrops.g_id_label_crops})`,
      )
      .where(sql`${uses.g_use_key} = 'ctgb_14709_WG 01' and ${uses.g_use_valid_to} is null`)
    expect(crops.map(({ name }) => name).sort()).toEqual(
      potato?.g_use_crops.map(({ name }) => name).sort(),
    )
  })

  it("should change nothing in a second run", async () => {
    const read = async () =>
      await fdm
        .select({ g_id_use: uses.g_id_use, updated: uses.updated })
        .from(uses)
        .orderBy(asc(uses.g_id_use))
    const before = await read()
    await syncCropProtectionCatalogue(fdm)
    expect(await read()).toEqual(before)
  })
})
