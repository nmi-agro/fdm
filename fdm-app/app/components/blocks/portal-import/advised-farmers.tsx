import type { ReactNode } from "react"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { Check, CircleAlert, Search, Send } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { NavLink, useFetcher, useLocation } from "react-router"
import type { AdvisedFarmers } from "~/hooks/use-advised-farmers"
import type { AdvisedFarmerRow, AdvisorInvitationResult } from "~/lib/portal-advice.server"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { InputGroup, InputGroupAddon, InputGroupInput } from "~/components/ui/input-group"
import { Spinner } from "~/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import {
  ADVISED_FARMERS_ANCHOR,
  type AdvisedFarmerGroup,
  type AdvisedFarmerView,
  getDailyLimitUntil,
  getOpenInvitations,
  INVITATIONS_PER_FARM,
  type InviteMethod,
  MAX_INVITES_PER_SUBMIT,
  searchAdvisedFarmers,
} from "~/lib/advised-farmers"
import { getFarmDashboardPath } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { useAdvisedFarmersStore } from "~/store/advised-farmers"
import { useCalendarStore } from "~/store/calendar"

const ACTION_PATH = "/api/portal-import/advised-farmers"

/** How many farmers a tab shows before "Toon alle". More farmers than this also get a search field. */
const PAGE_SIZE = 10

/** The tabs of the list, with the text for a tab without farmers. */
const GROUPS: { group: AdvisedFarmerGroup; label: string; empty: string }[] = [
  { group: "open", label: "Nog niet uitgenodigd", empty: "Al uw telers zijn uitgenodigd." },
  { group: "invited", label: "Uitgenodigd", empty: "U hebt nog geen telers uitgenodigd." },
  { group: "imported", label: "Overgestapt", empty: "Er is nog geen teler overgestapt." },
]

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
  const calendar = useCalendarStore((state) => state.calendar)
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
      return farmer.farm ? (
        <NavLink
          key="farm"
          to={getFarmDashboardPath(farmer.farm.b_id_farm, calendar)}
          className="text-primary font-medium [overflow-wrap:anywhere] underline underline-offset-4"
        >
          {farmer.farm.b_name_farm ?? "Bedrijf zonder naam"}
        </NavLink>
      ) : (
        <span key="no-access" className="text-muted-foreground">
          Nog geen toegang
        </span>
      )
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
      ) : null
  }
}

/** The farmer's name, or the farm's, for the accessible name of a button on their row. */
function farmerLabel(farmer: AdvisedFarmerRow) {
  return farmer.name ?? farmer.b_name_farm ?? "teler"
}

/** The buttons that open a pre-filled helpdesk ticket about a farmer. */
const SUPPORT_LABELS = {
  no_address: "Adres doorgeven",
  wrong_address: "Adres klopt niet?",
  invite_limit: "Extra uitnodiging vragen",
}

type SupportReason = keyof typeof SUPPORT_LABELS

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

/** `1 teler` or `5 telers`. */
function countFarmers(count: number) {
  return `${count} ${count === 1 ? "teler" : "telers"}`
}

/** Invites every farmer who was not invited yet, after a confirmation: emails can't be taken back. */
function InviteAllButton({
  count,
  disabled,
  isPending,
  onConfirm,
}: {
  count: number
  disabled: boolean
  isPending: boolean
  onConfirm: () => void
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button type="button" className="w-full sm:w-auto" disabled={disabled}>
            {isPending ? (
              <Spinner aria-hidden="true" role="presentation" />
            ) : (
              <Send aria-hidden="true" />
            )}
            <span key={count}>{`Nodig ${countFarmers(count)} uit`}</span>
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{`${countFarmers(count)} uitnodigen?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {count === 1
              ? "De teler krijgt direct een e-mail met uw naam. Dat kunt u niet terugdraaien."
              : `Er gaan direct ${count} e-mails met uw naam uit, één per teler. Dat kunt u niet terugdraaien.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuleren</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Uitnodigen</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * The farmers whom the user advised in NMI Portal, in a tab per status, so an advisor can invite
 * them and follow who switched. Shows nothing for a user without such farmers.
 */
export function AdvisedFarmersBlock({ advised }: { advised: AdvisedFarmers }) {
  // Mounts with the farmers, so the anchor scrolls into view once they are there
  return advised.farmers.length > 0 ? <AdvisedFarmersList advised={advised} /> : null
}

function AdvisedFarmersList({ advised }: { advised: AdvisedFarmers }) {
  const { farmers, hasError, isLoading, inviteFetcher: fetcher, refresh } = advised
  const supportFetcher = useFetcher()
  const startInviting = useAdvisedFarmersStore((state) => state.startInviting)
  const [chosenGroup, setChosenGroup] = useState<AdvisedFarmerGroup | null>(null)
  const [search, setSearch] = useState("")
  const [showAll, setShowAll] = useState(false)
  const [selection, setSelection] = useState<ReadonlySet<string>>(() => new Set())

  // The list appears after the page loaded, so the browser can't scroll to the anchor itself
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { hash, key: locationKey } = useLocation()
  useEffect(() => {
    if (hash !== `#${ADVISED_FARMERS_ANCHOR}`) return
    headingRef.current?.scrollIntoView({ block: "start" })
    headingRef.current?.focus({ preventScroll: true })
  }, [hash, locationKey])

  const lastResults = fetcher.data?.results
  const isExpired = lastResults?.some((result) => result.expired) ?? false

  const submitting = fetcher.state !== "idle"
  const busy = submitting || isLoading
  const pendingReferences = new Set(
    submitting ? (fetcher.formData?.getAll("lookup_reference") as string[]) : [],
  )
  const pendingMethod = submitting ? fetcher.formData?.get("method") : null

  const counts = { open: 0, invited: 0, imported: 0 }
  for (const { group } of farmers) counts[group]++
  const group =
    chosenGroup ?? GROUPS.find((candidate) => counts[candidate.group] > 0)?.group ?? "open"

  const inGroup = farmers.filter((view) => view.group === group)
  const found = searchAdvisedFarmers(inGroup, search)
  const visible = showAll ? found : found.slice(0, PAGE_SIZE)

  const openInvitations = getOpenInvitations(farmers).slice(0, MAX_INVITES_PER_SUBMIT)
  const selected = inGroup.flatMap(({ reference }) =>
    reference !== null && selection.has(reference) ? [reference] : [],
  )
  // "Alles selecteren" takes at most what one submission may hold
  const selectable = found
    .flatMap(({ reference }) => reference ?? [])
    .slice(0, MAX_INVITES_PER_SUBMIT)
  const allSelected =
    selectable.length > 0 && selectable.every((reference) => selection.has(reference))
  const selectionFull = selected.length >= MAX_INVITES_PER_SUBMIT
  const dailyLimitUntil = getDailyLimitUntil(farmers)

  function chooseGroup(next: AdvisedFarmerGroup) {
    setChosenGroup(next)
    setShowAll(false)
    setSelection(new Set())
  }

  function toggle(reference: string, checked: boolean) {
    const next = new Set(selection)
    if (checked) next.add(reference)
    else next.delete(reference)
    setSelection(next)
  }

  function invite(references: string[], method: InviteMethod) {
    if (busy || references.length === 0 || references.length > MAX_INVITES_PER_SUBMIT) return
    setSelection(new Set())
    startInviting()
    const formData = new FormData()
    formData.set("intent", "invite")
    formData.set("method", method)
    for (const reference of references) formData.append("lookup_reference", reference)
    void fetcher.submit(formData, { method: "POST", action: ACTION_PATH })
  }

  function askSupport(farmer: AdvisedFarmerRow, reason: SupportReason) {
    void supportFetcher.submit(
      {
        intent: "support",
        reason,
        name: farmer.name ?? "",
        b_name_farm: farmer.b_name_farm ?? "",
      },
      { method: "POST", action: ACTION_PATH },
    )
  }

  const sentCount = lastResults?.filter((result) => result.outcome === "sent").length ?? 0
  const notSentCount = (lastResults?.length ?? 0) - sentCount

  return (
    <section aria-labelledby={ADVISED_FARMERS_ANCHOR} className="space-y-4 text-left">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h2
            ref={headingRef}
            id={ADVISED_FARMERS_ANCHOR}
            tabIndex={-1}
            className="scroll-mt-20 text-2xl font-bold tracking-tight outline-none"
          >
            Telers uit NMI Portal
          </h2>
          <p className="text-muted-foreground max-w-prose">
            {`U was in NMI Portal hun adviseur. Nodig ze uit om hun bedrijf over te zetten naar ${clientConfig.name}: zij importeren het zelf en kunnen u daarna toegang geven.`}
          </p>
        </div>
        {openInvitations.length > 0 || pendingMethod === "all" ? (
          <InviteAllButton
            count={openInvitations.length}
            disabled={busy}
            isPending={pendingMethod === "all"}
            onConfirm={() => invite(openInvitations, "all")}
          />
        ) : null}
      </div>

      <p aria-live="polite" className="text-sm empty:hidden">
        {!submitting && lastResults ? (
          <span key={`${sentCount}-${notSentCount}-${isExpired}`}>
            {sentCount > 0 && (
              <span>{`${sentCount} ${sentCount === 1 ? "uitnodiging" : "uitnodigingen"} verstuurd. `}</span>
            )}
            {isExpired ? (
              <span>
                De lijst was verlopen en is opnieuw opgehaald. Nodig de overige telers opnieuw uit.
              </span>
            ) : notSentCount > 0 ? (
              <span>{`${notSentCount} niet verstuurd; zie de status bij de teler.`}</span>
            ) : null}
          </span>
        ) : null}
      </p>

      {hasError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          <OutcomeStatus tone="error">
            De status van uw telers kon niet worden bijgewerkt.
          </OutcomeStatus>
          <Button type="button" variant="outline" size="sm" onClick={refresh} disabled={isLoading}>
            <span>Opnieuw zoeken</span>
          </Button>
        </div>
      )}

      {dailyLimitUntil !== undefined && (
        <p className="text-muted-foreground text-sm">
          {`U hebt in de afgelopen 24 uur het maximum aantal uitnodigingen verstuurd.${dailyLimitUntil ? ` Opnieuw uitnodigen kan vanaf ${formatDateTime(dailyLimitUntil)}.` : ""}`}
        </p>
      )}

      <Tabs
        value={group}
        onValueChange={(value) => chooseGroup(value as AdvisedFarmerGroup)}
        className="gap-3"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <TabsList className="grid h-auto! w-full grid-cols-3 sm:inline-flex sm:h-9! sm:w-fit">
            {GROUPS.map((tab) => (
              <TabsTrigger
                key={tab.group}
                value={tab.group}
                className="h-full flex-col justify-between gap-0 whitespace-normal sm:h-[calc(100%-1px)] sm:flex-row sm:gap-1.5 sm:whitespace-nowrap"
              >
                <span>{tab.label}</span>
                <span key={counts[tab.group]} className="text-muted-foreground tabular-nums">
                  {counts[tab.group]}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          {farmers.length > PAGE_SIZE && (
            <InputGroup className="md:w-64">
              <InputGroupAddon>
                <Search aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                aria-label="Zoek een teler of bedrijf"
                placeholder="Zoek een teler of bedrijf"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </InputGroup>
          )}
        </div>

        <TabsContent value={group}>
          <div className="bg-card overflow-hidden rounded-lg border">
            {selectable.length > 1 || selected.length > 0 ? (
              <div className="bg-muted/40 flex flex-col gap-3 border-b p-3 sm:min-h-15 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
                  <Checkbox
                    checked={allSelected}
                    indeterminate={selected.length > 0 && !allSelected}
                    disabled={busy}
                    onCheckedChange={(checked) =>
                      setSelection(checked === true ? new Set(selectable) : new Set())
                    }
                  />
                  <span
                    key={selectable.length}
                  >{`Selecteer ${countFarmers(selectable.length)}`}</span>
                </label>
                {selected.length === 0 && selectable.length < found.length && (
                  <span
                    key={found.length - selectable.length}
                    className="text-muted-foreground text-sm"
                  >
                    {`${countFarmers(found.length - selectable.length)} kunt u nu niet uitnodigen`}
                  </span>
                )}
                {selected.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full sm:w-auto"
                    onClick={() => invite(selected, "selection")}
                    disabled={busy}
                  >
                    <Send aria-hidden="true" />
                    <span
                      key={selected.length}
                    >{`${countFarmers(selected.length)} uitnodigen`}</span>
                  </Button>
                )}
              </div>
            ) : null}
            {visible.length > 0 ? (
              <ul className="divide-y">
                {visible.map((view) => (
                  <FarmerItem
                    key={view.key}
                    view={view}
                    isSelected={view.reference !== null && selection.has(view.reference)}
                    selectionFull={selectionFull}
                    isPending={view.reference !== null && pendingReferences.has(view.reference)}
                    busy={busy}
                    supportPending={supportFetcher.state !== "idle"}
                    onToggle={toggle}
                    onInvite={(reference) => invite([reference], "single")}
                    onSupport={askSupport}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground p-6 text-center text-sm">
                <span key={inGroup.length > 0 ? "search" : group}>
                  {inGroup.length > 0
                    ? "Geen teler gevonden met deze zoekterm."
                    : GROUPS.find((tab) => tab.group === group)?.empty}
                </span>
              </p>
            )}
            {visible.length < found.length && (
              <div className="border-t p-2 text-center">
                <Button type="button" variant="ghost" onClick={() => setShowAll(true)}>
                  <span key={found.length}>{`Toon alle ${found.length}`}</span>
                </Button>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <p className="text-muted-foreground text-xs">
        De e-mail gaat naar het adres dat in NMI Portal bekend is.
      </p>
    </section>
  )
}

/** One farmer: a checkbox when they can be invited, the status, and the action for that farmer. */
function FarmerItem({
  view: { farmer, result, reference },
  isSelected,
  selectionFull,
  isPending,
  busy,
  supportPending,
  onToggle,
  onInvite,
  onSupport,
}: {
  view: AdvisedFarmerView
  isSelected: boolean
  selectionFull: boolean
  isPending: boolean
  busy: boolean
  supportPending: boolean
  onToggle: (reference: string, checked: boolean) => void
  onInvite: (reference: string) => void
  onSupport: (farmer: AdvisedFarmerRow, reason: SupportReason) => void
}) {
  const supportReason: SupportReason | null =
    farmer.blocked === "no_address"
      ? "no_address"
      : reachedTotalLimit(farmer, result)
        ? "invite_limit"
        : result?.outcome === "undeliverable" ||
            (reference === null && farmer.blocked === "limited" && farmer.invited_at)
          ? "wrong_address"
          : null
  const inviteLabel = farmer.invited_at ? "Opnieuw uitnodigen" : "Uitnodigen"
  return (
    <li
      className={cn(
        "flex flex-col gap-2 p-3 transition-colors sm:flex-row sm:items-center sm:gap-4",
        isSelected && "bg-muted/50",
      )}
    >
      {reference !== null ? (
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
          <Checkbox
            checked={isSelected}
            disabled={busy || (!isSelected && selectionFull)}
            onCheckedChange={(checked) => onToggle(reference, checked === true)}
          />
          <FarmerName farmer={farmer} />
        </label>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span aria-hidden="true" className="size-4 shrink-0" />
          <FarmerName farmer={farmer} />
        </div>
      )}
      <div
        className={cn(
          "text-sm empty:hidden sm:block sm:w-64 sm:shrink-0 sm:empty:block",
          UNDER_NAME,
        )}
      >
        <FarmerStatus farmer={farmer} result={result} />
      </div>
      <div
        className={cn(
          "empty:hidden sm:flex sm:w-44 sm:shrink-0 sm:justify-end sm:empty:flex",
          UNDER_NAME,
        )}
      >
        {supportReason ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => onSupport(farmer, supportReason)}
            disabled={supportPending}
            aria-label={`${SUPPORT_LABELS[supportReason]} (${farmerLabel(farmer)})`}
          >
            <span>{SUPPORT_LABELS[supportReason]}</span>
          </Button>
        ) : reference !== null ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => onInvite(reference)}
            disabled={busy}
            aria-label={`${inviteLabel} (${farmerLabel(farmer)})`}
          >
            {isPending && <Spinner aria-hidden="true" role="presentation" />}
            <span>{inviteLabel}</span>
          </Button>
        ) : null}
      </div>
    </li>
  )
}
