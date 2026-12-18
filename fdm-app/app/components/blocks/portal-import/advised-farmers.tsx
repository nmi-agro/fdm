import type { ReactNode } from "react"
import { type ColumnDef, FlexRender, type RowSelectionState, useTable } from "@tanstack/react-table"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { CircleAlert, Lock, Send, Users } from "lucide-react"
import { Suspense, use, useState } from "react"
import { Form, useFetcher, useNavigation, useRevalidator } from "react-router"
import type {
  AdvisedFarmerRow,
  AdvisedFarmersLookup,
  AdvisorInvitationResult,
} from "~/lib/portal-advice.server"
import { dataTableRowCN } from "~/components/blocks/data-table/row"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { advisedFarmersTableFeatures } from "./advised-farmers-table-features"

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
  )
}

/** A state without a table: an icon, a title, an explanation and optional actions. */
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

  return <AdvisedFarmersTable farmers={lookup.farmers} />
}

/** Formats an ISO date as a Dutch date, such as `18 december 2026`. */
function formatDate(iso: string) {
  return format(new Date(iso), "d MMMM yyyy", { locale: nl })
}

/** The status of a farmer as shown in the table, after the last invitations of this page. */
function FarmerStatus({
  farmer,
  result,
}: {
  farmer: AdvisedFarmerRow
  result: AdvisorInvitationResult | undefined
}) {
  if (result?.outcome === "sent") {
    return <span className="text-primary font-medium">Uitnodiging verstuurd</span>
  }
  if (result) {
    return <span className="text-destructive">{result.error}</span>
  }
  switch (farmer.blocked) {
    case "imported":
      return <span className="text-muted-foreground">Al overgestapt</span>
    case "no_address":
      return <span className="text-muted-foreground">Geen e-mailadres bekend</span>
    case "recently_invited":
      return (
        <span className="text-muted-foreground">
          {farmer.invited_at ? `Uitgenodigd op ${formatDate(farmer.invited_at)}. ` : ""}
          {farmer.reinvite_from
            ? `Opnieuw uitnodigen kan vanaf ${formatDate(farmer.reinvite_from)}.`
            : ""}
        </span>
      )
    case null:
      return farmer.invited_at ? (
        <span>Uitgenodigd op {formatDate(farmer.invited_at)}</span>
      ) : (
        <span>Nog niet uitgenodigd</span>
      )
  }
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
  return (
    <Form method="POST">
      <input type="hidden" name="reason" value={reason} />
      <input type="hidden" name="name" value={farmer.name ?? ""} />
      <input type="hidden" name="b_name_farm" value={farmer.b_name_farm ?? ""} />
      <Button type="submit" name="intent" value="support" variant="outline" disabled={disabled}>
        <span>{reason === "no_address" ? "Adres doorgeven" : "Adres klopt niet?"}</span>
      </Button>
    </Form>
  )
}

/** The key of a row: its lookup reference, or its place in the list when it has none. */
function rowKey(farmer: AdvisedFarmerRow, index: number) {
  return farmer.lookup_reference ?? `row-${index}`
}

function AdvisedFarmersTable({ farmers }: { farmers: AdvisedFarmerRow[] }) {
  const fetcher = useFetcher<InviteActionData>()
  const navigation = useNavigation()
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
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
   * Whether the farmer can be invited now: not blocked, and not invited on this page already. An
   * undeliverable invitation was recorded, so it is not sent again from this page.
   */
  const canInvite = (farmer: AdvisedFarmerRow) => {
    const outcome = resultOf(farmer)?.outcome
    return farmer.lookup_reference !== null && outcome !== "sent" && outcome !== "undeliverable"
  }

  function invite(references: string[]) {
    if (references.length === 0) return
    // Keep the outcomes of the last submission, which the fetcher replaces.
    setEarlierResults(results)
    setRowSelection({})
    const formData = new FormData()
    formData.set("intent", "invite")
    for (const reference of references) formData.append("lookup_reference", reference)
    void fetcher.submit(formData, { method: "POST" })
  }

  const columns: ColumnDef<typeof advisedFarmersTableFeatures, AdvisedFarmerRow>[] = [
    {
      id: "select",
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllRowsSelected()}
          indeterminate={table.getIsSomeRowsSelected()}
          onCheckedChange={(value) => table.toggleAllRowsSelected(!!value)}
          disabled={!table.getRowModel().rows.some((row) => row.getCanSelect())}
          aria-label="Selecteer alle boeren die je kunt uitnodigen"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          disabled={!row.getCanSelect()}
          aria-label={`Selecteer ${row.original.name ?? row.original.b_name_farm ?? "boer"}`}
        />
      ),
    },
    {
      id: "farmer",
      header: "Boer",
      cell: ({ row }) => (
        <div className="min-w-0">
          <div className="font-medium">{row.original.name ?? "Naam onbekend"}</div>
          <div className="text-muted-foreground text-sm">
            {row.original.b_name_farm ?? "Bedrijf zonder naam"}
          </div>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <FarmerStatus farmer={row.original} result={resultOf(row.original)} />,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Acties</span>,
      cell: ({ row }) => {
        const farmer = row.original
        if (farmer.blocked === "no_address") {
          return <SupportButton farmer={farmer} reason="no_address" disabled={supportPending} />
        }
        if (resultOf(farmer)?.outcome === "undeliverable") {
          return <SupportButton farmer={farmer} reason="wrong_address" disabled={supportPending} />
        }
        if (!canInvite(farmer) || farmer.lookup_reference === null) return null
        const reference = farmer.lookup_reference
        const pending = pendingReferences.has(reference)
        return (
          <Button
            type="button"
            variant="outline"
            onClick={() => invite([reference])}
            disabled={submitting}
          >
            {pending && <Spinner aria-hidden="true" role="presentation" />}
            <span>{farmer.invited_at ? "Opnieuw uitnodigen" : "Uitnodigen"}</span>
          </Button>
        )
      },
    },
  ]

  const table = useTable({
    data: farmers,
    features: advisedFarmersTableFeatures,
    columns,
    getRowId: rowKey,
    enableRowSelection: (row) => canInvite(row.original),
    onRowSelectionChange: setRowSelection,
    state: { rowSelection },
  })

  const selected = table
    .getSelectedRowModel()
    .rows.filter((row) => row.getCanSelect())
    .map((row) => row.original.lookup_reference as string)

  const lastResults = fetcher.data?.results ?? []
  const sentCount = lastResults.filter((result) => result.outcome === "sent").length
  const notSentCount = lastResults.length - sentCount

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          onClick={() => invite(selected)}
          disabled={submitting || selected.length === 0}
        >
          {pendingReferences.size > 1 ? (
            <Spinner aria-hidden="true" role="presentation" />
          ) : (
            <Send aria-hidden="true" />
          )}
          <span key={selected.length === 0 ? "none" : "some"}>
            {selected.length === 0
              ? "Selectie uitnodigen"
              : `${selected.length} ${selected.length === 1 ? "boer" : "boeren"} uitnodigen`}
          </span>
        </Button>
      </div>
      <p aria-live="polite" className="text-sm">
        {fetcher.state === "idle" && lastResults.length > 0 ? (
          <span key={`${sentCount}-${notSentCount}`}>
            {sentCount > 0
              ? `${sentCount} ${sentCount === 1 ? "uitnodiging" : "uitnodigingen"} verstuurd.`
              : ""}
            {notSentCount > 0 ? ` ${notSentCount} niet verstuurd; zie de status hieronder.` : ""}
          </span>
        ) : null}
      </p>
      <div className="relative overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={cn({
                      "w-10": header.column.id === "select",
                      "text-right": header.column.id === "actions",
                    })}
                  >
                    <FlexRender header={header} />
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className={dataTableRowCN(row, false)}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={cn({
                        "text-right": cell.column.id === "actions",
                        "whitespace-normal": cell.column.id === "status",
                      })}
                    >
                      <FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  Geen boeren gevonden.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
