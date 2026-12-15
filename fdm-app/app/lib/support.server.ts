import { generateTicketSubjectAndPriority } from "@nmi-agro/fdm-agents"
import { getPrincipal } from "@nmi-agro/fdm-core"
import {
  assignTicketToAnAdmin,
  autoAssignTicket,
  getMessagesForTicket,
  getTicket,
  updateTicketSubjectAndPriorityUnchecked,
} from "@nmi-agro/fdm-helpdesk"
import { AttachmentGridItem } from "~/components/blocks/helpdesk/attachment-grid"
import { clientConfig } from "./config"
import { sendHelpdeskNewMessageEmail } from "./email.server"
import { handleActionError } from "./error"
import { fdm } from "./fdm.server"

/**
 * Assigns a new ticket to an agent and e-mails the agent its first message. It first tries an
 * available agent, and otherwise assigns the ticket to an admin. A failure is reported, not
 * thrown: the ticket exists either way.
 *
 * @param requesterName - The name of the user who opened the ticket, for the e-mail.
 * @param attachedFiles - The attachments of the first message.
 */
export async function assignNewTicket(
  ticket_id: string,
  requesterName: string,
  attachedFiles: AttachmentGridItem[] = [],
): Promise<void> {
  try {
    let assigned_agent_id: string | null = null

    // First try to assign based on agent availability
    try {
      const auto_assignment_result = await autoAssignTicket(fdm, ticket_id, new Date())
      assigned_agent_id = auto_assignment_result.assigned ? auto_assignment_result.agent_id : null
    } catch (autoAssignError) {
      void handleActionError(autoAssignError)
    }

    // If auto assigning doesn't work due to error or no agent being available, assign to an admin
    if (!assigned_agent_id) {
      assigned_agent_id = await assignTicketToAnAdmin(fdm, ticket_id)
    }

    if (assigned_agent_id) {
      const ticket = await getTicket(fdm, assigned_agent_id, ticket_id)
      const messages = await getMessagesForTicket(fdm, assigned_agent_id, ticket_id)
      const agentPrincipal = await getPrincipal(fdm, assigned_agent_id)
      if (messages.length >= 1 && agentPrincipal?.email) {
        await sendHelpdeskNewMessageEmail(
          agentPrincipal.email,
          agentPrincipal.displayUserName ?? agentPrincipal.email,
          requesterName,
          ticket.ticket_ref,
          ticket.subject,
          ticket_id,
          messages[0].message_id,
          messages[0].body,
          attachedFiles,
        )
      }
    }
  } catch (assignmentError) {
    void handleActionError(assignmentError)
  }
}

export async function performTicketTriage(
  apiKey: string,
  ticket_id: string,
  body: string,
  attachments?: AttachmentGridItem[],
) {
  try {
    const { subject, priority } = await generateTicketSubjectAndPriority(
      body,
      attachments,
      apiKey,
      clientConfig.name,
    )

    await updateTicketSubjectAndPriorityUnchecked(fdm, ticket_id, subject, priority)
  } catch (triageError) {
    void handleActionError(triageError)
  }
}
