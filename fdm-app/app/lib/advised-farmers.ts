import type { AdvisedFarmerRow, AdvisorInvitationResult } from "~/lib/portal-advice.server"

/** How many farmers can be invited in one submission; the action refuses more. */
export const MAX_INVITES_PER_SUBMIT = 100

/**
 * How many times a farm can be invited in total, by all advisors together. The migration service
 * sets the invitation limits; keep this number, and the 7 days in the toast, in step with it.
 */
export const INVITATIONS_PER_FARM = 3

/** The anchor of the list of advised farmers on Mijn bedrijven. */
export const ADVISED_FARMERS_ANCHOR = "telers-uitnodigen"

/** How the user picked the farmers of one submission, for analytics. */
export const INVITE_METHODS = ["single", "selection", "all"] as const
export type InviteMethod = (typeof INVITE_METHODS)[number]

/**
 * PostHog events in the browser about inviting farmers; the server captures the lookups,
 * invitations and helpdesk requests. Counts only, never names, addresses or references.
 */
export const ADVISOR_EVENTS = {
  /** An advisor followed a pointer to the list of farmers. */
  noticeClicked: "portal_advisor_notice_clicked",
  /** An advisor closed the notice on Mijn bedrijven. */
  noticeDismissed: "portal_advisor_notice_dismissed",
} as const

/** The groups in which the list shows the farmers. */
export type AdvisedFarmerGroup = "open" | "invited" | "imported"

/** A farmer of the lookup together with what happened to them on this page since. */
export interface AdvisedFarmerView {
  key: string
  farmer: AdvisedFarmerRow
  /** The outcome of the last invitation since the lookup, if any. */
  result: AdvisorInvitationResult | undefined
  /**
   * The reference to invite the farmer with now, or `null`: not when blocked, not when already
   * invited since the lookup, and not when a limit refused it or the user reached their daily limit. An undeliverable address waits for
   * the helpdesk, so it is not tried again.
   */
  reference: string | null
  group: AdvisedFarmerGroup
}

/**
 * Combines the farmers of a lookup with the invitations sent since, so a farmer who was just
 * invited counts as invited. Per group, the farmers whose invitation was not sent come first, so
 * the user sees why, then those who can be invited now, each by name.
 *
 * @param farmers - The farmers of the lookup.
 * @param results - The outcomes of the invitations since that lookup, by lookup reference.
 */
export function toAdvisedFarmerViews(
  farmers: AdvisedFarmerRow[],
  results: Record<string, AdvisorInvitationResult>,
): AdvisedFarmerView[] {
  const isDayLimited = Object.values(results).some(
    (result) => result.invite_limit === "advisor_day",
  )
  return farmers
    .map((farmer, index): AdvisedFarmerView => {
      const result = farmer.lookup_reference ? results[farmer.lookup_reference] : undefined
      const isDone =
        result?.outcome === "sent" || result?.outcome === "undeliverable" || result?.invite_limit
      return {
        key: farmer.lookup_reference ?? `row-${index}`,
        farmer,
        result,
        reference: isDone || isDayLimited ? null : farmer.lookup_reference,
        group:
          farmer.status === "imported"
            ? "imported"
            : farmer.status === "invited" || result?.outcome === "sent"
              ? "invited"
              : "open",
      }
    })
    .sort((a, b) => rank(a) - rank(b) || label(a.farmer).localeCompare(label(b.farmer), "nl"))
}

function rank({ result, reference }: AdvisedFarmerView) {
  if (result && result.outcome !== "sent") return 0
  return reference === null ? 2 : 1
}

function label(farmer: AdvisedFarmerRow) {
  return farmer.name ?? farmer.b_name_farm ?? ""
}

/** The farmers whose name, farm name or new farm name contains the text, ignoring case. */
export function searchAdvisedFarmers(
  views: AdvisedFarmerView[],
  search: string,
): AdvisedFarmerView[] {
  const text = search.trim().toLocaleLowerCase("nl")
  if (text === "") return views
  return views.filter(({ farmer }) =>
    [farmer.name, farmer.b_name_farm, farmer.farm?.b_name_farm].some((name) =>
      name?.toLocaleLowerCase("nl").includes(text),
    ),
  )
}

/** The references of the farmers who were not invited yet and can be invited now. */
export function getOpenInvitations(views: AdvisedFarmerView[]): string[] {
  return views.flatMap(({ group, reference }) => (group === "open" && reference ? [reference] : []))
}

/**
 * When the daily limit of this user applies, from when they can invite again; `undefined` when it
 * doesn't. `null` when the service gave no time.
 */
export function getDailyLimitUntil(views: AdvisedFarmerView[]): string | null | undefined {
  for (const { farmer, result } of views) {
    if (result?.invite_limit === "advisor_day") return result.next_invite_at ?? null
    if (farmer.invite_limit === "advisor_day") return farmer.next_invite_at
  }
  return undefined
}
