import type { FdmType, PrincipalId } from "@nmi-agro/fdm-core"
import {
  adjustEndDateAtYearStart,
  getEnabledMeasureCatalogues,
  getField,
  getFields,
  getMeasures,
  getMeasuresFromCatalogue,
} from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Bln3Score } from "./types"
import {
  getBln3MeasureAdvice,
  getBln3MeasureApplicability,
  getBln3Score,
  getBln3Scores,
} from "./api"
import { IndicatorsUnavailableError } from "./errors"
import {
  getFarmIndicators,
  getFarmIndicatorsFromInput,
  getFieldIndicators,
  getFieldMeasureOptions,
  getYearTimeframe,
} from "./index"
import {
  collectInputForBln3MeasureApplicability,
  collectInputForBln3Score,
  collectInputForBln3ScoreForFarm,
} from "./input"

vi.mock("@nmi-agro/fdm-core", async () => {
  const actual = await vi.importActual("@nmi-agro/fdm-core")
  return {
    ...actual,
    getEnabledMeasureCatalogues: vi.fn(),
    getField: vi.fn(),
    getFields: vi.fn(),
    getMeasures: vi.fn(),
    getMeasuresFromCatalogue: vi.fn(),
  }
})

vi.mock("./api", () => ({
  getBln3MeasureAdvice: vi.fn(),
  getBln3MeasureApplicability: vi.fn(),
  getBln3Score: vi.fn(),
  getBln3Scores: vi.fn(),
}))

vi.mock("./input", async () => {
  const actual = await vi.importActual<typeof import("./input")>("./input")
  return {
    getYearTimeframe: actual.getYearTimeframe,
    hasBcsInput: actual.hasBcsInput,
    collectInputForBln3MeasureApplicability: vi.fn(),
    collectInputForBln3Score: vi.fn(),
    collectInputForBln3ScoreForFarm: vi.fn(),
  }
})

const mockedGetBln3Score = vi.mocked(getBln3Score)
const mockedGetBln3Scores = vi.mocked(getBln3Scores)
const mockedCollectScoreForFarm = vi.mocked(collectInputForBln3ScoreForFarm)
const mockedGetBln3MeasureApplicability = vi.mocked(getBln3MeasureApplicability)
const mockedGetBln3MeasureAdvice = vi.mocked(getBln3MeasureAdvice)
const mockedCollectScore = vi.mocked(collectInputForBln3Score)
const mockedCollectApplicability = vi.mocked(collectInputForBln3MeasureApplicability)
const mockedGetFields = vi.mocked(getFields)
const mockedGetField = vi.mocked(getField)
const mockedGetMeasures = vi.mocked(getMeasures)
const mockedGetMeasuresFromCatalogue = vi.mocked(getMeasuresFromCatalogue)
const mockedGetEnabledMeasureCatalogues = vi.mocked(getEnabledMeasureCatalogues)

// Domain functions are mocked, so the FDM instance is never used
const mockFdm = {} as FdmType
const principal_id: PrincipalId = "test-principal"
const nmiApiKey = "mock-api-key"
const year = 2026

const score = (value: number): Bln3Score => ({
  indicators: [
    { indicator_id: "C_N", status: 1, target: 2, index: value, impact: 0, score: value },
  ],
  aggregations: [{ aggregation_id: "S_BLN", score: value }],
})

const scoreInputs = { a_lat: 51.6, a_lon: 5.2, b_year: 2026 } as Awaited<
  ReturnType<typeof collectInputForBln3Score>
>
const excludedScoreInputs = {
  ...scoreInputs,
  isExcluded: true,
  exclusionReason: "nature",
} as Awaited<ReturnType<typeof collectInputForBln3Score>>

describe("getYearTimeframe", () => {
  it("should start at 1 January 00:00 in Europe/Amsterdam", () => {
    expect(getYearTimeframe(2026).start?.toISOString()).toBe("2025-12-31T23:00:00.000Z")
  })

  it("should end at 31 December 23:59:59.999 in Europe/Amsterdam", () => {
    expect(getYearTimeframe(2026).end?.toISOString()).toBe("2026-12-31T22:59:59.999Z")
  })

  it("should end at the same moment as an end date on 1 January of the next year", () => {
    expect(getYearTimeframe(2026).end?.getTime()).toBe(
      adjustEndDateAtYearStart(new Date("2027-01-01")).getTime(),
    )
  })
})

describe("getFieldIndicators", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("should return the score of the field for the calendar year", async () => {
    mockedCollectScore.mockResolvedValueOnce(scoreInputs)
    mockedGetBln3Score.mockResolvedValueOnce(score(0.5))

    const result = await getFieldIndicators(mockFdm, principal_id, "field-1", year, nmiApiKey)

    expect(result).toEqual({
      b_id: "field-1",
      year,
      is_excluded: false,
      exclusion_reason: null,
      score: score(0.5),
    })
    expect(mockedCollectScore).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      "field-1",
      getYearTimeframe(year),
    )
    expect(mockedGetBln3Score).toHaveBeenCalledWith(mockFdm, { ...scoreInputs, nmiApiKey })
  })

  it("should return an excluded field without score and without an API key", async () => {
    mockedCollectScore.mockResolvedValueOnce(excludedScoreInputs)

    const result = await getFieldIndicators(mockFdm, principal_id, "field-1", year, undefined)

    expect(result).toEqual({
      b_id: "field-1",
      year,
      is_excluded: true,
      exclusion_reason: "nature",
      score: null,
    })
    expect(mockedGetBln3Score).not.toHaveBeenCalled()
  })

  it("should not score a year without a main cultivation", async () => {
    mockedCollectScore.mockResolvedValueOnce({
      ...scoreInputs,
      isExcluded: true,
      exclusionReason: "no_main_cultivation",
    })

    const result = await getFieldIndicators(mockFdm, principal_id, "field-1", year, nmiApiKey)

    expect(result).toEqual({
      b_id: "field-1",
      year,
      is_excluded: true,
      exclusion_reason: "no_main_cultivation",
      score: null,
    })
    expect(mockedGetBln3Score).not.toHaveBeenCalled()
  })

  it("should throw IndicatorsUnavailableError when no API key is configured", async () => {
    mockedCollectScore.mockResolvedValueOnce(scoreInputs)

    await expect(
      getFieldIndicators(mockFdm, principal_id, "field-1", year, undefined),
    ).rejects.toThrow(IndicatorsUnavailableError)
    expect(mockedGetBln3Score).not.toHaveBeenCalled()
  })

  it("should wrap a failing score request in IndicatorsUnavailableError", async () => {
    const cause = new Error("NMI API unavailable")
    mockedCollectScore.mockResolvedValueOnce(scoreInputs)
    mockedGetBln3Score.mockRejectedValueOnce(cause)

    const error = await getFieldIndicators(mockFdm, principal_id, "field-1", year, nmiApiKey).catch(
      (err: unknown) => err,
    )

    expect(error).toBeInstanceOf(IndicatorsUnavailableError)
    expect((error as Error).cause).toBe(cause)
  })

  it("should throw IndicatorsUnavailableError when no score is returned", async () => {
    mockedCollectScore.mockResolvedValueOnce(scoreInputs)
    mockedGetBln3Score.mockResolvedValueOnce(null)

    await expect(
      getFieldIndicators(mockFdm, principal_id, "field-1", year, nmiApiKey),
    ).rejects.toThrow(IndicatorsUnavailableError)
  })
})

describe("getFarmIndicators", () => {
  const fields = Array.from({ length: 6 }, (_, i) => ({
    b_id: `field-${i + 1}`,
    b_area: i + 1,
  })) as Awaited<ReturnType<typeof getFields>>

  beforeEach(() => {
    vi.clearAllMocks()
  })

  /** Sets the fields of the farm and their inputs, as returned by the farm collector. */
  function mockFarmInputs(
    entries: [string, Awaited<ReturnType<typeof collectInputForBln3Score>>][],
  ) {
    mockedCollectScoreForFarm.mockResolvedValueOnce({
      fields: entries.map(([b_id]) => fields.find((field) => field.b_id === b_id)!),
      inputs: new Map(entries),
    })
  }

  /** Lets `getBln3Scores` return the given scores, in order. */
  function mockScores(values: (Bln3Score | null | Error)[]) {
    mockedGetBln3Scores.mockResolvedValueOnce(
      values.map((value) =>
        value instanceof Error
          ? { status: "rejected", reason: value }
          : { status: "fulfilled", value },
      ),
    )
  }

  it("should score all eligible fields at once and weight the farm scores by area", async () => {
    // field-6 is excluded
    mockFarmInputs(
      fields.map((field) => [
        field.b_id,
        field.b_id === "field-6" ? excludedScoreInputs : scoreInputs,
      ]),
    )
    mockScores(Array.from({ length: 5 }, () => score(0.5)))

    const result = await getFarmIndicators(mockFdm, principal_id, "farm-1", year, nmiApiKey)

    // The collector reads the fields, so they are not read separately
    expect(mockedGetFields).not.toHaveBeenCalled()
    expect(mockedCollectScoreForFarm).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      "farm-1",
      getYearTimeframe(year),
    )
    expect(mockedCollectScore).not.toHaveBeenCalled()
    expect(mockedGetBln3Scores).toHaveBeenCalledTimes(1)
    expect(mockedGetBln3Scores).toHaveBeenCalledWith(
      mockFdm,
      Array.from({ length: 5 }, () => ({ ...scoreInputs, nmiApiKey })),
      { concurrency: 5 },
    )
    expect(result.b_id_farm).toBe("farm-1")
    expect(result.year).toBe(year)
    expect(result.fields.map((f) => f.b_id)).toEqual([
      "field-1",
      "field-2",
      "field-3",
      "field-4",
      "field-5",
    ])
    expect(result.farm).toEqual({
      indicators: [{ indicator_id: "C_N", score: 0.5, index: 0.5 }],
      aggregations: [{ aggregation_id: "S_BLN", score: 0.5 }],
    })
    expect(result.excluded).toEqual([{ b_id: "field-6", b_area: 6, exclusion_reason: "nature" }])
  })

  it("should say per field whether the soil data is measured and a BCS was used", async () => {
    mockFarmInputs([
      ["field-1", { ...scoreInputs, soilStatus: "measured", a_ss_bcs: 2 }],
      ["field-2", { ...scoreInputs, soilStatus: "estimated" }],
    ])
    mockScores([score(0.5), score(0.5)])

    const result = await getFarmIndicators(mockFdm, principal_id, "farm-1", year, nmiApiKey)

    expect(
      result.fields.map(({ b_id, soil_status, has_bcs }) => ({ b_id, soil_status, has_bcs })),
    ).toEqual([
      { b_id: "field-1", soil_status: "measured", has_bcs: true },
      { b_id: "field-2", soil_status: "estimated", has_bcs: false },
    ])
  })

  it("should score input that was collected before, without collecting again", async () => {
    const input = {
      fields: fields.slice(0, 1),
      inputs: new Map([["field-1", scoreInputs]]),
    }
    mockScores([score(0.4)])

    const result = await getFarmIndicatorsFromInput(mockFdm, "farm-1", year, input, nmiApiKey)

    expect(mockedCollectScoreForFarm).not.toHaveBeenCalled()
    expect(result.fields.map((f) => f.b_id)).toEqual(["field-1"])
    expect(result.farm.indicators).toEqual([{ indicator_id: "C_N", score: 0.4, index: 0.4 }])
  })

  it("should weight the farm scores by field area", async () => {
    mockFarmInputs([
      ["field-1", scoreInputs],
      ["field-2", scoreInputs],
    ])
    // field-1 (1 ha) scores 0.2, field-2 (2 ha) scores 0.8
    mockScores([score(0.2), score(0.8)])

    const result = await getFarmIndicators(mockFdm, principal_id, "farm-1", year, nmiApiKey)

    expect(result.farm.aggregations[0].score).toBeCloseTo(0.6)
  })

  it("should return empty scores for a farm without fields", async () => {
    mockFarmInputs([])

    const result = await getFarmIndicators(mockFdm, principal_id, "farm-1", year, nmiApiKey)

    expect(result).toEqual({
      b_id_farm: "farm-1",
      year,
      fields: [],
      excluded: [],
      farm: { indicators: [], aggregations: [] },
    })
    expect(mockedGetBln3Scores).not.toHaveBeenCalled()
  })

  it("should not need an API key when all fields are excluded", async () => {
    mockFarmInputs([["field-1", excludedScoreInputs]])

    const result = await getFarmIndicators(mockFdm, principal_id, "farm-1", year, undefined)

    expect(result.fields).toEqual([])
    expect(mockedGetBln3Scores).not.toHaveBeenCalled()
  })

  it("should fail as a whole when one eligible field cannot be scored", async () => {
    mockFarmInputs([
      ["field-1", scoreInputs],
      ["field-2", scoreInputs],
    ])
    mockScores([score(0.5), null])

    await expect(
      getFarmIndicators(mockFdm, principal_id, "farm-1", year, nmiApiKey),
    ).rejects.toThrow(IndicatorsUnavailableError)
  })

  it("should fail as a whole when the request for one field fails", async () => {
    mockFarmInputs([
      ["field-1", scoreInputs],
      ["field-2", scoreInputs],
    ])
    mockScores([new Error("NMI API is down"), score(0.5)])

    await expect(
      getFarmIndicators(mockFdm, principal_id, "farm-1", year, nmiApiKey),
    ).rejects.toThrow(IndicatorsUnavailableError)
  })
})

describe("getFieldMeasureOptions", () => {
  const applicabilityInputs = { a_lat: 51.6, a_lon: 5.2, b_year: year } as Awaited<
    ReturnType<typeof collectInputForBln3MeasureApplicability>
  >
  const catalogue = [
    {
      m_id: "bln_BM1",
      m_source: "bln",
      m_name: "Measure BM1",
      m_description: "desc",
      m_summary: null,
      m_source_url: null,
      m_conflicts: null,
      m_stage_applicability: "field",
    },
    {
      m_id: "bln_BM2",
      m_source: "bln",
      m_name: "Measure BM2",
      m_description: "desc",
      m_summary: null,
      m_source_url: null,
      m_conflicts: null,
      m_stage_applicability: "field",
    },
  ] as Awaited<ReturnType<typeof getMeasuresFromCatalogue>>
  const applicability = {
    applicability: [
      { m_id: "bln_BM1", applicability: "applicable" as const, message: "" },
      { m_id: "bln_BM2", applicability: "applicable" as const, message: "" },
    ],
  }
  const advice = {
    indicator_advice: [{ indicator: "C_N", measures: [{ m_id: "bln_BM1", measure_impact: 0.2 }] }],
  }

  /** Sets up a field that is scored and has `bln_BM2` already adopted. */
  function setupEligibleField() {
    mockedGetField.mockResolvedValueOnce({ b_id: "field-1", b_id_farm: "farm-1" } as Awaited<
      ReturnType<typeof getField>
    >)
    mockedCollectApplicability.mockResolvedValueOnce(applicabilityInputs)
    mockedGetMeasuresFromCatalogue.mockResolvedValueOnce(catalogue)
    mockedGetEnabledMeasureCatalogues.mockResolvedValueOnce(["bln"])
    mockedGetMeasures.mockResolvedValueOnce([
      { b_id_measure: "measure-1", m_id: "bln_BM2", m_conflicts: null },
    ] as Awaited<ReturnType<typeof getMeasures>>)
    mockedCollectScore.mockResolvedValueOnce(scoreInputs)
    mockedGetBln3Score.mockResolvedValueOnce(score(0.3))
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("should return the measure options of the field with recommendations", async () => {
    setupEligibleField()
    mockedGetBln3MeasureApplicability.mockResolvedValueOnce(applicability)
    mockedGetBln3MeasureAdvice.mockResolvedValueOnce(advice)

    const result = await getFieldMeasureOptions(mockFdm, principal_id, "field-1", year, nmiApiKey)

    expect(result.b_id).toBe("field-1")
    expect(result.year).toBe(year)
    expect(result.is_excluded).toBe(false)
    expect(result.exclusion_reason).toBeNull()
    expect(mockedGetEnabledMeasureCatalogues).toHaveBeenCalledWith(mockFdm, principal_id, "farm-1")
    // Only the measures available in the year are options
    expect(mockedGetMeasuresFromCatalogue).toHaveBeenCalledWith(mockFdm, year)
    expect(mockedGetMeasures).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      "field-1",
      getYearTimeframe(year),
    )
    expect(mockedCollectApplicability).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      "field-1",
      year,
      getYearTimeframe(year),
    )
    const bm1 = result.data.find((o) => o.m_id === "bln_BM1")
    const bm2 = result.data.find((o) => o.m_id === "bln_BM2")
    expect(bm1?.recommendation?.rank).toBe(1)
    expect(bm2?.active_measures).toEqual(["measure-1"])
  })

  it("should return no options for an excluded field without an API key", async () => {
    mockedGetField.mockResolvedValueOnce({ b_id: "field-1", b_id_farm: "farm-1" } as Awaited<
      ReturnType<typeof getField>
    >)
    mockedCollectApplicability.mockResolvedValueOnce({
      ...applicabilityInputs,
      isExcluded: true,
      exclusionReason: "bufferstrip",
    })

    const result = await getFieldMeasureOptions(mockFdm, principal_id, "field-1", year, undefined)

    expect(result).toEqual({
      b_id: "field-1",
      year,
      is_excluded: true,
      exclusion_reason: "bufferstrip",
      data: [],
    })
    expect(mockedGetBln3MeasureApplicability).not.toHaveBeenCalled()
    expect(mockedGetBln3MeasureAdvice).not.toHaveBeenCalled()
  })

  it("should return no options for a year without a main cultivation", async () => {
    mockedGetField.mockResolvedValueOnce({ b_id: "field-1", b_id_farm: "farm-1" } as Awaited<
      ReturnType<typeof getField>
    >)
    mockedCollectApplicability.mockResolvedValueOnce({
      ...applicabilityInputs,
      isExcluded: true,
      exclusionReason: "no_main_cultivation",
    })

    const result = await getFieldMeasureOptions(mockFdm, principal_id, "field-1", year, nmiApiKey)

    expect(result).toEqual({
      b_id: "field-1",
      year,
      is_excluded: true,
      exclusion_reason: "no_main_cultivation",
      data: [],
    })
    expect(mockedGetBln3Score).not.toHaveBeenCalled()
    expect(mockedGetBln3MeasureApplicability).not.toHaveBeenCalled()
    expect(mockedGetBln3MeasureAdvice).not.toHaveBeenCalled()
  })

  it("should throw IndicatorsUnavailableError when no API key is configured", async () => {
    mockedGetField.mockResolvedValueOnce({ b_id: "field-1", b_id_farm: "farm-1" } as Awaited<
      ReturnType<typeof getField>
    >)
    mockedCollectApplicability.mockResolvedValueOnce(applicabilityInputs)

    await expect(
      getFieldMeasureOptions(mockFdm, principal_id, "field-1", year, undefined),
    ).rejects.toThrow(IndicatorsUnavailableError)
  })

  it("should throw IndicatorsUnavailableError when the field score is unavailable", async () => {
    setupEligibleField()
    mockedGetBln3Score.mockReset().mockResolvedValueOnce(null)

    await expect(
      getFieldMeasureOptions(mockFdm, principal_id, "field-1", year, nmiApiKey),
    ).rejects.toThrow(IndicatorsUnavailableError)
    expect(mockedGetBln3MeasureAdvice).not.toHaveBeenCalled()
  })

  it("should wrap a failing applicability or advice request in IndicatorsUnavailableError", async () => {
    const cause = new Error("NMI API unavailable")
    setupEligibleField()
    mockedGetBln3MeasureApplicability.mockRejectedValueOnce(cause)
    mockedGetBln3MeasureAdvice.mockResolvedValueOnce(advice)

    const error = await getFieldMeasureOptions(
      mockFdm,
      principal_id,
      "field-1",
      year,
      nmiApiKey,
    ).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(IndicatorsUnavailableError)
    expect((error as Error).cause).toBe(cause)
  })

  it("should throw IndicatorsUnavailableError when no advice is returned", async () => {
    setupEligibleField()
    mockedGetBln3MeasureApplicability.mockResolvedValueOnce(applicability)
    mockedGetBln3MeasureAdvice.mockResolvedValueOnce(null)

    await expect(
      getFieldMeasureOptions(mockFdm, principal_id, "field-1", year, nmiApiKey),
    ).rejects.toThrow(IndicatorsUnavailableError)
  })
})
