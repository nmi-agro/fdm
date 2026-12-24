import { describe, expect, it } from "vitest"
import type { CtgbAuthorisation, CtgbLabelGroup, CtgbUse } from "./ctgb-api.types"
import {
  getEarliestExpiry,
  getExclusionReason,
  getLabelWarning,
  getUseUpEnd,
  mapAuthorisation,
  selectUses,
  toDutchDate,
} from "./ctgb-map"
import { loadFixture } from "./fixtures/load"
import { fixtureProducts, fixturesDate } from "./fixtures/products"

/** A synthetic product that is in the catalogue, unless the given fields change that. */
function makeProduct(
  authorisation: CtgbAuthorisation["authorisation"],
  rest: Partial<CtgbAuthorisation> = {},
): CtgbAuthorisation {
  return {
    id: "1",
    name: "Testmiddel",
    userType: { type: "Professional" },
    authorisationType: { type: "Regulier" },
    authorisation,
    uses: [{ nameOfUse: { name: "WG 01" }, targetLocations: [{ id: 2 }] }],
    ...rest,
  }
}

const label = (graceUsageDate?: string, type = "Professional"): CtgbLabelGroup => ({
  userType: { type },
  wCodings: [{ graceUsageDate }],
})

describe("toDutchDate", () => {
  it.each([
    ["2028-10-30T23:00:00Z", "2028-10-31"], // winter time
    ["2019-05-02T22:00:00Z", "2019-05-03"], // summer time
    ["2026-12-31T23:00:00Z", "2027-01-01"], // next year
  ])("converts %s to %s", (timestamp, date) => {
    expect(toDutchDate(timestamp)).toBe(date)
  })

  it.each([undefined, "7777-07-06T22:00:00Z", "9999-12-30T23:00:00Z"])(
    "gives null for %s",
    (timestamp) => {
      expect(toDutchDate(timestamp)).toBeNull()
    },
  )

  it("throws on a text that is not a date", () => {
    expect(() => toDutchDate("onbekend")).toThrow(RangeError)
  })
})

describe("getLabelWarning", () => {
  it.each([
    ["rosan", true], // the end date is in 2028, but Ctgb only has earlier labels
    ["tachigaren-ls", true], // no label at all
    ["dagonis", false],
    ["luna-sensation", false], // expired, so it has no current label
  ])("%s: %s", (file, reported) => {
    expect(getLabelWarning(loadFixture(file), fixturesDate) !== null).toBe(reported)
  })

  it("reports a product without an end date and without a label", () => {
    expect(getLabelWarning(makeProduct({}), "2026-12-24")).not.toBeNull()
  })
})

describe("getUseUpEnd", () => {
  it.each([
    ["luna-sensation", "2027-01-30"], // expired, stocks may still be used
    ["fontelis", "2026-05-31"],
    ["dagonis", null], // authorised; an earlier label has a later date
    ["rosan", null], // authorised, no current label, the date is before the expiry
    ["natuurazijn", null], // no end date
    ["tachigaren-ls", null], // no labels
  ])("%s: %s", (file, date) => {
    expect(getUseUpEnd(loadFixture(file))).toBe(date)
  })

  it("takes the latest date of the professional labels", () => {
    const product = makeProduct({
      expirationDate: "2025-01-30T23:00:00Z",
      previous: [
        label("2025-06-29T22:00:00Z"),
        label("2026-01-30T23:00:00Z"),
        label(),
        label("2026-07-30T22:00:00Z", "NonProfessional"),
      ],
    })
    expect(getUseUpEnd(product)).toBe("2026-01-31")
  })
})

describe("selectUses", () => {
  const names = (file: string) => selectUses(loadFixture(file)).map((use) => use.nameOfUse.name)

  it("leaves out uses that are only indoors", () => {
    expect(names("dagonis")).toEqual(["WG 01", "WG 03", "WG 08b"])
  })

  it("leaves out uses for non-professional users", () => {
    expect(names("thiovit-jet")).toEqual(["# WG 01"])
  })

  it("gives an empty list for a product without uses", () => {
    expect(selectUses(makeProduct({}, { uses: undefined }))).toEqual([])
  })
})

describe("getExclusionReason", () => {
  const excluded: Record<string, string> = {
    clonex: "non-professional",
    "freshline-fruteen": "no open-field use",
    "thiovit-jet-expired": "expired",
  }

  it.each(fixtureProducts)("$file", ({ file }) => {
    expect(getExclusionReason(loadFixture(file), fixturesDate)).toBe(excluded[file] ?? null)
  })

  it("leaves out a product that has only non-professional uses in the open field", () => {
    const uses = [
      {
        nameOfUse: { name: "WG 01" },
        userType: { type: "NonProfessional" },
        targetLocations: [{ id: 2 }],
      },
    ]
    expect(getExclusionReason(makeProduct({}, { uses }), "2026-12-24")).toBe("no open-field use")
  })

  it("keeps a product until 18 months after it expired", () => {
    const product = makeProduct({ expirationDate: "2025-06-23T22:00:00Z" }) // 24 June
    expect(getExclusionReason(product, "2026-12-24")).toBeNull()
    expect(getExclusionReason(product, "2026-12-25")).toBe("expired")
  })

  it("keeps a product until 18 months after the last day stocks could be used", () => {
    const product = makeProduct({
      expirationDate: "2024-06-23T22:00:00Z",
      previous: [label("2025-06-23T22:00:00Z")],
    })
    expect(getExclusionReason(product, "2026-12-24")).toBeNull()
    expect(getExclusionReason(product, "2026-12-25")).toBe("expired")
  })

  it("uses the last day of the month when the day does not exist", () => {
    const product = makeProduct({ expirationDate: "2024-08-30T22:00:00Z" }) // 31 August
    expect(getExclusionReason(product, "2026-02-28")).toBeNull()
    expect(getExclusionReason(product, "2026-03-01")).toBe("expired")
  })

  it("looks far enough back for a product with the longest use-up period", () => {
    // CropGuard PDN33: expired on 31 January 2024, stocks could be used for another 18 months
    const product = makeProduct({
      expirationDate: "2024-01-30T23:00:00Z",
      actual: [],
      previous: [label("2025-07-30T22:00:00Z")],
    })
    expect(getExclusionReason(product, "2026-12-24")).toBeNull()
    expect(getEarliestExpiry("2026-12-24")).toBe("2022-06-24")
  })

  it("does not keep a product longer when it expired on the last day of a short month", () => {
    const product = makeProduct({ expirationDate: "2025-02-27T23:00:00Z" }) // 28 February
    expect(getExclusionReason(product, "2026-08-28")).toBeNull()
    expect(getExclusionReason(product, "2026-08-29")).toBe("expired")
  })
})

/** Translates a product from the test data and gives one of its uses. */
async function mapFixture(file: string, useName?: string) {
  const { item, warnings } = await mapAuthorisation(loadFixture(file))
  const use = item.uses.find((u) => u.g_use_key === `${item.g_id_catalogue}_${useName}`)
  return { item, warnings, use }
}

/** Translates one synthetic use on the crop "Ui". */
async function mapSyntheticUses(...uses: Partial<CtgbUse>[]) {
  const { item, warnings } = await mapAuthorisation(
    makeProduct(
      {},
      {
        uses: uses.map((use) => ({
          nameOfUse: { name: "WG 01" },
          targetLocations: [{ id: 2 }],
          targetCrops: [{ cropNL: "Ui", eppo: ["ALLCE"], selected: true }],
          ...use,
        })),
      },
    ),
  )
  return { uses: item.uses, warnings }
}

/** Translates a synthetic product with one micro-organism. */
function mapContent(concentration: string | undefined) {
  const substance = {
    substance: { id: 1, nameNL: "Teststam" },
    function: { isActiveSubstance: true },
    concentration,
    concentrationUnit: { unitNL: "CFU/G" },
  }
  return mapAuthorisation(makeProduct({}, { compositions: { substances: [substance] } }))
}

describe("mapAuthorisation", () => {
  it("translates Dagonis", async () => {
    const { item, warnings, use } = await mapFixture("dagonis", "WG 01")

    expect(warnings).toEqual([])
    expect(item).toMatchObject({
      g_id_catalogue: "ctgb_14709",
      g_source: "ctgb",
      g_name: "Dagonis",
      g_auth_number: "15862",
      g_auth_type: "Regulier",
      g_outcome_types: ["Schimmelbestrijdingsmiddel"],
      g_auth_start: "2019-05-03",
      g_auth_expiry: "2028-10-31",
      g_auth_use_up_end: null,
      g_label_url: expect.stringMatching(/^https:.*15862_PW9\.pdf$/),
      substances: [
        {
          g_id_substance: "10676",
          g_substance_name: "fluxapyroxad",
          g_substance_cas: "907204-31-3",
          g_substance_content: 75,
          g_substance_content_text: null,
          g_substance_content_unit: "G/L",
        },
        {
          g_id_substance: "8435",
          g_substance_name: "difenoconazool",
          g_substance_cas: "119446-68-3",
          g_substance_content: 50,
          g_substance_content_text: null,
          g_substance_content_unit: "G/L",
        },
      ],
    })
    expect(use).toEqual({
      g_use_key: "ctgb_14709_WG 01",
      g_use_crops: [
        { name: "Aardappelen", groups: ["Akkerbouwgewassen"], eppo: [] },
        ...["Consumptieaardappel", "Pootaardappel", "Zetmeelaardappel"].map((name) => ({
          name,
          groups: ["Akkerbouwgewassen", "Aardappelen"],
          eppo: ["SOLTU"],
        })),
      ],
      g_use_targets: [
        { name: "Alternaria alternata", eppo: "ALTEAL" },
        { name: "Alternaria solani", eppo: "ALTESO" },
      ],
      g_use_bbch_min: 38,
      g_use_bbch_max: 89,
      g_use_months: [5, 6, 7, 8],
      g_use_dose_max: 0.75,
      g_use_dose_unit: "L/ha",
      g_use_applications_max_cultivation: 4,
      g_use_applications_max_12_months: null,
      g_use_dose_max_season: 3,
      g_use_dose_max_season_unit: "L/ha",
      g_use_interval_min: 7,
      g_use_water_min: 150,
      g_use_water_max: 400,
      g_use_pre_harvest_interval: 3,
      g_use_remarks: expect.stringMatching(/^Verlaging van de dosering is toegestaan/),
      g_use_restrictions: [
        {
          category: "Grondwater",
          location: "in grondwaterbeschermingsgebieden",
          type: "ban",
          start: "01-01",
          end: "12-31",
          sentence: expect.stringMatching(/^Om het grondwater te beschermen/),
        },
      ],
      g_use_valid_from: "2024-07-17",
    })
  })

  it.each(fixtureProducts)("gives $file unique keys and readable numbers", async ({ file }) => {
    const { item } = await mapFixture(file)
    const keys = item.uses.map((use) => use.g_use_key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(JSON.stringify(item, (_, value) => (Number.isNaN(value) ? "NaN" : value))).not.toContain(
      "NaN",
    )
  })

  it("gives the same result when Ctgb uses another order", async () => {
    const reverse = <T extends { items?: T[] }>(nodes?: T[]): T[] | undefined =>
      nodes?.map((node) => ({ ...node, items: reverse(node.items) })).reverse()

    for (const file of ["dagonis", "roundup-dynamic", "kerb-flo", "raptol"]) {
      const product = loadFixture(file)
      const reversed: CtgbAuthorisation = {
        ...product,
        compositions: { substances: product.compositions?.substances?.slice().reverse() },
        uses: product.uses
          ?.map((use) => ({
            ...use,
            targetCrops: reverse(use.targetCrops),
            targetOrganisms: reverse(use.targetOrganisms),
            restrictions: use.restrictions?.slice().reverse(),
          }))
          .reverse(),
      }
      expect((await mapAuthorisation(reversed)).item).toEqual((await mapFixture(file)).item)
    }
  })

  describe("label", () => {
    it.each([
      ["rosan", expect.stringMatching(/\.pdf$/), expect.any(String)], // an earlier label
      ["zampro-plus", null, expect.any(String)], // no PDF
      ["tachigaren-ls", null, null], // no label
    ])("%s", async (file, url, validFrom) => {
      const { item } = await mapFixture(file)
      expect(item.g_label_url).toEqual(url)
      expect(item.uses[0].g_use_valid_from).toEqual(validFrom)
    })

    it("takes the newest label with a PDF", async () => {
      const pdf = (link: string) => ({ document: { link } })
      const { item } = await mapAuthorisation(
        makeProduct({
          actual: [
            {
              userType: { type: "Professional" },
              wCodings: [
                { authorisationStartDate: "2025-01-14T23:00:00Z", instructionOfUse: pdf("old") },
                { authorisationStartDate: "2026-01-14T23:00:00Z", instructionOfUse: pdf("new") },
                { authorisationStartDate: "2026-02-14T23:00:00Z" },
              ],
            },
          ],
        }),
      )
      expect(item.g_label_url).toBe("new")
    })
  })

  describe("substances", () => {
    it("leaves out a safener", async () => {
      const active = loadFixture("daiko").compositions?.substances ?? []
      const { item } = await mapFixture("daiko")
      expect(item.substances.length).toBeGreaterThan(0)
      expect(item.substances.length).toBeLessThan(active.length)
    })

    it.each([
      ["75", 75],
      ["16,3", 16.3],
      ["1x10^7", 10_000_000],
      ["1,5x10^8", 150_000_000],
      ["3E10", 30_000_000_000],
    ])("reads the content %s", async (concentration, content) => {
      const { item, warnings } = await mapContent(concentration)
      expect(item.substances[0]).toMatchObject({
        g_substance_content: content,
        g_substance_content_text: null,
      })
      expect(warnings).not.toContainEqual(expect.stringContaining("content"))
    })

    it.each(["1x10^9-1x10^10", "9x10^9-1,7x10^10", "3E10-9E10", "0-100", "157 - 187"])(
      "keeps the range %s as text",
      async (concentration) => {
        const { item, warnings } = await mapContent(concentration)
        expect(item.substances[0]).toMatchObject({
          g_substance_content: null,
          g_substance_content_text: concentration,
          g_substance_content_unit: "CFU/G",
        })
        expect(warnings).not.toContainEqual(expect.stringContaining("content"))
      },
    )

    it.each(["onbekend", "< 5", undefined])("reports the content %s", async (concentration) => {
      const { item, warnings } = await mapContent(concentration)
      expect(item.substances[0]).toMatchObject({
        g_substance_content: null,
        g_substance_content_text: concentration ?? null,
      })
      expect(warnings).toContainEqual(expect.stringContaining("is not a number or a range"))
    })

    it("translates a micro-organism", async () => {
      const { item } = await mapFixture("dutchtrig")
      expect(item.substances[0]).toMatchObject({
        g_substance_cas: null,
        g_substance_content: 10_000_000,
        g_substance_content_text: null,
        g_substance_content_unit: "CFU/ML",
      })
    })

    it("removes a copy of a substance", async () => {
      const substance = {
        substance: { id: 1, nameNL: "Teststof", casNumber: "Not allocated" },
        function: { isActiveSubstance: true },
        concentration: "16,3",
        concentrationUnit: { unitNL: "%w/w" },
      }
      const { item, warnings } = await mapAuthorisation(
        makeProduct({}, { compositions: { substances: [substance, substance] } }),
      )
      expect(item.substances).toEqual([
        {
          g_id_substance: "1",
          g_substance_name: "Teststof",
          g_substance_cas: null,
          g_substance_content: 16.3,
          g_substance_content_text: null,
          g_substance_content_unit: "%w/w",
        },
      ])
      expect(warnings).toContain("removed a copy of a substance")
    })

    it("reports a substance with two different contents", async () => {
      const substances = ["10", "20"].map((concentration) => ({
        substance: { id: 1, nameNL: "Teststof" },
        function: { isActiveSubstance: true },
        concentration,
      }))
      const { item, warnings } = await mapAuthorisation(
        makeProduct({}, { compositions: { substances } }),
      )
      expect(item.substances).toHaveLength(2)
      expect(warnings).toContain("one substance with different contents")
    })
  })

  describe("uses", () => {
    it.each([
      [5, 8, [5, 6, 7, 8]],
      [4, 4, [4]],
      [10, 3, [10, 11, 12, 1, 2, 3]],
      [1, 12, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
    ])("lists the months from %i to %i", async (fromMonth, toMonth, months) => {
      const { uses } = await mapSyntheticUses({ applicationTiming: { fromMonth, toMonth } })
      expect(uses[0].g_use_months).toEqual(months)
    })

    it("keeps growth stages over the winter", async () => {
      const { item } = await mapFixture("surround")
      expect(item.uses).toContainEqual(
        expect.objectContaining({ g_use_bbch_min: 89, g_use_bbch_max: 51 }),
      )
    })

    it.each(["-", "", "100", "1.5"])("reports the growth stage %j", async (from) => {
      const { uses, warnings } = await mapSyntheticUses({ growthStage: { from, to: "9" } })
      expect(uses[0]).toMatchObject({ g_use_bbch_min: null, g_use_bbch_max: 9 })
      expect(warnings).toEqual([expect.stringContaining("growth stage")])
    })

    it("keeps zero where it is a real value", async () => {
      const { uses, warnings } = await mapSyntheticUses({
        growthStage: { from: "0", to: "9" },
        phiDays: 0,
        watervolumeScale: { min: 0, max: 0 },
      })
      expect(uses[0]).toMatchObject({
        g_use_bbch_min: 0,
        g_use_pre_harvest_interval: 0,
        g_use_water_min: 0,
        g_use_water_max: 0,
      })
      expect(warnings).toEqual([])
    })

    it("keeps and reports an interval of zero", async () => {
      const { uses, warnings } = await mapSyntheticUses({ minimumIntervalBetweenApplications: 0 })
      expect(uses[0].g_use_interval_min).toBe(0)
      expect(warnings).toEqual([expect.stringContaining("interval")])
    })

    it("uses the other number of applications when one is zero", async () => {
      // LALSTOP G46 WG, strawberries in the open field: the label allows 4 per crop cycle
      const { uses } = await mapSyntheticUses({
        amountOfApplications: { perUse: 4, perCropSeason: 0 },
      })
      expect(uses[0]).toMatchObject({
        g_use_applications_max_cultivation: 4,
        g_use_applications_max_12_months: null,
      })
    })

    it("sees a maximum of zero as a missing value", async () => {
      const { uses, warnings } = await mapSyntheticUses({
        maximumProductDose: { ratio: 0, measure: { unitNL: "kg/ha" } },
        maximumProductDosePerCropSeason: { ratio: 0, measure: { unitNL: "kg/ha" } },
        amountOfApplications: { perUse: 0, perCropSeason: 0 },
      })
      expect(uses[0]).toMatchObject({
        g_use_dose_max: null,
        g_use_dose_unit: null,
        g_use_dose_max_season: null,
        g_use_dose_max_season_unit: null,
        g_use_applications_max_cultivation: null,
        g_use_applications_max_12_months: null,
      })
      expect(warnings).toHaveLength(4)
    })

    it("gives null for every value that Ctgb leaves out", async () => {
      const { uses, warnings } = await mapSyntheticUses({ remarks: " \r\n" })
      expect(uses).toEqual([
        {
          g_use_key: "ctgb_1_WG 01",
          g_use_crops: [{ name: "Ui", groups: [], eppo: ["ALLCE"] }],
          g_use_targets: [],
          g_use_bbch_min: null,
          g_use_bbch_max: null,
          g_use_months: null,
          g_use_dose_max: null,
          g_use_dose_unit: null,
          g_use_applications_max_cultivation: null,
          g_use_applications_max_12_months: null,
          g_use_dose_max_season: null,
          g_use_dose_max_season_unit: null,
          g_use_interval_min: null,
          g_use_water_min: null,
          g_use_water_max: null,
          g_use_pre_harvest_interval: null,
          g_use_remarks: null,
          g_use_restrictions: [],
          g_use_valid_from: null,
        },
      ])
      expect(warnings).toEqual([])
    })

    it("reports a lowest water volume above the highest", async () => {
      const { item, warnings } = await mapFixture("pirimor")
      expect(item.uses).toContainEqual(
        expect.objectContaining({ g_use_water_min: null, g_use_water_max: null }),
      )
      expect(warnings).toContainEqual(expect.stringContaining("water volume from 1500 to 400"))
    })

    it("reports a dose above the maximum per season", async () => {
      const product = loadFixture("dagonis")
      const measure = { unitNL: "L/ha" }
      const [use] = product.uses ?? []
      const { item, warnings } = await mapAuthorisation({
        ...product,
        uses: [
          {
            ...use,
            maximumProductDose: { ratio: 5, measure },
            maximumProductDosePerCropSeason: { ratio: 3, measure },
          },
        ],
      })
      expect(item.uses[0]).toMatchObject({
        g_use_dose_max: null,
        g_use_dose_unit: null,
        g_use_dose_max_season: null,
        g_use_dose_max_season_unit: null,
      })
      expect(warnings).toContainEqual(expect.stringContaining("dose 5 is above"))
    })

    it("leaves out a use without a crop", async () => {
      const { item, warnings } = await mapFixture("homerun")
      expect(item.uses.map((use) => use.g_use_key)).toEqual([`${item.g_id_catalogue}_WG 12`])
      expect(warnings).toContain("WG 02: left out, because it has no crop")
    })

    it("includes a crop group when the label names the group", async () => {
      const items = [{ cropNL: "Taybes", eppo: ["RUBTY"], selected: true }]
      const framboos = { groupNL: "Framboos", eppo: ["RUBID"], items }
      const getCropNames = async (complete: boolean) => {
        const { uses } = await mapSyntheticUses({ targetCrops: [{ ...framboos, complete }] })
        return uses[0].g_use_crops.map(({ name }) => name)
      }
      expect(await getCropNames(true)).toEqual(["Framboos", "Taybes"])
      expect(await getCropNames(false)).toEqual(["Taybes"])
    })

    it("gives groups and the selected items in them, each once", async () => {
      const { uses } = await mapSyntheticUses({
        targetCrops: [
          { groupNL: "Uien", items: [{ cropNL: "Ui ", eppo: ["B", "A"], selected: true }] },
          { groupNL: "Uien", items: [{ cropNL: "Ui", eppo: ["A", "B"], selected: true }] },
          { groupNL: "Zaadteelt", items: [{ cropNL: "Ui", eppo: ["A", "B"], selected: true }] },
        ],
        targetOrganisms: [
          {
            groupNL: "Naaktslakken",
            groupScientific: "Agriolimacidae",
            eppo: "1AGRIF",
            selected: true,
            items: [
              { organismScientific: "Deroceras", selected: true },
              { organismScientific: "Arion" },
            ],
          },
        ],
      })
      expect(uses[0].g_use_crops).toEqual([
        { name: "Ui", groups: ["Uien"], eppo: ["A", "B"] },
        { name: "Ui", groups: ["Zaadteelt"], eppo: ["A", "B"] },
      ])
      expect(uses[0].g_use_targets).toEqual([
        { name: "Deroceras", eppo: null },
        { name: "Naaktslakken", eppo: "1AGRIF" },
      ])
    })
  })

  describe("keys", () => {
    it("removes copies of a use", async () => {
      const { item, warnings } = await mapFixture("fox-480-sc")
      expect(item.uses.length).toBeLessThan(selectUses(loadFixture("fox-480-sc")).length)
      expect(warnings).toContainEqual(expect.stringContaining("removed a copy"))
    })

    it("adds the crops when they make the name unique", async () => {
      const { uses } = await mapSyntheticUses(
        { nameOfUse: { name: "WG 01 ", usesSummaryNL: "Ui" }, phiDays: 1 },
        { nameOfUse: { name: "WG 01", usesSummaryNL: "Prei" }, phiDays: 2 },
        { nameOfUse: { name: "WG 02", usesSummaryNL: "Ui" } },
      )
      expect(uses.map((use) => use.g_use_key)).toEqual([
        "ctgb_1_WG 01 Prei",
        "ctgb_1_WG 01 Ui",
        "ctgb_1_WG 02",
      ])
    })

    it("gives copies with other crops in the name the same key in any order", async () => {
      const first = { nameOfUse: { name: "WG 01", usesSummaryNL: "Ui" }, phiDays: 1 }
      const copy = { nameOfUse: { name: "WG 01", usesSummaryNL: "Prei" }, phiDays: 1 }
      const other = { nameOfUse: { name: "WG 01", usesSummaryNL: "Wortel" }, phiDays: 2 }
      const keys = ["ctgb_1_WG 01 Prei", "ctgb_1_WG 01 Wortel"]
      for (const uses of [
        [first, copy, other],
        [copy, first, other],
      ]) {
        const result = await mapSyntheticUses(...uses)
        expect(result.uses.map((use) => use.g_use_key)).toEqual(keys)
      }
    })

    it("stays unique when a name equals another name with its crops", async () => {
      const { uses } = await mapSyntheticUses(
        { nameOfUse: { name: "WG 01", usesSummaryNL: "Ui" }, phiDays: 1 },
        { nameOfUse: { name: "WG 01", usesSummaryNL: "Prei" }, phiDays: 2 },
        { nameOfUse: { name: "WG 01 Ui" }, phiDays: 3 },
      )
      expect(new Set(uses.map((use) => use.g_use_key)).size).toBe(3)
    })

    it("throws when a name equals another name with a hash", async () => {
      const { uses } = await mapSyntheticUses({ phiDays: 1 }, { phiDays: 2 })
      const name = uses[0].g_use_key.replace("ctgb_1_", "")
      await expect(
        mapSyntheticUses({ phiDays: 1 }, { phiDays: 2 }, { nameOfUse: { name }, phiDays: 3 }),
      ).rejects.toThrow("ctgb_1 has two uses with the same key")
    })

    it("adds a hash when the crops are the same too", async () => {
      const { uses } = await mapSyntheticUses({ phiDays: 1 }, { phiDays: 2 })
      expect(new Set(uses.map((use) => use.g_use_key)).size).toBe(2)
      for (const use of uses) expect(use.g_use_key).toMatch(/^ctgb_1_WG 01 [0-9a-f]{8}$/)
    })
  })
})
