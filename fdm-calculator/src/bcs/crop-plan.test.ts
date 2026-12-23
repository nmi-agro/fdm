import { describe, expect, it } from "vitest"
import { deriveCropPlanFractions } from "./crop-plan"

function makeCultivation(
  catalogue: string,
  croprotation: string | null,
  startYear: number,
  endYear = startYear,
) {
  return {
    b_lu_catalogue: catalogue,
    b_lu_croprotation: croprotation,
    b_lu_start: new Date(`${startYear}-03-01`),
    b_lu_end: new Date(`${endYear}-10-31`),
  }
}

describe("deriveCropPlanFractions", () => {
  describe("edge cases", () => {
    it("returns all zeros for empty cultivations", () => {
      const result = deriveCropPlanFractions([], 2024)
      expect(result.d_cp_starch).toBe(0)
      expect(result.d_cp_potato).toBe(0)
      expect(result.d_cp_sugarbeet).toBe(0)
      expect(result.d_cp_grass).toBe(0)
      expect(result.d_cp_mais).toBe(0)
      expect(result.b_lu_is_clover).toBe(false)
      expect(result.om_crop_category).toBe("akkerbouw")
    })

    it("returns all zeros when b_lu_start is missing", () => {
      const result = deriveCropPlanFractions(
        [
          {
            b_lu_catalogue: "abc",
            b_lu_croprotation: "grass",
            b_lu_start: null,
          },
        ],
        2024,
      )
      expect(result.d_cp_grass).toBe(0)
    })

    it("ignores cultivations after bcsYear", () => {
      const result = deriveCropPlanFractions([makeCultivation("abc", "grass", 2025)], 2024)
      expect(result.d_cp_grass).toBe(0)
    })

    it("returns all zeros when no rotation type is mapped", () => {
      const result = deriveCropPlanFractions([makeCultivation("abc", "unknown_type", 2024)], 2024)
      expect(result.d_cp_starch).toBe(0)
      expect(result.d_cp_grass).toBe(0)
    })
  })

  describe("single-year rotation types", () => {
    it("counts 'starch' into d_cp_starch", () => {
      const result = deriveCropPlanFractions([makeCultivation("c1", "starch", 2024)], 2024)
      expect(result.d_cp_starch).toBe(1)
      expect(result.om_crop_category).toBe("akkerbouw")
    })

    it("counts 'potato' into d_cp_potato", () => {
      const result = deriveCropPlanFractions([makeCultivation("c1", "potato", 2024)], 2024)
      expect(result.d_cp_potato).toBe(1)
    })

    it("counts 'sugarbeet' into d_cp_sugarbeet", () => {
      const result = deriveCropPlanFractions([makeCultivation("c1", "sugarbeet", 2024)], 2024)
      expect(result.d_cp_sugarbeet).toBe(1)
    })

    it("counts 'grass' into d_cp_grass and sets om_crop_category='grasland'", () => {
      const result = deriveCropPlanFractions([makeCultivation("c1", "grass", 2024)], 2024)
      expect(result.d_cp_grass).toBe(1)
      expect(result.om_crop_category).toBe("grasland")
      expect(result.b_lu_is_clover).toBe(false)
    })

    it("counts 'clover' into d_cp_grass and sets om_crop_category='grasland' and b_lu_is_clover=true", () => {
      const result = deriveCropPlanFractions([makeCultivation("c1", "clover", 2024)], 2024)
      expect(result.d_cp_grass).toBe(1)
      expect(result.om_crop_category).toBe("grasland")
      expect(result.b_lu_is_clover).toBe(true)
    })

    it("counts 'alfalfa' into d_cp_grass and sets om_crop_category='grasland'", () => {
      const result = deriveCropPlanFractions([makeCultivation("c1", "alfalfa", 2024)], 2024)
      expect(result.d_cp_grass).toBe(1)
      expect(result.om_crop_category).toBe("grasland")
      expect(result.b_lu_is_clover).toBe(false)
    })

    it("counts 'maize' into d_cp_mais and sets om_crop_category='mais'", () => {
      const result = deriveCropPlanFractions([makeCultivation("c1", "maize", 2024)], 2024)
      expect(result.d_cp_mais).toBe(1)
      expect(result.om_crop_category).toBe("mais")
    })

    it("counts 'nature' into d_cp_grass and sets om_crop_category='natuur'", () => {
      const result = deriveCropPlanFractions([makeCultivation("c1", "nature", 2024)], 2024)
      expect(result.d_cp_grass).toBe(1)
      expect(result.om_crop_category).toBe("natuur")
    })

    it("sets om_crop_category='akkerbouw' for unknown rotation in bcsYear", () => {
      const result = deriveCropPlanFractions([makeCultivation("c1", null, 2024)], 2024)
      expect(result.om_crop_category).toBe("akkerbouw")
    })
  })

  describe("multi-year fractions", () => {
    it("calculates d_cp_grass as fraction over 4 years (2 grass years = 0.5)", () => {
      const cultivations = [
        makeCultivation("c1", "grass", 2021),
        makeCultivation("c2", "grass", 2022),
        makeCultivation("c3", "starch", 2023),
        makeCultivation("c4", "starch", 2024),
      ]
      const result = deriveCropPlanFractions(cultivations, 2024)
      expect(result.d_cp_grass).toBeCloseTo(0.5)
      expect(result.d_cp_starch).toBeCloseTo(0.5)
    })

    it("uses the bcsYear rotation for om_crop_category, not the majority", () => {
      // 3 years starch, 1 year grass (bcsYear) → still grasland because last year is grass
      const cultivations = [
        makeCultivation("c1", "starch", 2022),
        makeCultivation("c2", "starch", 2023),
        makeCultivation("c3", "starch", 2023), // same year, same catalogue counts once
        makeCultivation("c4", "grass", 2024),
      ]
      const result = deriveCropPlanFractions(cultivations, 2024)
      expect(result.om_crop_category).toBe("grasland")
    })

    it("b_lu_is_clover reflects bcsYear rotation, not previous years", () => {
      const cultivations = [
        makeCultivation("c1", "clover", 2022),
        makeCultivation("c2", "clover", 2023),
        makeCultivation("c3", "grass", 2024),
      ]
      const result = deriveCropPlanFractions(cultivations, 2024)
      expect(result.b_lu_is_clover).toBe(false)
      expect(result.d_cp_grass).toBeCloseTo(1) // all 3 years count as grass bucket
    })

    it("ignores years after bcsYear when computing fractions", () => {
      const cultivations = [
        makeCultivation("c1", "grass", 2022),
        makeCultivation("c2", "grass", 2023),
        makeCultivation("c3", "starch", 2025), // future year
      ]
      const result = deriveCropPlanFractions(cultivations, 2024)
      expect(result.d_cp_grass).toBeCloseTo(1) // only 2022+2023 count
      expect(result.d_cp_starch).toBe(0)
    })

    it("deduplicates years (same year multiple cultivations uses main crop logic)", () => {
      // Both 2024 cultivations — only one year counted in totalYears
      const cultivations = [
        makeCultivation("c1", "grass", 2024),
        makeCultivation("c2", "starch", 2024),
      ]
      const result = deriveCropPlanFractions(cultivations, 2024)
      // Only 1 year total; findHoofdteelt picks the main crop
      expect(result.d_cp_grass + result.d_cp_starch).toBeCloseTo(1)
    })
  })

  describe("cultivations that started in an earlier year", () => {
    /** Cultivation with exact dates; without `end` it is still on the field. */
    function makeCultivationFrom(croprotation: string, start: string, end: string | null = null) {
      return {
        b_lu_catalogue: croprotation,
        b_lu_croprotation: croprotation,
        b_lu_start: new Date(start),
        b_lu_end: end ? new Date(end) : null,
      }
    }

    it("uses grassland sown on 15 October of the previous year", () => {
      const result = deriveCropPlanFractions([makeCultivationFrom("grass", "2025-10-15")], 2026)
      expect(result.om_crop_category).toBe("grasland")
      // 2025 has no main cultivation, so it does not lower the fraction
      expect(result.d_cp_grass).toBe(1)
    })

    it("does not lower the fraction when grassland is sown again in October of the bcsYear", () => {
      const cultivations = [
        makeCultivationFrom("grass", "2025-10-15", "2026-10-14"),
        makeCultivationFrom("grass", "2026-10-15"),
      ]
      const result = deriveCropPlanFractions(cultivations, 2026)
      expect(result.om_crop_category).toBe("grasland")
      expect(result.d_cp_grass).toBe(1)
    })

    it("counts multi-year grassland without an end date in every year", () => {
      const cultivations = [
        makeCultivationFrom("starch", "2022-04-01", "2022-09-30"),
        makeCultivationFrom("grass", "2022-10-15"),
      ]
      // Main cultivations: starch in 2022, grass in 2023, 2024, 2025 and 2026
      const result = deriveCropPlanFractions(cultivations, 2026)
      expect(result.om_crop_category).toBe("grasland")
      expect(result.d_cp_grass).toBeCloseTo(4 / 5)
      expect(result.d_cp_starch).toBeCloseTo(1 / 5)
    })

    it("keeps the main cultivation when a new cultivation starts after 15 July of the bcsYear", () => {
      const cultivations = [
        makeCultivationFrom("grass", "2024-10-15", "2026-07-31"),
        makeCultivationFrom("maize", "2026-08-01"),
      ]
      const result = deriveCropPlanFractions(cultivations, 2026)
      expect(result.om_crop_category).toBe("grasland")
      expect(result.d_cp_grass).toBe(1)
      expect(result.d_cp_mais).toBe(0)
    })

    it("sets b_lu_is_clover for a clover cultivation from an earlier year", () => {
      const result = deriveCropPlanFractions([makeCultivationFrom("clover", "2024-10-15")], 2026)
      expect(result.b_lu_is_clover).toBe(true)
      expect(result.om_crop_category).toBe("grasland")
    })

    it("leaves years without a main cultivation out of the fractions", () => {
      const cultivations = [
        makeCultivationFrom("grass", "2022-03-01", "2022-10-31"),
        makeCultivationFrom("starch", "2026-04-01", "2026-09-30"),
      ]
      const result = deriveCropPlanFractions(cultivations, 2026)
      expect(result.d_cp_grass).toBeCloseTo(1 / 2)
      expect(result.d_cp_starch).toBeCloseTo(1 / 2)
    })

    it("counts only the last five years, up to and including the bcsYear", () => {
      const cultivations = [
        makeCultivationFrom("grass", "2010-03-01", "2023-10-01"),
        makeCultivationFrom("potato", "2024-04-01", "2024-09-01"),
        makeCultivationFrom("sugarbeet", "2025-04-01", "2025-10-01"),
        makeCultivationFrom("cereal", "2026-03-01", "2026-08-01"),
      ]
      // Main cultivations: grass in 2022 and 2023, then three arable years
      const result = deriveCropPlanFractions(cultivations, 2026)
      expect(result.d_cp_grass).toBeCloseTo(2 / 5)
      expect(result.d_cp_potato).toBeCloseTo(1 / 5)
      expect(result.d_cp_sugarbeet).toBeCloseTo(1 / 5)
      expect(result.om_crop_category).toBe("akkerbouw")
    })

    it("counts a catch crop as main cultivation when it is on the field longest from 15 May to 15 July", () => {
      const cultivations = [
        makeCultivationFrom("maize", "2025-05-01", "2025-09-20"),
        makeCultivationFrom("catchcrop", "2026-05-20", "2026-08-31"),
      ]
      const result = deriveCropPlanFractions(cultivations, 2026)
      expect(result.d_cp_mais).toBeCloseTo(1 / 2)
      expect(result.om_crop_category).toBe("akkerbouw")
    })

    it("does not count a winter catch crop that ended before 15 May", () => {
      const cultivations = [
        makeCultivationFrom("maize", "2025-05-01", "2025-09-20"),
        makeCultivationFrom("catchcrop", "2025-10-01", "2026-04-15"),
      ]
      // 2026 has no main cultivation, so it does not lower the maize fraction
      const result = deriveCropPlanFractions(cultivations, 2026)
      expect(result.d_cp_mais).toBe(1)
    })

    it("falls back to 'akkerbouw' and zero fractions when no year has a main cultivation", () => {
      const result = deriveCropPlanFractions([makeCultivationFrom("grass", "2026-10-15")], 2026)
      expect(result.om_crop_category).toBe("akkerbouw")
      expect(result.d_cp_grass).toBe(0)
    })
  })
})
