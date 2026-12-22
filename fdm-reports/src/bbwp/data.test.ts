import type { FdmType } from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"

const core = vi.hoisted(() => ({
  getFarm: vi.fn(),
  getMeasuresForFarm: vi.fn(),
  getCultivationsForFarm: vi.fn(),
  getDataRequestForFarm: vi.fn(),
  getMatchingFieldIds: vi.fn(),
}))
// The BLN3 collector and scoring are tested in fdm-calculator
const calculator = vi.hoisted(() => ({
  collectInputForBln3ScoreForFarm: vi.fn(),
  getFarmIndicatorsFromInput: vi.fn(),
}))

vi.mock("@nmi-agro/fdm-core", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...core,
}))
vi.mock("@nmi-agro/fdm-calculator", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...calculator,
}))

const { collectBbwpInput, computeBbwpData, getBbwpInputHash } = await import("./data")
const { bbwpReportType, renderBbwpPdf } = await import("./index")
const { isBbwpIndicatorId } = await import("./labels")
const { bbwpReportSchema } = await import("./schema")
const { BbwpPdf } = await import("./pdf/BbwpPdf")
const { renderToBuffer } = await import("@react-pdf/renderer")
const { createElement } = await import("react")

const fdm = {} as FdmType

/** Synthetic fields: two scored, one buffer strip. */
const fields = [
  { b_id: "f1", b_name: "Akker", b_area: 1, b_bufferstrip: false },
  { b_id: "f2", b_name: "Weide", b_area: 3, b_bufferstrip: false },
  { b_id: "f3", b_name: "Strook", b_area: 0.5, b_bufferstrip: true },
]

const grass = {
  b_lu: "c1",
  b_lu_catalogue: "nl_265",
  b_lu_name: "Grasland, blijvend",
  b_lu_croprotation: "grass",
  b_lu_start: new Date("2025-01-01"),
  b_lu_end: null,
}

const measure = {
  b_id_measure: "bm1",
  m_id: "bln_BM1",
  m_name: "Vanggewas",
  m_summary: null,
  m_conflicts: null,
  m_start: new Date(2026, 2, 1),
  m_end: null,
}

/** A BLN3 score with the nine BBWP indicators at one value, plus one other indicator. */
const score = (index: number, value: number, bbwp: number) => ({
  indicators: [
    ...["GW_GWR", "GW_NLEA", "GW_WHC", "P_DS", "P_WS", "NUT_N", "NUT_P", "SW_NLEA", "SW_PLEA"].map(
      (indicator_id) => ({ indicator_id, status: 0, target: 0, index, impact: 0, score: value }),
    ),
    { indicator_id: "B_DI", status: 0, target: 0, index: 0.1, impact: 0, score: 0.1 },
  ],
  aggregations: [{ aggregation_id: "S_BBWP", score: bbwp }],
})

const indicators = {
  b_id_farm: "farm-1",
  year: 2026,
  fields: [
    {
      b_id: "f1",
      b_area: 1,
      score: score(0.2, 0.3, 0.3),
      soil_status: "estimated",
      has_bcs: false,
    },
    { b_id: "f2", b_area: 3, score: score(0.6, 0.8, 0.8), soil_status: "measured", has_bcs: true },
  ],
  excluded: [{ b_id: "f3", b_area: 0.5, exclusion_reason: "bufferstrip" }],
  farm: {
    indicators: [
      { indicator_id: "GW_GWR", index: 0.5, score: 0.675 },
      { indicator_id: "B_DI", index: 0.1, score: 0.1 },
    ],
    aggregations: [{ aggregation_id: "S_BBWP", score: 0.675 }],
  },
}

beforeEach(() => {
  vi.clearAllMocks()
  core.getFarm.mockResolvedValue({
    b_id_farm: "farm-1",
    b_name_farm: "Proefbedrijf",
    b_businessid_farm: "12345678",
    b_id_principal: "reader",
    roles: ["owner"],
  })
  core.getMeasuresForFarm.mockResolvedValue(new Map([["f1", [{ ...measure, b_id: "f1" }]]]))
  core.getCultivationsForFarm.mockResolvedValue(
    new Map([
      ["f1", [grass]],
      ["f2", [grass]],
    ]),
  )
  calculator.collectInputForBln3ScoreForFarm.mockResolvedValue({
    fields,
    inputs: new Map([
      ["f1", { b_lu_catalogue: "nl_265" }],
      ["f2", { b_lu_catalogue: "nl_265" }],
      ["f3", { isExcluded: true, exclusionReason: "bufferstrip" }],
    ]),
  })
  calculator.getFarmIndicatorsFromInput.mockResolvedValue(indicators)
})

describe("collectBbwpInput", () => {
  it("stores the per-field data as plain objects, without the reader", async () => {
    const input = await collectBbwpInput(fdm, "p1", "farm-1", 2026)

    expect(input.bln3Inputs).toEqual({
      f1: { b_lu_catalogue: "nl_265" },
      f2: { b_lu_catalogue: "nl_265" },
      f3: { isExcluded: true, exclusionReason: "bufferstrip" },
    })
    expect(Object.keys(input.measures)).toEqual(["f1"])
    expect(input.farm).not.toHaveProperty("roles")
    expect(input.farm).not.toHaveProperty("b_id_principal")
    expect(input.scope).toBeUndefined()
  })

  it("has the same hash for every reader and a new one when a field input changes", async () => {
    const first = getBbwpInputHash(await collectBbwpInput(fdm, "p1", "farm-1", 2026))
    core.getFarm.mockResolvedValue({
      b_id_farm: "farm-1",
      b_name_farm: "Proefbedrijf",
      b_businessid_farm: "12345678",
      b_id_principal: "advisor",
      roles: ["advisor"],
    })
    expect(getBbwpInputHash(await collectBbwpInput(fdm, "p2", "farm-1", 2026))).toBe(first)

    calculator.collectInputForBln3ScoreForFarm.mockResolvedValue({
      fields,
      inputs: new Map([["f1", { b_lu_catalogue: "nl_2014" }]]),
    })
    expect(getBbwpInputHash(await collectBbwpInput(fdm, "p1", "farm-1", 2026))).not.toBe(first)
  })
})

describe("computeBbwpData", () => {
  it("returns the BBWP scores per field and for the farm, valid against the schema", async () => {
    const input = await collectBbwpInput(fdm, "p1", "farm-1", 2026)
    const report = await computeBbwpData(fdm, input, { nmiApiKey: "key" })

    expect(bbwpReportSchema.safeParse(report).success).toBe(true)
    expect(calculator.getFarmIndicatorsFromInput).toHaveBeenCalledWith(
      fdm,
      "farm-1",
      2026,
      { fields, inputs: expect.any(Map) },
      "key",
    )
    expect(report.totalFields).toBe(3)
    expect(report.scoredFields).toBe(2)
    expect(report.totalArea).toBe(4.5)
    expect(report.scoredArea).toBe(4)
    expect(report.scores.farm).toEqual({
      bbwp: 0.675,
      bbwpIndex: expect.closeTo(0.675),
      indicators: [{ indicator_id: "GW_GWR", index: 0.5, score: 0.675 }],
    })
    const akker = report.scores.fields.find((field) => field.b_id === "f1")
    expect(akker).toMatchObject({
      b_name: "Akker",
      mainCrop: "Grasland, blijvend",
      soil_status: "estimated",
      bbwp: 0.3,
      measures: [{ m_id: "bln_BM1", m_name: "Vanggewas", m_start: "2026-03-01", m_end: null }],
    })
    // Only the nine BBWP indicators, in report order
    expect(akker?.indicators).toHaveLength(9)
    expect(akker?.indicators[0]).toEqual({ indicator_id: "GW_GWR", index: 0.2, score: 0.3 })
    expect(report.scores.excluded).toEqual([
      { b_id: "f3", b_name: "Strook", b_area: 0.5, exclusion_reason: "bufferstrip" },
    ])
    // Number and area of the fields per measure for the farm; the dates are with the field
    expect(report.totalMeasures).toBe(1)
    expect(report.measures).toEqual([
      { m_id: "bln_BM1", m_name: "Vanggewas", m_summary: null, fieldCount: 1, b_area: 1 },
    ])
  })

  describe("the BBWP score without measures", () => {
    /** Akker (1 ha) has a measure in its score input; Weide (3 ha) has none. */
    const compute = async (withoutMeasures: object) => {
      const f1 = { b_lu_catalogue: "nl_265", measures: [{ measure_id: "BM1", year: 2026 }] }
      calculator.collectInputForBln3ScoreForFarm.mockResolvedValue({
        fields,
        inputs: new Map<string, object>([
          ["f1", f1],
          ["f2", { b_lu_catalogue: "nl_265" }],
        ]),
      })
      calculator.getFarmIndicatorsFromInput.mockImplementation(async (_fdm, _farm, _year, input) =>
        input.inputs.get("f1").measures
          ? indicators
          : { ...indicators, fields: [{ ...indicators.fields[0], score: withoutMeasures }] },
      )
      return computeBbwpData(fdm, await collectBbwpInput(fdm, "p1", "farm-1", 2026), {
        nmiApiKey: "key",
      })
    }

    it("comes from scoring only the fields with measures again, without them", async () => {
      const report = await compute(score(0.2, 0.2, 0.2))

      expect(calculator.getFarmIndicatorsFromInput).toHaveBeenCalledTimes(2)
      expect(calculator.getFarmIndicatorsFromInput).toHaveBeenLastCalledWith(
        fdm,
        "farm-1",
        2026,
        { fields: [fields[0]], inputs: new Map([["f1", { b_lu_catalogue: "nl_265" }]]) },
        "key",
      )
      expect(report.scores.fields.map((field) => [field.bbwp, field.bbwpIndex])).toEqual([
        [0.3, 0.2],
        [0.8, 0.8],
      ])
      // (0.2 × 1 ha + 0.8 × 3 ha) / 4 ha
      expect(report.scores.farm.bbwpIndex).toBeCloseTo(0.65)
      expect(bbwpReportSchema.safeParse(report).success).toBe(true)
    })

    it("is left out for the field and the farm when the NMI API gives none", async () => {
      const report = await compute({ indicators: [], aggregations: [] })
      expect(report.scores.fields.map((field) => field.bbwpIndex)).toEqual([undefined, 0.8])
      expect(report.scores.farm.bbwpIndex).toBeUndefined()
    })
  })

  it("lists the fields with a BBWP indicator below 40 without measures as needing attention", async () => {
    // The measure on Akker lifts every indicator from 20 to 70: it still needs attention
    calculator.getFarmIndicatorsFromInput.mockResolvedValue({
      ...indicators,
      fields: [{ ...indicators.fields[0], score: score(0.2, 0.7, 0.7) }, indicators.fields[1]],
    })
    const report = await computeBbwpData(fdm, await collectBbwpInput(fdm, "p1", "farm-1", 2026), {
      nmiApiKey: "key",
    })
    expect(report.fieldsAttention).toEqual([
      expect.objectContaining({ b_id: "f1", bbwp: 0.7, measureCount: 1 }),
    ])
    expect(report.fieldsAttention[0].indicators).toHaveLength(9)
  })

  it("lists a measure with two periods on a field twice there, and counts it once", async () => {
    core.getMeasuresForFarm.mockResolvedValue(
      new Map([
        [
          "f1",
          [
            { ...measure, b_id: "f1", m_start: new Date(2026, 8, 1) },
            { ...measure, b_id: "f1", b_id_measure: "bm2", m_end: new Date(2026, 4, 31) },
          ],
        ],
      ]),
    )
    const report = await computeBbwpData(fdm, await collectBbwpInput(fdm, "p1", "farm-1", 2026), {
      nmiApiKey: "key",
    })
    const akker = report.scores.fields.find((field) => field.b_id === "f1")
    expect(akker?.measures.map((m) => [m.m_start, m.m_end])).toEqual([
      ["2026-03-01", "2026-05-31"],
      ["2026-09-01", null],
    ])
    expect(report.totalMeasures).toBe(1)
    expect(report.measures[0]).toMatchObject({ fieldCount: 1, b_area: 1 })
    expect(report.fieldsAttention[0].measureCount).toBe(1)
  })

  it("holds only the matching fields for a data request, with the farm scores of the whole farm", async () => {
    core.getDataRequestForFarm.mockResolvedValue({
      request: { b_request_matching_fields_only: true },
    })
    core.getMatchingFieldIds.mockResolvedValue(["f2", "f3"])
    const input = await collectBbwpInput(fdm, "p1", "farm-1", 2026, { b_id_request: "r1" })
    const report = await computeBbwpData(fdm, input, { nmiApiKey: "key" })

    expect(report.scope).toEqual({ b_id_request: "r1", matching_fields: 2, total_fields: 3 })
    expect(report.scores.fields.map((field) => field.b_id)).toEqual(["f2"])
    expect(report.scores.excluded.map((field) => field.b_id)).toEqual(["f3"])
    expect(report.fieldsAttention).toEqual([])
    expect(report.scores.farm.bbwp).toBe(0.675)
    // The measure is on f1, outside the request: it counts for the farm, but its dates are not
    // in the report
    expect(report.measures).toEqual([
      { m_id: "bln_BM1", m_name: "Vanggewas", m_summary: null, fieldCount: 1, b_area: 1 },
    ])
    expect(JSON.stringify(report)).not.toContain("2026-03-01")
    expect(bbwpReportSchema.safeParse(JSON.parse(JSON.stringify(report))).success).toBe(true)
    // The PDF of such a report names the scope
    const pdf = await renderBbwpPdf(report, { name: "FDM" })
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")
  })

  it("keeps the field order of the farm, and sorts measures by name and attention by BBWP score", async () => {
    calculator.collectInputForBln3ScoreForFarm.mockResolvedValue({
      fields: [...fields, { b_id: "f4", b_name: "Natuur", b_area: 0.2, b_bufferstrip: false }],
      inputs: new Map(),
    })
    core.getMeasuresForFarm.mockResolvedValue(
      new Map([
        [
          "f1",
          [
            { ...measure, b_id: "f1" },
            { ...measure, b_id_measure: "bm2", m_id: "bln_BM2", m_name: "Akkerrand", b_id: "f1" },
          ],
        ],
        ["f2", [{ ...measure, b_id: "f2" }]],
      ]),
    )
    calculator.getFarmIndicatorsFromInput.mockResolvedValue({
      ...indicators,
      fields: [{ ...indicators.fields[1], score: score(0.2, 0.2, 0.2) }, indicators.fields[0]],
      excluded: [
        { b_id: "f3", b_area: 0.5, exclusion_reason: "bufferstrip" },
        { b_id: "f4", b_area: 0.2, exclusion_reason: "nature" },
      ],
    })
    const input = await collectBbwpInput(fdm, "p1", "farm-1", 2026)
    const report = await computeBbwpData(fdm, input, { nmiApiKey: "key" })

    expect(report.scores.fields.map((field) => field.b_name)).toEqual(["Weide", "Akker"])
    expect(report.scores.fields[1].measures.map((m) => m.m_name)).toEqual([
      "Akkerrand",
      "Vanggewas",
    ])
    expect(report.measures.map((m) => [m.m_name, m.fieldCount, m.b_area])).toEqual([
      ["Akkerrand", 1, 1],
      ["Vanggewas", 2, 4],
    ])
    expect(report.totalMeasures).toBe(3)
    expect(report.scores.excluded.map((field) => field.b_name)).toEqual(["Strook", "Natuur"])
    // Weide scores 20, Akker 30: the lowest BBWP score first
    expect(report.fieldsAttention.map((field) => field.b_id)).toEqual(["f2", "f1"])
  })

  it("is wired into the report type: collect, then compute", async () => {
    const input = await bbwpReportType.collectInput(fdm, "p1", "farm-1", 2026, {})
    const report = await bbwpReportType.computeOutput(fdm, input, { nmiApiKey: "key" })
    expect(report.scores.fields).toHaveLength(2)
  })

  it("knows the nine BBWP indicator IDs", () => {
    expect(isBbwpIndicatorId("GW_GWR")).toBe(true)
    expect(isBbwpIndicatorId("B_DI")).toBe(false)
  })

  it("passes an error of the scores on", async () => {
    calculator.getFarmIndicatorsFromInput.mockRejectedValue(new Error("no key"))
    const input = await collectBbwpInput(fdm, "p1", "farm-1", 2026)
    await expect(computeBbwpData(fdm, input, { nmiApiKey: undefined })).rejects.toThrow("no key")
  })
})

describe("renderBbwpPdf", () => {
  it("renders a PDF from the report and the branding", async () => {
    const report = await computeBbwpData(fdm, await collectBbwpInput(fdm, "p1", "farm-1", 2026), {
      nmiApiKey: "key",
    })
    const pdf = await renderBbwpPdf(report, { name: "FDM", coverImageCredit: "Foto: test" })
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")
  }, 30_000)

  it("lists every measure and attention field, also when the summary takes several pages", async () => {
    const report = await computeBbwpData(fdm, await collectBbwpInput(fdm, "p1", "farm-1", 2026), {
      nmiApiKey: "key",
    })
    const [farmMeasure] = report.measures
    const [attention] = report.fieldsAttention
    if (!farmMeasure || !attention) throw new Error("fixture has no measure or attention field")
    const startOfOverview = async (measures: number, fields: number) => {
      const pages: Record<string, number> = {}
      await renderToBuffer(
        createElement(BbwpPdf, {
          data: {
            ...report,
            measures: Array.from({ length: measures }, (_, i) => ({
              ...farmMeasure,
              m_id: `m-${i}`,
            })),
            fieldsAttention: Array.from({ length: fields }, (_, i) => ({
              ...attention,
              b_id: `a-${i}`,
              indicators: attention.indicators.slice(0, 3),
            })),
            config: { name: "FDM" },
          },
          onPage: (target, pageNumber) => {
            pages[target] = pageNumber
          },
        }) as unknown as Parameters<typeof renderToBuffer>[0],
      )
      return pages["fields-overview"]
    }

    // Cover, table of contents and a summary of one page
    expect(await startOfOverview(3, 3)).toBe(4)
    expect(await startOfOverview(30, 30)).toBeGreaterThan(5)
  }, 60_000)

  it("records the real start pages for the table of contents when the overview takes several pages", async () => {
    const report = await computeBbwpData(fdm, await collectBbwpInput(fdm, "p1", "farm-1", 2026), {
      nmiApiKey: "key",
    })
    const [field] = report.scores.fields
    if (!field) throw new Error("fixture has no scored field")
    // Enough fields to run the overview over more than one page
    const fields = Array.from({ length: 60 }, (_, i) => ({
      ...field,
      b_id: `field-${i}`,
      b_name: `Perceel ${i}`,
    }))
    const many = { ...report, scores: { ...report.scores, fields } }
    const pages: Record<string, number> = {}
    await renderToBuffer(
      createElement(BbwpPdf, {
        data: { ...many, config: { name: "FDM" } },
        onPage: (target, pageNumber) => {
          pages[target] ??= pageNumber
        },
      }) as unknown as Parameters<typeof renderToBuffer>[0],
    )

    // With 60 entries the table of contents itself takes more than one page
    const summary = pages["farm-summary"] ?? 0
    expect(summary).toBeGreaterThan(3)
    expect(pages["fields-overview"]).toBe(summary + 1)
    // The overview takes more than one page, so the first field starts later than right after it
    const firstField = pages["field-field-0"] ?? 0
    expect(firstField).toBeGreaterThan(summary + 2)
    expect(pages["field-field-59"]).toBe(firstField + 59)
  }, 60_000)
})
