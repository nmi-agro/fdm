import type { ReactNode } from "react"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { Check, CircleAlert, Lock, Send, Users } from "lucide-react"
import { Suspense, use, useState } from "react"
import { Form, useFetcher, useNavigation, useRevalidator } from "react-router"
import type {
  AdvisedFarmerRow,
  AdvisedFarmersLookup,
  AdvisorInvitationResult,
} from "~/lib/portal-advice.server"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { Spinner } from "~/components/ui/spinner"

/** Response of the invite intent of the advice page. */
export interface InviteActionData {
  results: AdvisorInvitationResult[]
}

interface AdvisedFarmersProps {
  /** Email address of the user, with which the farmers were looked up. */
  email: string
  lookup: Promise<AdvisedFarmersLookup>
}

/**
 * Lists the farmers whom the user advised in NMI Portal and lets them invite those farmers to
 * import their farm, one at a time or as a selection. While the lookup runs, it shows that it is
 * searching.
 */
export function AdvisedFarmers(props: AdvisedFarmersProps) {
  return (
    <div className="mx-auto max-w-3xl">
      <Suspense
        fallback={
          <Empty role="status">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Spinner
                  aria-hidden="true"
                  role="presentation"
                  className="motion-reduce:animate-none"
                />
              </EmptyMedia>
              <EmptyTitle>Boeren opzoeken in NMI Portal…</EmptyTitle>
            </EmptyHeader>
          </Empty>
        }
      >
        <AdvisedFarmersInner {...props} />
      </Suspense>
    </div>
  )
}

/** A state without a list: an icon, a title, an explanation and optional actions. */
function AdvisedFarmersState({
  icon,
  title,
  isError = false,
  children,
  actions,
}: {
  icon: ReactNode
  title: string
  isError?: boolean
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle>
          <h3>{title}</h3>
        </EmptyTitle>
        <EmptyDescription role={isError ? "alert" : undefined}>{children}</EmptyDescription>
      </EmptyHeader>
      {actions ? (
        <EmptyContent className="flex-row flex-wrap justify-center gap-2">{actions}</EmptyContent>
      ) : null}
    </Empty>
  )
}

function AdvisedFarmersInner({ email, lookup: lookupPromise }: AdvisedFarmersProps) {
  const lookup = use(lookupPromise)
  const revalidator = useRevalidator()

  if (lookup.result === "not_enabled") {
    return (
      <AdvisedFarmersState icon={<Lock aria-hidden="true" />} title="Nog niet beschikbaar">
        <span>
          Het uitnodigen van boeren uit NMI Portal is voor je account nog niet beschikbaar.
        </span>
      </AdvisedFarmersState>
    )
  }

  if (lookup.result === "error") {
    return (
      <AdvisedFarmersState
        icon={<CircleAlert aria-hidden="true" />}
        title="Het opzoeken in NMI Portal is mislukt"
        isError
        actions={
          <Button
            type="button"
            onClick={() => void revalidator.revalidate()}
            disabled={revalidator.state !== "idle"}
          >
            {revalidator.state !== "idle" && <Spinner aria-hidden="true" role="presentation" />}
            <span>Opnieuw zoeken</span>
          </Button>
        }
      >
        <span>{lookup.error}</span>
      </AdvisedFarmersState>
    )
  }

  if (lookup.farmers.length === 0) {
    return (
      <AdvisedFarmersState icon={<Users aria-hidden="true" />} title="Geen boeren gevonden">
        <span>
          Met je e-mailadres <b>{email}</b> was je in NMI Portal geen adviseur van een boer. Was je
          dat wel met een ander adres? Log dan met dat adres in.
        </span>
      </AdvisedFarmersState>
    )
  }

  return <AdvisedFarmersList farmers={lookup.farmers} />
}

/** Formats an ISO date as a Dutch date, such as `18 december 2026`. */
function formatDate(iso: string) {
  return format(new Date(iso), "d MMMM yyyy", { locale: nl })
}

/** Status text with an icon, for an outcome of this page that colour alone must not carry. */
function OutcomeStatus({ tone, children }: { tone: "sent" | "error"; children: ReactNode }) {
  const Icon = tone === "sent" ? Check : CircleAlert
  return (
    <span
      className={cn(
        "flex items-start gap-1.5",
        tone === "sent" ? "text-foreground font-medium" : "text-destructive",
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </span>
  )
}

/** The status of a farmer, after the last invitations of this page. */
function FarmerStatus({
  farmer,
  result,
}: {
  farmer: AdvisedFarmerRow
  result: AdvisorInvitationResult | undefined
}) {
  if (result?.outcome === "sent") {
    return (
      <OutcomeStatus key="sent" tone="sent">
        Uitnodiging verstuurd
      </OutcomeStatus>
    )
  }
  if (result) {
    return (
      <OutcomeStatus key={`error-${result.error ?? ""}`} tone="error">
        {result.error}
      </OutcomeStatus>
    )
  }
  switch (farmer.blocked) {
    case "imported":
      return <span className="text-muted-foreground">Al overgestapt</span>
    case "no_address":
      return <span className="text-muted-foreground">Geen e-mailadres bekend</span>
    case "recently_invited":
      return (
        <span className="text-muted-foreground">
          {farmer.invited_at && (
            <span className="block">{`Uitgenodigd op ${formatDate(farmer.invited_at)}`}</span>
          )}
          {farmer.reinvite_from && (
            <span className="block">
              {`Opnieuw uitnodigen vanaf ${formatDate(farmer.reinvite_from)}`}
            </span>
          )}
        </span>
      )
    case null:
      return farmer.invited_at ? (
        <span key="invited" className="text-muted-foreground">
          {`Uitgenodigd op ${formatDate(farmer.invited_at)}`}
        </span>
      ) : (
        <span key="not-invited" className="text-muted-foreground">
          Nog niet uitgenodigd
        </span>
      )
  }
}

/** The farmer's name, or the farm's, for the accessible name of a button on their row. */
function farmerLabel(farmer: AdvisedFarmerRow) {
  return farmer.name ?? farmer.b_name_farm ?? "boer"
}

/** A button that opens a pre-filled helpdesk ticket about this farmer. */
function SupportButton({
  farmer,
  reason,
  disabled,
}: {
  farmer: AdvisedFarmerRow
  reason: "no_address" | "wrong_address"
  disabled: boolean
}) {
  const label = reason === "no_address" ? "Adres doorgeven" : "Adres klopt niet?"
  return (
    <Form method="POST">
      <input type="hidden" name="reason" value={reason} />
      <input type="hidden" name="name" value={farmer.name ?? ""} />
      <input type="hidden" name="b_name_farm" value={farmer.b_name_farm ?? ""} />
      <Button
        type="submit"
        name="intent"
        value="support"
        variant="outline"
        disabled={disabled}
        aria-label={`${label} (${farmerLabel(farmer)})`}
      >
        <span>{label}</span>
      </Button>
    </Form>
  )
}

/** The name of a farmer and their farm, as the first column of a row. */
function FarmerName({ farmer }: { farmer: AdvisedFarmerRow }) {
  return (
    <span className="min-w-0">
      <span className="block text-sm font-medium [overflow-wrap:anywhere]">
        {farmer.name ?? "Naam onbekend"}
      </span>
      <span className="text-muted-foreground block text-sm [overflow-wrap:anywhere]">
        {farmer.b_name_farm ?? "Bedrijf zonder naam"}
      </span>
    </span>
  )
}

/** Indents the status and action under the name on a phone, past the checkbox. */
const UNDER_NAME = "pl-7 sm:pl-0"

/**
 * The farmers as a list, in the shape of the advisor step of the import wizard: a checkbox per
 * farmer who can be invited, the status, and the action for that farmer. The bar above the list
 * selects all and invites the selection.
 */
function AdvisedFarmersList({ farmers }: { farmers: AdvisedFarmerRow[] }) {
  const fetcher = useFetcher<InviteActionData>()
  const navigation = useNavigation()
  const [selection, setSelection] = useState<ReadonlySet<string>>(() => new Set())
  // Outcomes of earlier submissions on this page; the last one comes from the fetcher.
  const [earlierResults, setEarlierResults] = useState<Record<string, AdvisorInvitationResult>>({})

  const results = { ...earlierResults }
  for (const result of fetcher.data?.results ?? []) results[result.lookup_reference] = result

  const submitting = fetcher.state !== "idle"
  const pendingReferences = new Set(
    submitting ? (fetcher.formData?.getAll("lookup_reference") as string[]) : [],
  )
  const supportPending = navigation.state !== "idle"

  const resultOf = (farmer: AdvisedFarmerRow) =>
    farmer.lookup_reference ? results[farmer.lookup_reference] : undefined

  /**
   * The reference to invite the farmer with now, or `null`: not when blocked, and not when invited
   * on this page already. An undeliverable invitation was recorded, so it is not sent again here.
   */
  const inviteReference = (farmer: AdvisedFarmerRow) => {
    const outcome = resultOf(farmer)?.outcome
    return outcome === "sent" || outcome === "undeliverable" ? null : farmer.lookup_reference
  }

  const invitable = farmers.flatMap((farmer) => inviteReference(farmer) ?? [])
  const selected = invitable.filter((reference) => selection.has(reference))
  const allSelected = invitable.length > 0 && selected.length === invitable.length

  function toggle(reference: string, checked: boolean) {
    const next = new Set(selection)
    if (checked) next.add(reference)
    else next.delete(reference)
    setSelection(next)
  }

  function invite(references: string[]) {
    if (references.length === 0) return
    // Keep the outcomes of the last submission, which the fetcher replaces.
    setEarlierResults(results)
    setSelection(new Set())
    const formData = new FormData()
    formData.set("intent", "invite")
    for (const reference of references) formData.append("lookup_reference", reference)
    void fetcher.submit(formData, { method: "POST" })
  }

  const lastResults = fetcher.data?.results ?? []
  const sentCount = lastResults.filter((result) => result.outcome === "sent").length
  const notSentCount = lastResults.length - sentCount

  return (
    <section aria-labelledby="advised-farmers-heading" className="space-y-3">
      <div className="space-y-1">
        <h3 id="advised-farmers-heading" className="text-lg font-semibold">
          Boeren uit NMI Portal
        </h3>
        <p className="text-muted-foreground text-sm">
          De boer krijgt een e-mail met je naam, op het adres dat in NMI Portal bekend is. Na 7
          dagen kun je een boer opnieuw uitnodigen.
        </p>
      </div>

      <p aria-live="polite" className="text-sm empty:hidden">
        {fetcher.state === "idle" && lastResults.length > 0 ? (
          <span key={`${sentCount}-${notSentCount}`}>
            {sentCount > 0 && (
              <span>{`${sentCount} ${sentCount === 1 ? "uitnodiging" : "uitnodigingen"} verstuurd.`}</span>
            )}
            {sentCount > 0 && notSentCount > 0 && <span> </span>}
            {notSentCount > 0 && (
              <span>{`${notSentCount} niet verstuurd; zie de status bij de boer.`}</span>
            )}
          </span>
        ) : null}
      </p>

      <div className="rounded-lg border">
        <div className="bg-muted/40 flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {invitable.length > 0 ? (
              <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
                <Checkbox
                  checked={allSelected}
                  indeterminate={selected.length > 0 && !allSelected}
                  onCheckedChange={(checked) =>
                    setSelection(checked === true ? new Set(invitable) : new Set())
                  }
                />
                <span>Alles selecteren</span>
              </label>
            ) : null}
            <span
              key={`${invitable.length}-${farmers.length}`}
              className="text-muted-foreground text-sm"
            >
              {invitable.length === 0
                ? "Je kunt nu geen van deze boeren uitnodigen."
                : `${invitable.length} van ${farmers.length} ${farmers.length === 1 ? "boer" : "boeren"} kun je nu uitnodigen`}
            </span>
          </div>
          {invitable.length > 0 || submitting ? (
            <Button
              type="button"
              className="w-full sm:w-auto"
              onClick={() => invite(selected)}
              disabled={submitting || selected.length === 0}
            >
              {pendingReferences.size > 1 ? (
                <Spinner aria-hidden="true" role="presentation" />
              ) : (
                <Send aria-hidden="true" />
              )}
              <span key={`selected-${selected.length}`}>
                {selected.length === 0
                  ? "Selectie uitnodigen"
                  : `${selected.length} ${selected.length === 1 ? "boer" : "boeren"} uitnodigen`}
              </span>
            </Button>
          ) : null}
        </div>

        <ul className="divide-y">
          {farmers.map((farmer, index) => {
            const reference = inviteReference(farmer)
            const isSelected = reference !== null && selection.has(reference)
            const result = resultOf(farmer)
            return (
              <li
                key={farmer.lookup_reference ?? `row-${index}`}
                className={cn(
                  "flex flex-col gap-2 p-3 transition-colors sm:flex-row sm:items-center sm:gap-4",
                  isSelected && "bg-muted/50",
                )}
              >
                {reference !== null ? (
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={(checked) => toggle(reference, checked === true)}
                    />
                    <FarmerName farmer={farmer} />
                  </label>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span aria-hidden="true" className="size-4 shrink-0" />
                    <FarmerName farmer={farmer} />
                  </div>
                )}
                <div className={cn("text-sm sm:w-56 sm:shrink-0", UNDER_NAME)}>
                  <FarmerStatus farmer={farmer} result={result} />
                </div>
                <div className={cn("sm:flex sm:w-44 sm:shrink-0 sm:justify-end", UNDER_NAME)}>
                  {farmer.blocked === "no_address" ? (
                    <SupportButton farmer={farmer} reason="no_address" disabled={supportPending} />
                  ) : result?.outcome === "undeliverable" ? (
                    <SupportButton
                      farmer={farmer}
                      reason="wrong_address"
                      disabled={supportPending}
                    />
                  ) : reference !== null ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => invite([reference])}
                      disabled={submitting}
                      aria-label={`${farmer.invited_at ? "Opnieuw uitnodigen" : "Uitnodigen"} (${farmerLabel(farmer)})`}
                    >
                      {pendingReferences.has(reference) && (
                        <Spinner aria-hidden="true" role="presentation" />
                      )}
                      <span>{farmer.invited_at ? "Opnieuw uitnodigen" : "Uitnodigen"}</span>
                    </Button>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
