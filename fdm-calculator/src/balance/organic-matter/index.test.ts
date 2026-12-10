import type { FdmType } from "@nmi-agro/fdm-core"
import Decimal from "decimal.js"
import { describe, expect, it, vi } from "vitest"
import type {
  FieldInput,
  OrganicMatterBalanceFieldNumeric,
  OrganicMatterBalanceFieldResultNumeric,
  OrganicMatterBalanceInput,
} from "./types"
import { currentSoilDataFixture } from "../shared/soil.test-helpers"
import * as degradation from "./degradation"
import {
  calculateOrganicMatterBalance,
  calculateOrganicMatterBalanceField,
  calculateOrganicMatterBalancesFieldToFarm,
} from "./index"
import * as supply from "./supply"

vi.mock("./supply")
vi.mock("./degradation")

describe("Organic Matter Balance Calculation", () => {
  const timeFrame: OrganicMatterBalanceInput["timeFrame"] = {
    start: new Date("2023-01-01"),
    end: new Date("2023-12-31"),
  }
  const mockField: FieldInput["field"] = {
    b_id: "field1",
    b_area: 10,
    b_bufferstrip: false,
  } as FieldInput["field"]
  const mockCultivations: FieldInput["cultivations"] = []
  const mockFertilizerApplications: FieldInput["fertilizerApplications"] = []
  const mockCurrentSoilData: FieldInput["currentSoilData"] = currentSoilDataFixture({
    a_som_loi: 3.5,
    a_density_sa: 1.4,
    b_soiltype_agr: "dekzand",
    a_p_al: 30,
  })

  describe("calculateOrganicMatterBalance", () => {
    // Mock FdmType
    const mockFdm = {
      select: () => mockFdm,
      from: () => mockFdm,
      where: () => mockFdm,
      limit: () => mockFdm,
      execute: async () => [], // Simulate cache miss
      insert: () => mockFdm,
      values: async () => undefined,
    } as unknown as FdmType

    it("should return correct error message for no fields in input", async () => {
      const result = await calculateOrganicMatterBalance(mockFdm, {
        fertilizerDetails: [],
        cultivationDetails: [],
        fields: [],
        timeFrame: {
          start: new Date("2023-01-01"),
          end: new Date("2023-12-31"),
        },
      })

      expect(result.errorMessage).toBe("No fields in input")
      expect(result.fieldErrorMessages).toContain("No fields in input")
    })
  })

  describe("calculateOrganicMatterBalanceField", () => {
    it("should calculate balance as supply - degradation", () => {
      vi.spyOn(supply, "calculateOrganicMatterSupply").mockReturnValue({
        total: new Decimal(500),
        grazing: { total: new Decimal(0), grazings: [] },
      } as any)
      vi.spyOn(degradation, "calculateOrganicMatterDegradation").mockReturnValue({
        total: new Decimal(-200),
      })

      const result = calculateOrganicMatterBalanceField({
        fieldInput: {
          field: mockField,
          cultivations: mockCultivations,
          fertilizerApplications: mockFertilizerApplications,
          currentSoilData: mockCurrentSoilData,
        },
        fertilizerDetails: [],
        cultivationDetails: [],
        timeFrame,
      })

      expect(result.balance).toBe(300)
      expect(result.supply.total).toBe(500)
      expect(result.degradation.total).toBe(-200)
      expect(degradation.calculateOrganicMatterDegradation).toHaveBeenCalledWith(
        { a_som_loi: 3.5, a_density_sa: 1.4, b_soiltype_agr: "dekzand" },
        mockCultivations,
        expect.anything(),
        expect.anything(),
      )
    })

    describe("grazing", () => {
      const grazedFieldInput = {
        field: mockField,
        cultivations: [{ b_lu: "grass1", b_lu_catalogue: "nl_265" }] as FieldInput["cultivations"],
        fertilizerApplications: mockFertilizerApplications,
        currentSoilData: mockCurrentSoilData,
        grazing: {
          grazings: [
            {
              l_id_grazing: "grazing1",
              l_id_herd: "herd1",
              b_id: "field1",
              l_grazing_start: new Date("2023-05-01"),
              l_grazing_end: new Date("2023-05-10"),
              l_grazing_hours: 8,
              l_grazing_area_grazed: null,
            },
          ],
          herds: [
            {
              l_id_herd: "herd1",
              l_id_category: "rvo_100",
              animalCounts: [{ start: new Date("2023-01-01"), end: null, count: 50 }],
            },
          ],
        },
      }
      const calculate = (field: Partial<FieldInput["field"]> = {}) => {
        vi.spyOn(supply, "calculateOrganicMatterSupply").mockReturnValue({
          total: new Decimal(500),
          // Two grazings below 1 kg EOM per ha keep a decimal
          grazing: {
            total: new Decimal(0.6),
            grazings: [
              { id: "grazing1", value: new Decimal(0.26) },
              { id: "grazing2", value: new Decimal(0.34) },
            ],
          },
        } as any)
        vi.spyOn(degradation, "calculateOrganicMatterDegradation").mockReturnValue({
          total: new Decimal(-200),
        })
        const result = calculateOrganicMatterBalanceField({
          fieldInput: { ...grazedFieldInput, field: { ...mockField, ...field } },
          fertilizerDetails: [],
          cultivationDetails: [
            {
              b_lu_catalogue: "nl_265",
              b_lu_croprotation: "grass",
              b_lu_eom: 3975,
              b_lu_eom_residue: 0,
            },
          ],
          timeFrame,
        })
        const grazingActivity =
          vi.mocked(supply.calculateOrganicMatterSupply).mock.lastCall?.[5] ?? []
        const volatileSolids = grazingActivity.reduce(
          (sum, item) => sum + item.volatileSolids.toNumber(),
          0,
        )
        return { result, grazingActivity, volatileSolids }
      }

      it("should pass the grazing activity and report what it was calculated without", () => {
        const { result, grazingActivity, volatileSolids } = calculate()
        expect(volatileSolids).toBeGreaterThan(0)
        expect(grazingActivity.map((a) => a.l_id_grazing)).toEqual(["grazing1"])
        // The total is a whole number, the contribution per grazing keeps a decimal
        expect(result.supply.grazing).toEqual({
          total: 1,
          grazings: [
            { id: "grazing1", value: 0.3 },
            { id: "grazing2", value: 0.3 },
          ],
        })
        // The flags are about grass contents, not about organic matter
        expect(result.grazing).toEqual({
          incompleteRecords: [],
          flags: [],
          grassCheckWarnings: [],
          defaultsUsed: { years: [2025] },
        })
      })

      it("should only count the grazing days within the period of the field", () => {
        const full = calculate().volatileSolids
        // The field ends during the grazing (1-10 May)
        const endsDuring = calculate({ b_end: new Date("2023-05-05") }).volatileSolids
        expect(endsDuring).toBeGreaterThan(0)
        expect(endsDuring).toBeLessThan(full)
        // A field that ended before the timeframe has no grazing days and no grazing information
        const endedBefore = calculate({ b_end: new Date("2022-12-31") })
        expect(endedBefore.grazingActivity).toEqual([])
        expect(endedBefore.result.grazing).toBeUndefined()
        // A field that ends on the first day of the timeframe has that day
        expect(calculate({ b_end: timeFrame.start }).result.grazing).toBeDefined()
        // A field that starts later on the last (Dutch) day of the timeframe still has that day
        expect(
          calculate({ b_start: new Date("2023-12-31T10:00:00Z") }).result.grazing,
        ).toBeDefined()
      })
    })

    it("should return zero balance for buffer strips", () => {
      const result = calculateOrganicMatterBalanceField({
        fieldInput: {
          field: { ...mockField, b_bufferstrip: true },
          cultivations: mockCultivations,
          fertilizerApplications: mockFertilizerApplications,
          currentSoilData: mockCurrentSoilData,
        },
        fertilizerDetails: [],
        cultivationDetails: [],
        timeFrame,
      })

      expect(result.balance).toBe(0)
      expect(result.supply.total).toBe(0)
      expect(result.degradation.total).toBe(0)
    })
  })

  describe("calculateOrganicMatterBalancesFieldToFarm", () => {
    it("should aggregate field results to a weighted farm average", () => {
      const results: OrganicMatterBalanceFieldResultNumeric[] = [
        {
          b_id: "field1",
          b_area: 10,
          b_bufferstrip: false,
          balance: {
            supply: { total: 500 },
            degradation: { total: -200 },
            balance: 300,
          } as OrganicMatterBalanceFieldNumeric,
        },
        {
          b_id: "field2",
          b_area: 5,
          b_bufferstrip: false,
          balance: {
            supply: { total: 400 },
            degradation: { total: -300 },
            balance: 100,
          } as OrganicMatterBalanceFieldNumeric,
        },
      ]

      const farmBalance = calculateOrganicMatterBalancesFieldToFarm(results, false, [])

      // Total Supply = (500*10 + 400*5) / (10+5) = 7000 / 15 = 466.67 -> 467
      // Total Degradation = ((-200)*10 + (-300)*5) / (10+5) = -3500 / 15 = -233.33 -> -233
      // Total Balance = 466.67 + (-233.33) = 233.34 -> 233 (supply + degradation, since degradation is negative)
      expect(farmBalance.supply).toBe(467)
      expect(farmBalance.degradation).toBe(-233)
      expect(farmBalance.balance).toBe(233)
    })

    it("should handle cases with calculation errors", () => {
      const results: OrganicMatterBalanceFieldResultNumeric[] = [
        {
          b_id: "field1",
          b_area: 10,
          b_bufferstrip: false,
          balance: {
            balance: 300,
            supply: { total: 500 },
            degradation: { total: -200 },
          } as OrganicMatterBalanceFieldNumeric,
        },
        {
          b_id: "field2",
          b_area: 5,
          errorMessage: "Failed",
          b_bufferstrip: false,
        },
      ]
      const farmBalance = calculateOrganicMatterBalancesFieldToFarm(results, true, ["Error"])
      expect(farmBalance.hasErrors).toBe(true)
      expect(farmBalance.fieldErrorMessages).toEqual(["Error"])
      // Check that only the successful field is aggregated
      expect(farmBalance.supply).toBeCloseTo(500)
      expect(farmBalance.degradation).toBeCloseTo(-200)
      expect(farmBalance.balance).toBeCloseTo(300)
    })

    it("should ignore buffer strips in farm-level aggregation", () => {
      const results: OrganicMatterBalanceFieldResultNumeric[] = [
        {
          b_id: "field1",
          b_area: 10,
          b_bufferstrip: false,
          balance: {
            supply: { total: 500 },
            degradation: { total: -200 },
            balance: 300,
          } as OrganicMatterBalanceFieldNumeric,
        },
        {
          b_id: "buffer1",
          b_area: 100,
          b_bufferstrip: true,
          balance: {
            supply: { total: 0 },
            degradation: { total: 0 },
            balance: 0,
          } as OrganicMatterBalanceFieldNumeric,
        },
      ]

      const farmBalance = calculateOrganicMatterBalancesFieldToFarm(results, false, [])

      // Should match field1 values exactly
      expect(farmBalance.supply).toBe(500)
      expect(farmBalance.degradation).toBe(-200)
      expect(farmBalance.balance).toBe(300)
    })
  })
})
