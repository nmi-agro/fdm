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
  /** Credit line of `coverImage`, for example the photographer and source. */
  coverImageCredit?: string
  /**
   * Image on the cover page per report type ID, for example `{ bbwp: "data:image/jpeg;..." }`.
   * A type without an entry here uses `coverImage`.
   */
  coverImages?: Partial<Record<string, string>>
  /** Credit line per image in `coverImages`, by report type ID. */
  coverImageCredits?: Partial<Record<string, string>>
}

/**
 * Returns the branding for one report type: its own cover image and credit when `coverImages`
 * has an image for it, otherwise `coverImage` and `coverImageCredit`. The PDF of every type reads
 * only `coverImage` and `coverImageCredit`.
 *
 * @param branding - Name and images of the application.
 * @param b_report_type - The ID of the report type, for example `"bbwp"`.
 * @returns The branding with the cover image and credit of the type.
 */
export function getBrandingForReportType(
  branding: ReportBranding,
  b_report_type: string,
): ReportBranding {
  const ownImage = branding.coverImages?.[b_report_type]
  if (!ownImage) return branding
  return {
    ...branding,
    coverImage: ownImage,
    coverImageCredit: branding.coverImageCredits?.[b_report_type],
  }
}
