import type { MultiPolygon, Polygon } from "geojson"
import {
  checkPermission,
  type DataRequestDefinition,
  type DataRequestNotification,
  fdmSchema,
  getCultivationsFromCatalogues,
  getDataRequest,
  getDataRequestForFarm,
  getDataRequestNotification,
  getPrincipal,
  getReport,
  listDataRequestParticipants,
  listDataRequestsForFarm,
} from "@nmi-agro/fdm-core"
import { createTicket, updateTicketSubjectAndPriorityUnchecked } from "@nmi-agro/fdm-helpdesk"
import { reportTypes } from "@nmi-agro/fdm-reports"
import { data } from "react-router"
import { dataWithWarning } from "remix-toast"
import { z } from "zod"
import type { DataRequestUpdateKind } from "~/components/blocks/email/data-request-update"
import { buildApprovalTicket } from "~/components/blocks/data-requests/util"
import { getReportTypeLabel } from "~/components/blocks/reports/util"
import { auth } from "~/lib/auth.server"
import { isSupportedYear } from "~/lib/calendar"
import { renderDataRequestUpdateEmail, sendEmail } from "~/lib/email.server"
import { containsErrorMessage, reportError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { formText } from "~/lib/form"
import { getOrganizationForGroups } from "~/lib/organization-groups.server"
import { assignNewTicket } from "~/lib/support.server"

/**
 * The organization of a data request page, the role of the user in it and whether the platform
 * operator verified it. Only verified organizations can place data requests, and only their owners
 * and admins.
 *
 * @throws A 404 response when the slug is missing or the user is not a member.
 */
export async function getOrganizationForRequests(
  request: Request,
  slug: string | undefined,
  principal_id: string,
) {
  const organization = await getOrganizationForGroups(request, slug)
  const [members, principal] = await Promise.all([
    auth.api.listMembers({ headers: request.headers, query: { organizationId: organization.id } }),
    getPrincipal(fdm, organization.id),
  ])
  const role = members.members.find((member) => member.userId === principal_id)?.role
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    isAdmin: role === "owner" || role === "admin",
    isVerified: principal?.isVerified ?? false,
  }
}

/**
 * The organization, when the user may place or change its data requests: an owner or admin of a
 * verified organization.
 *
 * @throws A 404 response when the user is not a member, a 403 response when the user may not.
 */
export async function getOrganizationToRequest(
  request: Request,
  slug: string | undefined,
  principal_id: string,
) {
  const organization = await getOrganizationForRequests(request, slug, principal_id)
  if (!organization.isAdmin || !organization.isVerified) {
    const message = "Alleen beheerders van een geverifieerde organisatie plaatsen uitvragen."
    throw data(message, { status: 403, statusText: message })
  }
  return organization
}

/** The cultivations of the BRP catalogue as options, sorted by name. */
export async function getCultivationOptions(): Promise<{ value: string; label: string }[]> {
  const cultivations = await getCultivationsFromCatalogues(fdm, ["brp"])
  return cultivations
    .map((cultivation) => ({ value: cultivation.b_lu_catalogue, label: cultivation.b_lu_name }))
    .sort((a, b) => a.label.localeCompare(b.label, "nl"))
}

/** The animal species as options. */
export function getSpeciesOptions(): { value: string; label: string }[] {
  return fdmSchema.animalSpeciesOptions.map((option) => ({ ...option }))
}

/**
 * The names of the cultivations and animal species that data requests ask for, by code, for
 * {@link RequestSummary}.
 */
export async function getRequestLabels(
  requests: { b_request_cultivations: string[] | null }[],
): Promise<{ cultivations: Record<string, string>; species: Record<string, string> }> {
  const codes = new Set(requests.flatMap((request) => request.b_request_cultivations ?? []))
  const cultivations =
    codes.size === 0
      ? []
      : (await getCultivationOptions()).filter((option) => codes.has(option.value))
  return {
    cultivations: Object.fromEntries(cultivations.map((option) => [option.value, option.label])),
    species: Object.fromEntries(getSpeciesOptions().map((option) => [option.value, option.label])),
  }
}

/** Values of a list field: repeated entries, without empty ones. */
function formList(formData: FormData, name: string): string[] {
  return formData
    .getAll(name)
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
}

const geometrySchema = z
  .object(
    { type: z.enum(["Polygon", "MultiPolygon"]), coordinates: z.array(z.unknown()) },
    { error: "Het gebied moet een polygoon of multipolygoon in GeoJSON zijn." },
  )
  .transform((geometry) => geometry as unknown as Polygon | MultiPolygon)

const dateSchema = z.coerce.date({ error: "Vul een geldige datum in." }).nullable()

const yearError = { error: "Kies geldige jaren." }

const DefinitionSchema = z.object({
  b_request_title: z
    .string()
    .trim()
    .min(1, { error: "Vul een titel in." })
    .max(200, { error: "De titel is te lang (ten hoogste 200 tekens)." }),
  b_request_purpose: z
    .string()
    .trim()
    .min(1, { error: "Beschrijf het doel." })
    .max(2000, { error: "Het doel is te lang (ten hoogste 2000 tekens)." }),
  // Own keys only: `in` would also accept inherited names such as "constructor"
  b_report_type: z.string().refine((type) => Object.hasOwn(reportTypes, type), {
    error: "Kies een soort rapport.",
  }),
  b_request_years: z
    // The years of the calendar, as for reports
    .array(z.coerce.number(yearError).refine(isSupportedYear, yearError))
    .min(1, { error: "Kies ten minste één jaar." }),
  b_request_deadline: dateSchema,
  b_request_access_end: dateSchema,
  b_request_region: geometrySchema.nullable(),
  b_request_cultivations: z.array(z.string()).nullable(),
  b_request_croprotations: z.array(z.string()).nullable(),
  b_request_species: z.array(z.string()).nullable(),
  b_request_businessids: z
    .array(z.string().regex(/^\d{8}$/, { error: "Een KvK-nummer bestaat uit 8 cijfers." }))
    .nullable(),
  b_request_matching_fields_only: z.boolean(),
  b_request_link_only: z.boolean(),
})

/**
 * Reads the form of a new or changed data request. The form submits dates as `YYYY-MM-DD`, list
 * fields as repeated entries, the KvK numbers as text with one number per line or separated by
 * commas, the region as a GeoJSON geometry, and "only the matching fields" and "only through the
 * invitation link" as `true`.
 *
 * @throws A toast response with the message of the first field that is not valid; the action
 *   returns it as it is (see `isToastResponse`).
 */
export async function parseDataRequestForm(formData: FormData): Promise<DataRequestDefinition> {
  const date = (name: string) => {
    const value = formText(formData, name)
    // A date ends at the end of that day in the time zone of the app
    return value ? `${value}T23:59:59` : null
  }
  const list = (name: string) => {
    const values = formList(formData, name)
    return values.length > 0 ? values : null
  }
  const region = formText(formData, "b_request_region")
  let regionValue: unknown = null
  if (region) {
    try {
      regionValue = JSON.parse(region)
    } catch {
      regionValue = "invalid"
    }
  }
  // One number per line or separated by commas; spaces and dots within a number are left out, as
  // fdm-core does
  const businessids = formText(formData, "b_request_businessids")
    .split(/[\n,;]+/)
    .map((value) => value.replace(/[\s.]/g, ""))
    .filter((value) => value.length > 0)

  const parsed = DefinitionSchema.safeParse({
    b_request_title: formText(formData, "b_request_title"),
    b_request_purpose: formText(formData, "b_request_purpose"),
    b_report_type: formText(formData, "b_report_type"),
    b_request_years: formList(formData, "b_request_years"),
    b_request_deadline: date("b_request_deadline"),
    b_request_access_end: date("b_request_access_end"),
    b_request_region: regionValue,
    b_request_cultivations: list("b_request_cultivations"),
    b_request_croprotations: list("b_request_croprotations"),
    b_request_species: list("b_request_species"),
    b_request_businessids: businessids.length > 0 ? [...new Set(businessids)] : null,
    b_request_matching_fields_only: formText(formData, "b_request_matching_fields_only") === "true",
    b_request_link_only: formText(formData, "b_request_link_only") === "true",
  })
  if (!parsed.success) {
    throw await dataWithWarning(
      null,
      parsed.error.issues[0]?.message ?? "Controleer de gegevens van de uitvraag.",
    )
  }
  return parsed.data
}

/**
 * Reads the form of an approved data request, of which only the title and "only through the
 * invitation link" change.
 *
 * @throws A toast response when the title is not valid; the action returns it as it is.
 */
export async function parseApprovedDataRequestForm(
  formData: FormData,
): Promise<Pick<DataRequestDefinition, "b_request_title" | "b_request_link_only">> {
  const parsed = DefinitionSchema.pick({
    b_request_title: true,
    b_request_link_only: true,
  }).safeParse({
    b_request_title: formText(formData, "b_request_title"),
    b_request_link_only: formText(formData, "b_request_link_only") === "true",
  })
  if (!parsed.success) {
    throw await dataWithWarning(
      null,
      parsed.error.issues[0]?.message ?? "Controleer de gegevens van de uitvraag.",
    )
  }
  return parsed.data
}

/**
 * The reports currently submitted to a data request, with their content, for the bulk download of
 * the organization. Reports generated before reports had a JSON rendition have `data: null`.
 *
 * @param principal_id - A member of the organization of the request.
 */
export async function getSubmittedReportsForDownload(principal_id: string, b_id_request: string) {
  const participants = await listDataRequestParticipants(fdm, principal_id, b_id_request)
  const result = []
  for (const participant of participants) {
    for (const submission of participant.submissions) {
      if (submission.b_id_report === null || submission.b_unsharing_reason !== null) continue
      const report = await getReport(fdm, principal_id, submission.b_id_report)
      if (!report) continue
      result.push({
        b_id_farm: participant.b_id_farm,
        b_name_farm: participant.b_name_farm,
        b_report_type: report.b_report_type,
        b_report_year: report.b_report_year,
        b_report_date: report.b_report_date,
        b_report_schema_version: report.b_report_schema_version ?? null,
        b_sharing_date: submission.b_sharing_date,
        after_deadline: submission.afterDeadline,
        data: report.b_report_output ?? null,
      })
    }
  }
  return result
}

/**
 * How many data requests ask for the attention of a farm: open requests it fits but has not
 * answered. Shown as a count at "Rapporten"; a failure counts as none, so the sidebar never breaks
 * on it.
 */
export async function countRequestsNeedingAttention(
  principal_id: string,
  b_id_farm: string,
): Promise<number> {
  try {
    const { open } = await listDataRequestsForFarm(fdm, principal_id, b_id_farm)
    return open.length
  } catch (error) {
    reportError(error, { scope: "loader" }, { b_id_farm })
    return 0
  }
}

/**
 * Asks the platform operator to approve a data request: opens a helpdesk ticket for the admin who
 * placed or changed it, with what the request asks, and assigns the ticket to an agent. The
 * operator answers in the ticket. A failure is reported, not thrown: the request is saved either
 * way and waits for approval.
 *
 * @param principal_id - The admin who placed or changed the request; the ticket is theirs.
 * @param requesterName - The name of that admin, for the e-mail to the agent.
 * @param b_id_request - The request, as it is now.
 * @param occasion - A new request, a request changed after a rejection, or a pending request that
 *   changed; see `buildApprovalTicket`.
 * @returns Whether the ticket was opened.
 */
export async function requestApproval(
  principal_id: string,
  requesterName: string,
  organization: { id: string; name: string },
  b_id_request: string,
  occasion: "placed" | "resubmitted" | "changed",
): Promise<boolean> {
  let ticket_id: string
  let subject: string
  try {
    const request = await getDataRequest(fdm, principal_id, b_id_request)
    const labels = await getRequestLabels([request])
    const ticket = buildApprovalTicket(
      request,
      organization,
      getReportTypeLabel(request.b_report_type),
      labels,
      occasion,
    )
    subject = ticket.subject
    ticket_id = await createTicket(fdm, principal_id, ticket.body)
  } catch (error) {
    reportError(error, { scope: "action" }, { b_id_request })
    return false
  }
  // Support has the ticket now: a failure from here on is reported, but the request counts as
  // sent, so the admin does not open a second ticket
  try {
    await updateTicketSubjectAndPriorityUnchecked(fdm, ticket_id, subject)
    await assignNewTicket(ticket_id, requesterName)
  } catch (error) {
    reportError(error, { scope: "action" }, { b_id_request, ticket_id })
  }
  return true
}

/**
 * The farms of a user that a data request is open to: the farms the user owns, because only the
 * owner can take part, for which the request can be viewed (the farm fits it or took part in it).
 *
 * @param farms - The farms of the user, as `getFarms` returns them.
 * @returns The farms with their view of the request, and whether the user owns any farm at all.
 */
export async function getFarmsThatFitRequest<Farm extends { b_id_farm: string }>(
  principal_id: string,
  b_id_request: string,
  farms: Farm[],
): Promise<{
  candidates: { farm: Farm; entry: Awaited<ReturnType<typeof getDataRequestForFarm>> }[]
  ownsAFarm: boolean
}> {
  const candidates = []
  let ownsAFarm = false
  for (const farm of farms) {
    const isOwner = await checkPermission(
      fdm,
      "farm",
      "share",
      farm.b_id_farm,
      principal_id,
      "getFarmsThatFitRequest",
      false,
    )
    if (!isOwner) continue
    ownsAFarm = true
    try {
      const entry = await getDataRequestForFarm(fdm, principal_id, b_id_request, farm.b_id_farm)
      candidates.push({ farm, entry })
    } catch (error) {
      // The request is not for this farm; other errors are real errors
      if (!containsErrorMessage(error, "Data request not found")) throw error
    }
  }
  return { candidates, ownsAFarm }
}

/**
 * The farms to tell about a data request that ends or is deleted, or about an ended participation,
 * with the e-mail addresses of their owners. Read it before ending or deleting the request, then
 * pass it to {@link notifyDataRequestFarms}. A failure is reported, not thrown: the change itself
 * goes ahead.
 *
 * @param b_id_farm - Only this farm, when the organization ends its participation.
 */
export async function getDataRequestFarmsToNotify(
  principal_id: string,
  b_id_request: string,
  b_id_farm?: string,
): Promise<DataRequestNotification | null> {
  try {
    return await getDataRequestNotification(fdm, principal_id, b_id_request, b_id_farm)
  } catch (error) {
    reportError(error, { scope: "action" }, { b_id_request })
    return null
  }
}

/**
 * E-mails the owners of the farms in a notification that the organization ended or deleted the
 * data request, or ended their participation. A message that cannot be sent is reported, not thrown,
 * and the others are still sent.
 *
 * @param notification - From {@link getDataRequestFarmsToNotify}; `null` when that failed.
 * @returns Whether every owner got the e-mail, so the action does not promise one that failed.
 */
export async function notifyDataRequestFarms(
  notification: DataRequestNotification | null,
  kind: DataRequestUpdateKind,
): Promise<boolean> {
  if (!notification) return false
  let allSent = true
  for (const farm of notification.farms) {
    for (const recipient of farm.recipients) {
      try {
        await sendEmail(await renderDataRequestUpdateEmail(recipient, kind, farm, notification))
      } catch (error) {
        allSent = false
        reportError(error, { scope: "action" }, { b_id_request: notification.b_id_request })
      }
    }
  }
  return allSent
}
