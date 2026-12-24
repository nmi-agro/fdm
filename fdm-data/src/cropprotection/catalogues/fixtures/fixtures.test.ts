import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import type { CtgbAuthorisation, CtgbUse } from "../ctgb-api.types"
import { fixtureProducts, fixturesDate } from "./products"

// These tests check the test data itself: after a refresh, every product must still show the case
// it is in the list for. They read the Ctgb data directly, so they don't depend on the translation.

const folder = new URL("./", import.meta.url)
const load = (file: string): CtgbAuthorisation =>
  JSON.parse(readFileSync(new URL(`${file}.json`, folder), "utf8"))

const isProfessional = (userType?: { type: string }) => userType?.type !== "NonProfessional"
const isOpenField = (use: CtgbUse) => !!use.targetLocations?.some(({ id }) => id === 2)
const expiry = (product: CtgbAuthorisation) => product.authorisation.expirationDate ?? ""
const labels = (product: CtgbAuthorisation, key: "actual" | "previous") =>
  (product.authorisation[key] ?? [])
    .filter(({ userType }) => isProfessional(userType))
    .flatMap(({ wCodings }) => wCodings ?? [])
const activeSubstances = (product: CtgbAuthorisation) =>
  (product.compositions?.substances ?? []).filter((item) => item.function?.isActiveSubstance)
const parameters = (use: CtgbUse, code: string) =>
  (use.restrictions ?? []).map((item) => item.parameters?.find((p) => p.code === code)?.value)
const names = (nodes: unknown) => JSON.stringify(nodes) ?? ""

const cases: Record<string, (product: CtgbAuthorisation, uses: CtgbUse[]) => boolean> = {
  dagonis: (p, uses) =>
    expiry(p) > fixturesDate && uses.some(isOpenField) && !uses.every(isOpenField),
  "luna-sensation": (p) =>
    expiry(p) < fixturesDate &&
    !labels(p, "actual").length &&
    labels(p, "previous").some(({ graceUsageDate = "" }) => graceUsageDate > fixturesDate),
  fontelis: (p) => expiry(p) < fixturesDate && expiry(p) > "2025-06-24",
  "thiovit-jet-expired": (p) => expiry(p) < "2025-06-24",
  "thiovit-jet": (_, uses) =>
    uses.some((use) => isProfessional(use.userType)) &&
    uses.some((use) => !isProfessional(use.userType)),
  rosan: (p) =>
    expiry(p) > fixturesDate &&
    !labels(p, "actual").length &&
    labels(p, "previous").every(({ graceUsageDate = "" }) => graceUsageDate < fixturesDate),
  "tachigaren-ls": (p) => !labels(p, "actual").length && !labels(p, "previous").length,
  "zampro-plus": (p) =>
    labels(p, "actual").length > 0 && labels(p, "actual").every((label) => !label.instructionOfUse),
  "ranman-top": (p) => labels(p, "actual").length === 2,
  natuurazijn: (p, uses) =>
    p.authorisationType.type === "Basisstof" &&
    !p.authorisation.registrationNumber?.nl &&
    expiry(p) > "7000" &&
    uses.some((use) => names(use.targetOrganisms).includes("nkruid")),
  sucrose: (_, uses) => uses.some((use) => use.maximumProductDose?.ratio === 0),
  "movento-exemption": (p) =>
    p.authorisationType.type === "Vrijstelling" && !p.authorisation.registrationNumber?.nl,
  "dpx-qgu42": (_, uses) =>
    uses.some(({ amountOfApplications: a }) => a?.perUse === 2 && a.perCropSeason === 4),
  "captosan-500-sc": (_, uses) =>
    uses.some(({ applicationTiming: t }) => Number(t?.fromMonth) > Number(t?.toMonth)),
  surround: (_, uses) => uses.some(({ growthStage: g }) => Number(g?.from) > Number(g?.to)),
  homerun: (_, uses) => uses.some((use) => !use.targetCrops?.length),
  pirimor: (_, uses) => uses.some(({ watervolumeScale: w }) => Number(w?.min) > Number(w?.max)),
  dutchtrig: (p) =>
    activeSubstances(p).some(
      (item) => !item.substance.casNumber && /\^/.test(item.concentration ?? ""),
    ),
  daiko: (p) => activeSubstances(p).length < (p.compositions?.substances?.length ?? 0),
  "fox-480-sc": (_, uses) =>
    uses.length === 2 && JSON.stringify(uses[0]) === JSON.stringify(uses[1]),
  "roundup-dynamic": (_, uses) =>
    uses.length === 2 && JSON.stringify(uses[0]) !== JSON.stringify(uses[1]),
  scelta: (_, uses) =>
    uses.some((use) =>
      use.restrictions?.some(
        ({ parameters: list }) => list?.filter(({ code }) => code === "{locatie}").length === 2,
      ),
    ),
  peak: (_, uses) => uses.some((use) => /jaar/.test(parameters(use, "{zin}").join())),
  "kerb-flo": (_, uses) =>
    uses.some(
      (use) => use.restrictions?.length === 3 && new Set(parameters(use, "{locatie}")).size === 2,
    ),
  segador: (_, uses) =>
    uses.some((use) => /waterorganismen|oppervlaktewater/.test(parameters(use, "{zin}").join())),
  raptol: (p) => activeSubstances(p).length === 2,
  vitorna: (p) => activeSubstances(p).length === 2,
  beloukha: (p) => activeSubstances(p)[0].substance.nameNL?.includes("Pelargonzuur") === true,
  sankari: (p) => activeSubstances(p)[0].substance.nameNL?.includes("Pelargonzuur") === true,
  "regulex-10sg": (p) => activeSubstances(p)[0].substance.nameNL?.includes("gibberell") === true,
  "decis-protech": (p) => activeSubstances(p)[0].substance.nameNL === "deltamethrin",
  clonex: (p) => !isProfessional(p.userType),
  "freshline-fruteen": (p, uses) => isProfessional(p.userType) && !uses.some(isOpenField),
}

describe("Ctgb test data", () => {
  it("has one file per product in the list", () => {
    const files = readdirSync(folder).filter((name) => name.endsWith(".json"))
    expect(files.sort()).toEqual(fixtureProducts.map(({ file }) => `${file}.json`).sort())
  })

  it.each(fixtureProducts)("$file: $reason", ({ id, file, uses }) => {
    const product = load(file)
    expect(product.id).toBe(id)
    if (uses) {
      expect(new Set(product.uses?.map((use) => use.nameOfUse.name))).toEqual(new Set(uses))
    }
    expect(cases[file](product, product.uses ?? [])).toBe(true)
  })
})
