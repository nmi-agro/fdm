import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
  // A cached calculation: callable for one field, with `many` for several fields
  const cached = () => Object.assign(vi.fn(), { many: vi.fn() })
  return {
    collectInputForBln3MeasureApplicability: vi.fn(),
    collectInputForBln3MeasureApplicabilityForFarm: vi.fn(),
    getBln3MeasureApplicability: cached(),
    getBln3MeasureAdvice: cached(),
    getNmiApiKey: vi.fn(),
  }
})

vi.mock("@nmi-agro/fdm-calculator", () => ({
  collectInputForBln3MeasureApplicability: mocks.collectInputForBln3MeasureApplicability,
  collectInputForBln3MeasureApplicabilityForFarm:
    mocks.collectInputForBln3MeasureApplicabilityForFarm,
  getBln3MeasureApplicability: mocks.getBln3MeasureApplicability,
  getBln3MeasureAdvice: mocks.getBln3MeasureAdvice,
}))
vi.mock("@nmi-agro/fdm-core", () => ({}))
vi.mock("~/integrations/nmi.server", () => ({ getNmiApiKey: mocks.getNmiApiKey }))
vi.mock("~/lib/fdm.server", () => ({ fdm: {} }))
vi.mock("~/lib/indicators", () => ({}))

const {
  getFarmMeasureOpportunities,
  getMeasureApplicabilityForField,
  getMeasureApplicabilityForFields,
} = await import("./bln3.server")

const scoredInputs = { isExcluded: false, b_id: "field-scored" }
const excludedInputs = { isExcluded: true, b_id: "field-excluded" }
const applicabilityResult = {
  applicability: [{ m_id: "bln_BM1", applicability: "applicable", message: "" }],
}

/** The measure inputs of a scored and an excluded field, as `collectFarmMeasureInputs` returns. */
function farmInputs() {
  return new Map([
    ["field-scored", { inputs: scoredInputs }],
    ["field-excluded", { inputs: excludedInputs }],
  ]) as unknown as Parameters<typeof getMeasureApplicabilityForFields>[0]
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  mocks.getNmiApiKey.mockReturnValue(undefined)
  mocks.collectInputForBln3MeasureApplicability.mockResolvedValue(scoredInputs)
  mocks.getBln3MeasureApplicability.mockResolvedValue(applicabilityResult)
  mocks.getBln3MeasureApplicability.many.mockImplementation((_fdm: unknown, inputs: unknown[]) =>
    inputs.map(() => Promise.resolve(applicabilityResult)),
  )
  mocks.getBln3MeasureAdvice.many.mockImplementation((_fdm: unknown, inputs: unknown[]) =>
    inputs.map(() => Promise.resolve({})),
  )
})

describe("getMeasureApplicabilityForFields without an NMI API key", () => {
  it("reports the scored fields as failed with reportFailures", async () => {
    const result = await getMeasureApplicabilityForFields(farmInputs(), { reportFailures: true })

    expect(result).toEqual({ "field-scored": null, "field-excluded": {} })
    expect(mocks.getBln3MeasureApplicability.many).toHaveBeenCalledWith({}, [], expect.anything())
  })

  it("keeps returning empty records without reportFailures", async () => {
    const result = await getMeasureApplicabilityForFields(farmInputs())

    expect(result).toEqual({ "field-scored": {}, "field-excluded": {} })
  })
})

describe("getMeasureApplicabilityForFields with an NMI API key", () => {
  beforeEach(() => {
    mocks.getNmiApiKey.mockReturnValue("nmi-key")
  })

  it("returns the applicability of the scored fields", async () => {
    const result = await getMeasureApplicabilityForFields(farmInputs(), { reportFailures: true })

    expect(result).toEqual({
      "field-scored": { bln_BM1: { applicability: "applicable", message: "" } },
      "field-excluded": {},
    })
    expect(mocks.getBln3MeasureApplicability.many).toHaveBeenCalledWith(
      {},
      [{ ...scoredInputs, nmiApiKey: "nmi-key" }],
      expect.anything(),
    )
  })

  it("maps a failed request to null with reportFailures", async () => {
    mocks.getBln3MeasureApplicability.many.mockImplementation((_fdm: unknown, inputs: unknown[]) =>
      inputs.map(() => Promise.reject(new Error("NMI API unavailable"))),
    )

    const result = await getMeasureApplicabilityForFields(farmInputs(), { reportFailures: true })

    expect(result).toEqual({ "field-scored": null, "field-excluded": {} })
  })
})

describe("getMeasureApplicabilityForField without an NMI API key", () => {
  const args = { principal_id: "principal-1", b_id: "field-scored", b_year: 2026 }

  it("throws with throwOnError", async () => {
    await expect(getMeasureApplicabilityForField({ ...args, throwOnError: true })).rejects.toThrow(
      "NMI API key",
    )
    expect(mocks.getBln3MeasureApplicability).not.toHaveBeenCalled()
  })

  it("returns an empty record without throwOnError", async () => {
    await expect(getMeasureApplicabilityForField(args)).resolves.toEqual({})
  })

  it("returns an empty record for an excluded field, also with throwOnError", async () => {
    mocks.collectInputForBln3MeasureApplicability.mockResolvedValue(excludedInputs)

    await expect(
      getMeasureApplicabilityForField({ ...args, b_id: "field-excluded", throwOnError: true }),
    ).resolves.toEqual({})
  })
})

describe("getFarmMeasureOpportunities without an NMI API key", () => {
  it("leaves the scored fields without applicability after requesting them again", async () => {
    const { applicabilityByField, adviceAvailable } = await getFarmMeasureOpportunities({
      principal_id: "principal-1",
      b_id_farm: "farm-1",
      b_ids: ["field-scored", "field-excluded"],
      b_year: 2026,
      scoreByBid: new Map(),
      activeMeasureIdsByField: new Map(),
      measureNameById: new Map(),
      measureInputs: Promise.resolve(farmInputs()),
      applicabilityByField: { "field-scored": null, "field-excluded": {} },
    })

    expect(applicabilityByField).toEqual({ "field-scored": null, "field-excluded": {} })
    expect(adviceAvailable).toBe(false)
  })
})
