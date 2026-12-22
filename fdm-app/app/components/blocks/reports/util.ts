import { formatDate } from "date-fns"
import { nl } from "date-fns/locale"
import { sanitizeForFilename } from "~/lib/download-utils"

/**
 * Dutch names of the report types. Kept in the app, because the registry in fdm-reports is
 * server-only; the IDs match `reportTypes` there.
 */
export const REPORT_TYPE_LABELS: Record<string, string> = {
  fertilizer_plan: "Bemestingsplan",
  bbwp: "BedrijfsBodemWaterPlan",
}

/** One line per report type on what it shows, under its name in the report-type menu. */
export const REPORT_TYPE_DESCRIPTIONS: Record<string, string> = {
  fertilizer_plan: "Gebruiksnormen, bemestingsadvies en geplande giften",
  bbwp: "Bodem- en waterscores per perceel, met maatregelen",
}

/**
 * What each report type contains, per block of the registry in fdm-reports, in Dutch. Shown when a
 * farm shares or submits a report, so it knows which data the organization gets.
 */
export const REPORT_TYPE_CONTENTS: Record<string, { id: string; label: string }[]> = {
  fertilizer_plan: [
    { id: "farm", label: "Naam en KvK-nummer van het bedrijf, het jaar en de oppervlakte" },
    {
      id: "norms",
      label: "De gebruiksnormen van het bedrijf en hoe ver de geplande bemesting ze vult",
    },
    {
      id: "advice",
      label: "Het bemestingsadvies en de geplande giften, opgeteld over het bedrijf",
    },
    { id: "organicMatterBalance", label: "De organischestofbalans van het bedrijf" },
    {
      id: "fields",
      label:
        "Per perceel: gewas, bodem, gebruiksnormen, advies, geplande giften en bemestingen, en de organischestofbalans. Zonder de ligging van de percelen.",
    },
  ],
  bbwp: [
    {
      id: "farm",
      label:
        "Naam en KvK-nummer van het bedrijf, het jaar, en het aantal percelen en de oppervlakte, ook van de percelen met een score",
    },
    {
      id: "measures",
      label:
        "Alle maatregelen van het jaar op het bedrijf, met per maatregel het aantal percelen en de oppervlakte",
    },
    {
      id: "fieldsAttention",
      label:
        "De percelen met een indicator die zonder maatregelen onder 40 scoort, met die indicatoren en het aantal maatregelen",
    },
    {
      id: "scores",
      label:
        "De scores van de negen BBWP-indicatoren en de BBWP-score, zonder en met maatregelen, per perceel en voor het bedrijf; per perceel de maatregelen met begin- en einddatum; en de percelen zonder score. Zonder de ligging van de percelen.",
    },
  ],
}

/**
 * Shown when a report cannot be generated because the soil scores of its fields are not
 * available, for example for a BedrijfsBodemWaterPlan while the scoring service is down.
 */
export const REPORT_SCORES_UNAVAILABLE_MESSAGE =
  "Het rapport kan nu niet worden gegenereerd: de bodemscores van de percelen zijn niet beschikbaar. Probeer het later opnieuw."

/** The report types a user can generate under "Rapporten", in the order they are offered. */
export const REPORT_TYPE_OPTIONS = Object.entries(REPORT_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}))

/** The Dutch name of a report type, or the ID itself for an unknown type. */
export function getReportTypeLabel(b_report_type: string): string {
  return Object.hasOwn(REPORT_TYPE_LABELS, b_report_type)
    ? REPORT_TYPE_LABELS[b_report_type]
    : b_report_type
}

/**
 * File name of a downloaded report, e.g. "Bemestingsplan_Hoeve_2026.pdf".
 *
 * @param b_id_farm - The farm, used when it has no name.
 * @param b_name_farm - The name of the farm.
 * @param report - Type and year of the report.
 * @param extension - "pdf" or "json".
 */
export function getReportDownloadName(
  b_id_farm: string,
  b_name_farm: string | null,
  report: { b_report_type: string; b_report_year: number },
  extension: "pdf" | "json",
) {
  const parts = [
    getReportTypeLabel(report.b_report_type),
    b_name_farm ?? b_id_farm,
    String(report.b_report_year),
  ]
    .map(sanitizeForFilename)
    .filter((part) => part.length > 0)

  return `${parts.length > 0 ? parts.join("_") : "rapport"}.${extension}`
}

/**
 * The status of a report a farm shared with an organization, as the organization sees it:
 * "Gedeeld", or "Ingetrokken op 2 apr. 2026" / "Vervangen op 2 apr. 2026" once it is no
 * longer shared.
 *
 * @param report - The reason and date the sharing ended, if it did.
 * @param reasonOptions - The labels of the reasons, `reportUnsharingReasonOptions` of fdm-core.
 */
export function getReceivedReportStatus(
  report: { b_unsharing_reason: string | null; b_unsharing_date: Date | null },
  reasonOptions: { value: string; label: string }[],
): string {
  if (report.b_unsharing_reason === null || report.b_unsharing_date === null) {
    return "Gedeeld"
  }
  const label =
    reasonOptions.find((option) => option.value === report.b_unsharing_reason)?.label ??
    report.b_unsharing_reason
  return `${label} op ${formatDate(report.b_unsharing_date, "PP", { locale: nl })}`
}

/**
 * One line that sums up the reports of a farm that are shared now, e.g. "3 rapporten gedeeld
 * met 2 organisaties", or `null` when nothing is shared.
 */
export function getSharingSummary(
  sharings: { b_id_report: string; b_id_organization: string }[],
): string | null {
  if (sharings.length === 0) return null
  const reports = new Set(sharings.map((sharing) => sharing.b_id_report)).size
  const organizations = new Set(sharings.map((sharing) => sharing.b_id_organization)).size
  return `${reports} ${reports === 1 ? "rapport" : "rapporten"} gedeeld met ${organizations} ${
    organizations === 1 ? "organisatie" : "organisaties"
  }`
}

/** An organization a report is submitted to, and the data request it was submitted for. */
export type SharedWith = {
  b_id_organization: string
  organization_name: string
  organization_slug: string
  organization_logo?: string | null
  organization_is_verified?: boolean
  /** `null` once the data request is deleted. */
  b_id_request?: string | null
}

/**
 * For each report of a farm: the organizations it is submitted to now.
 *
 * @param sharings - The current sharings of the farm.
 * @returns The organizations per report ID; a report that is not submitted is left out.
 */
export function getSharingsPerReport(
  sharings: ({ b_id_report: string } & SharedWith)[],
): Map<string, SharedWith[]> {
  const perReport = new Map<string, SharedWith[]>()
  for (const {
    b_id_report,
    b_id_organization,
    organization_name,
    organization_slug,
    organization_logo = null,
    organization_is_verified = false,
    b_id_request = null,
  } of sharings) {
    const organizations = perReport.get(b_id_report) ?? []
    organizations.push({
      b_id_organization,
      organization_name,
      organization_slug,
      organization_logo,
      organization_is_verified,
      b_id_request,
    })
    perReport.set(b_id_report, organizations)
  }
  return perReport
}

/**
 * Human-readable title of a report, e.g. "Bemestingsplan teeltjaar 2026 - gegenereerd op
 * 12 mrt. 2026", used as the PDF viewer dialog title instead of the raw file name.
 */
export function getReportTitle(report: {
  b_report_type: string
  b_report_year: number
  b_report_date: Date | null
}): string {
  const dateLabel = report.b_report_date
    ? formatDate(report.b_report_date, "PP", { locale: nl })
    : "Datum onbekend"
  return `${getReportTypeLabel(report.b_report_type)} teeltjaar ${report.b_report_year} - gegenereerd op ${dateLabel}`
}
