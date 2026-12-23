import { type FdmType, getFarms } from "@nmi-agro/fdm-core"
import * as service from "@nmi-agro/fdm-portal-import"
import type { InviteMethod } from "~/lib/advised-farmers"
import type { PortalAdviceSupportReason } from "~/lib/portal-import-support"
import { portalImportPath } from "~/components/blocks/portal-import/paths"
import { captureEvent } from "./analytics.server"
import {
  isInactiveRecipientError,
  renderPortalAdvisorRequestEmail,
  sendEmail,
} from "./email.server"
import { handleActionError, handleLoaderError } from "./error"
import {
  getErrorCode,
  getErrorMessage,
  isPortalImportEnabledForUser,
  NOT_ENABLED_MESSAGE,
  TIMEOUT_MS,
} from "./portal-import.server"

/** How many invitations are requested and sent at the same time. */
const BATCH_SIZE = 5

/**
 * A farmer whom the user advised in NMI Portal, as shown in the list on Mijn bedrijven. It holds no email
 * address and no legacy identifier.
 */
export interface AdvisedFarmerRow {
  name: string | null
  b_name_farm: string | null
  status: service.AdvisedFarmer["status"]
  /**
   * The imported farm, when the user has access to it. `null` when the farm is not imported or the
   * farmer gave the user no access: the page then gets no id or name of the new farm.
   */
  farm: { b_id_farm: string; b_name_farm: string | null } | null
  /** When this user last invited the farmer, ISO 8601, or `null`. */
  invited_at: string | null
  /** Opaque reference to invite the farmer with, valid for one hour. `null` when they can't be. */
  lookup_reference: string | null
  /**
   * Why the farmer can't be invited now, or `null` when they can:
   * - `imported`: the farm is already in the app.
   * - `no_address`: no email address is known that finds the farm; the helpdesk can help.
   * - `limited`: an invitation limit of the service applies, see `invite_limit`.
   */
  blocked: "imported" | "no_address" | "limited" | null
  /** The invitation limit that applies, for `limited`. */
  invite_limit: service.AdvisorRequestLimit | null
  /** From when the farmer can be invited again, ISO 8601; `null` for `farm_total`. */
  next_invite_at: string | null
}

/**
 * Result of looking up the farmers whom the user advised in NMI Portal.
 *
 * - `found`: the farmers, possibly none.
 * - `not_enabled`: the import from NMI Portal is switched off for this user.
 * - `error`: the lookup failed; `error` is a Dutch message.
 */
export type AdvisedFarmersLookup =
  | { result: "found"; farmers: AdvisedFarmerRow[] }
  | { result: "not_enabled" }
  | { result: "error"; error: string }

/**
 * Turns a farmer of the service into a row of the list. The service decides whether the
 * farmer can be invited now; the row keeps the reference only when they can.
 *
 * @param farmer - The farmer of the service.
 * @param farms - The farms that the user has access to; an imported farm outside it stays hidden.
 */
export function toAdvisedFarmerRow(
  farmer: service.AdvisedFarmer,
  farms: { b_id_farm: string; b_name_farm: string | null }[] = [],
): AdvisedFarmerRow {
  const farm = farms.find(({ b_id_farm }) => b_id_farm === farmer.b_id_farm)
  let blocked: AdvisedFarmerRow["blocked"] = null
  if (farmer.status === "imported") {
    blocked = "imported"
  } else if (farmer.lookup_reference === null) {
    blocked = "no_address"
  } else if (!farmer.can_invite) {
    blocked = "limited"
  }

  return {
    name: farmer.name,
    b_name_farm: farmer.b_name_farm,
    status: farmer.status,
    farm: farm ? { b_id_farm: farm.b_id_farm, b_name_farm: farm.b_name_farm } : null,
    invited_at: farmer.invited_at,
    lookup_reference: blocked === null ? farmer.lookup_reference : null,
    blocked,
    invite_limit: blocked === "limited" ? farmer.invite_limit : null,
    next_invite_at: blocked === "limited" ? farmer.next_invite_at : null,
  }
}

/**
 * Looks up the farmers whom the user advised in NMI Portal, with whether the
 * invitation limits of the service allow inviting each one now.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - ID of the signed-in user.
 */
export async function lookupAdvisedFarmersOfUser(
  fdm: FdmType,
  principal_id: string,
): Promise<AdvisedFarmersLookup> {
  if (!(await isPortalImportEnabledForUser(principal_id))) {
    return { result: "not_enabled" }
  }
  try {
    const farmers = await service.lookupAdvisedFarmersOfUser(fdm, principal_id, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const farms = farmers.some((farmer) => farmer.b_id_farm !== null)
      ? await getFarms(fdm, principal_id)
      : []
    return { result: "found", farmers: farmers.map((farmer) => toAdvisedFarmerRow(farmer, farms)) }
  } catch (err) {
    handleLoaderError(err)
    return { result: "error", error: getErrorMessage(err) }
  }
}

/**
 * What happened to the invitation of one farmer:
 * - `sent`: recorded at the service and emailed.
 * - `refused`: not recorded, because the list expired, the farm was imported in the meantime, or
 *   an invitation limit applies (`invite_limit`).
 * - `undeliverable`: the address can't receive email; the helpdesk can correct it.
 * - `failed`: the service failed, or the email could not be sent for another reason. Trying again
 *   may work.
 *
 * An invitation whose email was not sent is released at the service, so it doesn't count toward
 * the invitation limits.
 */
export interface AdvisorInvitationResult {
  lookup_reference: string
  outcome: "sent" | "refused" | "undeliverable" | "failed"
  /** Dutch message for every outcome but `sent`. */
  error?: string
  /** The invitation limit that refused the invitation, if one did. */
  invite_limit?: service.AdvisorRequestLimit
  /** From when the farmer can be invited again, ISO 8601, for a refusal by a limit. */
  next_invite_at?: string | null
  /** Set when the reference has expired, so the farmers must be looked up again. */
  expired?: true
}

/** Codes of the service for which an invitation is refused rather than failed. */
const REFUSED_CODES = new Set([
  "lookup_reference_expired",
  "farmer_already_imported",
  "advisor_request_limited",
])

/** The fields of an `advisor_request_limited` error of the service. */
type LimitedError = Pick<service.AdvisorRequestLimitedError, "limit" | "retry_at">

/**
 * Releases an invitation whose email was not sent, so it doesn't count toward the limits. A
 * failure is reported, but doesn't change the outcome of the invitation.
 */
async function releaseInvitation(fdm: FdmType, principal_id: string, request_id: string) {
  try {
    await service.releaseFarmerInvitationOfUser(fdm, principal_id, request_id, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (err) {
    if (getErrorCode(err) !== "advisor_request_not_releasable") void handleActionError(err)
  }
}

async function inviteAdvisedFarmer(
  fdm: FdmType,
  principal_id: string,
  advisorName: string,
  lookup_reference: string,
  importPath: string,
): Promise<AdvisorInvitationResult> {
  // Record first, so only a recorded invitation is sent, and only to the address of the service.
  let request: service.AdvisorRequestResult
  try {
    request = await service.requestFarmerInvitationOfUser(fdm, principal_id, lookup_reference, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (err) {
    const code = getErrorCode(err)
    const refused = REFUSED_CODES.has(code)
    if (!refused) void handleActionError(err)
    const limited = code === "advisor_request_limited" ? (err as LimitedError) : null
    const limit = limited ? { invite_limit: limited.limit, next_invite_at: limited.retry_at } : {}
    return {
      lookup_reference,
      outcome: refused ? "refused" : "failed",
      error: getErrorMessage(err),
      ...limit,
      ...(code === "lookup_reference_expired" && { expired: true as const }),
    }
  }

  try {
    const email = await renderPortalAdvisorRequestEmail(
      request.email,
      advisorName,
      request.b_name_farm,
      importPath,
    )
    // The address of the service stays out of logs, also in the local email simulation.
    await sendEmail(email, { hideRecipient: true })
    return { lookup_reference, outcome: "sent" }
  } catch (err) {
    await releaseInvitation(fdm, principal_id, request.request_id)
    if (isInactiveRecipientError(err)) {
      return {
        lookup_reference,
        outcome: "undeliverable",
        error:
          "Het e-mailadres van deze teler kan geen e-mail ontvangen. Vraag de helpdesk om het adres te controleren.",
      }
    }
    void handleActionError(err)
    return {
      lookup_reference,
      outcome: "failed",
      error: "De e-mail kon niet worden verstuurd. Probeer het later opnieuw.",
    }
  }
}

/**
 * Invites the farmers of the given lookup references to import their farm from NMI Portal. Each
 * invitation is recorded at the export service first, then emailed to the address that the
 * service returns; the user never sees or chooses that address. One failure doesn't stop the
 * others.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - ID of the user who did the advisor lookup.
 * @param advisorName - Name of that user, for the email.
 * @param lookup_references - References from {@link lookupAdvisedFarmersOfUser}, each once.
 * @returns The outcome per reference, in the order given. No email addresses.
 */
export async function inviteAdvisedFarmers(
  fdm: FdmType,
  principal_id: string,
  advisorName: string,
  lookup_references: string[],
): Promise<AdvisorInvitationResult[]> {
  const unique = [...new Set(lookup_references)]
  if (!(await isPortalImportEnabledForUser(principal_id))) {
    return unique.map((lookup_reference) => ({
      lookup_reference,
      outcome: "refused",
      error: NOT_ENABLED_MESSAGE,
    }))
  }

  const importPath = portalImportPath(undefined)
  const results: AdvisorInvitationResult[] = []
  for (let start = 0; start < unique.length; start += BATCH_SIZE) {
    const batch = unique.slice(start, start + BATCH_SIZE)
    results.push(
      ...(await Promise.all(
        batch.map((lookup_reference) =>
          inviteAdvisedFarmer(fdm, principal_id, advisorName, lookup_reference, importPath),
        ),
      )),
    )
  }
  return results
}

/**
 * Records sent invitations to farmers in PostHog (`portal_advisor_requests`): counts per outcome
 * and how the farmers were picked only, no names, addresses or references.
 *
 * @param principal_id - ID of the user, the PostHog distinct ID.
 * @param results - Result of {@link inviteAdvisedFarmers}.
 * @param method - Whether the user invited one farmer, a selection or everyone at once.
 */
export function captureAdvisorRequests(
  principal_id: string,
  results: AdvisorInvitationResult[],
  method: InviteMethod,
) {
  const count = (outcome: AdvisorInvitationResult["outcome"]) =>
    results.filter((result) => result.outcome === outcome).length
  captureEvent(principal_id, "portal_advisor_requests", {
    method,
    requested: results.length,
    sent: count("sent"),
    refused: count("refused"),
    undeliverable: count("undeliverable"),
    failed: count("failed"),
  })
}

/**
 * Records a lookup of advised farmers in PostHog (`portal_advisor_lookup`): the result and, when it
 * succeeded, the number of farmers per status. This shows how many users advise farmers, how many
 * of those farmers switched and how many of them gave the user access to the new farm.
 *
 * @param principal_id - ID of the user, the PostHog distinct ID.
 * @param lookup - Result of {@link lookupAdvisedFarmersOfUser}.
 */
export function captureAdvisorLookup(principal_id: string, lookup: AdvisedFarmersLookup) {
  const farmers = lookup.result === "found" ? lookup.farmers : null
  const count = (status: AdvisedFarmerRow["status"]) =>
    farmers?.filter((farmer) => farmer.status === status).length
  captureEvent(principal_id, "portal_advisor_lookup", {
    result: lookup.result,
    ...(farmers && {
      farmers: farmers.length,
      not_invited: count("not_invited"),
      invited: count("invited"),
      imported: count("imported"),
      with_access: farmers.filter((farmer) => farmer.farm !== null).length,
      can_invite: farmers.filter((farmer) => farmer.blocked === null).length,
      no_address: farmers.filter((farmer) => farmer.blocked === "no_address").length,
    }),
  })
}

/**
 * Records in PostHog (`portal_advisor_support_requested`) that an advisor asked the helpdesk about
 * a farmer they can't reach. Only the reason is sent.
 */
export function captureAdvisorSupport(principal_id: string, reason: PortalAdviceSupportReason) {
  captureEvent(principal_id, "portal_advisor_support_requested", { reason })
}
