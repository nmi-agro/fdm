import {
  getFarm,
  grantRoleToFarm,
  identifyPrincipal,
  revokePrincipalFromFarm,
} from "@nmi-agro/fdm-core"
import isEmail from "validator/lib/isEmail"
import { isInactiveRecipientError, renderFarmInvitationEmail, sendEmail } from "~/lib/email.server"
import { fdm } from "~/lib/fdm.server"

/** The roles a farm can give. */
export type FarmRole = "owner" | "advisor" | "researcher"

/** What happened to an invitation that {@link inviteToFarm} made. */
export type FarmInvitationOutcome = "invited" | "inactive_recipient"

/**
 * Invites a user (by username or email address) or an organization (by slug) to a farm and
 * emails a user the invitation. An email address without an account gets an invitation to sign
 * up. When the email can't be delivered because the address is marked inactive, a registered user
 * loses the invitation again; an invitation by email address is kept.
 *
 * @param principal_id - The user who invites; needs share permission on the farm.
 * @param inviterName - The name of that user, for the email.
 * @param b_id_farm - The farm.
 * @param target - The username, email address or organization slug to invite.
 * @param role - The role to give.
 * @returns `inactive_recipient` when the email could not be sent to an inactive address.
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
    if (isInactiveRecipientError(emailError)) {
      // Only revoke if we resolved a registered principal;
      // otherwise (email-only invite), keep the pending invitation.
      if (targetPrincipal?.type === "user") {
        await revokePrincipalFromFarm(fdm, principal_id, target, b_id_farm)
      }
      return "inactive_recipient"
    }
  }
  return "invited"
}
