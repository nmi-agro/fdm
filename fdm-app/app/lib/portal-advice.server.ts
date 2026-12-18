import type { FdmType } from "@nmi-agro/fdm-core"
import * as service from "@nmi-agro/fdm-portal-import"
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

/** How long after an invitation the same farmer can be invited again. */
export const REINVITE_AFTER_MS = 7 * 24 * 60 * 60 * 1000

/** How many invitations are requested and sent at the same time. */
const BATCH_SIZE = 5

/**
 * A farmer whom the user advised in NMI Portal, as shown on the advice page. It holds no email
 * address and no legacy identifier.
 */
export interface AdvisedFarmerRow {
  name: string | null
  b_name_farm: string | null
  status: service.AdvisedFarmer["status"]
  /** When this user last invited the farmer, ISO 8601, or `null`. */
  invited_at: string | null
  /** Opaque reference to invite the farmer with, valid for one hour. `null` when they can't be. */
  lookup_reference: string | null
  /**
   * Why the farmer can't be invited now, or `null` when they can:
   * - `imported`: the farm is already in the app.
   * - `no_address`: no email address is known that finds the farm; the helpdesk can help.
   * - `recently_invited`: invited less than {@link REINVITE_AFTER_MS} ago, until `reinvite_from`.
   */
  blocked: "imported" | "no_address" | "recently_invited" | null
  /** From when the farmer can be invited again, ISO 8601, for `recently_invited`. */
  reinvite_from: string | null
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

/** Turns a farmer of the service into a row of the advice page, with the 7-day guard applied. */
export function toAdvisedFarmerRow(farmer: service.AdvisedFarmer, now: number): AdvisedFarmerRow {
  const invitedAt = farmer.invited_at ? Date.parse(farmer.invited_at) : null
  const reinviteFrom = invitedAt !== null ? invitedAt + REINVITE_AFTER_MS : null

  let blocked: AdvisedFarmerRow["blocked"] = null
  if (farmer.status === "imported") {
    blocked = "imported"
  } else if (farmer.lookup_reference === null) {
    blocked = "no_address"
  } else if (reinviteFrom !== null && reinviteFrom > now) {
    blocked = "recently_invited"
  }

  return {
    name: farmer.name,
    b_name_farm: farmer.b_name_farm,
    status: farmer.status,
    invited_at: farmer.invited_at,
    lookup_reference: blocked === null ? farmer.lookup_reference : null,
    blocked,
    reinvite_from:
      blocked === "recently_invited" && reinviteFrom !== null
        ? new Date(reinviteFrom).toISOString()
        : null,
  }
}

/**
 * Looks up the farmers whom the user advised in NMI Portal, for the advice page. A farmer who was
 * invited less than 7 days ago can't be invited again yet; this guard lives in the app only, so
 * it holds for this page and not for other clients of the service.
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
    const now = Date.now()
    return { result: "found", farmers: farmers.map((farmer) => toAdvisedFarmerRow(farmer, now)) }
  } catch (err) {
    handleLoaderError(err)
    return { result: "error", error: getErrorMessage(err) }
  }
}

/**
 * What happened to the invitation of one farmer:
 * - `sent`: recorded at the service and emailed.
 * - `refused`: not recorded, because the list expired or the farm was imported in the meantime.
 * - `undeliverable`: recorded, but the address can't receive email; the helpdesk can correct it.
 * - `failed`: not recorded because the service failed, or recorded but the email could not be
 *   sent for another reason. Trying again may work.
 */
export interface AdvisorInvitationResult {
  lookup_reference: string
  outcome: "sent" | "refused" | "undeliverable" | "failed"
  /** Dutch message for every outcome but `sent`. */
  error?: string
}

/** Codes of the service for which an invitation is refused rather than failed. */
const REFUSED_CODES = new Set(["lookup_reference_expired", "farmer_already_imported"])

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
    const refused = REFUSED_CODES.has(getErrorCode(err))
    if (!refused) void handleActionError(err)
    return {
      lookup_reference,
      outcome: refused ? "refused" : "failed",
      error: getErrorMessage(err),
    }
  }

  try {
    const email = await renderPortalAdvisorRequestEmail(
      request.email,
      advisorName,
      request.b_name_farm,
      importPath,
    )
    await sendEmail(email)
    return { lookup_reference, outcome: "sent" }
  } catch (err) {
    if (isInactiveRecipientError(err)) {
      return {
        lookup_reference,
        outcome: "undeliverable",
        error:
          "Het e-mailadres van deze boer kan geen e-mail ontvangen. Vraag de helpdesk om het adres te controleren.",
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
 * only, no names, addresses or references.
 *
 * @param principal_id - ID of the user, the PostHog distinct ID.
 * @param results - Result of {@link inviteAdvisedFarmers}.
 */
export function captureAdvisorRequests(principal_id: string, results: AdvisorInvitationResult[]) {
  const count = (outcome: AdvisorInvitationResult["outcome"]) =>
    results.filter((result) => result.outcome === outcome).length
  captureEvent(principal_id, "portal_advisor_requests", {
    requested: results.length,
    sent: count("sent"),
    refused: count("refused"),
    undeliverable: count("undeliverable"),
    failed: count("failed"),
  })
}
