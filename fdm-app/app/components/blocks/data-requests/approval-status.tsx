import { Clock, XCircle } from "lucide-react"
import { Link } from "react-router"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { isRequestOpen } from "./util"

/** Where a data request stands, as the organization sees it. */
export type RequestStage = "pending" | "rejected" | "open" | "closed" | "ended"

/** The Dutch label of each stage. */
export const REQUEST_STAGE_LABELS: Record<RequestStage, string> = {
  pending: "In afwachting van goedkeuring",
  rejected: "Afgewezen",
  open: "Open",
  closed: "Gesloten",
  ended: "Beëindigd",
}

/**
 * The stage of a data request: waiting for approval, rejected, open, closed because its end of
 * access passed, or ended by the organization.
 */
export function getRequestStage(
  request: { b_request_status: string; b_request_access_end: Date | null },
  now = new Date(),
): RequestStage {
  if (request.b_request_status === "pending") return "pending"
  if (request.b_request_status === "rejected") return "rejected"
  if (request.b_request_status === "ended") return "ended"
  return isRequestOpen(request, now) ? "open" : "closed"
}

/** The stage of a data request as a badge; closed and ended requests read as muted text. */
export function RequestStageBadge({ stage }: { stage: RequestStage }) {
  if (stage === "closed" || stage === "ended") {
    return <span className="text-muted-foreground text-sm">{REQUEST_STAGE_LABELS[stage]}</span>
  }
  return (
    <Badge
      variant={stage === "rejected" ? "destructive" : stage === "open" ? "outline" : "secondary"}
    >
      {REQUEST_STAGE_LABELS[stage]}
    </Badge>
  )
}

/**
 * What a request that is not approved yet means for the organization: a pending request waits for
 * the platform operator, a rejected one shows the reason and how to offer it again.
 */
export function ApprovalAlert({
  stage,
  reason,
  canEdit,
  editTo,
}: {
  stage: RequestStage
  reason: string | null
  canEdit: boolean
  /** The edit page, to offer a rejected request for approval again; left out on that page. */
  editTo?: string
}) {
  // A lasting state of the page, not an event: announced politely, not as an alert
  if (stage === "pending") {
    return (
      <Alert role="status">
        <Clock aria-hidden="true" />
        <AlertTitle>In afwachting van goedkeuring</AlertTitle>
        <AlertDescription>
          <p>
            Bedrijven zien de uitvraag pas na goedkeuring. Het antwoord krijgt u bij{" "}
            <Link to="/support" className="underline underline-offset-4">
              Ondersteuning
            </Link>
            . Tot dan kunt u de uitvraag nog wijzigen.
          </p>
        </AlertDescription>
      </Alert>
    )
  }
  if (stage === "rejected") {
    return (
      <Alert variant="destructive" role="status">
        <XCircle aria-hidden="true" />
        <AlertTitle>De uitvraag is afgewezen</AlertTitle>
        <AlertDescription className="text-foreground space-y-2">
          <p className="whitespace-pre-line">
            {reason ?? "Er is geen reden opgegeven. Vraag het na bij Ondersteuning."}
          </p>
          <p className="text-muted-foreground">
            {canEdit
              ? "Pas de uitvraag aan en sla haar op; ze wacht dan opnieuw op goedkeuring."
              : "Een beheerder van uw organisatie kan de uitvraag aanpassen en opnieuw aanbieden."}
          </p>
          {canEdit && editTo && (
            <Button size="sm" variant="outline" nativeButton={false} render={<Link to={editTo} />}>
              <span>Uitvraag aanpassen</span>
            </Button>
          )}
        </AlertDescription>
      </Alert>
    )
  }
  return null
}
