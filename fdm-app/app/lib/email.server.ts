import type { DataRequestNotification, SharingNotification } from "@nmi-agro/fdm-core"
import type { User } from "better-auth"
import { TZDate } from "@date-fns/tz"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import postmark from "postmark"
import { render } from "react-email"
import z from "zod"
import type { ExtendedUser } from "~/types/extended-user"
import {
  DataRequestUpdateEmail,
  type DataRequestUpdateKind,
} from "~/components/blocks/email/data-request-update"
import { FarmInvitationEmail } from "~/components/blocks/email/farm-invitation"
import { FarmInvitationCancelledEmail } from "~/components/blocks/email/farm-invitation-cancelled"
import { FarmInvitationRoleUpdatedEmail } from "~/components/blocks/email/farm-invitation-role-updated"
import { HelpdeskNewMessageEmail } from "~/components/blocks/email/helpdesk-new-message"
import { InvitationEmail } from "~/components/blocks/email/invitation"
import { MagicLinkEmail } from "~/components/blocks/email/magic-link"
import { PortalAdvisorRequestEmail } from "~/components/blocks/email/portal-advisor-request"
import { ReportSharedEmail } from "~/components/blocks/email/report-shared"
import { WelcomeEmail } from "~/components/blocks/email/welcome"
import { AttachmentGridItem } from "~/components/blocks/helpdesk/attachment-grid"
import { getReportTypeLabel } from "~/components/blocks/reports/util"
import { serverConfig } from "~/lib/config.server"
import { checkSignInEmailLimit } from "~/lib/sign-in-email-limit.server"

function hasPostmarkApiKey(): boolean {
  const key = process.env.POSTMARK_API_KEY?.trim()
  return Boolean(key && key !== "YOUR_POSTMARK_API_KEY" && key !== "dummy")
}

function isLocalEmailLoggingEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false
  return ["1", "true", "on"].includes(process.env.ENABLE_LOCAL_EMAIL_LOGGING?.toLowerCase() ?? "")
}

let _client: postmark.ServerClient | null = null
function getPostmarkClient(): postmark.ServerClient {
  if (!_client) {
    _client = new postmark.ServerClient(String(process.env.POSTMARK_API_KEY ?? ""))
  }
  return _client
}

interface Email {
  From: string
  To: string
  ReplyTo?: string
  Subject: string
  HtmlBody: string
  Tag: string
  Headers?: { Name: string; Value: string }[]
}

export const PostmarkContactWithNameSchema = z.object({
  Email: z.string(),
  Name: z.string(),
  MailboxHash: z.string().optional(),
})

export const PostmarkEmailSchema = z.object({
  FromName: z.string().optional(),
  MessageStream: z.string().optional(),
  FromFull: PostmarkContactWithNameSchema,
  ToFull: PostmarkContactWithNameSchema.array().optional(),
  CcFull: PostmarkContactWithNameSchema.array().optional(),
  BccFull: PostmarkContactWithNameSchema.array().optional(),
  OriginalRecipient: z.string().optional(),
  Subject: z.string().optional(),
  MessageID: z.string().optional(),
  ReplyTo: z.string().optional(),
  MailboxHash: z.string().optional(),
  Date: z
    .string()
    .transform((str) => new Date(str))
    .refine((date) => !Number.isNaN(date.getTime()), "Invalid date")
    .optional(),
  TextBody: z.string().optional(),
  HtmlBody: z.string().optional(),
  StrippedTextReply: z.string().optional(),
  Tag: z.string().optional(),
  Headers: z.object({ Name: z.string(), Value: z.string().optional() }).array().optional(),
  Attachments: z
    .object({
      Name: z.string(),
      Content: z.string(),
      ContentType: z.string(),
      ContentLength: z.number(),
    })
    .array()
    .optional(),
})

export type PostmarkEmail = z.infer<typeof PostmarkEmailSchema>

export async function renderWelcomeEmail(user: User): Promise<Email> {
  const emailHtml = await render(
    WelcomeEmail({
      name: user.name,
      url: serverConfig.url,
      appName: serverConfig.name,
      appBaseUrl: serverConfig.url,
      senderName: serverConfig.mail?.postmark.sender_name,
    }),
  )

  const email = {
    From: `"${serverConfig.mail?.postmark.sender_name}" <${serverConfig.mail?.postmark.sender_address}>`,
    To: user.email,
    Subject: `Welkom bij ${serverConfig.name}: zo begint u`,
    HtmlBody: emailHtml,
    Tag: "welcome",
  }

  return email
}

export async function renderInvitationEmail(
  inviteeEmail: string,
  inviter: ExtendedUser,
  organizationName: string,
  invitationId: string,
): Promise<Email> {
  const emailHtml = await render(
    InvitationEmail({
      inviteeEmail: inviteeEmail,
      inviterName: `${inviter.firstname} ${inviter.surname}`,
      invitationId: invitationId,
      organizationName: organizationName,
      appName: serverConfig.name,
      appBaseUrl: serverConfig.url,
      senderName: serverConfig.mail?.postmark.sender_name,
    }),
    { pretty: true },
  )

  const email: Email = {
    From: `"${serverConfig.mail?.postmark.sender_name}" <${serverConfig.mail?.postmark.sender_address}>`,
    To: inviteeEmail,
    Subject: `${inviter.firstname} ${inviter.surname} heeft je uitgenodigd om lid te worden van ${organizationName}!`,
    HtmlBody: emailHtml,
    Tag: "invitation-organization",
  }

  return email
}

export async function renderFarmInvitationEmail(
  targetEmail: string,
  inviterName: string,
  farmName: string,
  role: string,
  isUnregistered: boolean,
): Promise<Email> {
  const emailHtml = await render(
    FarmInvitationEmail({
      farmName,
      inviterName,
      targetEmail,
      role,
      appName: serverConfig.name,
      appBaseUrl: serverConfig.url,
      senderName: serverConfig.mail?.postmark.sender_name,
      isUnregistered,
    }),
    { pretty: true },
  )

  const subjectVerb = isUnregistered ? "nodigt je uit" : "heeft je uitgenodigd"
  const email: Email = {
    From: `"${serverConfig.mail?.postmark.sender_name}" <${serverConfig.mail?.postmark.sender_address}>`,
    To: targetEmail,
    Subject: `${inviterName} ${subjectVerb} voor toegang tot bedrijf ${farmName}`,
    HtmlBody: emailHtml,
    Tag: isUnregistered ? "invitation-farm-new-user" : "invitation-farm",
  }

  return email
}

/**
 * Renders the email in which an advisor from NMI Portal asks a farmer to import their farm.
 *
 * @param targetEmail - The address that the export service returned for the farmer.
 * @param advisorName - Name of the advisor who invites.
 * @param farmName - Name of the farm in NMI Portal, `null` when it has none of its own.
 * @param importPath - Path of the import page, such as `/farm/create/2026/import-from-portal`.
 */
export async function renderPortalAdvisorRequestEmail(
  targetEmail: string,
  advisorName: string,
  farmName: string | null,
  importPath: string,
): Promise<Email> {
  const emailHtml = await render(
    PortalAdvisorRequestEmail({
      advisorName,
      farmName,
      targetEmail,
      importUrl: `${serverConfig.url}${importPath}`,
      appName: serverConfig.name,
      appBaseUrl: serverConfig.url,
      senderName: serverConfig.mail?.postmark.sender_name,
    }),
    { pretty: true },
  )

  return {
    From: `"${serverConfig.mail?.postmark.sender_name}" <${serverConfig.mail?.postmark.sender_address}>`,
    To: targetEmail,
    Subject: `${advisorName} vraagt je om je bedrijf over te zetten naar ${serverConfig.name}`,
    HtmlBody: emailHtml,
    Tag: "portal-advisor-request",
  }
}

export async function renderFarmInvitationCancelledEmail(
  targetEmail: string,
  inviterName: string,
  farmName: string,
): Promise<Email> {
  const emailHtml = await render(
    FarmInvitationCancelledEmail({
      farmName,
      inviterName,
      targetEmail,
      appName: serverConfig.name,
      appBaseUrl: serverConfig.url,
      senderName: serverConfig.mail?.postmark.sender_name,
    }),
    { pretty: true },
  )

  const email: Email = {
    From: `"${serverConfig.mail?.postmark.sender_name}" <${serverConfig.mail?.postmark.sender_address}>`,
    To: targetEmail,
    Subject: `Je uitnodiging voor bedrijf ${farmName} is ingetrokken`,
    HtmlBody: emailHtml,
    Tag: "invitation-farm-cancelled",
  }

  return email
}

export async function renderFarmInvitationRoleUpdatedEmail(
  targetEmail: string,
  inviterName: string,
  farmName: string,
  newRole: string,
): Promise<Email> {
  const emailHtml = await render(
    FarmInvitationRoleUpdatedEmail({
      farmName,
      inviterName,
      targetEmail,
      newRole,
      appName: serverConfig.name,
      appBaseUrl: serverConfig.url,
      senderName: serverConfig.mail?.postmark.sender_name,
    }),
    { pretty: true },
  )

  const email: Email = {
    From: `"${serverConfig.mail?.postmark.sender_name}" <${serverConfig.mail?.postmark.sender_address}>`,
    To: targetEmail,
    Subject: `Je uitnodiging voor bedrijf ${farmName} is bijgewerkt`,
    HtmlBody: emailHtml,
    Tag: "invitation-farm-role-updated",
  }

  return email
}

export async function renderMagicLinkEmail(
  emailAddress: string,
  magicLinkUrl: string,
  code: string,
): Promise<Email> {
  const timeZone = getTimeZoneFromUrl(magicLinkUrl)

  // Construct the frontend verification URL
  // We want to point to /signin/verify instead of the API endpoint
  // We preserve query parameters like callbackURL
  const parsedMagicLinkUrl = new URL(magicLinkUrl)
  const frontendUrl = new URL("/signin/verify", serverConfig.url)
  frontendUrl.searchParams.set("code", code)

  // Copy relevant search params (like callbackURL)
  parsedMagicLinkUrl.searchParams.forEach((value, key) => {
    if (key !== "token") {
      // We use 'code' instead of 'token'
      frontendUrl.searchParams.set(key, value)
    }
  })

  const finalUrl = frontendUrl.toString()

  // Show the local time only if available, otherwise show server time
  const emailTimestamp: string = format(timeZone ? TZDate.tz(timeZone) : new Date(), "Pp", {
    locale: nl,
  })

  const emailHtml = await render(
    MagicLinkEmail({
      url: finalUrl,
      code: code,
      appName: serverConfig.name,
      appBaseUrl: serverConfig.url,
      senderName: serverConfig.mail?.postmark.sender_name,
      emailTimestamp: emailTimestamp,
    }),
    { pretty: true },
  )

  const email: Email = {
    From: `"${serverConfig.mail?.postmark.sender_name}" <${serverConfig.mail?.postmark.sender_address}>`,
    To: emailAddress,
    Subject: `Aanmeldcode voor ${serverConfig.name} | ${emailTimestamp}`,
    HtmlBody: emailHtml,
    Tag: "magic-link",
  }

  return email
}

/**
 * Extracts and validates a timezone from a given URL's callbackURL parameter.
 * @param url The URL to parse.
 * @returns The validated timezone string or undefined if not found or invalid.
 */
function getTimeZoneFromUrl(url: string): string | undefined {
  try {
    const parsedMagicLinkUrl = new URL(url)
    const callbackUrlCandidate = parsedMagicLinkUrl.searchParams.get("callbackURL")

    if (!callbackUrlCandidate) {
      return undefined
    }

    // Use a dummy base URL for parsing if callbackUrlCandidate is relative
    const parsedCallbackUrl = new URL(
      callbackUrlCandidate,
      callbackUrlCandidate.startsWith("http") ? undefined : "http://example.com",
    )
    const timeZoneCandidate = parsedCallbackUrl.searchParams.get("timeZone")

    if (timeZoneCandidate) {
      // Validate the timezone
      Intl.DateTimeFormat(undefined, { timeZone: timeZoneCandidate })
      return timeZoneCandidate
    }
  } catch (error) {
    console.warn("Invalid timezone in callbackURL:", error)
  }
  return undefined
}

export async function renderHelpdeskNewMessageEmail(
  recipientEmail: string,
  recipientName: string,
  senderName: string,
  ticketRef: string,
  ticketSubject: string | null,
  ticketId: string,
  messageId: string,
  messageBody: string,
  attachmentLinks: AttachmentGridItem[] = [],
): Promise<Email> {
  const ticketUrl = `${serverConfig.url}/support/ticket/${ticketId}`

  const helpdeskSenderName =
    serverConfig.mail?.postmark.helpdesk_sender_name ?? serverConfig.mail?.postmark.sender_name
  const helpdeskSenderAddress =
    serverConfig.mail?.postmark.helpdesk_sender_address ??
    serverConfig.mail?.postmark.sender_address
  const helpdeskInboundAddress =
    serverConfig.mail?.postmark.helpdesk_inbound_address ?? helpdeskSenderAddress

  const emailHtml = await render(
    HelpdeskNewMessageEmail({
      ticketRef,
      ticketSubject,
      senderName,
      messageBody,
      ticketUrl,
      recipientName,
      appName: serverConfig.name,
      appBaseUrl: serverConfig.url,
      emailSenderName: helpdeskSenderName,
      attachments: attachmentLinks,
    }),
    { pretty: true },
  )

  let replyTo = helpdeskInboundAddress
  if (replyTo) {
    const replyToParts = replyTo.split("@")
    if (replyToParts.length === 2) {
      replyTo = `${replyToParts[0]}+${ticketId}@${replyToParts[1]}`
    }
  }

  const threadId = `<${replyTo}>`
  const emailMessageId = `<support-ticket-${ticketId}-msg-${messageId}@${serverConfig.url.replace(/^https?:\/\//, "")}>`

  const email: Email = {
    From: `"${helpdeskSenderName}" <${helpdeskSenderAddress}>`,
    ReplyTo: `"${helpdeskSenderName}" <${replyTo}>`,
    To: recipientEmail,
    Subject: `Nieuw bericht op ticket [${ticketRef}]: ${ticketSubject ? ticketSubject : ticketRef}`,
    HtmlBody: emailHtml,
    Tag: "helpdesk-new-message",
    Headers: [
      { Name: "References", Value: threadId },
      { Name: "In-Reply-To", Value: threadId },
      { Name: "Message-ID", Value: emailMessageId },
    ],
  }

  return email
}

/**
 * Renders the e-mail to an owner or admin of an organization that a farm shared a report with it.
 *
 * @param targetEmail - The owner or admin of the organization.
 * @param sharerName - The name of the user who shared the report.
 * @param notification - The organization, farm and report, from `getSharingNotification`.
 * @param replaced - Whether the report replaces an earlier report of the same type and year.
 */
export async function renderReportSharedEmail(
  targetEmail: string,
  sharerName: string,
  notification: SharingNotification,
  replaced: boolean,
): Promise<Email> {
  const farmName = notification.b_name_farm ?? "Onbekend bedrijf"
  const reportName = `${getReportTypeLabel(notification.b_report_type)} teeltjaar ${notification.b_report_year}`
  const emailHtml = await render(
    ReportSharedEmail({
      sharerName,
      farmName,
      organizationName: notification.organization_name,
      organizationSlug: notification.organization_slug,
      reportName,
      snapshotDate: format(notification.b_report_date, "PP", { locale: nl }),
      replaced,
      appName: serverConfig.name,
      appBaseUrl: serverConfig.url,
      senderName: serverConfig.mail?.postmark.sender_name,
    }),
    { pretty: true },
  )

  return {
    From: `"${serverConfig.mail?.postmark.sender_name}" <${serverConfig.mail?.postmark.sender_address}>`,
    To: targetEmail,
    Subject: `${farmName} heeft ${reportName} gedeeld met ${notification.organization_name}`,
    HtmlBody: emailHtml,
    Tag: replaced ? "report-replaced" : "report-shared",
  }
}

/**
 * Renders the e-mail to an owner of a farm about a data request the farm takes part in: the
 * organization ended or deleted it, or ended the participation of the farm.
 *
 * @param targetEmail - An owner of the farm.
 * @param kind - What happened.
 * @param farm - The farm.
 * @param notification - The request and its organization, from `getDataRequestNotification`.
 */
export async function renderDataRequestUpdateEmail(
  targetEmail: string,
  kind: DataRequestUpdateKind,
  farm: { b_id_farm: string; b_name_farm: string | null },
  notification: Pick<
    DataRequestNotification,
    "b_id_request" | "b_request_title" | "organization_name"
  >,
): Promise<Email> {
  const farmName = farm.b_name_farm ?? "uw bedrijf"
  const link = new URL(
    kind === "removed"
      ? `/farm/${farm.b_id_farm}/reports`
      : `/farm/${farm.b_id_farm}/requests/${notification.b_id_request}`,
    serverConfig.url,
  ).toString()
  const emailHtml = await render(
    DataRequestUpdateEmail({
      kind,
      farmName,
      organizationName: notification.organization_name,
      requestTitle: notification.b_request_title,
      link,
      appName: serverConfig.name,
      appBaseUrl: serverConfig.url,
      senderName: serverConfig.mail?.postmark.sender_name,
    }),
    { pretty: true },
  )
  const subjects: Record<DataRequestUpdateKind, string> = {
    closed: `${notification.organization_name} heeft de uitvraag "${notification.b_request_title}" beëindigd`,
    removed: `${notification.organization_name} heeft de uitvraag "${notification.b_request_title}" verwijderd`,
    ended: `Deelname van ${farmName} aan "${notification.b_request_title}" beëindigd`,
  }

  return {
    From: `"${serverConfig.mail?.postmark.sender_name}" <${serverConfig.mail?.postmark.sender_address}>`,
    To: targetEmail,
    Subject: subjects[kind],
    HtmlBody: emailHtml,
    Tag: `data-request-${kind}`,
  }
}

export async function sendEmail(
  email: Email,
  options: {
    /** Leave the recipient out of the local log, for an address the user must not learn. */
    hideRecipient?: boolean
  } = {},
): Promise<void> {
  if (!hasPostmarkApiKey()) {
    if (isLocalEmailLoggingEnabled()) {
      console.log("\n==================== [LOCAL DEV EMAIL] ====================")
      console.log(`To:      ${options.hideRecipient ? "[hidden]" : email.To}`)
      console.log(`Subject: ${email.Subject}`)
      console.log(`Tag:     ${email.Tag}`)
      if (email.ReplyTo) console.log(`ReplyTo: ${email.ReplyTo}`)
      console.log("-----------------------------------------------------------")
      console.log("[Dev Notice] Email simulated in console (ENABLE_LOCAL_EMAIL_LOGGING=true).")
      console.log("===========================================================\n")
      return
    }
    throw new Error(
      "POSTMARK_API_KEY is not configured. Set ENABLE_LOCAL_EMAIL_LOGGING=true in non-production to simulate emails in console.",
    )
  }
  await getPostmarkClient().sendEmail(email)
}

export function isInactiveRecipientError(e: any) {
  return e && (e as { code: number }).code === 406
}

/**
 * Sends a sign-in email with a code and a magic link; passed to fdm-core as its magic-link hook.
 * At most one goes to an address per 2 minutes, however it was requested.
 *
 * @throws {SignInEmailThrottledError} When a sign-in email went to this address moments ago.
 */
export async function sendMagicLinkEmailToUser(
  emailAddress: string,
  magicLinkUrl: string,
  code: string,
): Promise<void> {
  await checkSignInEmailLimit(emailAddress)
  const email = await renderMagicLinkEmail(emailAddress, magicLinkUrl, code)
  if (!hasPostmarkApiKey() && isLocalEmailLoggingEnabled()) {
    console.log("\n==================== [LOCAL DEV MAGIC LINK] ====================")
    console.log(`Recipient:       ${emailAddress}`)
    console.log(`Login OTP Code:  ${code}`)
    console.log(`Verification URL: ${magicLinkUrl}`)
    console.log("================================================================\n")
    return
  }
  await sendEmail(email)
}

export async function sendWelcomeEmailToUser(user: User) {
  try {
    const email = await renderWelcomeEmail(user)
    await sendEmail(email)
  } catch (error) {
    console.error("Error sending welcome email:", error)
  }
}

export async function sendHelpdeskNewMessageEmail(
  recipientEmail: string,
  recipientName: string,
  senderName: string,
  ticketRef: string,
  ticketSubject: string | null,
  ticketId: string,
  messageId: string,
  messageBody: string,
  attachments: AttachmentGridItem[] = [],
): Promise<void> {
  try {
    const attachmentLinks = await Promise.all(
      attachments.map(async (attachment) => ({
        ...attachment,
        file_path: new URL(
          `/api/helpdesk/download/${attachment.attachment_id}`,
          serverConfig.url,
        ).toString(),
      })),
    )
    const email = await renderHelpdeskNewMessageEmail(
      recipientEmail,
      recipientName,
      senderName,
      ticketRef,
      ticketSubject,
      ticketId,
      messageId,
      messageBody,
      attachmentLinks,
    )
    await sendEmail(email)
  } catch (error) {
    console.error("Error sending helpdesk new message email:", error)
  }
}
