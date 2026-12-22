import type { CurrentSoilData } from "@nmi-agro/fdm-core"
import { describe, expect, it } from "vitest"
import { getSoilStatus, NMI_ESTIMATE_SOURCE } from "./soil-source"

/** Current soil data with one item per source, each from a single analysis. */
function soilData(...sources: string[]): CurrentSoilData {
  return sources.map((a_source) => ({
    parameter: "a_p_al",
    value: 30,
    is_aggregated: false,
    coverage: null,
    has_coverage_warning: false,
    sources: [{ a_source }],
  })) as unknown as CurrentSoilData
}

describe("getSoilStatus", () => {
  it("should be missing without soil data", () => {
    expect(getSoilStatus([])).toBe("missing")
  })

  it("should be estimated when only NMI BodemSchat estimates contribute", () => {
    expect(getSoilStatus(soilData(NMI_ESTIMATE_SOURCE, NMI_ESTIMATE_SOURCE))).toBe("estimated")
  })

  it("should be measured when a lab analysis contributes", () => {
    expect(getSoilStatus(soilData("nl-rva-l122"))).toBe("measured")
  })

  it("should be measured when lab analyses and estimates are combined", () => {
    expect(getSoilStatus(soilData(NMI_ESTIMATE_SOURCE, "nl-rva-l122"))).toBe("measured")
  })
})
