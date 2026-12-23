import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getFields: vi.fn(),
  getCultivationsForFarm: vi.fn(),
  getMeasuresForFarm: vi.fn(),
  collectFarmMeasureInputs: vi.fn(),
  getFarmMeasureOpportunities: vi.fn(),
  getIndicatorsForFarm: vi.fn(),
  getMeasureApplicabilityForFields: vi.fn(),
  getNmiApiKey: vi.fn(),
  reportError: vi.fn(),
}))

vi.mock("@nmi-agro/fdm-core", () => ({
  getFields: mocks.getFields,
  getCultivationsForFarm: mocks.getCultivationsForFarm,
  getMeasuresForFarm: mocks.getMeasuresForFarm,
  isMeasureAvailableInYear: () => true,
}))
vi.mock("~/integrations/bln3.server", () => ({
  collectFarmMeasureInputs: mocks.collectFarmMeasureInputs,
  getFarmMeasureOpportunities: mocks.getFarmMeasureOpportunities,
  getIndicatorsForFarm: mocks.getIndicatorsForFarm,
  getMeasureApplicabilityForFields: mocks.getMeasureApplicabilityForFields,
}))
vi.mock("~/integrations/nmi.server", () => ({ getNmiApiKey: mocks.getNmiApiKey }))
vi.mock("~/lib/error", () => ({ reportError: mocks.reportError }))
vi.mock("~/lib/fdm.server", () => ({ fdm: {} }))
vi.mock("~/lib/hoofdteelt.server", () => ({ getMainCultivation: () => undefined }))
vi.mock("~/lib/indicators", () => ({
  INDICATORS: [],
  getFarmBestVariantIds: () => new Set(),
  isExcludedFromBln3: (field: { b_bufferstrip?: boolean }) => field.b_bufferstrip === true,
}))

const { getFarmMeasureStatus } = await import("./farm-measures.server")

const args = {
  principal_id: "principal-1",
  b_id_farm: "farm-1",
  calendar: "2026",
  timeframe: { start: new Date("2026-01-01"), end: new Date("2026-12-31") },
  catalogue: [],
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getFields.mockResolvedValue([
    { b_id: "field-1", b_name: "Perceel 1", b_bufferstrip: false },
    { b_id: "field-2", b_name: "Perceel 2", b_bufferstrip: false },
    { b_id: "strip", b_name: "Bufferstrook", b_bufferstrip: true },
  ])
  mocks.getCultivationsForFarm.mockResolvedValue(new Map())
  mocks.getMeasuresForFarm.mockResolvedValue(new Map())
  mocks.getIndicatorsForFarm.mockResolvedValue([])
  mocks.collectFarmMeasureInputs.mockResolvedValue(new Map())
})

describe("getFarmMeasureStatus", () => {
  it("reports the applicability as unavailable without an NMI API key", async () => {
    mocks.getNmiApiKey.mockReturnValue(undefined)
    // Without a key the integration maps every scored field to `null`, also after a retry
    const applicability = { "field-1": null, "field-2": null }
    mocks.getMeasureApplicabilityForFields.mockResolvedValue(applicability)
    mocks.getFarmMeasureOpportunities.mockResolvedValue({
      candidates: [],
      adviceAvailable: false,
      applicabilityByField: applicability,
    })

    const status = await getFarmMeasureStatus({ ...args, b_id_farm: "farm-no-key" })

    expect(status).toMatchObject({
      recommendationsAvailable: false,
      applicabilityAvailable: false,
      eligibleFieldCount: 2,
      applicabilityFailedFieldCount: 2,
      nmiConfigured: false,
    })
  })

  it("reports the applicability as available when every field was checked", async () => {
    mocks.getNmiApiKey.mockReturnValue("nmi-key")
    const applicability = { "field-1": {}, "field-2": {} }
    mocks.getMeasureApplicabilityForFields.mockResolvedValue(applicability)
    mocks.getFarmMeasureOpportunities.mockResolvedValue({
      candidates: [],
      adviceAvailable: true,
      applicabilityByField: applicability,
    })

    const status = await getFarmMeasureStatus({ ...args, b_id_farm: "farm-with-key" })

    expect(status).toMatchObject({
      recommendationsAvailable: true,
      applicabilityAvailable: true,
      eligibleFieldCount: 2,
      applicabilityFailedFieldCount: 0,
      nmiConfigured: true,
    })
  })
})
