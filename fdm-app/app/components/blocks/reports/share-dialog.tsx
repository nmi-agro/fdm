import { Share2 } from "lucide-react"
import { useState } from "react"
import { useFetcher } from "react-router"
import { OrganizationName } from "~/components/blocks/organization/organization-name"
import { AutoComplete } from "~/components/custom/autocomplete"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog"
import { Spinner } from "~/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { ReportContents } from "./report-contents"
import { getReportTitle, type SharedWith } from "./util"

type ShareableReport = {
  b_id_report: string
  b_report_type: string
  b_report_year: number
  b_report_date: Date
  sharedWith: SharedWith[]
}

/**
 * The "Delen" action of a report: a dialog that shares the report with an organization, says what
 * the organization gets, and lists the organizations it is shared with, each with "Intrekken".
 */
export function ShareReportDialog({
  report,
  disabled,
  viaDataRequestOnly = false,
}: {
  report: ShareableReport
  disabled: boolean
  /**
   * The report type is limited to some organizations: it is submitted to a data request, not
   * shared on its own, so the dialog only lists where it is shared, with "Intrekken".
   */
  viaDataRequestOnly?: boolean
}) {
  return (
    <Dialog>
      <Tooltip>
        <TooltipTrigger
          render={
            <DialogTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={disabled}
                  className="text-muted-foreground hover:text-foreground h-8 w-8"
                  aria-label="Delen"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              }
            />
          }
        />
        <TooltipContent>Delen met een organisatie</TooltipContent>
      </Tooltip>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Rapport delen</DialogTitle>
          <DialogDescription>{getReportTitle(report)}</DialogDescription>
        </DialogHeader>
        <p className="bg-muted text-foreground rounded-md px-3 py-2 text-sm">
          Deze organisatie krijgt alleen dit rapport, zoals het nu is. Zij krijgt geen toegang tot
          uw bedrijf en ziet geen latere wijzigingen.
        </p>
        <ReportContents b_report_type={report.b_report_type} />
        {viaDataRequestOnly ? (
          <p className="text-muted-foreground text-sm">
            Dit soort rapport dient u in bij een uitvraag waaraan uw bedrijf deelneemt.
          </p>
        ) : (
          // Remounts after each share, so the picker starts empty again
          <ShareForm
            key={report.sharedWith.length}
            b_id_report={report.b_id_report}
            sharedWith={report.sharedWith}
          />
        )}
        <SharedWithList b_id_report={report.b_id_report} sharedWith={report.sharedWith} />
      </DialogContent>
    </Dialog>
  )
}

function ShareForm({ b_id_report, sharedWith }: { b_id_report: string; sharedWith: SharedWith[] }) {
  const fetcher = useFetcher()
  const [organization, setOrganization] = useState("")
  const isSubmitting = fetcher.state !== "idle"

  return (
    <fetcher.Form method="post" className="space-y-2">
      <input type="hidden" name="intent" value="share_report" />
      <input type="hidden" name="b_id_report" value={b_id_report} />
      <p className="text-sm font-medium" aria-hidden="true">
        Organisatie
      </p>
      <fieldset disabled={isSubmitting} className="flex items-start gap-2">
        <AutoComplete
          label="Organisatie"
          className="flex-1"
          lookupUrl="/api/lookup/principal?type=organization"
          excludeValues={sharedWith.map((s) => s.organization_slug)}
          selectedValue={organization}
          onSelectedValueChange={(value) => setOrganization(value ?? "")}
          name="organization"
          placeholder="Zoek een organisatie op naam"
          emptyMessage="Geen organisatie gevonden."
        />
        <Button type="submit" disabled={!organization || isSubmitting}>
          {isSubmitting ? <Spinner /> : <Share2 aria-hidden="true" />}
          <span>Delen</span>
        </Button>
      </fieldset>
    </fetcher.Form>
  )
}

function SharedWithList({
  b_id_report,
  sharedWith,
}: {
  b_id_report: string
  sharedWith: SharedWith[]
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">Gedeeld met</h3>
      {sharedWith.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nog met geen enkele organisatie gedeeld.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {sharedWith.map((organization) => (
            <WithdrawRow
              key={organization.b_id_organization}
              b_id_report={b_id_report}
              organization={organization}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function WithdrawRow({
  b_id_report,
  organization,
}: {
  b_id_report: string
  organization: SharedWith
}) {
  const fetcher = useFetcher()
  const isSubmitting = fetcher.state !== "idle"

  return (
    <li className="flex items-center justify-between gap-2 px-3 py-2">
      <span className="flex min-w-0 items-center gap-2 text-sm">
        <OrganizationName
          name={organization.organization_name}
          isVerified={organization.organization_is_verified}
          logo={organization.organization_logo}
          showLogo
        />
        {organization.b_id_request && (
          <span className="text-muted-foreground shrink-0">via een uitvraag</span>
        )}
      </span>
      <fetcher.Form method="post">
        <input type="hidden" name="intent" value="withdraw_report" />
        <input type="hidden" name="b_id_report" value={b_id_report} />
        <input type="hidden" name="b_id_organization" value={organization.b_id_organization} />
        <Button type="submit" variant="outline" size="sm" disabled={isSubmitting}>
          {isSubmitting && <Spinner />}
          <span>Intrekken</span>
        </Button>
      </fetcher.Form>
    </li>
  )
}
