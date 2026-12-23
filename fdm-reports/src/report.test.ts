import type { FdmType } from "@nmi-agro/fdm-core"
import { createMemoryStorage } from "@nmi-agro/fdm-storage"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FertilizerPlanReport } from "./fertilizer-plan/types"

const core = vi.hoisted(() => ({
  addReport: vi.fn(),
  removeReport: vi.fn(),
  checkPermission: vi.fn(),
}))
const data = vi.hoisted(() => ({
  collectFertilizerPlanInput: vi.fn(),
  computeFertilizerPlanData: vi.fn(),
  getFertilizerPlanInputHash: vi.fn(),
}))

vi.mock("@nmi-agro/fdm-core", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...core,
}))
vi.mock("./fertilizer-plan/data", () => data)

const {
  createReportStatusChecker,
  establishReport,
  getReportJsonSchema,
  getReportType,
  isReportYear,
  removeReportWithFile,
} = await import("./report")
const { pruneFertilizerPlanInput, renderFertilizerPlanPdf } =
  await import("./fertilizer-plan/index")

const fdm = {} as FdmType

const planReport: FertilizerPlanReport = {
  schemaVersion: "1.1.0",
  generatedAt: "2026-03-01T10:00:00.000Z",
  farm: { b_name_farm: "Test farm" },
  year: "2026",
  totalArea: 10,
  productiveArea: 10,
  norms: { nitrogen: 2300, manure: 1700, phosphate: 600 },
  normsFilling: { nitrogen: 1000, manure: 800, phosphate: 300 },
  totalAdvice: { d_n_req: 2000, d_p_req: 500, d_k_req: 900, d_c_req: 0 },
  plannedUsage: { p_dose_n: 1200, p_dose_nw: 900, p_dose_p: 300, p_dose_k: 800, p_dose_eoc: 0 },
  fields: [],
}

/** A synthetic collected input with one field that uses one fertilizer and one cultivation. */
const collectedInput = {
  year: 2026,
  fields: [
    {
      b_id: "f1",
      fertilizerApplications: [{ p_id: "fert-used" }],
      cultivations: [{ b_lu_catalogue: "crop-used" }],
    },
  ],
  fertilizersCatalogue: [{ p_id: "fert-used" }, { p_id: "fert-unused" }],
  cultivationsCatalogue: [{ b_lu_catalogue: "crop-used" }, { b_lu_catalogue: "crop-unused" }],
}

/** A synthetic field of the fertilizer plan, with soil values and a crop. */
const planField = (b_id: string, b_name: string, b_bufferstrip: boolean) => {
  const zeros = <K extends string>(keys: readonly K[]) =>
    Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>
  return {
    b_id,
    b_name,
    b_area: 2.5,
    b_bufferstrip,
    mainCrop: "Grasland",
    soil: { a_som_loi: 3.5, a_ph_cc: 5.8, a_clay_mi: 20, a_silt_mi: 30, a_sand_mi: 50 },
    norms: { nitrogen: 230, manure: 170, phosphate: 60 },
    normsFilling: { nitrogen: 100, manure: 80, phosphate: 30 },
    advice: zeros([
      "d_n_req",
      "d_p_req",
      "d_k_req",
      "d_c_req",
      "d_mg_req",
      "d_s_req",
      "d_ca_req",
      "d_na_req",
      "d_cu_req",
      "d_zn_req",
      "d_co_req",
      "d_mn_req",
      "d_mo_req",
      "d_b_req",
    ] as const),
    planned: zeros([
      "p_dose_n",
      "p_dose_nw",
      "p_dose_p",
      "p_dose_k",
      "p_dose_eoc",
      "p_dose_mg",
      "p_dose_s",
      "p_dose_ca",
      "p_dose_na",
      "p_dose_cu",
      "p_dose_zn",
      "p_dose_co",
      "p_dose_mn",
      "p_dose_mo",
      "p_dose_b",
    ] as const),
    applications: [],
  }
}

describe("renderFertilizerPlanPdf", () => {
  it("renders a PDF from the report and the branding", async () => {
    const pdf = await renderFertilizerPlanPdf(planReport, { name: "FDM" })
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")
  }, 30_000)

  it("renders the field pages, the crop areas, the buffer strips and a data request scope", async () => {
    const pdf = await renderFertilizerPlanPdf(
      {
        ...planReport,
        scope: { b_id_request: "r1", matching_fields: 2, total_fields: 3 },
        fields: [planField("f1", "Akker", false), planField("f2", "Strook", true)],
      },
      { name: "FDM" },
    )
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")
  }, 30_000)
})

describe("pruneFertilizerPlanInput", () => {
  it("keeps only the catalogue entries the farm uses", () => {
    const pruned = pruneFertilizerPlanInput(collectedInput as never)
    expect(pruned.fertilizersCatalogue).toEqual([{ p_id: "fert-used" }])
    expect(pruned.cultivationsCatalogue).toEqual([{ b_lu_catalogue: "crop-used" }])
    expect(pruned.fields).toBe(collectedInput.fields)
  })
})

describe("getReportType and getReportJsonSchema", () => {
  it("returns the fertilizer plan type and its JSON Schema with version", () => {
    expect(getReportType("fertilizer_plan").label).toBe("Bemestingsplan")
    const { schemaVersion, jsonSchema } = getReportJsonSchema("fertilizer_plan")
    expect(schemaVersion).toBe("1.1.0")
    expect(jsonSchema).toMatchObject({
      type: "object",
      properties: expect.objectContaining({ farm: expect.any(Object), fields: expect.any(Object) }),
    })
  })

  it("stores the BBWP input whole, under its own prefix, with its four blocks", () => {
    const type = getReportType("bbwp")
    const input = { year: 2026 } as never
    expect(type.pruneInput(input)).toBe(input)
    expect(type.storagePrefix).toBe("bbwp")
    expect(type.blocks.map((block) => block.id)).toEqual([
      "farm",
      "measures",
      "fieldsAttention",
      "scores",
    ])
  })

  it("returns the BBWP type and its JSON Schema with version", () => {
    expect(getReportType("bbwp").label).toBe("BedrijfsBodemWaterPlan")
    const { schemaVersion, jsonSchema } = getReportJsonSchema("bbwp")
    expect(schemaVersion).toBe("1.0.0")
    expect(jsonSchema).toMatchObject({
      type: "object",
      properties: expect.objectContaining({ scores: expect.any(Object) }),
    })
  })

  it("rejects an unknown report type, also one named after an object property", () => {
    expect(() => getReportType("unknown")).toThrow("Unknown report type: unknown")
    expect(() => getReportType("constructor")).toThrow("Unknown report type: constructor")
  })
})

describe("isReportYear", () => {
  it("accepts the years from 2020 up to and including next year", () => {
    const nextYear = new Date().getFullYear() + 1
    expect(isReportYear(2020)).toBe(true)
    expect(isReportYear(nextYear)).toBe(true)
    expect(isReportYear(2019)).toBe(false)
    expect(isReportYear(nextYear + 1)).toBe(false)
    expect(isReportYear(2024.5)).toBe(false)
  })
})

describe("establishReport", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    data.collectFertilizerPlanInput.mockResolvedValue(collectedInput)
    data.getFertilizerPlanInputHash.mockReturnValue("hash-1")
    data.computeFertilizerPlanData.mockResolvedValue(planReport)
    core.checkPermission.mockResolvedValue(true)
  })

  const input = (storage = createMemoryStorage()) => ({
    fdm,
    principal_id: "p1",
    b_id_farm: "farm-1",
    b_report_type: "fertilizer_plan",
    year: 2026,
    storage,
    nmiApiKey: "key",
    branding: { name: "FDM" },
  })

  it("checks write access before it reads any input", async () => {
    core.checkPermission.mockRejectedValue(new Error("Permission denied"))
    const storage = createMemoryStorage()

    await expect(establishReport(input(storage))).rejects.toThrow("Permission denied")

    expect(core.checkPermission).toHaveBeenCalledWith(
      fdm,
      "farm",
      "write",
      "farm-1",
      "p1",
      "establishReport",
    )
    expect(data.collectFertilizerPlanInput).not.toHaveBeenCalled()
    expect(storage.keys()).toEqual([])
    expect(core.addReport).not.toHaveBeenCalled()
  })

  it("uploads the PDF, then saves the report with its pruned input, output and schema version", async () => {
    core.addReport.mockResolvedValue("report-1")
    const storage = createMemoryStorage()

    const b_id_report = await establishReport(input(storage))

    expect(b_id_report).toBe("report-1")
    const [key] = storage.keys()
    expect(key).toMatch(/^bemestingsplan\/.+\.pdf$/)
    expect(core.addReport).toHaveBeenCalledWith(
      fdm,
      "p1",
      "farm-1",
      {
        b_report_type: "fertilizer_plan",
        b_report_year: 2026,
        b_report_parameters: {},
        b_report_hash: "hash-1",
        b_report_input: expect.objectContaining({
          fertilizersCatalogue: [{ p_id: "fert-used" }],
        }),
        b_report_output: planReport,
        b_report_schema_version: "1.1.0",
        b_report_file_path: key,
      },
      expect.any(Date),
    )
    expect(data.collectFertilizerPlanInput).toHaveBeenCalledWith(fdm, "p1", "farm-1", 2026, {})
    expect(data.computeFertilizerPlanData).toHaveBeenCalledWith(fdm, collectedInput, {
      nmiApiKey: "key",
    })
  }, 30_000)

  it("collects and saves the data request a report of only the matching fields is made for", async () => {
    core.addReport.mockResolvedValue("report-1")

    await establishReport({ ...input(), b_id_request: "request-1" })

    expect(data.collectFertilizerPlanInput).toHaveBeenCalledWith(fdm, "p1", "farm-1", 2026, {
      b_id_request: "request-1",
    })
    expect(core.addReport).toHaveBeenCalledWith(
      fdm,
      "p1",
      "farm-1",
      expect.objectContaining({ b_report_parameters: { b_id_request: "request-1" } }),
      expect.any(Date),
    )
  }, 30_000)

  it("generates no report for a year outside the supported range", async () => {
    const storage = createMemoryStorage()

    await expect(establishReport({ ...input(storage), year: 2019 })).rejects.toThrow(
      "No report can be generated for the year 2019",
    )
    expect(data.collectFertilizerPlanInput).not.toHaveBeenCalled()
    expect(storage.keys()).toEqual([])
  })

  it("saves nothing when the content does not match the schema of the type", async () => {
    data.computeFertilizerPlanData.mockResolvedValue({ ...planReport, fields: "not a list" })
    const storage = createMemoryStorage()

    await expect(establishReport(input(storage))).rejects.toThrow(
      "The content of the fertilizer_plan report does not match its schema 1.1.0 at: fields",
    )
    expect(storage.keys()).toEqual([])
    expect(core.addReport).not.toHaveBeenCalled()
  })

  it("deletes the PDF when the report cannot be saved", async () => {
    core.addReport.mockRejectedValue(new Error("Permission denied"))
    const storage = createMemoryStorage()

    await expect(establishReport(input(storage))).rejects.toThrow("Permission denied")
    expect(storage.keys()).toEqual([])
  }, 30_000)

  it("saves no report when the upload fails", async () => {
    const storage = createMemoryStorage()
    storage.upload = vi.fn().mockRejectedValue(new Error("Storage down"))

    await expect(establishReport(input(storage))).rejects.toThrow("Storage down")
    expect(core.addReport).not.toHaveBeenCalled()
  }, 30_000)
})

describe("removeReportWithFile", () => {
  it("removes the report and its PDF", async () => {
    const storage = createMemoryStorage()
    await storage.upload("bemestingsplan/a.pdf", Buffer.from("x"), "application/pdf")

    const error = await removeReportWithFile(
      fdm,
      "p1",
      { b_id_report: "report-1", b_report_file_path: "bemestingsplan/a.pdf" },
      storage,
    )

    expect(error).toBeUndefined()
    expect(core.removeReport).toHaveBeenCalledWith(fdm, "p1", "report-1")
    expect(storage.keys()).toEqual([])
  })

  it("returns the storage error instead of throwing", async () => {
    const storage = createMemoryStorage()
    storage.delete = vi.fn().mockRejectedValue(new Error("Storage down"))
    const error = await removeReportWithFile(
      fdm,
      "p1",
      { b_id_report: "report-1", b_report_file_path: "bemestingsplan/a.pdf" },
      storage,
    )
    expect(error).toBeInstanceOf(Error)
  })
})

describe("createReportStatusChecker", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    data.collectFertilizerPlanInput.mockImplementation(
      async (_f, _p, _b, year: number, parameters: { b_id_request?: string }) => ({
        year,
        b_id_request: parameters.b_id_request,
      }),
    )
    data.getFertilizerPlanInputHash.mockImplementation(
      (input: { year: number; b_id_request?: string }) =>
        `hash-${input.year}${input.b_id_request ? `-${input.b_id_request}` : ""}`,
    )
  })

  const report = (
    b_report_year: number,
    b_report_hash: string,
    b_report_type = "fertilizer_plan",
    b_report_parameters: Record<string, unknown> = {},
  ) => ({
    b_report_type,
    b_report_year,
    b_report_hash,
    b_report_parameters,
  })

  it("collects the input of a report of only the matching fields with its data request", async () => {
    const check = createReportStatusChecker(fdm, "p1", "farm-1")

    const statuses = await Promise.all([
      check(report(2026, "hash-2026")),
      check(report(2026, "hash-2026-r1", "fertilizer_plan", { b_id_request: "r1" })),
      check(report(2026, "hash-2026", "fertilizer_plan", { b_id_request: "r1" })),
    ])

    expect(statuses).toEqual(["fresh", "fresh", "expired"])
    expect(data.collectFertilizerPlanInput).toHaveBeenCalledTimes(2)
  })

  it("compares the stored hash with the current input, once per type and year", async () => {
    const check = createReportStatusChecker(fdm, "p1", "farm-1")

    const statuses = await Promise.all([
      check(report(2025, "hash-2025")),
      check(report(2025, "old")),
      check(report(2026, "hash-2026")),
    ])

    expect(statuses).toEqual(["fresh", "expired", "fresh"])
    expect(data.collectFertilizerPlanInput).toHaveBeenCalledTimes(2)
  })

  it("reports unknown when the input cannot be collected or the type is unknown", async () => {
    data.collectFertilizerPlanInput.mockRejectedValue(new Error("Permission denied"))
    const check = createReportStatusChecker(fdm, "p1", "farm-1")
    expect(await check(report(2026, "x"))).toBe("unknown")
    expect(await check(report(2026, "x", "unknown_type"))).toBe("unknown")
  })
})
