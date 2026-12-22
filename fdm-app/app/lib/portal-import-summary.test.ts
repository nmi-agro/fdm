import { describe, expect, it } from "vitest"
import { formatPortalImportCounts } from "./portal-import-summary"

const none = {
  fields: 0,
  cultivations: 0,
  harvests: 0,
  fertilizer_applications: 0,
  soil_analyses: 0,
  measures: 0,
  grazings: 0,
}

describe("formatPortalImportCounts", () => {
  it("lists the kinds with items, in Dutch, singular or plural", () => {
    expect(
      formatPortalImportCounts({ ...none, fields: 95, harvests: 1, fertilizer_applications: 1234 }),
    ).toBe("95 percelen, 1 oogst en 1.234 bemestingen")
  })

  it("names a single kind without a conjunction", () => {
    expect(formatPortalImportCounts({ ...none, measures: 2 })).toBe("2 maatregelen")
  })

  it("returns null when there is nothing to list", () => {
    expect(formatPortalImportCounts(none)).toBeNull()
  })
})
