import { fdmSchema } from "@nmi-agro/fdm-core"
import { reportTypes } from "@nmi-agro/fdm-reports"
import { describe, expect, it } from "vitest"
import {
  getGeneratableReportTypes,
  getReceivedReportStatus,
  getReportDownloadName,
  getReportTitle,
  getSharingSummary,
  getSharingsPerReport,
  REPORT_TYPE_CONTENTS,
  REPORT_TYPE_LABELS,
} from "./util"

describe("report type labels", () => {
  it("has the same report types and names as the registry in fdm-reports", () => {
    // The labels are kept in the app for the browser bundle; this keeps them in step
    expect(REPORT_TYPE_LABELS).toEqual(
      Object.fromEntries(Object.values(reportTypes).map((type) => [type.id, type.label])),
    )
  })

  it("offers a limited report type only while a data request of the farm asks for it", () => {
    const values = (limits: { limited: string[]; requested: string[] }) =>
      getGeneratableReportTypes(limits).map((option) => option.value)
    expect(values({ limited: [], requested: [] })).toContain("fertilizer_plan")
    expect(values({ limited: ["fertilizer_plan"], requested: [] })).not.toContain("fertilizer_plan")
    expect(values({ limited: ["fertilizer_plan"], requested: ["fertilizer_plan"] })).toContain(
      "fertilizer_plan",
    )
  })

  it("describes every block of every report type in the registry", () => {
    expect(
      Object.fromEntries(
        Object.entries(REPORT_TYPE_CONTENTS).map(([id, blocks]) => [
          id,
          blocks.map((block) => block.id),
        ]),
      ),
    ).toEqual(
      Object.fromEntries(
        Object.values(reportTypes).map((type) => [type.id, type.blocks.map((block) => block.id)]),
      ),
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

describe("received report status", () => {
  it("says whether the report is shared, withdrawn or replaced, with the date", () => {
    const options = fdmSchema.reportUnsharingReasonOptions
    const date = new Date("2026-04-02T10:00:00Z")
    expect(
      getReceivedReportStatus({ b_unsharing_reason: null, b_unsharing_date: null }, options),
    ).toBe("Gedeeld")
    expect(
      getReceivedReportStatus({ b_unsharing_reason: "withdrawn", b_unsharing_date: date }, options),
    ).toBe("Ingetrokken op 2 apr. 2026")
    expect(
      getReceivedReportStatus({ b_unsharing_reason: "replaced", b_unsharing_date: date }, options),
    ).toBe("Vervangen op 2 apr. 2026")
  })
})

describe("sharing summary", () => {
  it("counts the shared reports and the organizations they are shared with", () => {
    expect(getSharingSummary([])).toBeNull()
    expect(getSharingSummary([{ b_id_report: "r1", b_id_organization: "o1" }])).toBe(
      "1 rapport gedeeld met 1 organisatie",
    )
    expect(
      getSharingSummary([
        { b_id_report: "r1", b_id_organization: "o1" },
        { b_id_report: "r1", b_id_organization: "o2" },
        { b_id_report: "r2", b_id_organization: "o1" },
        { b_id_report: "r3", b_id_organization: "o2" },
      ]),
    ).toBe("3 rapporten gedeeld met 2 organisaties")
  })
})

describe("sharings per report", () => {
  const report = (b_id_report: string, b_report_year: number, day: number) => ({
    b_id_report,
    b_report_type: "fertilizer_plan",
    b_report_year,
    b_report_date: new Date(Date.UTC(2026, 2, day)),
  })
  const sharing = (b_id_report: string, b_id_organization: string) => ({
    b_id_report,
    b_id_organization,
    organization_name: `Org ${b_id_organization}`,
    organization_slug: `org-${b_id_organization}`,
  })

  it("lists the organizations of each report, and those a newer report can replace", () => {
    const earlier = report("earlier", 2026, 1)
    const newer = report("newer", 2026, 10)
    const otherYear = report("other-year", 2025, 12)

    const result = getSharingsPerReport(
      [newer, earlier, otherYear],
      [sharing("earlier", "o1"), sharing("other-year", "o2")],
    )

    const o1 = {
      b_id_organization: "o1",
      organization_name: "Org o1",
      organization_slug: "org-o1",
      organization_logo: null,
      organization_is_verified: false,
      b_id_request: null,
    }
    expect(result.get("earlier")).toEqual({ sharedWith: [o1], replaces: [] })
    expect(result.get("newer")).toEqual({ sharedWith: [], replaces: [o1] })
    // An earlier report never replaces a newer one, and other years are left alone
    expect(result.get("other-year")?.replaces).toEqual([])
  })
})
