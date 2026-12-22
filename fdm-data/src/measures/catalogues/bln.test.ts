import { afterEach, describe, expect, it, vi } from "vitest"
import { getCatalogueBln } from "./bln"

// Synthetic measure in the shape of the NMI API response
const apiMeasure = {
  m_id: "BM9",
  m_source: "BBWP",
  m_name: "Testmaatregel",
  m_summary: "Korte samenvatting",
  m_description: "Lange beschrijving",
  m_source_url: "https://example.com/BM9",
  m_id_bln: "BM9",
  m_id_bbwp: "B121",
  m_id_ecoregeling24: "3a",
  m_effect_costs: 1,
  m_available_start: "1970-01-01",
  m_available_end: "2027-12-31",
  m_impacts_score: ["S_GW_NLEA", "S_NUT_N"],
  m_applicability: [
    { variable: "M_STAGE_APPLICABILITY", values: ["field"] },
    { variable: "B_LU_BBWP", values: ["gras_permanent"] },
  ],
  m_conflicts: ["BM2", "BM10"],
  m_effect_type: "classed",
  m_effect_size: [
    {
      comment: "Base effects",
      conditions: [],
      impacts: [{ key: "S_GW_NLEA", value: 0.9 }],
    },
    {
      comment: "Low P",
      conditions: [{ variable: "A_P_AL", max: 18 }],
      impacts: [{ key: "S_NUT_N", value: 0.05 }],
    },
  ],
}

/**
 * Replaces `fetch` with a stub that returns the given measures in the NMI API envelope.
 *
 * @param measures - Measures to return as `data.measures`.
 */
function mockApi(measures: unknown[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { measures } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  )
}

describe("getCatalogueBln", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("should map all fields of the API to the catalogue item", async () => {
    mockApi([apiMeasure])
    const [item] = await getCatalogueBln("test-key")

    expect(item.m_id).toBe("bln_BM9")
    expect(item.m_source).toBe("bln")
    expect(item.m_conflicts).toEqual(["bln_BM2", "bln_BM10"])
    expect(item.m_stage_applicability).toBe("field")
    expect(item.m_effect_costs).toBe(1)
    expect(item.m_effect_type).toBe("classed")
    expect(item.m_impacts_score).toEqual(["S_GW_NLEA", "S_NUT_N"])
    expect(item.m_applicability).toEqual(apiMeasure.m_applicability)
    expect(item.m_effect_size).toEqual(apiMeasure.m_effect_size)
    expect(item.m_external_ids).toEqual({ bbwp: "B121", ecoregeling24: "3a" })
    expect(item.m_available_start).toBe("1970-01-01")
    expect(item.m_available_end).toBe("2027-12-31")
  })

  it("should use null for a missing or invalid availability date", async () => {
    mockApi([
      { m_id: "BM1", m_name: "Zonder datums" },
      { m_id: "BM2", m_name: "Ongeldig", m_available_start: "2026-02-30", m_available_end: 2026 },
      { m_id: "BM3", m_name: "Met tijd", m_available_end: "1970-01-02T00:00:00Z" },
      { m_id: "BM4", m_name: "Met rommel", m_available_end: "2026-01-01junk" },
    ])
    const items = await getCatalogueBln("test-key")

    expect(items.map((item) => [item.m_available_start, item.m_available_end])).toEqual([
      [null, null],
      [null, null],
      [null, "1970-01-02"],
      [null, null],
    ])
  })

  it("should use null for missing or invalid optional fields", async () => {
    mockApi([{ m_id: "BM1", m_name: "Minimaal", m_effect_costs: "hoog", m_id_bbwp: null }])
    const [item] = await getCatalogueBln("test-key")

    expect(item.m_effect_costs).toBeNull()
    expect(item.m_effect_type).toBeNull()
    expect(item.m_impacts_score).toBeNull()
    expect(item.m_applicability).toBeNull()
    expect(item.m_effect_size).toBeNull()
    expect(item.m_external_ids).toBeNull()
    expect(item.m_conflicts).toBeNull()
    expect(item.m_stage_applicability).toBeNull()
    expect(item.m_available_start).toBeNull()
    expect(item.m_available_end).toBeNull()
  })

  it("should skip measures without an ID or name", async () => {
    mockApi([apiMeasure, { m_id: "", m_name: "Zonder ID" }, { m_id: "BM3", m_name: " " }])
    const items = await getCatalogueBln("test-key")
    expect(items.map((item) => item.m_id)).toEqual(["bln_BM9"])
  })
})
