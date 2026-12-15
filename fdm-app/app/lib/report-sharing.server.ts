import { getSharingNotification } from "@nmi-agro/fdm-core"
import { renderReportSharedEmail, sendEmail } from "~/lib/email.server"
import { reportError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"

/**
 * E-mails the owners and admins of an organization that a farm shared a report with it.
 *
 * The report is shared either way: a message that cannot be sent is reported, not thrown.
 *
 * @param principal_id - The user who shared the report.
 * @param sharerName - The name of that user, shown in the message.
 * @param b_id_sharing - The sharing.
 * @param replaced - Whether the report replaces an earlier report of the same type and year.
 */
export async function notifyReportShared(
  principal_id: string,
  sharerName: string,
  b_id_sharing: string,
  replaced: boolean,
): Promise<void> {
  try {
    const notification = await getSharingNotification(fdm, principal_id, b_id_sharing)
    for (const recipient of notification.recipients) {
      await sendEmail(await renderReportSharedEmail(recipient, sharerName, notification, replaced))
    }
  } catch (error) {
    reportError(error, { scope: "action" }, { b_id_sharing })
  }
}
