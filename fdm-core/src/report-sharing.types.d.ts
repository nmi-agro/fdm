/** A report of a farm that is shared with an organization now, as the farm sees it. */
export interface ReportSharing {
  b_id_sharing: string
  b_id_report: string
  b_id_organization: string
  organization_name: string
  organization_slug: string
  /** URL of the logo of the organization, or `null` when it has none. */
  organization_logo: string | null
  /** Whether the platform operator verified the organization. */
  organization_is_verified: boolean
  b_sharing_date: Date
  /** The data request the report was submitted for, or `null` when it was shared on its own. */
  b_id_request: string | null
}

/** The details of the message to an organization that a farm shared a report with it. */
export interface SharingNotification {
  organization_name: string
  organization_slug: string
  b_name_farm: string | null
  b_report_type: string
  b_report_year: number
  b_report_date: Date
  /** E-mail addresses of the owners and admins of the organization. */
  recipients: string[]
}

/**
 * A report a farm shared with an organization, as the organization sees it.
 *
 * `b_id_report` is set while the report is shared. When the farm withdrew the report or replaced
 * it with a newer one, `b_id_report` is `null` and `b_unsharing_reason` and `b_unsharing_date`
 * say why and when; the content is then no longer available to the organization.
 */
export interface ReceivedReport {
  b_id_sharing: string
  b_id_report: string | null
  b_id_farm: string
  b_name_farm: string | null
  b_report_type: string
  b_report_year: number
  /** Date the report was generated: the moment of the snapshot. */
  b_report_date: Date
  /** Version of the JSON schema of the content; `null` when the report has no JSON rendition or is no longer shared. */
  b_report_schema_version: string | null
  b_sharing_date: Date
  /**
   * Why the sharing ended: withdrawn, replaced, expired after the end date of access of its data
   * request, or ended because the organization deleted that data request.
   */
  b_unsharing_reason: "withdrawn" | "replaced" | "expired" | "request_removed" | null
  b_unsharing_date: Date | null
  /** The data request the report was submitted for, or `null` when it was shared on its own. */
  b_id_request: string | null
}
