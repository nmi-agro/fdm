import type {
  CatalogueCropProtectionItem,
  CatalogueCropProtectionName,
  CatalogueCropProtectionUse,
  CropProtectionAreaRuleItem,
  CropProtectionCropLinkItem,
} from "@nmi-agro/fdm-data"
import { beforeAll, beforeEach, describe, expect, inject, it } from "vitest"
import type { FdmType } from "./fdm.types"
import { enableCultivationCatalogue } from "./catalogues"
import {
  CropProtectionCultivationError,
  getCropProtectionAreaRulesForField,
  getCropProtectionCatalogueSyncDate,
  getCropProtectionProductsFromCatalogue,
  getCropProtectionUses,
} from "./cropprotection"
import { syncCropProtectionData } from "./cropprotection-catalogue"
import { createTestProduct, createTestUse, runUndone } from "./cropprotection.test-helpers"
import { addCultivation } from "./cultivation"
import { addFarm } from "./farm"
import { createFdmServer } from "./fdm-server"
import { addField } from "./field"
import { createId } from "./id"

const POTATO = "nl_2014"
const WHEAT = "nl_233"
const label = "2024-07-17"
const june = new Date("2026-06-10")

let fdm: FdmType
let principal_id: string
let b_id_farm: string
/** The source and the product get a new name in every test */
let source: CatalogueCropProtectionName
let id: string

async function addTestField(on: FdmType): Promise<string> {
  const [x, y] = [5.3, 52]
  return await addField(
    on,
    principal_id,
    b_id_farm,
    "Field",
    createId(),
    {
      type: "Polygon",
      coordinates: [
        [
          [x, y],
          [x + 0.002, y],
          [x + 0.002, y + 0.002],
          [x, y + 0.002],
          [x, y],
        ],
      ],
    },
    new Date("2020-01-01"),
    "nl_01",
  )
}

beforeAll(async () => {
  fdm = createFdmServer(
    inject("host"),
    inject("port"),
    inject("user"),
    inject("password"),
    inject("database"),
  )
  principal_id = createId()
  b_id_farm = await addFarm(fdm, principal_id, "Farm", createId(), "Street", "1234AB")
  await enableCultivationCatalogue(fdm, principal_id, b_id_farm, "brp")
})

beforeEach(() => {
  source = `test_${createId()}` as CatalogueCropProtectionName
  id = `${source}_1`
})

const undone = (test: (tx: FdmType) => Promise<void>) => runUndone(fdm, test)

const use = (
  key: string,
  g_use_valid_from: string | null = label,
  changes?: Partial<CatalogueCropProtectionUse>,
) => createTestUse(`${id}_${key}`, g_use_valid_from, changes)

const product = (
  uses: CatalogueCropProtectionUse[],
  changes?: Partial<CatalogueCropProtectionItem>,
) => createTestProduct(id, source, uses, changes)

const link = (
  b_lu_catalogue: string,
  changes: Partial<CropProtectionCropLinkItem> = {},
): CropProtectionCropLinkItem => ({
  b_lu_catalogue,
  g_crop_label_term: "Testgewas",
  g_crop_label_group: "Testgroep",
  g_crop_label_purpose: null,
  g_crop_eppo: null,
  checked: true,
  ...changes,
})

/** Replaces the crop links of the real catalogue, so only the made-up products are found. */
async function sync(
  tx: FdmType,
  products: CatalogueCropProtectionItem[],
  {
    version = 1,
    sourceDate = "2026-12-24",
    cropLinks = [link(POTATO)],
    areaRules = [],
  }: {
    version?: number
    sourceDate?: string
    cropLinks?: CropProtectionCropLinkItem[]
    areaRules?: CropProtectionAreaRuleItem[]
  } = {},
): Promise<void> {
  await syncCropProtectionData(tx, { source, sourceDate, version, products, cropLinks, areaRules })
}

/**
 * The found uses of the made-up product as "key dose", without the name of the product. Before a crop,
 * the real products for bare land are found too.
 */
async function find(tx: FdmType, b_id: string, date: Date, b_lu?: string): Promise<string[]> {
  const products = await getCropProtectionProductsFromCatalogue(tx, principal_id, b_id, date, b_lu)
  return products
    .filter((row) => row.g_id_catalogue === id)
    .flatMap(({ uses }) => uses)
    .map((row) => `${row.g_use_key.slice(id.length + 1)} ${row.g_use_dose_max}`)
}

const addPotatoes = (tx: FdmType, b_id: string, start = "2026-04-15", end?: string) =>
  addCultivation(tx, principal_id, POTATO, b_id, new Date(start), end ? new Date(end) : undefined)

describe("the cultivation that is treated", () => {
  const catalogue = () => [
    product([
      use("POTATO"),
      use("WHEAT", label, { g_use_crops: [{ name: "Tarwe", groups: ["Granen"], eppo: [] }] }),
    ]),
  ]
  const cropLinks = [
    link(POTATO),
    link(WHEAT, { g_crop_label_term: "Tarwe", g_crop_label_group: "Granen" }),
  ]
  const addWheat = (tx: FdmType, b_id: string, start: string, end?: string) =>
    addCultivation(tx, principal_id, WHEAT, b_id, new Date(start), end ? new Date(end) : undefined)

  const getProblem = async (promise: Promise<unknown>) => {
    const error = await promise.then(
      () => null,
      (reason: Error) => reason.cause,
    )
    return error instanceof CropProtectionCultivationError ? error.problem : error
  }

  it("should be the one on the field, on its first and last day too", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await sync(tx, catalogue(), { cropLinks })
      await addWheat(tx, b_id, "2025-10-20", "2026-04-14")
      await addPotatoes(tx, b_id, "2026-04-15", "2026-09-20")

      expect(await find(tx, b_id, new Date("2026-04-14T21:59:00Z"))).toEqual(["WHEAT 0.75"])
      expect(await find(tx, b_id, new Date("2026-04-14T22:00:00Z"))).toEqual(["POTATO 0.75"])
      expect(await find(tx, b_id, new Date("2026-09-20T20:00:00Z"))).toEqual(["POTATO 0.75"])
    })
  })

  it("should be the next one when there is no crop on the field", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await sync(tx, catalogue(), { cropLinks })
      await addWheat(tx, b_id, "2026-10-20")
      await addPotatoes(tx, b_id, "2026-04-15", "2026-09-20")
      expect(await find(tx, b_id, new Date("2026-03-01"))).toEqual(["POTATO 0.75"])
      expect(await find(tx, b_id, new Date("2026-10-01"))).toEqual(["WHEAT 0.75"])
    })
  })

  it("should be refused when there is no current or later one", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await sync(tx, catalogue(), { cropLinks })
      expect(await getProblem(find(tx, b_id, june))).toBe("none")
      await addPotatoes(tx, b_id, "2026-04-15", "2026-09-20")
      expect(await getProblem(find(tx, b_id, new Date("2026-09-21")))).toBe("none")
    })
  })

  it("should be given when there are several", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await sync(tx, catalogue(), { cropLinks })
      const potatoes = await addPotatoes(tx, b_id)
      const wheat = await addWheat(tx, b_id, "2026-05-01")
      expect(await getProblem(find(tx, b_id, june))).toBe("several")
      expect(await find(tx, b_id, june, potatoes)).toEqual(["POTATO 0.75"])
      expect(await find(tx, b_id, june, wheat)).toEqual(["WHEAT 0.75"])
    })
  })

  it("should be on this field and not ended, but may start later", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      const otherField = await addTestField(tx)
      await sync(tx, catalogue(), { cropLinks })
      const wheat = await addWheat(tx, b_id, "2025-10-20", "2026-04-14")
      const potatoes = await addPotatoes(tx, b_id)
      expect(await find(tx, b_id, new Date("2026-04-01"), potatoes)).toEqual(["POTATO 0.75"])
      expect(await getProblem(find(tx, b_id, june, wheat))).toBe("ended")
      expect(await getProblem(find(tx, otherField, june, potatoes))).toBe("not_on_field")
    })
  })

  it("should also show the uses for bare land before its first day", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      const bareLand = {
        name: "Tijdelijk onbeteeld land",
        groups: ["Onbeteeld terrein", "Tijdelijk onbeteeld terrein"],
        eppo: [],
      }
      const potato = { name: "Testgewas", groups: ["Testgroep"], eppo: [] }
      await sync(tx, [
        product([
          use("BARE", label, { g_use_crops: [bareLand] }),
          use("BOTH", label, { g_use_crops: [bareLand, potato] }),
          use("POTATO"),
        ]),
      ])
      await addPotatoes(tx, b_id)

      const before = await getCropProtectionUses(tx, principal_id, b_id, id, new Date("2026-04-14"))
      expect(before.map((row) => row.g_use_bare_land)).toEqual([true, false, false])
      expect(await find(tx, b_id, new Date("2026-04-15"))).toEqual(["BOTH 0.75", "POTATO 0.75"])
    })
  })
})

describe("the version of a use", () => {
  it("should be the one on the label of the date", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await addPotatoes(tx, b_id, "2024-04-15")
      await sync(tx, [product([use("A")])])
      await sync(tx, [product([use("A", "2026-06-10", { g_use_dose_max: 0.5 })])], { version: 2 })
      expect(await find(tx, b_id, new Date("2026-06-09"))).toEqual(["A 0.75"])
      expect(await find(tx, b_id, june)).toEqual(["A 0.5"])
    })
  })

  it("should not be one that a correction replaced", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await addPotatoes(tx, b_id, "2024-04-15")
      await sync(tx, [product([use("A", label, { g_use_dose_max: 14 })])])
      await sync(tx, [product([use("A", label, { g_use_dose_max: 0.14 })])], { version: 2 })
      for (const date of ["2024-05-01", "2024-07-16", "2024-07-17", "2026-06-10"]) {
        expect(await find(tx, b_id, new Date(date))).toEqual(["A 0.14"])
      }
    })
  })

  it("should be the first label that is known for an earlier date", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await addPotatoes(tx, b_id, "2024-04-15")
      await sync(tx, [product([use("A")])])
      // B is new on a later label, so it does not apply to earlier dates
      await sync(
        tx,
        [
          product([
            use("A", "2026-01-01", { g_use_dose_max: 0.5 }),
            use("B", "2026-01-01", { g_use_dose_max: 0.5 }),
          ]),
        ],
        { version: 2 },
      )
      expect(await find(tx, b_id, new Date("2024-05-01"))).toEqual(["A 0.75"])
      expect(await find(tx, b_id, june)).toEqual(["A 0.5", "B 0.5"])

      const uses = await getCropProtectionUses(tx, principal_id, b_id, id, new Date("2024-05-01"))
      expect(uses.map((row) => row.g_use_valid_from)).toEqual([label])
    })
  })

  it("should not exist after the use left the label", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await addPotatoes(tx, b_id, "2024-04-15")
      await sync(tx, [product([use("A"), use("B")])])
      await sync(tx, [product([use("A", "2026-01-01")])], { version: 2 })
      expect(await find(tx, b_id, new Date("2025-12-31"))).toEqual(["A 0.75", "B 0.75"])
      expect(await find(tx, b_id, new Date("2026-01-01"))).toEqual(["A 0.75"])
    })
  })
})

describe("the products of a cultivation", () => {
  it.each([
    ["the last day of the authorisation", { g_auth_expiry: "2026-06-10" }, 1],
    ["the day after the authorisation", { g_auth_expiry: "2026-06-09" }, 0],
    [
      "the period to use up stocks",
      { g_auth_expiry: "2026-01-01", g_auth_use_up_end: "2026-06-10" },
      1,
    ],
    [
      "the day after the period to use up stocks",
      { g_auth_expiry: "2026-01-01", g_auth_use_up_end: "2026-06-09" },
      0,
    ],
    ["the first day of the authorisation", { g_auth_start: "2026-06-10" }, 1],
    ["the day before the authorisation", { g_auth_start: "2026-06-11" }, 0],
    ["no dates, as for a basic substance", { g_auth_start: null, g_auth_expiry: null }, 1],
  ] as const)("should follow the authorisation: %s", async (_name, changes, count) => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await addPotatoes(tx, b_id)
      await sync(tx, [product([use("A")], changes)])
      expect(await find(tx, b_id, june)).toHaveLength(count)
    })
  })

  it("should follow the purpose of the use and all links of the crop", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await addPotatoes(tx, b_id)
      const purposes = [null, "seed", "propagation", "production_and_propagation"] as const
      const catalogue = [
        product([
          ...purposes.map((g_use_crop_purpose) =>
            use(`${g_use_crop_purpose ?? "normal"}`, label, { g_use_crop_purpose }),
          ),
          // The same name in another group is another crop
          use("other", label, {
            g_use_crops: [{ name: "Testgewas", groups: ["Bomen"], eppo: [] }],
          }),
        ]),
      ]
      const findFor = async (version: number, cropLinks: CropProtectionCropLinkItem[]) => {
        await sync(tx, catalogue, { version, cropLinks })
        return await find(tx, b_id, june)
      }

      const seed = link(POTATO, { g_crop_label_purpose: "seed" })
      const propagation = link(POTATO, { g_crop_label_purpose: "propagation" })
      expect(await findFor(1, [link(POTATO)])).toEqual([
        "normal 0.75",
        "production_and_propagation 0.75",
      ])
      expect(await findFor(2, [seed])).toEqual(["seed 0.75"])
      expect(await findFor(3, [link(POTATO), propagation])).toEqual([
        "normal 0.75",
        "production_and_propagation 0.75",
        "propagation 0.75",
      ])
      expect(
        await findFor(4, [link(POTATO, { g_crop_label_term: null, g_crop_label_group: null })]),
      ).toEqual([])
      expect(await findFor(5, [])).toEqual([])
    })
  })

  it("should have the substances and restrictions, and the targets of one product", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await addPotatoes(tx, b_id)
      const g_use_targets = ["Zwam", "Aaltje", "Mijt"].map((name) => ({ name, eppo: null }))
      const g_use_restrictions = [
        {
          category: "Grondwater",
          location: "in grondwaterbeschermingsgebieden",
          type: "ban" as const,
          start: "01-01",
          end: "12-31",
          sentence: "Niet gebruiken in grondwaterbeschermingsgebieden.",
        },
      ]
      await sync(tx, [product([use("A", label, { g_use_targets, g_use_restrictions }), use("B")])])

      const [found] = await getCropProtectionProductsFromCatalogue(tx, principal_id, b_id, june)
      expect(found).toMatchObject({ g_id_catalogue: id, g_name: "Testmiddel" })
      expect(found.substances).toEqual([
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
      ])
      expect(found.uses.map(({ restrictions }) => restrictions)).toEqual([
        [
          {
            g_use_restriction_category: "Grondwater",
            g_use_restriction_location: "in grondwaterbeschermingsgebieden",
            g_use_restriction_type: "ban",
            g_use_restriction_start: "01-01",
            g_use_restriction_end: "12-31",
            g_use_restriction_sentence: "Niet gebruiken in grondwaterbeschermingsgebieden.",
          },
        ],
        [],
      ])

      const uses = await getCropProtectionUses(tx, principal_id, b_id, id, june)
      expect(uses.map(({ targets: _targets, ...rest }) => rest)).toEqual(found.uses)
      expect(uses[0].targets.map((row) => row.g_label_target_name)).toEqual([
        "Zwam",
        "Aaltje",
        "Mijt",
      ])
      expect(await getCropProtectionUses(tx, principal_id, b_id, "unknown", june)).toEqual([])
    })
  })

  it("should be found in the catalogue of fdm-data", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await addPotatoes(tx, b_id)
      const products = await getCropProtectionProductsFromCatalogue(tx, principal_id, b_id, june)
      const dagonis = products.find((row) => row.g_id_catalogue === "ctgb_14709")
      expect(dagonis?.g_name).toBe("Dagonis")
      expect(dagonis?.uses).toMatchObject([
        { g_use_key: "ctgb_14709_WG 01", g_use_dose_max: 0.75, g_use_dose_unit: "L/ha" },
      ])
      expect(products.length).toBeGreaterThan(200)
    })
  })
})

describe("the area rules and the date of the catalogue", () => {
  it("should give the rules that apply on the date", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      const rule: CropProtectionAreaRuleItem = {
        g_rule_source: "national",
        g_area_type: "groundwater_protection_area",
        g_rule_type: "ban_substances",
        g_rule_substances: null,
        g_rule_url: "https://example.com",
        g_rule_valid_from: "2024-01-01",
        g_rule_valid_to: "2026-06-10",
      }
      const { g_rule_valid_to: _end, ...notice } = rule
      await sync(tx, [], {
        areaRules: [
          rule,
          {
            ...notice,
            g_area_type: "water_extraction_area",
            g_rule_type: "notice",
            g_rule_valid_to: null,
          },
        ],
      })
      const getTypes = async (date: string) =>
        (await getCropProtectionAreaRulesForField(tx, principal_id, b_id, new Date(date))).map(
          (row) => row.g_rule_type,
        )
      expect(await getTypes("2023-12-31T22:59:00Z")).toEqual([])
      expect(await getTypes("2023-12-31T23:00:00Z")).toEqual(["ban_substances", "notice"])
      expect(await getTypes("2026-06-10")).toEqual(["ban_substances", "notice"])
      expect(await getTypes("2026-06-11")).toEqual(["notice"])
      const [first] = await getCropProtectionAreaRulesForField(tx, principal_id, b_id, june)
      expect(first).toMatchObject(rule)
    })
  })

  it("should give the day of the download", async () => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      expect(await getCropProtectionCatalogueSyncDate(tx, principal_id, b_id)).toMatch(
        /^\d{4}-\d{2}-\d{2}$/,
      )
    })
  })
})

describe("the permission", () => {
  it.each([
    ["products", getCropProtectionProductsFromCatalogue],
    [
      "uses",
      (tx: FdmType, principal: string, b_id: string, date: Date) =>
        getCropProtectionUses(tx, principal, b_id, "ctgb_14709", date),
    ],
    ["area rules", getCropProtectionAreaRulesForField],
    ["sync date", getCropProtectionCatalogueSyncDate],
  ])("should be needed for the %s", async (_name, read) => {
    await undone(async (tx) => {
      const b_id = await addTestField(tx)
      await addPotatoes(tx, b_id)
      await expect(read(tx, createId(), b_id, june)).rejects.toThrow(
        "Principal does not have permission to perform this action",
      )
      await expect(read(tx, principal_id, b_id, june)).resolves.toBeDefined()
    })
  })
})
