import { reportTypes } from "@nmi-agro/fdm-reports"
import { describe, expect, it } from "vitest"
import { getReportDownloadName, getReportTitle, REPORT_TYPE_LABELS } from "./util"

describe("report type labels", () => {
  it("has the same report types and names as the registry in fdm-reports", () => {
    // The labels are kept in the app for the browser bundle; this keeps them in step
    expect(REPORT_TYPE_LABELS).toEqual(
      Object.fromEntries(Object.values(reportTypes).map((type) => [type.id, type.label])),
    )
  })
})

describe("report file names and titles", () => {
  const report = {
    b_report_type: "fertilizer_plan",
    b_report_year: 2026,
    b_report_date: new Date("2026-03-12T10:00:00Z"),
  }

  it("names the file after the report type, farm and year", () => {
    expect(getReportDownloadName("farm-1", "De Hoeve", report, "json")).toBe(
      "Bemestingsplan_De_Hoeve_2026.json",
    )
    expect(getReportDownloadName("farm-1", null, report, "pdf")).toBe(
      "Bemestingsplan_farm_1_2026.pdf",
    )
  })

  it("titles the report with its type, year and date", () => {
    expect(getReportTitle(report)).toBe(
      "Bemestingsplan teeltjaar 2026 - gegenereerd op 12 mrt. 2026",
    )
    expect(getReportTitle({ ...report, b_report_date: null })).toContain("Datum onbekend")
  })
})
