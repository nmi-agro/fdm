import { describe, expect, it } from "vitest"
import { getBrandingForReportType } from "./branding"

describe("getBrandingForReportType", () => {
  const branding = {
    name: "FDM",
    coverImage: "default-image",
    coverImageCredit: "default-credit",
    coverImages: { bbwp: "bbwp-image" },
    coverImageCredits: { bbwp: "bbwp-credit" },
  }

  it("uses the cover image and credit of the type when it has its own", () => {
    expect(getBrandingForReportType(branding, "bbwp")).toMatchObject({
      coverImage: "bbwp-image",
      coverImageCredit: "bbwp-credit",
    })
  })

  it("uses the default cover image and credit for a type without its own", () => {
    expect(getBrandingForReportType(branding, "fertilizer_plan")).toMatchObject({
      coverImage: "default-image",
      coverImageCredit: "default-credit",
    })
  })

  it("uses the logo of the type, and none for a type without its own", () => {
    const withLogo = { name: "FDM", logo: "app-logo", reportLogos: { bbwp: "bbwp-logo" } }
    expect(getBrandingForReportType(withLogo, "bbwp")).toMatchObject({
      logo: "app-logo",
      reportLogo: "bbwp-logo",
    })
    expect(getBrandingForReportType(withLogo, "fertilizer_plan").reportLogo).toBeUndefined()
  })

  it("leaves out a default credit when the type has its own image without credit", () => {
    const result = getBrandingForReportType({ ...branding, coverImageCredits: undefined }, "bbwp")
    expect(result.coverImage).toBe("bbwp-image")
    expect(result.coverImageCredit).toBeUndefined()
  })
})
