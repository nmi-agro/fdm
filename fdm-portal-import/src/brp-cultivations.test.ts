import { describe, expect, it } from "vitest"
import type { ImportFarmStep } from "./schemas"
import { applyBrpCultivations, type BrpCatalogueEntry, type BrpCrop } from "./brp-cultivations"

type StepOf<N extends ImportFarmStep["functionName"]> = Extract<ImportFarmStep, { functionName: N }>

const years = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index)

function entry(
  b_lu_catalogue: string,
  b_lu_name: string,
  b_lu_harvestable: BrpCatalogueEntry["b_lu_harvestable"],
  b_lu_croprotation: BrpCatalogueEntry["b_lu_croprotation"],
  b_lu_start_default: string,
  b_date_harvest_default: string,
  b_lu_ya = years(2009, 2026),
): BrpCatalogueEntry {
  return {
    b_lu_catalogue,
    b_lu_name,
    b_lu_harvestable,
    b_lu_croprotation,
    b_lu_start_default,
    b_date_harvest_default,
    b_lu_ya,
  }
}

const catalogue = [
  entry("nl_265", "grasland, blijvend", "multiple", "grass", "10-15", "07-15"),
  entry("nl_266", "grasland, tijdelijk", "multiple", "grass", "10-15", "07-15"),
  entry("nl_233", "tarwe, winter-", "once", "cereal", "10-01", "08-14"),
  entry("nl_259", "mais, snij-", "once", "maize", "04-15", "10-14"),
  entry("nl_256", "bieten, suiker-", "once", "sugarbeet", "04-01", "10-14"),
  entry("nl_old", "gras, vervallen", "multiple", "grass", "10-15", "07-15", years(2015, 2022)),
  entry("nl_new", "wintergewas, nieuw", "once", "cereal", "10-01", "08-14", years(2022, 2026)),
]

function step<N extends ImportFarmStep["functionName"]>(
  functionName: N,
  args: Partial<StepOf<N>["arguments"]>,
  warnings: string[] = [],
): StepOf<N> {
  return { functionName, status: "valid", warnings, arguments: args } as unknown as StepOf<N>
}

const field = (b_start = "2020-01-01T00:00:00+01:00", b_end: string | null = null) =>
  step("addField", { b_id_source: "f1", b_name: "Perceel 1", b_start, b_end })
const legacy = (
  id: string,
  b_lu_catalogue: string,
  b_lu_start: string,
  b_lu_end: string | null,
  warnings?: string[],
) =>
  step(
    "addCultivation",
    { b_lu_id_source: id, b_id_source: "f1", b_lu_catalogue, b_lu_start, b_lu_end },
    warnings,
  )
const harvest = (b_lu_id_source: string, b_lu_harvest_date: string) =>
  step("addHarvest", { b_lu_id_source, b_lu_harvest_date })
const grazing = (l_grazing_start: string, l_grazing_end: string) =>
  step("addGrazing", { b_id_source: "f1", l_grazing_start, l_grazing_end })

function apply(
  steps: ImportFarmStep[],
  crops: Record<number, string>,
  isGrassland?: (b_id_source: string, year: number) => boolean,
  calendar = 2026,
) {
  const brp: BrpCrop[] = Object.entries(crops).map(([year, b_lu_catalogue]) => ({
    year: Number(year),
    b_lu_catalogue,
  }))
  return applyBrpCultivations({
    steps,
    crops: new Map([["f1", brp]]),
    catalogue,
    calendar,
    isGrassland,
  })
}

/** The cultivations as `[code, start, end]`. */
const cultivations = (steps: ImportFarmStep[]) =>
  steps.flatMap((s) =>
    s.functionName === "addCultivation"
      ? [[s.arguments.b_lu_catalogue, s.arguments.b_lu_start, s.arguments.b_lu_end]]
      : [],
  )
const place = (crops: Record<number, string>, ...steps: ImportFarmStep[]) =>
  cultivations(apply(steps.length > 0 ? steps : [field()], crops).steps)

describe("applyBrpCultivations, cultivations", () => {
  it("sows a winter crop in the year before, also before the field starts", () => {
    expect(place({ 2022: "nl_233" }, field("2022-01-01T00:00:00+01:00"))).toEqual([
      ["nl_233", "2021-10-01", "2022-08-14"],
    ])
  })

  it("keeps a grassland of several years as one cultivation that runs on", () => {
    expect(place({ 2021: "nl_265", 2022: "nl_265", 2023: "nl_265" })).toEqual([
      ["nl_265", "2020-10-15", null],
    ])
  })

  it("ends a grassland in its last year before a crop that is sown in spring", () => {
    expect(place({ 2021: "nl_265", 2022: "nl_265", 2023: "nl_259" })).toEqual([
      ["nl_265", "2020-10-15", "2022-12-31"],
      ["nl_259", "2023-04-15", "2023-10-14"],
    ])
  })

  it("ends a grassland the day before a winter crop or another grassland", () => {
    expect(place({ 2021: "nl_265", 2022: "nl_266", 2023: "nl_233" })).toEqual([
      ["nl_265", "2020-10-15", "2021-10-14"],
      ["nl_266", "2021-10-15", "2022-09-30"],
      ["nl_233", "2022-10-01", "2023-08-14"],
    ])
  })

  it("sows a winter crop after the harvest of the previous crop", () => {
    expect(place({ 2022: "nl_256", 2023: "nl_233" })).toEqual([
      ["nl_256", "2022-04-01", "2022-10-14"],
      ["nl_233", "2022-10-15", "2023-08-14"],
    ])
  })

  it("keeps a crop that is harvested once per year", () => {
    expect(place({ 2022: "nl_259", 2023: "nl_259" })).toHaveLength(2)
  })

  it("leaves a year without a BRP crop, or with an unknown code, empty", () => {
    expect(place({ 2020: "nl_265", 2021: "nl_unknown", 2022: "nl_265" })).toEqual([
      ["nl_265", "2019-10-15", "2020-12-31"],
      ["nl_265", "2021-10-15", null],
    ])
  })

  it("only uses the years in which the field is in use, up to the calendar year", () => {
    const crops = Object.fromEntries(years(2019, 2025).map((year) => [year, "nl_259"]))
    const steps = [field("2021-01-01T00:00:00+01:00", "2023-12-31T23:59:59+01:00")]
    expect(place(crops, ...steps).map(([, start]) => start)).toEqual([
      "2021-04-15",
      "2022-04-15",
      "2023-04-15",
    ])
    expect(cultivations(apply(steps, crops, undefined, 2022).steps)).toHaveLength(2)
  })

  it("ends a grassland when the field ends", () => {
    expect(place({ 2022: "nl_265" }, field(undefined, "2023-12-31T23:59:59+01:00"))).toEqual([
      ["nl_265", "2021-10-15", "2023-12-31"],
    ])
  })

  it("respects the years in which a code is available", () => {
    expect(place({ 2022: "nl_old", 2023: "nl_old" })).toEqual([
      ["nl_old", "2021-10-15", "2022-12-31"],
    ])
    expect(place({ 2022: "nl_new" })).toEqual([["nl_new", "2022-01-01", "2022-08-14"]])
  })

  it("replaces the legacy cultivations, directly after the field, without changing its input", () => {
    const steps = [field(), legacy("lu1", "nl_256", "2022-04-01", null), step("addMeasure", {})]
    const copy = structuredClone(steps)
    const result = apply(steps, { 2022: "nl_259" }).steps
    expect(result.map((s) => s.functionName)).toEqual(["addField", "addCultivation", "addMeasure"])
    expect(cultivations(result)).toEqual([["nl_259", "2022-04-15", "2022-10-14"]])
    expect(steps).toEqual(copy)
  })

  it("adds nothing to an invalid field", () => {
    expect(place({ 2022: "nl_259" }, { ...field(), status: "invalid" })).toEqual([])
  })
})

describe("applyBrpCultivations, harvests", () => {
  it("ends a crop that is harvested once on its legacy harvest and sows the next one after it", () => {
    const { steps } = apply(
      [field(), legacy("lu1", "nl_256", "2022-03-20", "2022-11-10"), harvest("lu1", "2022-11-10")],
      { 2022: "nl_256", 2023: "nl_233" },
    )
    expect(cultivations(steps)).toEqual([
      ["nl_256", "2022-04-01", "2022-11-10"],
      ["nl_233", "2022-11-11", "2023-08-14"],
    ])
    expect(steps.at(-1)).toMatchObject({
      status: "valid",
      arguments: { b_lu_id_source: "brp:f1:2022" },
    })
  })

  it("leaves out a harvest of another crop than the BRP has", () => {
    const { steps, conflicts } = apply(
      [field(), legacy("lu1", "nl_256", "2022-04-01", null), harvest("lu1", "2022-10-20")],
      { 2022: "nl_259" },
    )
    expect(steps.at(-1)).toMatchObject({
      status: "invalid",
      warnings: ["no_matching_cultivation"],
      arguments: { b_lu_id_source: null },
    })
    expect(conflicts).toEqual([])
  })

  it("gives a mowing to a BRP grassland with another code", () => {
    const { steps, conflicts } = apply(
      [field(), legacy("lu1", "nl_266", "2022-01-01", "2022-12-31"), harvest("lu1", "2022-06-01")],
      { 2022: "nl_265" },
    )
    expect(steps.at(-1)).toMatchObject({
      status: "valid",
      arguments: { b_lu_id_source: "brp:f1:2022" },
    })
    expect(conflicts).toEqual([])
  })
})

describe("applyBrpCultivations, grassland conflicts", () => {
  const conflicting = [
    field(),
    legacy("lu1", "nl_265", "2022-01-01", "2022-12-31"),
    harvest("lu1", "2022-06-01"),
    grazing("2022-07-01", "2022-08-31"),
  ]

  it("reports mowings and grazings without grassland and leaves them out", () => {
    const { steps, conflicts } = apply(conflicting, { 2022: "nl_259" })
    expect(conflicts).toEqual([
      {
        b_id_source: "f1",
        b_name: "Perceel 1",
        year: 2022,
        b_lu_catalogue: "nl_259",
        b_lu_name: "mais, snij-",
        mowings: 1,
        grazings: 1,
      },
    ])
    expect(cultivations(steps)).toEqual([["nl_259", "2022-04-15", "2022-10-14"]])
    expect(steps.slice(-2).map((s) => [s.status, s.warnings])).toEqual([
      ["invalid", ["no_matching_cultivation"]],
      ["invalid", ["no_grassland"]],
    ])
  })

  it("uses the legacy grassland when the user confirms it, as one cultivation with the next year", () => {
    const { steps, conflicts } = apply(
      conflicting,
      { 2022: "nl_259", 2023: "nl_265" },
      (_field, year) => year === 2022,
    )
    expect(conflicts).toHaveLength(1)
    expect(cultivations(steps)).toEqual([["nl_265", "2021-10-15", null]])
    expect(steps.every((s) => s.status === "valid")).toBe(true)
  })

  it("does not let a confirmed grassland run on into a year that was no grassland", () => {
    const steps = [
      field(),
      legacy("lu1", "nl_265", "2022-01-01", "2023-12-31"),
      harvest("lu1", "2022-06-01"),
      harvest("lu1", "2023-04-10"),
    ]
    const only2022 = (_field: string, year: number) => year === 2022
    // Without a BRP crop in 2023, and with a crop that is sown after the mowing
    const empty = apply(steps, {}, only2022)
    expect(cultivations(empty.steps)).toEqual([["nl_265", "2021-10-15", "2022-12-31"]])
    expect(empty.steps.slice(-2).map((s) => s.status)).toEqual(["valid", "invalid"])
    const maize = apply(steps, { 2023: "nl_259" }, only2022)
    expect(cultivations(maize.steps)[0]).toEqual(["nl_265", "2021-10-15", "2022-12-31"])
    expect(maize.steps.slice(-2).map((s) => s.status)).toEqual(["valid", "invalid"])
  })

  it("uses temporary grassland when the legacy grassland was made up or missing", () => {
    const generated = [
      field(),
      legacy("lu1", "nl_265", "2022-01-01", "2022-12-31", ["missing_grass"]),
      harvest("lu1", "2022-06-01"),
    ]
    for (const steps of [generated, [field(), grazing("2022-06-01", "2022-06-10")]]) {
      const result = apply(steps, {}, () => true)
      expect(result.conflicts).toMatchObject([{ year: 2022, b_lu_catalogue: null }])
      expect(cultivations(result.steps)).toEqual([["nl_266", "2021-10-15", null]])
      expect(result.steps.at(-1)?.status).toBe("valid")
    }
  })

  it("asks about a grazing that only lacks its number of animals, not about other invalid ones", () => {
    const invalid = (warning: string): ImportFarmStep => ({
      ...grazing("2022-06-01", "2022-06-10"),
      status: "invalid",
      warnings: [warning],
    })
    const crops = { 2022: "nl_259" }

    expect(apply([field(), invalid("missing_grazing_count")], crops).conflicts).toEqual([
      expect.objectContaining({ year: 2022, grazings: 1 }),
    ])
    expect(apply([field(), invalid("unknown_cattle_type")], crops).conflicts).toEqual([])
  })

  it("needs grassland on every day of a grazing over several years", () => {
    const steps = [field(), grazing("2021-11-01", "2023-02-01")]
    const crops = { 2021: "nl_259", 2022: "nl_259", 2023: "nl_265" }
    // 2021 has grass from after the maize only when 2022 is grassland
    expect(apply(steps, crops).conflicts.map((c) => c.year)).toEqual([2021, 2022])
    expect(apply(steps, crops, (_, year) => year === 2021).steps.at(-1)?.status).toBe("invalid")
    expect(apply(steps, crops, () => true).steps.at(-1)?.status).toBe("valid")
  })

  it("does not ask about a year in which the field is not in use", () => {
    const { steps, conflicts } = apply(
      [
        field("2022-01-01T00:00:00+01:00", "2022-12-31T23:59:59+01:00"),
        grazing("2021-06-01", "2021-06-10"),
        grazing("2023-06-01", "2023-06-10"),
      ],
      { 2022: "nl_259" },
      () => true,
    )
    expect(conflicts).toEqual([])
    expect(cultivations(steps)).toEqual([["nl_259", "2022-04-15", "2022-10-14"]])
    expect(steps.slice(-2).map((s) => s.status)).toEqual(["invalid", "invalid"])
  })

  it("keeps the grassland for a first cut before maize", () => {
    const { steps, conflicts } = apply(
      [field(), legacy("lu1", "nl_265", "2021-01-01", null), harvest("lu1", "2022-04-10")],
      { 2021: "nl_265", 2022: "nl_259" },
    )
    expect(conflicts).toEqual([])
    expect(cultivations(steps)).toEqual([
      ["nl_265", "2020-10-15", "2022-04-10"],
      ["nl_259", "2022-04-15", "2022-10-14"],
    ])
  })

  it("does not keep a grassland into a year in which its code is not available", () => {
    const { steps, conflicts } = apply(
      [field(), legacy("lu1", "nl_265", "2021-01-01", null), harvest("lu1", "2023-04-10")],
      { 2021: "nl_old", 2022: "nl_old", 2023: "nl_259" },
    )
    expect(cultivations(steps)[0]).toEqual(["nl_old", "2020-10-15", "2022-12-31"])
    expect(conflicts).toMatchObject([{ year: 2023, b_lu_catalogue: "nl_259", mowings: 1 }])
  })

  it("does not ask about a BRP grassland on a field that starts in the summer", () => {
    const { steps, conflicts } = apply(
      [field("2020-08-01T00:00:00+02:00"), grazing("2020-09-01", "2020-09-10")],
      { 2020: "nl_265", 2021: "nl_265" },
    )
    expect(conflicts).toEqual([])
    expect(steps.at(-1)?.status).toBe("valid")
  })

  it("does not ask about years after the calendar year", () => {
    const { steps, conflicts } = apply(
      [field(), grazing("2026-06-01", "2026-06-10")],
      { 2025: "nl_259", 2026: "nl_265" },
      undefined,
      2025,
    )
    expect(conflicts).toEqual([])
    expect(steps.at(-1)?.status).toBe("invalid")
  })

  it("sows a winter crop after the last grazing of the year", () => {
    const { steps, conflicts } = apply([field(), grazing("2021-10-05", "2021-10-20")], {
      2021: "nl_265",
      2022: "nl_233",
    })
    expect(conflicts).toEqual([])
    expect(cultivations(steps)).toEqual([
      ["nl_265", "2020-10-15", "2021-10-20"],
      ["nl_233", "2021-10-21", "2022-08-14"],
    ])
  })
})

describe("applyBrpCultivations, any combination of crops", () => {
  it("never has two cultivations at the same time, or a code in a year without it", () => {
    // A fixed sequence, so a failure can be repeated
    let seed = 42
    const random = (max: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return Math.floor((seed / 2147483648) * max)
    }
    const codes = [...catalogue.map((c) => c.b_lu_catalogue), "nl_unknown"]
    const day = (year: number) =>
      `${year}-${String(1 + random(12)).padStart(2, "0")}-${String(1 + random(28)).padStart(2, "0")}`

    for (let round = 0; round < 3000; round++) {
      const crops: Record<number, string> = {}
      const steps: ImportFarmStep[] = [
        field(undefined, random(3) === 0 ? "2025-12-31T23:59:59+01:00" : null),
      ]
      for (const year of years(2020, 2026)) {
        if (random(6) > 0) crops[year] = codes[random(codes.length)]
        const code = codes[random(codes.length)]
        steps.push(legacy(`lu${year}`, code, `${year}-01-01`, `${year}-12-31`))
        steps.push(harvest(`lu${year}`, day(year)))
        const [from, to] = [day(year), day(year + random(2))].sort()
        steps.push(grazing(from, to))
      }
      const result = apply(steps, crops, () => random(2) === 0)
      const placed = cultivations(result.steps)
      placed.forEach(([code, start, end], index) => {
        const available = catalogue.find((c) => c.b_lu_catalogue === code)?.b_lu_ya
        for (const date of end === null ? [start] : [start, end]) {
          const year = Number(String(date).slice(0, 4))
          // The catalogue of the test starts in 2009 and ends in 2026
          expect(available?.includes(year), JSON.stringify(placed)).toBe(true)
        }
        const next = placed[index + 1]
        if (end !== null) expect(String(end) > String(start), JSON.stringify(placed)).toBe(true)
        if (next) {
          expect(end !== null && String(end) < String(next[1]), JSON.stringify(placed)).toBe(true)
        }
      })
    }
  })
})
