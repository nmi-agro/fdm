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

/** How many farmers can be invited in one submission; the action refuses more. */
export const MAX_INVITES_PER_SUBMIT = 100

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

/** Formats an ISO date as a Dutch date and time, such as `18 december 2026 om 14:30`. */
function formatDateTime(iso: string) {
  return format(new Date(iso), "d MMMM yyyy 'om' HH:mm", { locale: nl })
}

/** Whether the farmer reached the total number of invitations, which only the helpdesk can lift. */
function reachedTotalLimit(farmer: AdvisedFarmerRow, result: AdvisorInvitationResult | undefined) {
  return (result?.invite_limit ?? farmer.invite_limit) === "farm_total"
}

/**
 * How many times a farm can be invited in total, by all advisors together. The migration service
 * sets the invitation limits; keep this number, and the 7 days in the intro, in step with it.
 */
const INVITATIONS_PER_FARM = 3

/**
 * Why an invitation limit of NMI Portal stops inviting the farmer now, and from when it is
 * possible again. The farm limits count the invitations of all advisors of the farm. The limit of
 * the advisor (`advisor_day`) is shown once above the list, so the row only shows the farmer.
 *
 * @param invitedAt - When this user last invited the farmer, as far as known.
 * @param otherAdvisorKnown - Whether an invitation without `invitedAt` is known to be by another
 *   advisor: true for the lookup, false right after a refusal on this page.
 */
function LimitStatus({
  limit,
  nextInviteAt,
  invitedAt,
  otherAdvisorKnown,
}: {
  limit: AdvisedFarmerRow["invite_limit"]
  nextInviteAt: string | null
  invitedAt: string | null
  otherAdvisorKnown: boolean
}) {
  const lines: string[] = []
  if (invitedAt) lines.push(`Uitgenodigd op ${formatDate(invitedAt)}.`)
  switch (limit) {
    case "farm_week":
      if (!invitedAt) {
        lines.push(
          otherAdvisorKnown
            ? "Deze week uitgenodigd door een andere adviseur."
            : "Deze week al uitgenodigd.",
        )
      }
      if (nextInviteAt) lines.push(`Opnieuw uitnodigen vanaf ${formatDate(nextInviteAt)}.`)
      break
    case "farm_total":
      lines.push(`${INVITATIONS_PER_FARM} keer uitgenodigd, ook door andere adviseurs.`)
      lines.push("Alleen de helpdesk kan nog een uitnodiging toestaan.")
      break
    case "advisor_day":
      if (!invitedAt) lines.push("Nog niet uitgenodigd.")
      break
    default:
      lines.push("Nu niet uit te nodigen. Probeer het later opnieuw.")
  }
  return (
    <span className="text-muted-foreground">
      {lines.map((line, index) => (
        <span key={index} className="block">
          {line}
        </span>
      ))}
    </span>
  )
}

/**
 * When the daily limit of this user applies, from when they can invite again; `undefined` when it
 * doesn't. `null` when the service gave no time.
 */
function advisorDayLimitUntil(
  farmers: AdvisedFarmerRow[],
  results: Record<string, AdvisorInvitationResult>,
): string | null | undefined {
  for (const result of Object.values(results)) {
    if (result.invite_limit === "advisor_day") return result.next_invite_at ?? null
  }
  const farmer = farmers.find((row) => row.invite_limit === "advisor_day")
  return farmer ? farmer.next_invite_at : undefined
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
  if (result?.invite_limit) {
    return (
      <LimitStatus
        key={`limit-${result.invite_limit}`}
        limit={result.invite_limit}
        nextInviteAt={result.next_invite_at ?? null}
        invitedAt={farmer.invited_at}
        otherAdvisorKnown={false}
      />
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
    case "limited":
      return (
        <LimitStatus
          key="limited"
          limit={farmer.invite_limit}
          nextInviteAt={farmer.next_invite_at}
          invitedAt={farmer.invited_at}
          otherAdvisorKnown
        />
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
  reason: "no_address" | "wrong_address" | "invite_limit"
  disabled: boolean
}) {
  const label = {
    no_address: "Adres doorgeven",
    wrong_address: "Adres klopt niet?",
    invite_limit: "Extra uitnodiging vragen",
  }[reason]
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
   * The reference to invite the farmer with now, or `null`: not when blocked, not when invited on
   * this page already, and not when a limit refused it. An undeliverable address waits for the
   * helpdesk, so it is not tried again here.
   */
  const inviteReference = (farmer: AdvisedFarmerRow) => {
    const result = resultOf(farmer)
    return result?.outcome === "sent" || result?.outcome === "undeliverable" || result?.invite_limit
      ? null
      : farmer.lookup_reference
  }

  const invitable = farmers.flatMap((farmer) => inviteReference(farmer) ?? [])
  const selected = invitable.filter((reference) => selection.has(reference))
  // "Alles selecteren" takes at most what one submission may hold.
  const selectable = invitable.slice(0, MAX_INVITES_PER_SUBMIT)
  const allSelected = invitable.length > 0 && selected.length === selectable.length
  const selectionFull = selected.length >= MAX_INVITES_PER_SUBMIT

  function toggle(reference: string, checked: boolean) {
    const next = new Set(selection)
    if (checked) next.add(reference)
    else next.delete(reference)
    setSelection(next)
  }

  function invite(references: string[]) {
    if (references.length === 0 || references.length > MAX_INVITES_PER_SUBMIT) return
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
  const dailyLimitUntil = advisorDayLimitUntil(farmers, results)

  return (
    <section aria-labelledby="advised-farmers-heading" className="space-y-3">
      <div className="space-y-1">
        <h3 id="advised-farmers-heading" className="text-lg font-semibold">
          Boeren uit NMI Portal
        </h3>
        <p className="text-muted-foreground text-sm">
          {`De boer krijgt een e-mail met je naam, op het adres dat in NMI Portal bekend is. Een boer kan één keer per 7 dagen en hooguit ${INVITATIONS_PER_FARM} keer worden uitgenodigd; uitnodigingen van andere adviseurs tellen mee.`}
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
                    setSelection(checked === true ? new Set(selectable) : new Set())
                  }
                />
                <span>Alles selecteren</span>
              </label>
            ) : null}
            <span
              key={`${invitable.length}-${farmers.length}`}
              className="text-muted-foreground text-sm"
            >
              {dailyLimitUntil !== undefined
                ? `Je hebt in de afgelopen 24 uur het maximum aantal uitnodigingen verstuurd.${dailyLimitUntil ? ` Opnieuw uitnodigen vanaf ${formatDateTime(dailyLimitUntil)}.` : ""}`
                : invitable.length === 0
                  ? "Je kunt nu geen van deze boeren uitnodigen."
                  : `${invitable.length} van ${farmers.length} ${farmers.length === 1 ? "boer" : "boeren"} kun je nu uitnodigen${invitable.length > MAX_INVITES_PER_SUBMIT ? `, ${MAX_INVITES_PER_SUBMIT} per keer` : ""}`}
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
                      disabled={!isSelected && selectionFull}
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
                  ) : reachedTotalLimit(farmer, result) ? (
                    <SupportButton
                      farmer={farmer}
                      reason="invite_limit"
                      disabled={supportPending}
                    />
                  ) : result?.outcome === "undeliverable" ||
                    (reference === null && farmer.blocked === "limited" && farmer.invited_at) ? (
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
