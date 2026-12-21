import { describe, expect, it } from "vitest"
import {
  type FarmAttentionInput,
  getAttentionItems,
  getNormStatus,
  getWeidemelkStatus,
  hasPendingCalculations,
  splitVisibleAttentionItems,
} from "./farm-attention"
import { SOIL_INDICATOR_INSUFFICIENT_SCORE } from "./farm-attention"
import { getScoreTier } from "./indicators"

/** A farm with nothing to report in the current year, with all calculations done. */
function quietFarm(overrides: Partial<FarmAttentionInput> = {}): FarmAttentionInput {
  return {
    b_id_farm: "farm1",
    calendar: "2026",
    currentYear: 2026,
    canWrite: true,
    fields: { count: 4, missingMainCultivation: 0 },
    cultivationSuggestions: 0,
    harvestsMissing: { count: 0, cropName: null },
    soil: { fieldsWithoutAnalysis: 0, fieldsWithOldAnalysis: 0 },
    dataRequestsWaiting: 0,
    weidemelk: null,
    grazingToday: null,
    failedCalculations: [],
    norms: {
      items: [
        { key: "nitrogen", label: "stikstof", used: 100, limit: 200, unit: "kg N" },
        { key: "phosphate", label: "fosfaat", used: 50, limit: 100, unit: "kg P₂O₅" },
        { key: "manure", label: "dierlijke mest", used: 80, limit: 170, unit: "kg N" },
      ],
      fieldsNotCounted: 0,
    },
    nitrogenBalance: { balance: 50, target: 100, hasHarvests: true },
    soilIndicators: { improvable: [] },
    fertilizerPlan: { outdated: false },
    mineralization: null,
    ...overrides,
  }
}

const ids = (input: FarmAttentionInput) => getAttentionItems(input).map((item) => item.id)

describe("getNormStatus", () => {
  it("is exceeded above the limit, almost full from 90 % and within below that", () => {
    expect(getNormStatus({ used: 201, limit: 200 })).toBe("exceeded")
    expect(getNormStatus({ used: 200, limit: 200 })).toBe("almost-full")
    expect(getNormStatus({ used: 180, limit: 200 })).toBe("almost-full")
    expect(getNormStatus({ used: 179, limit: 200 })).toBe("within")
  })
})

describe("getAttentionItems", () => {
  it("returns no rows for a farm with nothing to report", () => {
    expect(getAttentionItems(quietFarm())).toEqual([])
  })

  it("puts an exceeded norm first as the only urgent row, with the uncounted fields", () => {
    const items = getAttentionItems(
      quietFarm({
        fields: { count: 4, missingMainCultivation: 1 },
        harvestsMissing: { count: 2, cropName: null },
        norms: {
          items: [
            { key: "nitrogen", label: "stikstof", used: 230, limit: 200, unit: "kg N" },
            { key: "phosphate", label: "fosfaat", used: 95, limit: 100, unit: "kg P₂O₅" },
          ],
          fieldsNotCounted: 1,
        },
      }),
    )
    expect(items.map((item) => item.id)).toEqual([
      "norm-exceeded",
      "missing-main-cultivation",
      "norm-almost-full",
      "harvest-missing",
    ])
    expect(items.filter((item) => item.level === "urgent")).toHaveLength(1)
    expect(items[0].title).toBe("Gebruiksruimte overschreden")
    expect(items[0].detail).toContain("30 kg N te veel")
    expect(items[0].detail).toContain("1 perceel telt nog niet mee")
  })

  it("shows an almost full norm and today's grazing in the current year only", () => {
    const input = quietFarm({
      norms: {
        items: [{ key: "nitrogen", label: "stikstof", used: 190, limit: 200, unit: "kg N" }],
        fieldsNotCounted: 0,
      },
      grazingToday: { recorded: false },
    })
    expect(ids(input)).toEqual(["norm-almost-full", "grazing-today"])
    expect(ids({ ...input, calendar: "2025" })).toEqual([])
  })

  it("names low soil scores that a recommended measure can improve, and nothing else", () => {
    const items = getAttentionItems(
      quietFarm({
        soilIndicators: {
          improvable: [
            { name: "Waterretentie", fields: 3 },
            { name: "Stikstoflevering", fields: 2 },
            { name: "Bodemverdichting", fields: 1 },
            { name: "Zuurgraad", fields: 1 },
          ],
        },
      }),
    )
    expect(items.map((item) => item.id)).toEqual(["soil-indicators"])
    // The low score leads, per field rather than as a verdict on the farm; the measures are
    // offered as help, not as something left undone
    expect(items[0].title).toBe("Waterretentie scoort onvoldoende op 3 percelen")
    expect(items[0].detail).toBe(
      "Ook stikstoflevering op 2 percelen, bodemverdichting op 1 perceel en 1 andere indicator. Aanbevolen maatregelen kunnen dit verbeteren.",
    )
    expect(items[0]).toMatchObject({ level: "info", dismissible: true })
    // A low score without a measure that improves it is no point
    expect(ids(quietFarm({ soilIndicators: { improvable: [] } }))).toEqual([])
  })

  it("uses the same threshold for an insufficient score as the indicator tiers", () => {
    expect(getScoreTier(SOIL_INDICATOR_INSUFFICIENT_SCORE - 1)).toBe("red")
    expect(getScoreTier(SOIL_INDICATOR_INSUFFICIENT_SCORE)).not.toBe("red")
  })

  it("reports a nitrogen surplus only once harvests are recorded", () => {
    const over = { balance: 150, target: 100 }
    expect(ids(quietFarm({ nitrogenBalance: { ...over, hasHarvests: true } }))).toEqual([
      "nitrogen-surplus",
    ])
    expect(ids(quietFarm({ nitrogenBalance: { ...over, hasHarvests: false } }))).toEqual([])
  })

  it("reports Weidemelk only when the missing days no longer fit in the season", () => {
    const weidemelk = { qualifyingDays: 40, plannedDays: 10, remainingSeasonDays: 90 }
    expect(ids(quietFarm({ weidemelk }))).toEqual([])
    expect(ids(quietFarm({ weidemelk: { ...weidemelk, remainingSeasonDays: 70 } }))).toEqual([
      "weidemelk",
    ])
    expect(
      ids(quietFarm({ weidemelk: { ...weidemelk, qualifyingDays: 120, remainingSeasonDays: 0 } })),
    ).toEqual([])
  })

  it("offers to review the suggestions only to writers when there are suggestions", () => {
    const input = quietFarm({
      fields: { count: 4, missingMainCultivation: 2 },
      cultivationSuggestions: 2,
    })
    expect(getAttentionItems(input)[0].action).toEqual({
      label: "Controleer voorstellen",
      kind: "review-suggestions",
    })
    expect(getAttentionItems({ ...input, cultivationSuggestions: 0 })[0].action).toMatchObject({
      label: "Hoofdteelten vastleggen",
    })
    expect(getAttentionItems({ ...input, canWrite: false })[0].action).toMatchObject({
      label: "Bekijk bouwplan",
    })
  })

  it("shows a pending action while the suggestions load, so the label does not swap", () => {
    const input = quietFarm({
      fields: { count: 4, missingMainCultivation: 2 },
      cultivationSuggestions: undefined,
    })
    expect(getAttentionItems(input)[0].action).toEqual({
      label: "Voorstellen zoeken",
      kind: "pending",
    })
  })

  it("says which calculations failed, with a retry, instead of looking complete", () => {
    const items = getAttentionItems(
      quietFarm({ failedCalculations: ["de gebruiksruimte", "de balansen"], norms: null }),
    )
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      id: "calculation-failed",
      level: "attention",
      title: "De gebruiksruimte en de balansen konden niet worden berekend",
      detail: "Daardoor kunnen hier punten ontbreken.",
      action: { label: "Opnieuw proberen", kind: "retry" },
      dismissible: false,
    })
  })

  it("offers a view instead of a change to users who may only read the farm", () => {
    const input = quietFarm({
      harvestsMissing: { count: 1, cropName: "Snijmaïs" },
      soil: { fieldsWithoutAnalysis: 1, fieldsWithOldAnalysis: 0 },
      fertilizerPlan: { outdated: true },
      canWrite: false,
    })
    expect(
      getAttentionItems({ ...input, fields: { count: 4, missingMainCultivation: 1 } }).map(
        (item) => item.action.label,
      ),
    ).toEqual(["Bekijk bouwplan", "Bekijk bouwplan", "Bekijk percelen", "Bekijk rapporten"])
  })

  it("lets only info rows be hidden", () => {
    const items = getAttentionItems(
      quietFarm({
        fields: { count: 4, missingMainCultivation: 1 },
        harvestsMissing: { count: 1, cropName: null },
      }),
    )
    expect(items.map((item) => [item.level, item.dismissible])).toEqual([
      ["attention", false],
      ["info", true],
    ])
  })

  it("ignores calculations that are loading or not available", () => {
    const input = quietFarm({ norms: undefined, nitrogenBalance: null })
    expect(getAttentionItems(input)).toEqual([])
    expect(hasPendingCalculations(input)).toBe(true)
    expect(hasPendingCalculations(quietFarm())).toBe(false)
  })

  it("waits for the count of data requests, but not when there is none to wait for", () => {
    expect(hasPendingCalculations(quietFarm({ dataRequestsWaiting: undefined }))).toBe(true)
    expect(hasPendingCalculations(quietFarm({ dataRequestsWaiting: null }))).toBe(false)
  })

  it("says when fields are missing from the usage norms, unless a norm is exceeded already", () => {
    const norms = {
      items: [{ key: "nitrogen" as const, label: "stikstof", used: 100, limit: 200, unit: "kg N" }],
      fieldsNotCounted: 2,
    }
    const items = getAttentionItems(quietFarm({ norms }))
    expect(items.map((item) => item.id)).toEqual(["norm-incomplete"])
    expect(items[0].title).toBe("Gebruiksruimte niet volledig berekend")
    expect(items[0].detail).toContain("Voor 2 percelen lukte het niet")
    const over = { ...norms, items: [{ ...norms.items[0], used: 250 }] }
    expect(ids(quietFarm({ norms: over }))).toEqual(["norm-exceeded"])
  })

  it("calls only a missing soil analysis an estimate, not an old one", () => {
    const old = getAttentionItems(
      quietFarm({ soil: { fieldsWithoutAnalysis: 0, fieldsWithOldAnalysis: 2 } }),
    )
    expect(old[0].title).toBe("2 percelen met een bodemanalyse ouder dan 4 jaar")
    expect(old[0].detail).toBeUndefined()
    const missing = getAttentionItems(
      quietFarm({ soil: { fieldsWithoutAnalysis: 1, fieldsWithOldAnalysis: 0 } }),
    )
    expect(missing[0].title).toBe("1 perceel zonder gemeten bodemanalyse")
    expect(missing[0].detail).toBe("Zonder gemeten bodemanalyse rekenen we met een schatting.")
  })

  it("names the most urgent mineralization signal and lists the others", () => {
    const items = getAttentionItems(
      quietFarm({
        mineralization: {
          fieldsNeedingAttention: 4,
          signals: [
            { label: "N-tekort verwacht", fields: 3 },
            { label: "Hoge uitspoeling", fields: 1 },
          ],
        },
      }),
    )
    expect(items.map((item) => item.id)).toEqual(["mineralization"])
    expect(items[0].title).toBe("N-tekort verwacht op 3 percelen")
    expect(items[0].detail).toBe("Ook: hoge uitspoeling op 1 perceel.")
  })
})

describe("splitVisibleAttentionItems", () => {
  const item = (level: "urgent" | "info") =>
    ({
      id: "harvest-missing",
      level,
      title: "",
      action: { label: "", href: "" },
      dismissible: level === "info",
    }) as const

  it("shows at most five rows", () => {
    const { visible, hidden } = splitVisibleAttentionItems(
      Array.from({ length: 7 }, () => item("info")),
    )
    expect(visible).toHaveLength(5)
    expect(hidden).toHaveLength(2)
  })

  it("never hides an urgent row", () => {
    const { visible, hidden } = splitVisibleAttentionItems(
      Array.from({ length: 6 }, () => item("urgent")),
    )
    expect(visible).toHaveLength(6)
    expect(hidden).toHaveLength(0)
  })
})

describe("getWeidemelkStatus", () => {
  const status = (qualifyingDays: number, plannedDays: number, remainingSeasonDays: number) =>
    getWeidemelkStatus({ qualifyingDays, plannedDays, remainingSeasonDays })

  it("is reached at 120 days, whatever is left of the season", () => {
    expect(status(120, 0, 0)).toBe("reached")
    expect(status(130, 0, 50)).toBe("reached")
  })

  it("is on track when the planned days cover the missing days", () => {
    expect(status(80, 40, 100)).toBe("on-track")
  })

  it("is at risk when the missing days fit in the season but are not planned", () => {
    expect(status(80, 10, 100)).toBe("at-risk")
    expect(status(80, 0, 40)).toBe("at-risk")
  })

  it("is out of reach when the missing days no longer fit in the season", () => {
    expect(status(80, 40, 39)).toBe("out-of-reach")
    // A past year has no season left
    expect(status(100, 0, 0)).toBe("out-of-reach")
  })
})
