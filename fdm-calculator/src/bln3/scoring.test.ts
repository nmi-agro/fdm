import { describe, expect, it } from "vitest"
import type { Bln3Score } from "./types"
import {
  aggregateFarmScores,
  calculateBbwpIndex,
  computeAreaWeightedAggregation,
  getFieldAggregationScore,
  getScoreTier,
  scoreToDisplay,
} from "./scoring"

const score = (aggregation: number, indicator = aggregation): Bln3Score => ({
  indicators: [
    { indicator_id: "C_N", status: 1, target: 2, index: indicator, impact: 0, score: indicator },
  ],
  aggregations: [{ aggregation_id: "S_BLN", score: aggregation }],
})

describe("calculateBbwpIndex", () => {
  const withIndexes = (indexes: Record<string, number>) =>
    Object.entries(indexes).map(([indicator_id, index]) => ({ indicator_id, index }))

  /** Indicator indexes and the `S_BBWP` the NMI API gives for them, for a field without measures. */
  const grassland = {
    GW_GWR: 0.5956,
    GW_NLEA: 0.6936,
    GW_WHC: 0.8087,
    P_DS: 0.9904,
    P_WS: 0.7132,
    NUT_N: 0.5111,
    NUT_P: 0.9996,
    SW_NLEA: 0.795,
    SW_PLEA: 0.5683,
  }

  it("gives the BBWP score of the NMI API for a grassland field", () => {
    expect(calculateBbwpIndex(withIndexes(grassland))).toBe(0.6928)
  })

  it("gives the BBWP score of the NMI API for a field with low scores, one of them 0", () => {
    const indexes = {
      GW_GWR: 0.8298,
      GW_NLEA: 0.3363,
      GW_WHC: 0.9247,
      NUT_N: 0,
      NUT_P: 0.9442,
      SW_NLEA: 0.2203,
      SW_PLEA: 0.3399,
    }
    expect(calculateBbwpIndex(withIndexes(indexes))).toBe(0.4353)
  })

  it("returns null when an index is missing", () => {
    const { GW_GWR: _GW_GWR, ...incomplete } = grassland
    expect(calculateBbwpIndex(withIndexes(incomplete))).toBeNull()
    expect(calculateBbwpIndex([...withIndexes(incomplete), { indicator_id: "GW_GWR" }])).toBeNull()
  })
})

describe("scoreToDisplay", () => {
  it("should convert a normalized score to a rounded 0..100 score", () => {
    expect(scoreToDisplay(0.555)).toBe(56)
    expect(scoreToDisplay(0.554)).toBe(55)
    expect(scoreToDisplay(0)).toBe(0)
    expect(scoreToDisplay(1)).toBe(100)
  })

  it("should return 0 for missing or non-finite scores", () => {
    expect(scoreToDisplay(null)).toBe(0)
    expect(scoreToDisplay(undefined)).toBe(0)
    expect(scoreToDisplay(Number.NaN)).toBe(0)
    expect(scoreToDisplay(Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe("getScoreTier", () => {
  it("should classify scores at the tier boundaries", () => {
    expect(getScoreTier(100)).toBe("green")
    expect(getScoreTier(70)).toBe("green")
    expect(getScoreTier(69)).toBe("yellow")
    expect(getScoreTier(40)).toBe("yellow")
    expect(getScoreTier(39)).toBe("red")
    expect(getScoreTier(0)).toBe("red")
  })
})

describe("getFieldAggregationScore", () => {
  it("should return the score of the aggregation", () => {
    expect(getFieldAggregationScore(score(0.4), "S_BLN")).toBe(0.4)
  })

  it("should return null when the aggregation is not available", () => {
    expect(getFieldAggregationScore(score(0.4), "S_OTHER")).toBeNull()
    expect(getFieldAggregationScore({ indicators: [] }, "S_BLN")).toBeNull()
    expect(getFieldAggregationScore(null, "S_BLN")).toBeNull()
    expect(getFieldAggregationScore(undefined, "S_BLN")).toBeNull()
  })

  it("should return null when the aggregation score is not a number", () => {
    expect(getFieldAggregationScore(score(Number.NaN), "S_BLN")).toBeNull()
  })
})

describe("computeAreaWeightedAggregation", () => {
  it("should weight the aggregation by field area", () => {
    const result = computeAreaWeightedAggregation(
      [
        { b_id: "a", score: score(0.2) },
        { b_id: "b", score: score(0.8) },
      ],
      [
        { b_id: "a", b_area: 1 },
        { b_id: "b", b_area: 3 },
      ],
      "S_BLN",
    )
    expect(result).toBeCloseTo(0.65)
  })

  it("should skip fields without a positive area or without a score", () => {
    const result = computeAreaWeightedAggregation(
      [
        { b_id: "a", score: score(0.2) },
        { b_id: "b", score: score(0.8) },
        { b_id: "c", score: score(0.1) },
        { b_id: "d", score: null },
        { b_id: "e", score: score(0.3) },
      ],
      [
        { b_id: "a", b_area: 2 },
        { b_id: "b", b_area: 0 },
        { b_id: "c", b_area: null },
        { b_id: "d", b_area: 5 },
      ],
      "S_BLN",
    )
    expect(result).toBe(0.2)
  })

  it("should return null when no field contributes", () => {
    expect(computeAreaWeightedAggregation([], [], "S_BLN")).toBeNull()
    expect(
      computeAreaWeightedAggregation(
        [{ b_id: "a", score: score(0.5) }],
        [{ b_id: "a", b_area: 0 }],
        "S_BLN",
      ),
    ).toBeNull()
  })
})

describe("aggregateFarmScores", () => {
  it("should skip non-finite indicator and aggregation scores", () => {
    const result = aggregateFarmScores([
      { b_id: "a", b_area: 1, score: score(Number.NaN, 0.4) },
      { b_id: "b", b_area: 1, score: score(0.6, Number.POSITIVE_INFINITY) },
    ])
    expect(result).toEqual({
      indicators: [{ indicator_id: "C_N", score: 0.4, index: 0.4 }],
      aggregations: [{ aggregation_id: "S_BLN", score: 0.6 }],
    })
  })

  it("should weight the index (without measures) by area, apart from the score", () => {
    // Measures raise the score of field a (1 ha) from 0.2 to 0.5 and of field b (3 ha) from
    // 0.6 to 0.7: index = (0.2 × 1 + 0.6 × 3) / 4 = 0.5, score = (0.5 × 1 + 0.7 × 3) / 4 = 0.65
    const withMeasures = (index: number, value: number): Bln3Score => ({
      indicators: [
        { indicator_id: "C_N", status: 1, target: 2, index, impact: value - index, score: value },
      ],
    })
    const result = aggregateFarmScores([
      { b_id: "a", b_area: 1, score: withMeasures(0.2, 0.5) },
      { b_id: "b", b_area: 3, score: withMeasures(0.6, 0.7) },
    ])
    expect(result.indicators).toHaveLength(1)
    expect(result.indicators[0].index).toBeCloseTo(0.5)
    expect(result.indicators[0].score).toBeCloseTo(0.65)
  })

  it("should leave out the index when no field has a finite index", () => {
    const result = aggregateFarmScores([
      {
        b_id: "a",
        b_area: 1,
        score: {
          indicators: [
            {
              indicator_id: "C_N",
              status: 1,
              target: 2,
              index: Number.NaN,
              impact: 0,
              score: 0.5,
            },
          ],
        },
      },
    ])
    expect(result.indicators).toEqual([{ indicator_id: "C_N", score: 0.5 }])
  })

  it("should leave out the index when a field with a score has no finite index", () => {
    // Field a has a score but no index; field b has both. An index of b alone would cover other
    // fields than the score of a and b together, so the farm has no index.
    const withIndex = (index: number, value: number): Bln3Score => ({
      indicators: [
        { indicator_id: "C_N", status: 1, target: 2, index, impact: value - index, score: value },
      ],
    })
    const result = aggregateFarmScores([
      { b_id: "a", b_area: 1, score: withIndex(Number.NaN, 0.5) },
      { b_id: "b", b_area: 3, score: withIndex(0.2, 0.7) },
    ])
    expect(result.indicators).toEqual([{ indicator_id: "C_N", score: 0.65 }])
  })

  it("should skip fields with a non-finite area", () => {
    const result = aggregateFarmScores([
      { b_id: "a", b_area: Number.NaN, score: score(0.1) },
      { b_id: "b", b_area: 2, score: score(0.7) },
    ])
    expect(result.aggregations).toEqual([{ aggregation_id: "S_BLN", score: 0.7 }])
  })

  it("should handle scores without aggregations", () => {
    const result = aggregateFarmScores([
      { b_id: "a", b_area: 1, score: { indicators: score(0.5).indicators } },
    ])
    expect(result).toEqual({
      indicators: [{ indicator_id: "C_N", score: 0.5, index: 0.5 }],
      aggregations: [],
    })
  })
})
