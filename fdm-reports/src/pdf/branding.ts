/**
 * Name and images shown in a report. Images are data URIs (for example
 * `data:image/png;base64,...`), so rendering needs no file or network access.
 */
export interface ReportBranding {
  /** Name of the application, shown on the cover and in the footer. */
  name: string
  /** Logo shown on light backgrounds. */
  logo?: string
  /** Logo shown on dark backgrounds, such as the cover. */
  logoInverted?: string
  /** Image on the cover page, for report types without their own image in `coverImages`. */
  coverImage?: string
  /**
   * Credit line of `coverImage`, for example "Foto voorpagina: name / source". Shown under the
   * disclaimer on the page with the table of contents.
   */
  coverImageCredit?: string
  /**
   * Image on the cover page per report type ID, for example `{ bbwp: "data:image/jpeg;..." }`.
   * A type without an entry here uses `coverImage`.
   */
  coverImages?: Partial<Record<string, string>>
  /** Credit line per image in `coverImages`, by report type ID. */
  coverImageCredits?: Partial<Record<string, string>>
  /**
   * Logo of the report itself, for a report with its own logo such as the BedrijfsBodemWaterPlan.
   * It replaces the title on the cover and `logo` in the page headers. It must be readable on
   * white.
   */
  reportLogo?: string
  /** Logo per report type ID, for example `{ bbwp: "data:image/png;..." }`. */
  reportLogos?: Partial<Record<string, string>>
}

/**
 * Returns the branding for one report type: its own cover image and credit when `coverImages`
 * has an image for it, otherwise `coverImage` and `coverImageCredit`, and its own logo when
 * `reportLogos` has one. The PDF of every type reads only `coverImage`, `coverImageCredit` and
 * `reportLogo`.
 *
 * @param branding - Name and images of the application.
 * @param b_report_type - The ID of the report type, for example `"bbwp"`.
 * @returns The branding with the cover image, credit and logo of the type.
 */
export function getBrandingForReportType(
  branding: ReportBranding,
  b_report_type: string,
): ReportBranding {
  const ownImage = branding.coverImages?.[b_report_type]
  return {
    ...branding,
    ...(ownImage && {
      coverImage: ownImage,
      coverImageCredit: branding.coverImageCredits?.[b_report_type],
    }),
    reportLogo: branding.reportLogos?.[b_report_type] ?? branding.reportLogo,
  }
}
