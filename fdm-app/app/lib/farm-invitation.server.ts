import {
  cancelInvitationForFarm,
  getFarm,
  grantRoleToFarm,
  identifyPrincipal,
  listPendingInvitationsForFarm,
} from "@nmi-agro/fdm-core"
import isEmail from "validator/lib/isEmail"
import { isInactiveRecipientError, renderFarmInvitationEmail, sendEmail } from "~/lib/email.server"
import { fdm } from "~/lib/fdm.server"

/** The roles a farm can give. */
export type FarmRole = "owner" | "advisor" | "researcher"

/**
 * What happened to an invitation that {@link inviteToFarm} made:
 * - `invited`: the invitation is pending and its email was sent, or it needs none (an
 *   organization).
 * - `inactive_recipient`: the address is marked inactive and can't receive email.
 * - `email_failed`: the invitation is pending, but its email could not be sent. Inviting the same
 *   target again sends it again.
 */
export type FarmInvitationOutcome = "invited" | "inactive_recipient" | "email_failed"

/**
 * Invites a user (by email address) or an organization (by slug) to a farm and emails a user the
 * invitation. An email address without an account gets an invitation to sign up. When the email
 * can't be delivered because the address is marked inactive, the invitation of a registered user
 * is cancelled again; an invitation by email address is kept.
 *
 * @param principal_id - The user who invites; needs share permission on the farm.
 * @param inviterName - The name of that user, for the email.
 * @param b_id_farm - The farm.
 * @param target - The email address or organization slug to invite.
 * @param role - The role to give.
 * @returns Whether the invitation and its email went out (see {@link FarmInvitationOutcome}).
 * @throws The errors of `grantRoleToFarm`, such as for a target that already has access or an
 *   inviter who sent too many invitations.
 */
export async function inviteToFarm(
  principal_id: string,
  inviterName: string,
  b_id_farm: string,
  target: string,
  role: FarmRole,
): Promise<FarmInvitationOutcome> {
  await grantRoleToFarm(fdm, principal_id, target, b_id_farm, role)

  let targetPrincipal: Awaited<ReturnType<typeof identifyPrincipal>>
  try {
    const farm = await getFarm(fdm, principal_id, b_id_farm)
    const normalizedTarget = target.toLowerCase().trim()
    targetPrincipal = await identifyPrincipal(fdm, normalizedTarget)
    const targetEmail = isEmail(normalizedTarget)
      ? normalizedTarget
      : targetPrincipal?.type === "user"
        ? targetPrincipal.email
        : null

    if (targetEmail) {
      const email = await renderFarmInvitationEmail(
        targetEmail,
        inviterName,
        farm.b_name_farm ?? b_id_farm,
        role,
        !targetPrincipal,
      )
      await sendEmail(email)
    }
  } catch (emailError) {
    console.error("Error sending farm invitation email:", emailError)
    if (!isInactiveRecipientError(emailError)) return "email_failed"
    // Only for a registered user; an invitation by email address is kept
    if (targetPrincipal?.type === "user") {
      const userId = targetPrincipal.id
      const pending = await listPendingInvitationsForFarm(fdm, principal_id, b_id_farm)
      const invitation = pending.find((entry) => entry.target_principal_id === userId)
      if (invitation) {
        await cancelInvitationForFarm(fdm, principal_id, invitation.invitation_id)
      }
    }
    return "inactive_recipient"
  }
  return "invited"
}
