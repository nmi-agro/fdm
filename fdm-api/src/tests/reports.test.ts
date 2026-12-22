import { IndicatorsUnavailableError } from "@nmi-agro/fdm-calculator"
import { createMemoryStorage } from "@nmi-agro/fdm-storage"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FdmApiServices } from "../index"
import { createFdmApi } from "../index"

const mockAuth = { api: { verifyApiKey: vi.fn() } } as any
const mockFdm = {
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  onConflictDoUpdate: vi.fn().mockReturnThis(),
  returning: vi.fn().mockResolvedValue([{ count: 1, lastRequest: Date.now() }]),
} as any
const config = { appName: "Test App", appUrl: "https://test.example.com" }
const headers = { "x-api-key": "valid" }

function validKey() {
  mockAuth.api.verifyApiKey.mockResolvedValue({
    valid: true,
    error: null,
    key: { id: "key-1", referenceId: "user-1", name: "Test key" },
  })
}

const report = {
  b_id_report: "report-1",
  b_id_farm: "farm-1",
  b_report_type: "fertilizer_plan",
  b_report_year: 2026,
  b_report_parameters: {},
  b_report_file_path: "bemestingsplan/report-1.pdf",
  b_report_hash: "hash",
  b_report_schema_version: "1.0.0",
  b_report_output: { year: "2026", fields: [] },
  b_report_date: new Date("2026-02-01T10:00:00Z"),
}

function setup(overrides: Partial<FdmApiServices> = {}, withStorage = true) {
  const storage = createMemoryStorage()
  const statusChecker = vi.fn().mockResolvedValue("fresh")
  const services = {
    getReports: vi.fn().mockResolvedValue([report]),
    getReport: vi.fn().mockResolvedValue(report),
    establishReport: vi.fn().mockResolvedValue("report-1"),
    removeReportWithFile: vi.fn().mockResolvedValue(undefined),
    createReportStatusChecker: vi.fn().mockReturnValue(statusChecker),
    getNmiApiKey: () => "key",
    countFieldsOfFarms: vi.fn().mockResolvedValue({}),
    getFarm: vi.fn().mockResolvedValue({ b_id_farm: "farm-1" }),
    ...(withStorage ? {} : { getStorage: () => undefined }),
    ...overrides,
  }
  const app = createFdmApi(
    mockFdm,
    mockAuth,
    { ...config, ...(withStorage ? { storage } : {}), reportBranding: { name: "Test App" } },
    services as any,
  )
  return { app, storage, services, statusChecker }
}

const create = (app: ReturnType<typeof createFdmApi>, body: unknown) =>
  app.request("/farms/farm-1/reports", {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify(body),
  })

describe("reports", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    validKey()
  })

  it("lists the reports of a farm with their status, filtered on year and type", async () => {
    const { app, services } = setup()
    const res = await app.request("/farms/farm-1/reports?year=2026&type=fertilizer_plan", {
      headers,
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([
      {
        b_id_report: "report-1",
        b_id_farm: "farm-1",
        b_report_type: "fertilizer_plan",
        b_report_year: 2026,
        b_report_date: "2026-02-01",
        b_report_schema_version: "1.0.0",
        status: "fresh",
      },
    ])
    expect(services.getReports).toHaveBeenCalledWith(mockFdm, "user-1", "farm-1", {
      b_report_year: 2026,
      b_report_type: "fertilizer_plan",
    })
  })

  it("rejects an unknown report type in the filter", async () => {
    const { app } = setup()
    const res = await app.request("/farms/farm-1/reports?type=unknown", { headers })
    expect(res.status).toBe(400)
  })

  it("generates a report with the storage, NMI key and branding", async () => {
    const { app, services, storage } = setup()
    const res = await create(app, { b_report_type: "fertilizer_plan", b_report_year: 2026 })
    expect(res.status).toBe(201)
    expect(res.headers.get("location")).toContain("/reports/report-1")
    expect(services.establishReport).toHaveBeenCalledWith({
      fdm: mockFdm,
      principal_id: "user-1",
      b_id_farm: "farm-1",
      b_report_type: "fertilizer_plan",
      year: 2026,
      storage,
      nmiApiKey: "key",
      branding: { name: "Test App" },
    })
  })

  it("returns 503 when generating without storage", async () => {
    const { app, services } = setup({}, false)
    const res = await create(app, { b_report_type: "fertilizer_plan", b_report_year: 2026 })
    expect(res.status).toBe(503)
    expect(services.establishReport).not.toHaveBeenCalled()
  })

  it("returns 400 without a year or type", async () => {
    const { app } = setup()
    expect((await create(app, { b_report_type: "fertilizer_plan" })).status).toBe(400)
    expect((await create(app, { b_report_year: 2026 })).status).toBe(400)
  })

  it("returns 400 for a year outside 2020 up to and including next year", async () => {
    const { app, services } = setup()
    const nextYear = new Date().getFullYear() + 1
    for (const year of [2019, nextYear + 1]) {
      const res = await create(app, { b_report_type: "fertilizer_plan", b_report_year: year })
      expect(res.status).toBe(400)
    }
    expect(services.establishReport).not.toHaveBeenCalled()
  })

  it("returns 503 when the indicator scores of a BBWP are unavailable", async () => {
    const { app } = setup({
      establishReport: vi.fn().mockRejectedValue(new IndicatorsUnavailableError("no key")),
    })
    const res = await create(app, { b_report_type: "bbwp", b_report_year: 2026 })
    expect(res.status).toBe(503)
    expect(res.headers.get("content-type")).toContain("application/problem+json")
    const text = await res.text()
    expect(JSON.parse(text).type).toMatch(/\/problems\/service-unavailable$/)
    expect(text).not.toContain("no key")
  })

  it("returns 422 for a farm with more fields than the API supports", async () => {
    const { app, services } = setup({
      countFieldsOfFarms: vi.fn().mockResolvedValue({ "farm-1": 100_000 }),
    })
    const res = await create(app, { b_report_type: "bbwp", b_report_year: 2026 })
    expect(res.status).toBe(422)
    expect(res.headers.get("content-type")).toContain("application/problem+json")
    expect((await res.json()).type).toMatch(/\/problems\/unprocessable-entity$/)
    expect(services.establishReport).not.toHaveBeenCalled()
  })

  it("returns 403 without write access", async () => {
    const { app } = setup({
      establishReport: vi.fn().mockRejectedValue(new Error("Permission denied")),
    })
    const res = await create(app, { b_report_type: "fertilizer_plan", b_report_year: 2026 })
    expect(res.status).toBe(403)
  })

  it("returns a report with an expired status", async () => {
    const { app, statusChecker } = setup()
    statusChecker.mockResolvedValue("expired")
    const res = await app.request("/reports/report-1", { headers })
    expect(res.status).toBe(200)
    expect((await res.json()).status).toBe("expired")
  })

  it("downloads the PDF", async () => {
    const { app, storage } = setup()
    await storage.upload(report.b_report_file_path, Buffer.from("%PDF-1.7"), "application/pdf")
    const res = await app.request("/reports/report-1/pdf", { headers })
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("application/pdf")
    expect(await res.text()).toBe("%PDF-1.7")
  })

  it("returns 404 when the PDF file is missing", async () => {
    const { app } = setup()
    const res = await app.request("/reports/report-1/pdf", { headers })
    expect(res.status).toBe(404)
  })

  it("downloads the JSON content of a report", async () => {
    const { app } = setup()
    const res = await app.request("/reports/report-1/json", { headers })
    expect(res.status).toBe(200)
    expect(res.headers.get("content-disposition")).toContain("fertilizer_plan-2026-report-1.json")
    expect(await res.json()).toEqual({ year: "2026", fields: [] })
  })

  it("returns 404 for the JSON of a report generated before reports had one", async () => {
    const { app } = setup({
      getReport: vi.fn().mockResolvedValue({ ...report, b_report_output: null }),
    })
    const res = await app.request("/reports/report-1/json", { headers })
    expect(res.status).toBe(404)
  })

  it("deletes a report and its PDF", async () => {
    const { app, services, storage } = setup()
    const res = await app.request("/reports/report-1", { method: "DELETE", headers })
    expect(res.status).toBe(204)
    expect(services.removeReportWithFile).toHaveBeenCalledWith(mockFdm, "user-1", report, storage)
  })

  it("returns 409 when the report is shared with an organization", async () => {
    const { app } = setup({
      removeReportWithFile: vi.fn().mockRejectedValue(
        new Error("Exception for removeReport", {
          cause: new Error("Report is shared; withdraw it first"),
        }),
      ),
    })
    const res = await app.request("/reports/report-1", { method: "DELETE", headers })
    expect(res.status).toBe(409)
  })

  it("returns 404 for an unknown report", async () => {
    const { app } = setup({
      getReport: vi
        .fn()
        .mockRejectedValue(
          new Error("Exception for getReport", { cause: new Error("Report not found") }),
        ),
    })
    const res = await app.request("/reports/missing", { headers })
    expect(res.status).toBe(404)
  })

  it("returns 500 when the PDF cannot be downloaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const app = createFdmApi(mockFdm, mockAuth, config, {
      getStorage: () => ({
        ...createMemoryStorage(),
        download: vi.fn().mockRejectedValue(new Error("storage down")),
      }),
      getReport: vi.fn().mockResolvedValue(report),
    } as any)
    const res = await app.request("/reports/report-1/pdf", { headers })
    expect(res.status).toBe(500)
  })

  it("logs a PDF that could not be deleted, and returns 503 without storage", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const { app } = setup({
      removeReportWithFile: vi.fn().mockResolvedValue(new Error("storage down")),
    })
    const res = await app.request("/reports/report-1", { method: "DELETE", headers })
    expect(res.status).toBe(204)
    expect(warn).toHaveBeenCalled()

    const withoutStorage = setup({}, false)
    const res2 = await withoutStorage.app.request("/reports/report-1", {
      method: "DELETE",
      headers,
    })
    expect(res2.status).toBe(503)
    expect(withoutStorage.services.removeReportWithFile).not.toHaveBeenCalled()
  })

  it("returns 403 when the report is not accessible", async () => {
    const { app } = setup({
      getReport: vi.fn().mockRejectedValue(new Error("Permission denied")),
    })
    const res = await app.request("/reports/report-1", { headers })
    expect(res.status).toBe(403)
  })

  it("returns 401 without an API key", async () => {
    const { app } = setup()
    const res = await app.request("/reports/report-1")
    expect(res.status).toBe(401)
  })
})

describe("report branding and file storage from the configuration", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    validKey()
  })

  const generate = (app: ReturnType<typeof createFdmApi>) =>
    create(app, { b_report_type: "fertilizer_plan", b_report_year: 2026 })

  it("uses a branding function, or the app name without branding", async () => {
    const establishReport = vi.fn().mockResolvedValue("report-1")
    const services = {
      establishReport,
      getReport: vi.fn().mockResolvedValue(report),
      getNmiApiKey: () => "key",
      countFieldsOfFarms: async () => ({}),
      getFarm: async () => ({ b_id_farm: "farm-1" }),
    } as any
    const storage = createMemoryStorage()
    const withFunction = createFdmApi(
      mockFdm,
      mockAuth,
      { ...config, storage, reportBranding: async () => ({ name: "Merk" }) },
      services,
    )
    expect((await generate(withFunction)).status).toBe(201)
    expect(establishReport.mock.calls[0]?.[0].branding).toEqual({ name: "Merk" })

    const withoutBranding = createFdmApi(mockFdm, mockAuth, { ...config, storage }, services)
    expect((await generate(withoutBranding)).status).toBe(201)
    expect(establishReport.mock.calls[1]?.[0].branding).toEqual({ name: "Test App" })
  })

  it("uses Google Cloud Storage only when a bucket is configured", async () => {
    const establishReport = vi.fn().mockResolvedValue("report-1")
    const services = {
      establishReport,
      getReport: vi.fn().mockResolvedValue(report),
      getNmiApiKey: () => "key",
      countFieldsOfFarms: async () => ({}),
      getFarm: async () => ({ b_id_farm: "farm-1" }),
    } as any
    try {
      vi.stubEnv("GCS_BUCKET_NAME", "")
      const withoutBucket = createFdmApi(mockFdm, mockAuth, config, services)
      expect((await generate(withoutBucket)).status).toBe(503)

      vi.stubEnv("GCS_BUCKET_NAME", "test-bucket")
      const withBucket = createFdmApi(mockFdm, mockAuth, config, services)
      expect((await generate(withBucket)).status).toBe(201)
      expect(establishReport.mock.calls[0]?.[0].storage).toMatchObject({
        upload: expect.any(Function),
        download: expect.any(Function),
      })
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
