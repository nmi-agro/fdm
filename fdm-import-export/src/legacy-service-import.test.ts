import { FdmType, getPrincipals } from "@nmi-agro/fdm-core"
import { beforeEach } from "node:test"
import { describe, expect, it, vi } from "vitest"
import z from "zod"
import { legacyExportServiceClient } from "./legacy-service-client"
import { ExportFarmResponseSchema, importLegacyFarmOfUser } from "./legacy-service-import"

vi.mock("./legacy-service-client", async (importActual) => {
  return {
    ...(await importActual()),
    legacyExportServiceClient: { request: vi.fn() },
  }
})

vi.mock("@nmi-agro/fdm-core", () => {
  return {
    getPrincipals: vi.fn(),
  }
})

const mockFdm = {} as FdmType

const mockExportData: z.infer<typeof ExportFarmResponseSchema> = {
  stats: {
    numFields: 2,
    numWarnings: {
      merged_fields: 0,
      merged_zones: 0,
      invalid_geometry: 0,
      unknown_cultivation: 0,
      unknown_fertilizer: 0,
      unknown_indicator: 0,
      unknown_cattle_type: 0,
    },
    numInvalid: {
      farm: 0,
      field: 0,
      zone: 0,
      cultivation: 0,
      harvest: 0,
      fertilizerApplication: 0,
      soilAnalysis: 0,
      indicator: 0,
      grazing: 0,
    },
  },
  steps: [
    {
      functionName: "addFarm",
      status: "valid",
      warnings: [],
      arguments: {
        b_id_farm_source: "0123456789abfarm",
        b_name_farm: "Farm",
        b_businessid_farm: "rvofarm",
        b_address_farm: "Oude Kanaalweg 5",
        b_postalcode_farm: "1234XY",
      },
    },
    {
      functionName: "addField",
      status: "valid",
      warnings: [],
      arguments: {
        b_id_farm_source: "0123456789abfarm",
        b_id_source: "0123456789field1",
        b_id_source_rvo: null,
        b_name: "Field 1",
        b_start: "2024-01-01T00:00:00.000+01:00",
        b_acquiring_method: "nl_01" as const,
        b_end: null,
        b_bufferstrip: true,
        b_geometry: {
          type: "Polygon" as const,
          coordinates: [
            [
              [5.291756988, 52.281290091],
              [5.291134715, 52.282473191],
              [5.291244686, 52.282606103],
              [5.294120014, 52.282579848],
              [5.294911265, 52.280988158],
              [5.292459726, 52.281134202],
              [5.291756988, 52.281290091],
            ],
          ],
        },
      },
    },
    {
      functionName: "addField",
      status: "valid",
      warnings: [],
      arguments: {
        b_id_farm_source: "0123456789abfarm",
        b_id_source: "0123456789field2",
        b_id_source_rvo: null,
        b_name: "Field 2",
        b_start: "2024-01-01T00:00:00.000+01:00",
        b_acquiring_method: "nl_01" as const,
        b_end: null,
        b_bufferstrip: true,
        b_geometry: {
          type: "Polygon" as const,
          coordinates: [
            [
              [5.296291262, 52.279078874],
              [5.294504911, 52.279252002],
              [5.294490159, 52.279274976],
              [5.294516981, 52.279279899],
              [5.294495523, 52.279277437],
              [5.293776691, 52.28090447],
              [5.295449048, 52.28080191],
              [5.296304673, 52.279082977],
              [5.296291262, 52.279078874],
            ],
          ],
        },
      },
    },
  ],
  invitationSuggestions: [],
}

describe("importLegacyFarmOfUser", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should call the endpoint with the user's email address", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockExportData),
    )

    vi.mocked(getPrincipals).mockResolvedValueOnce(
      new Map([["user-1", { id: "user-1", type: "user", email: "test@example.com" }]]) as any,
    )

    await expect(importLegacyFarmOfUser(mockFdm, "user-1")).resolves.toEqual(mockExportData)
    expect(getPrincipals).toHaveBeenCalledWith(mockFdm, ["user-1"])
    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      "/farms/export",
      expect.anything(),
    )
    const formData = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1]?.body as FormData
    expect(formData).toBeInstanceOf(FormData)
    expect(formData.get("email")).toBe("test@example.com")
  })
})
