import { beforeEach, describe, expect, inject, it } from "vitest"
import type { FdmType } from "./fdm.types"
import type { ReportToAdd } from "./report.types"
import { grantRole } from "./authorization"
import { addFarm } from "./farm"
import { createFdmServer } from "./fdm-server"
import { createId } from "./id"
import { addReport, getReport, getReports, removeReport } from "./report"

const DENIED = "Principal does not have permission to perform this action"

/** A synthetic report of the given type and year. */
function reportOf(b_report_year: number, b_report_type = "fertilizer_plan"): ReportToAdd {
  return {
    b_report_type,
    b_report_year,
    b_report_parameters: { detail: "field" },
    b_report_hash: `hash-${b_report_type}-${b_report_year}`,
    b_report_input: { secret: "collected input" },
    b_report_output: { year: b_report_year, fields: [] },
    b_report_schema_version: "1.0.0",
    b_report_file_path: `reports/${b_report_type}-${b_report_year}.pdf`,
  }
}

describe("reports", () => {
  let fdm: FdmType
  let principal_id: string
  let b_id_farm: string
  let year: number

  beforeEach(async () => {
    fdm = createFdmServer(
      inject("host"),
      inject("port"),
      inject("user"),
      inject("password"),
      inject("database"),
    )
    principal_id = createId()
    b_id_farm = await addFarm(
      fdm,
      principal_id,
      "Test Farm for Reports",
      "123456",
      "Street 1",
      "1000",
    )
    year = 2033 + Math.floor(Math.random() * 1000)
  })

  describe("getReports", () => {
    it("lists the reports of a farm, newest year first, without input and output", async () => {
      const first = await addReport(
        fdm,
        principal_id,
        b_id_farm,
        reportOf(year),
        new Date("2024-01-15"),
      )
      const second = await addReport(
        fdm,
        principal_id,
        b_id_farm,
        reportOf(year + 1),
        new Date("2025-01-14"),
      )

      const reports = await getReports(fdm, principal_id, b_id_farm)

      expect(reports.map((r) => r.b_id_report)).toEqual([second, first])
      expect(reports[0]).toEqual(
        expect.objectContaining({
          b_id_farm,
          b_report_type: "fertilizer_plan",
          b_report_year: year + 1,
          b_report_parameters: { detail: "field" },
          b_report_schema_version: "1.0.0",
          b_report_file_path: `reports/fertilizer_plan-${year + 1}.pdf`,
        }),
      )
      expect(reports[0]).not.toHaveProperty("b_report_input")
      expect(reports[0]).not.toHaveProperty("b_report_output")
    })

    it("filters on year and type", async () => {
      const plan = await addReport(fdm, principal_id, b_id_farm, reportOf(year))
      await addReport(fdm, principal_id, b_id_farm, reportOf(year + 1))
      await addReport(fdm, principal_id, b_id_farm, reportOf(year, "other_type"))

      const reports = await getReports(fdm, principal_id, b_id_farm, {
        b_report_year: year,
        b_report_type: "fertilizer_plan",
      })

      expect(reports.map((r) => r.b_id_report)).toEqual([plan])
    })

    it("rejects a year that is not an integer", async () => {
      await expect(
        getReports(fdm, principal_id, b_id_farm, { b_report_year: 3.5 }),
      ).rejects.toThrow("Exception for getReports")
    })

    it("rejects a principal without access to the farm", async () => {
      await expect(getReports(fdm, "missing-principal", b_id_farm)).rejects.toThrow(DENIED)
    })
  })

  describe("getReport", () => {
    it("returns the report with its output but never its input", async () => {
      const b_id_report = await addReport(fdm, principal_id, b_id_farm, reportOf(year))

      const report = await getReport(fdm, principal_id, b_id_report)

      expect(report).toEqual(
        expect.objectContaining({
          b_id_report,
          b_id_farm,
          b_report_output: { year, fields: [] },
        }),
      )
      expect(report).not.toHaveProperty("b_report_input")
    })

    it("rejects an unknown report", async () => {
      await expect(getReport(fdm, principal_id, "unknown-report")).rejects.toThrow(DENIED)
    })

    it("rejects a principal without access", async () => {
      const b_id_report = await addReport(fdm, principal_id, b_id_farm, reportOf(year))
      await expect(getReport(fdm, "missing-principal", b_id_report)).rejects.toThrow(DENIED)
    })
  })

  describe("addReport", () => {
    it("rejects a principal without write access to the farm", async () => {
      await expect(addReport(fdm, "missing-principal", b_id_farm, reportOf(year))).rejects.toThrow(
        DENIED,
      )
    })
  })

  describe("removeReport", () => {
    it("removes the report", async () => {
      const b_id_report = await addReport(fdm, principal_id, b_id_farm, reportOf(year))

      await removeReport(fdm, principal_id, b_id_report)

      expect(await getReports(fdm, principal_id, b_id_farm)).toEqual([])
      await expect(getReport(fdm, principal_id, b_id_report)).rejects.toThrow(DENIED)
    })

    it("rejects an unknown report and a principal without access", async () => {
      const b_id_report = await addReport(fdm, principal_id, b_id_farm, reportOf(year))
      await expect(removeReport(fdm, principal_id, "unknown-report")).rejects.toThrow(DENIED)
      await expect(removeReport(fdm, "missing-principal", b_id_report)).rejects.toThrow(DENIED)
    })
  })

  describe("farm roles", () => {
    it("lets owners and advisors read and write reports, and researchers only read them", async () => {
      const advisor = createId()
      const researcher = createId()
      await grantRole(fdm, "farm", "advisor", b_id_farm, advisor)
      await grantRole(fdm, "farm", "researcher", b_id_farm, researcher)
      const b_id_report = await addReport(fdm, principal_id, b_id_farm, reportOf(year))

      // Advisor: read and write
      await expect(getReports(fdm, advisor, b_id_farm)).resolves.toHaveLength(1)
      const byAdvisor = await addReport(fdm, advisor, b_id_farm, reportOf(year + 1))
      await removeReport(fdm, advisor, byAdvisor)

      // Researcher: read only
      await expect(getReport(fdm, researcher, b_id_report)).resolves.toEqual(
        expect.objectContaining({ b_id_report }),
      )
      await expect(addReport(fdm, researcher, b_id_farm, reportOf(year + 2))).rejects.toThrow(
        DENIED,
      )
      await expect(removeReport(fdm, researcher, b_id_report)).rejects.toThrow(DENIED)
    })
  })
})
