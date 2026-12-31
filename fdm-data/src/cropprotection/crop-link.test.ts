import { describe, expect, it } from "vitest"
import { getCropProtectionCatalogue, getCropProtectionCropLinks } from "."
import brp from "../cultivations/catalogues/brp.json"
import { getCropEppo, getCropPurpose, isUseForCropLink, matchCrop } from "./crop-link"

const crop = (name: string, groups: string[], ...eppo: string[]) => ({ name, groups, eppo })

describe("matchCrop", () => {
  const labelCrops = [
    crop("Wintertarwe", ["Akkerbouwgewassen", "Granen", "Wintergraan"], "TRZAW"),
    crop("Zaaiui", ["Groenteteelt", "Ui-achtigen", "Uien"], "ALLCE"),
    crop("Snijmaïs", ["Akkerbouwgewassen", "Maïs"], "ZEAMX"),
    crop("Peul", ["Groenteteelt", "Peulgroenten", "Erwt met peul"], "PIBSX"),
    crop("Rode klaver", ["Akkerbouwgewassen", "Voedergewassen", "Klaver"], "TRFPR"),
    crop("Rode klaver", ["Akkerbouwgewassen", "Groenbemesters", "Klaver"], "TRFPR"),
    crop("Bruine boon", ["Akkerbouwgewassen", "Droog te oogsten bonen"], "PHSVX"),
    crop("Bieslook", ["Kruidenteelt", "Aromatische kruidgewassen"], "ALLSC"),
    crop("Bieslook", ["Kruidenteelt", "Aromatische kruidgewassen", "Bieslook"], "ALLSC"),
  ]

  it.each([
    ["tarwe, winter-", "Wintertarwe", "Wintergraan", "TRZAW"],
    ["uien, zaai-", "Zaaiui", "Uien", "ALLCE"],
    ["mais, snij-", "Snijmaïs", "Maïs", "ZEAMX"],
    ["peulen, productie", "Peul", "Erwt met peul", "PIBSX"],
    ["klaver, rode, groenbemesting, vanggewas", "Rode klaver", "Groenbemesters", "TRFPR"],
    ["bonen, bruine-", "Bruine boon", "Droog te oogsten bonen", "PHSVX"],
    ["bieslook (vers)", "Bieslook", "Aromatische kruidgewassen", "ALLSC"],
  ])("links %s to %s", (name, g_crop_label_term, g_crop_label_group, g_crop_eppo) => {
    expect(matchCrop(name, labelCrops)).toEqual({
      g_crop_label_term,
      g_crop_label_group,
      g_crop_label_purpose: null,
      g_crop_eppo,
    })
  })

  it.each([
    ["a name with two meanings", "klaver, rode"],
    ["a crop for seed", "peulen, zaden en opkweekmateriaal"],
    ["a name that is not on a label", "sloot"],
    ["an empty name", ""],
  ])("gives no link for %s", (_, name) => {
    expect(matchCrop(name, labelCrops)).toBeNull()
  })
})

describe("getCropEppo", () => {
  it("gives the code that is used most", () => {
    const labelCrops = [
      crop("Raapzaad", [], "BRSRR"),
      crop("Raapzaad", [], "BRSRO"),
      crop("Raapzaad", [], "BRSRO"),
    ]
    expect(getCropEppo("Raapzaad", labelCrops)).toBe("BRSRO")
  })

  it("gives null for a group of crops", () => {
    expect(getCropEppo("Eik", [crop("Eik", [], "A", "B"), crop("Eik", [])])).toBeNull()
  })
})

describe("getCropPurpose", () => {
  const parsnip = [crop("Pastinaak", ["Groenteteelt", "Wortel- en knolgewassen"])]

  it.each([
    ["Toepassingsgebied: pastinaak voor zaadteelt\n\nDosering: 1 L/ha", "seed"],
    ["Toepassingsgebied: Aardbei, vermeerdering en wachtbed", "propagation"],
    ["Aardbei (selectie- en vermeerderingsteelt) m.u.v. de productie", "propagation"],
    ["Toepassingsgebied: Asperge (plantgoed)", "propagation"],
    ["Toepassingsgebied: plantgoed van sluitkool- en bloemkoolachtigen", "propagation"],
    ["Toepassingsgebied: groenteteelt, opkweek", "propagation"],
    ["Toepassingsgebied: Aardbei productie en vermeerdering", "production_and_propagation"],
    ["Toepassingsgebied: asperge teelt, opkweek en vermeerdering", null],
    ["Toepassingsgebied: Karwij (voor zaadproductie)", null],
    ["Toepassingsgebied: Prei met uitzondering van preiplantgoed", null],
    ["Dosering: 1 L/ha. Plantgoed vlak voor het planten dompelen", null],
    ["Dosering: 1 L/ha\nNiet gebruiken bij zaadteelt", null],
    [null, null],
  ])("%j: %s", (g_use_remarks, purpose) => {
    expect(getCropPurpose({ g_use_crops: parsnip, g_use_remarks })).toBe(purpose)
  })

  it("gives null when the name of the crop shows the purpose", () => {
    const seed = [crop("Groentenzaadteelt", ["Sierteeltgewassen", "Veredeling en zaadteelt"])]
    const g_use_remarks = "Toepassingsgebied: groentenzaadteelt"
    expect(getCropPurpose({ g_use_crops: seed, g_use_remarks })).toBeNull()
  })

  it.each([
    ["Veredeling en zaadteelt m.u.v. aardappel", "seed"],
    ["Toepassingsgebied: Veredeling en zaadteelt van akkerbouwgewassen", "seed"],
    ["Toepassingsgebied: Vaste plantenteelt, Bloemenzaadteelt", null],
  ])("with names of normal crops and crops for seed, %j: %s", (g_use_remarks, purpose) => {
    const g_use_crops = [crop("Pioenroos", ["Vaste planten"]), crop("Bloemenzaadteelt", [])]
    expect(getCropPurpose({ g_use_crops, g_use_remarks })).toBe(purpose)
  })
})

describe("isUseForCropLink", () => {
  const use = {
    g_use_crops: [crop("Laanbomen", ["Sierteeltgewassen", "Boomkwekerijgewassen"])],
    g_use_crop_purpose: null,
  }
  const link = {
    g_crop_label_term: "Laanbomen",
    g_crop_label_group: "Boomkwekerijgewassen",
    g_crop_label_purpose: null,
    g_crop_eppo: null,
  }

  it("needs the same name, group and purpose", () => {
    expect(isUseForCropLink(use, link)).toBe(true)
    expect(isUseForCropLink(use, { ...link, g_crop_label_term: "Eik" })).toBe(false)
    expect(isUseForCropLink(use, { ...link, g_crop_label_group: "Openbaar groen" })).toBe(false)
    expect(isUseForCropLink(use, { ...link, g_crop_label_purpose: "seed" })).toBe(false)
    expect(isUseForCropLink({ ...use, g_use_crop_purpose: "propagation" }, link)).toBe(false)
  })

  it("accepts the normal crop and young plants when the use is for both", () => {
    const both = { ...use, g_use_crop_purpose: "production_and_propagation" as const }
    expect(isUseForCropLink(both, link)).toBe(true)
    expect(isUseForCropLink(both, { ...link, g_crop_label_purpose: "propagation" })).toBe(true)
    expect(isUseForCropLink(both, { ...link, g_crop_label_purpose: "seed" })).toBe(false)
  })

  it("keeps the normal crop out of a use for seed that also names crops for seed", () => {
    const seed = {
      g_use_crops: [...use.g_use_crops, crop("Bloemenzaadteelt", ["Veredeling en zaadteelt"])],
      g_use_crop_purpose: "seed" as const,
    }
    const seedCrop = {
      ...link,
      g_crop_label_term: "Bloemenzaadteelt",
      g_crop_label_group: "Veredeling en zaadteelt",
    }
    expect(isUseForCropLink(seed, link)).toBe(false)
    expect(isUseForCropLink(seed, { ...link, g_crop_label_purpose: "seed" })).toBe(true)
    expect(isUseForCropLink(seed, seedCrop)).toBe(true)
  })

  it("is never true for a crop that is not on a label", () => {
    const none = { ...link, g_crop_label_term: null, g_crop_label_group: null }
    expect(isUseForCropLink(use, none)).toBe(false)
  })
})

describe("the stored crop links", () => {
  const links = getCropProtectionCropLinks()

  it("have cultivations that exist, and each link once", () => {
    const codes = new Set(brp.map(({ b_lu_catalogue }) => b_lu_catalogue))
    expect(links.filter(({ b_lu_catalogue }) => !codes.has(b_lu_catalogue))).toEqual([])
    const keys = links.map((link) =>
      [
        link.b_lu_catalogue,
        link.g_crop_label_term,
        link.g_crop_label_group,
        link.g_crop_label_purpose,
      ].join("|"),
    )
    expect(new Set(keys).size).toBe(keys.length)
  })

  it("have a crop that the label does not exclude", async () => {
    // The label says "Ui-achtigen m.u.v. zaaiui", while Ctgb gives the whole group as allowed
    const products = await getCropProtectionCatalogue("ctgb")
    const onions = products
      .find((product) => product.g_name === "Elatus Plus")
      ?.uses.find((use) => use.g_use_crops.some(({ name }) => name === "Ui-achtigen"))
    const isAllowedOn = (code: string) =>
      links.some(
        (link) =>
          link.b_lu_catalogue === code && onions !== undefined && isUseForCropLink(onions, link),
      )
    expect(isAllowedOn("nl_1932")).toBe(true) // first-year onion sets
    expect(isAllowedOn("nl_6660")).toBe(false) // seed onions
  })

  // Two cultivations are linked to a fruit group. That is only right as long as the labels that name
  // the group also allow the fruits that the names of these cultivations give as examples.
  it.each([
    ["Steenvruchten", /^(Perzik|Perzik, Nectarine)$/],
    ["Steenvruchten", /^Overige steenvruchten$/],
    ["Pitvruchten", /^Overige pitvruchten$/],
    ["Kleinfruit", /^Kruisbes$/],
    ["Kleinfruit", /^Tafeldruif$/],
  ])("labels with %s also allow %s", async (group, fruit) => {
    const uses = (await getCropProtectionCatalogue("ctgb"))
      .flatMap((product) => product.uses)
      .filter((use) =>
        use.g_use_crops.some(
          ({ name, groups }) =>
            groups.includes("Fruitgewassen") && (name === group || name.startsWith(`${group} (`)),
        ),
      )
    expect(uses.length).toBeGreaterThan(0)
    expect(uses.filter((use) => !use.g_use_crops.some(({ name }) => fruit.test(name)))).toEqual([])
  })

  it.each([
    ["clover for seed", "nl_6763", ["Voedergewassen"], ["Sierteeltgewassen"]],
    ["yellow mustard", "nl_428", ["Gele mosterd"], ["Groenbemesters"]],
  ])("link %s only to its own registration", (_, code, terms, groups) => {
    const own = links.filter((link) => link.b_lu_catalogue === code)
    expect(own.map((link) => link.g_crop_label_term)).toEqual(terms)
    expect(own.map((link) => link.g_crop_label_group)).toEqual(groups)
  })

  it("link young plants only to uses for propagation", () => {
    const names = new Map(brp.map((crop) => [crop.b_lu_catalogue, crop.b_lu_name]))
    const own = links.filter((link) =>
      /vermeerdering|wachtbed/.test(names.get(link.b_lu_catalogue) ?? ""),
    )
    expect(own.length).toBeGreaterThan(0)
    expect(own.filter((link) => link.g_crop_label_purpose !== "propagation")).toEqual([])
  })

  it("have a use on a label, or only an EPPO code", async () => {
    const uses = (await getCropProtectionCatalogue("ctgb")).flatMap((product) => product.uses)
    const unknown = links.filter((link) =>
      link.g_crop_label_term === null
        ? link.g_crop_label_group !== null || link.g_crop_eppo === null
        : !uses.some((use) => isUseForCropLink(use, link)),
    )
    expect(unknown).toEqual([])
  })

  it("keep uses for seed away from the normal crop", async () => {
    const products = await getCropProtectionCatalogue("ctgb")
    // Fresco is allowed on parsnips for seed only
    const uses = products
      .filter((product) => product.g_auth_number === "15806")
      .flatMap((product) => product.uses)
    const isAllowedOn = (code: string) =>
      links.some(
        (link) => link.b_lu_catalogue === code && uses.some((use) => isUseForCropLink(use, link)),
      )
    expect(isAllowedOn("nl_1023")).toBe(false)
    expect(isAllowedOn("nl_1024")).toBe(true)
  })

  it("keep uses for young plants away from the normal crop", async () => {
    const products = await getCropProtectionCatalogue("ctgb")
    const use = products
      .find((product) => product.g_name === "Verimark")
      ?.uses.find((item) => item.g_use_key.endsWith("_WG 01,02"))
    const isAllowedOn = (code: string) =>
      links.some(
        (link) => link.b_lu_catalogue === code && use !== undefined && isUseForCropLink(use, link),
      )
    expect(isAllowedOn("nl_2713")).toBe(false) // cauliflower
    expect(isAllowedOn("nl_2714")).toBe(true) // cauliflower, seeds and young plants
  })

  it.each([
    ["permanent grassland", "nl_265", "3PGLC"],
    ["temporary grassland", "nl_266", "3RGRC"],
    ["silage maize", "nl_259", "ZEAMX"],
    ["winter wheat", "nl_233", "TRZAW"],
    ["spring barley", "nl_236", "HORVS"],
    ["ware potatoes", "nl_2014", "SOLTU"],
    ["seed potatoes", "nl_2015", "SOLTU"],
    ["starch potatoes", "nl_2017", "SOLTU"],
    ["sugar beet", "nl_256", "BEAVA"],
    ["seed onions", "nl_6660", "ALLCE"],
    ["raspberries", "nl_2326", "RUBID"],
  ])("have %s with its EPPO code", (_, code, eppo) => {
    const found = links.filter(({ b_lu_catalogue }) => b_lu_catalogue === code)
    expect(found.length).toBeGreaterThan(0)
    for (const link of found) expect(link.g_crop_eppo).toBe(eppo)
  })
})
