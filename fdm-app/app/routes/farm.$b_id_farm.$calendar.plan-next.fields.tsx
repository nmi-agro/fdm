import { getSeasonPlanProposal } from "@nmi-agro/fdm-calculator"
import {
  adjustEndDateAtYearStart,
  checkPermission,
  getField,
  getFields,
  getMeasures,
  startOfDayInFdmTimeZone,
  toFdmDateString,
  updateField,
  updateMeasure,
} from "@nmi-agro/fdm-core"
import { useState } from "react"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  NavLink,
  redirect,
  useFetcher,
  useLoaderData,
} from "react-router"
import { dataWithSuccess, dataWithWarning } from "remix-toast"
import { PlanNextStepFooter } from "~/components/blocks/plan-next/step-footer"
import {
  getPlanNextHandle,
  getPlanNextMeta,
  getPlanNextStep,
} from "~/components/blocks/plan-next/steps"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { getSession } from "~/lib/auth.server"
import { getTimeframeForYears } from "~/lib/calendar"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { formatHa } from "~/lib/format"
import { getPlanYear } from "~/lib/season-plan.server"

export const handle = getPlanNextHandle("fields")

export const meta = () => getPlanNextMeta("fields")

/**
 * Returns whether an end date is 31 December of the year before the planned year: the end date
 * the wizard sets when a field or measure is no longer available.
 */
function isEndedByPlan(end: Date | null | undefined, year: number): boolean {
  return !!end && toFdmDateString(adjustEndDateAtYearStart(end)) === `${year - 1}-12-31`
}

/** What happens with a field in the target year. */
type FieldChoice = "keep" | "drop"

/** A field as shown in the step. */
type PlanFieldRow = {
  b_id: string
  b_name: string
  b_area: number | null
  status: "kept" | "new" | "dropped"
  /** Last day of use (YYYY-MM-DD), or `null`. */
  b_end: string | null
  current: string | null
  continuing: boolean
  /** Whether data is recorded for the target year that would fall outside the field period. */
  targetYearData: boolean
  /** Number of ongoing measures. */
  measures: number
  /** Whether the field ends on 31 December of the year before, so the drop can be undone. */
  endedByPlan: boolean
}

/** Loads the fields of the year before and of the target year with their status. */
export async function loader({ request, params, url }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400, statusText: "Farm ID is required" })
    }
    const year = getPlanYear(params)
    if (year === null) {
      return redirect(`/farm/${b_id_farm}`)
    }
    const session = await getSession(request)

    const [proposal, fields, canWrite] = await Promise.all([
      getSeasonPlanProposal(fdm, session.principal_id, b_id_farm, year),
      getFields(fdm, session.principal_id, b_id_farm, getTimeframeForYears(year - 1, year)),
      checkPermission(fdm, "farm", "write", b_id_farm, session.principal_id, url.pathname, false),
    ])
    const fieldById = new Map(fields.map((field) => [field.b_id, field]))

    const rows: PlanFieldRow[] = [
      ...proposal.fields.map((field): PlanFieldRow => {
        const details = fieldById.get(field.b_id)
        const b_end = details?.b_end ? toFdmDateString(details.b_end) : null
        return {
          b_id: field.b_id,
          b_name: field.b_name,
          b_area: details?.b_area ?? null,
          status: field.status,
          b_end,
          current: field.current?.b_lu_name ?? null,
          continuing: field.continuing,
          targetYearData:
            (field.current !== null && !field.continuing) || field.existingApplications > 0,
          measures: field.measures.ongoing.length,
          endedByPlan: false,
        }
      }),
      ...proposal.droppedFields.map((field): PlanFieldRow => {
        const details = fieldById.get(field.b_id)
        return {
          b_id: field.b_id,
          b_name: field.b_name,
          b_area: details?.b_area ?? null,
          status: "dropped",
          b_end: details?.b_end ? toFdmDateString(details.b_end) : null,
          current: null,
          continuing: false,
          targetYearData: false,
          measures: 0,
          endedByPlan: isEndedByPlan(details?.b_end, year),
        }
      }),
    ]

    return { b_id_farm, year, rows, canWrite }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/**
 * Saves what happens with a field in the target year:
 * - `keep`: undoes `drop`. Only a field that ends on 31 December of the year before gets its end
 *   date cleared; an end date on another day was set outside the planning and stays. Measures are
 *   not reopened: one that ends on that day may have ended there on purpose, so they are renewed
 *   at Maatregelen.
 * - `drop`: the field is not available in the target year; it ends on 31 December of the year
 *   before and its ongoing measures end on the same day. Data of earlier years stays.
 */
export async function action({ request, params, url }: ActionFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400, statusText: "Farm ID is required" })
    }
    const year = getPlanYear(params)
    if (year === null) {
      throw data("Ongeldig jaar", { status: 400, statusText: "Ongeldig jaar" })
    }
    const session = await getSession(request)
    const canWrite = await checkPermission(
      fdm,
      "farm",
      "write",
      b_id_farm,
      session.principal_id,
      url.pathname,
      false,
    )
    if (!canWrite) {
      throw data("Je hebt geen schrijfrechten op dit bedrijf.", { status: 403 })
    }

    const formData = await request.formData()
    const intent = formData.get("intent")
    const b_id = formData.get("b_id")
    if (intent !== "set_field_choice" || typeof b_id !== "string") {
      throw data("Ongeldige actie", { status: 400 })
    }
    const choice = formData.get("choice")
    if (choice !== "keep" && choice !== "drop") {
      throw data("Ongeldige keuze", { status: 400 })
    }

    // Only fields of this farm that are active in the target year or the year before
    const proposal = await getSeasonPlanProposal(fdm, session.principal_id, b_id_farm, year)
    const field =
      proposal.fields.find((f) => f.b_id === b_id) ??
      proposal.droppedFields.find((f) => f.b_id === b_id)
    if (!field) {
      throw data("Perceel niet gevonden", { status: 404 })
    }

    if (choice === "keep") {
      const [details, measures] = await Promise.all([
        getField(fdm, session.principal_id, b_id),
        getMeasures(fdm, session.principal_id, b_id),
      ])
      if (!isEndedByPlan(details.b_end, year)) {
        return dataWithWarning(
          null,
          `De einddatum van ${field.b_name} is buiten de planning vastgelegd. Pas die aan bij het perceel.`,
        )
      }
      await updateField(
        fdm,
        session.principal_id,
        b_id,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        null,
      )
      // The measures stay as they are: a measure that ends on 31 December may have ended there on
      // purpose, so the user renews them at Maatregelen, where they are listed as expired
      const ended = measures.filter((measure) => isEndedByPlan(measure.m_end, year)).length
      return dataWithSuccess(
        null,
        `${field.b_name} blijft in gebruik in ${year}.${ended > 0 ? ` ${ended} ${ended === 1 ? "maatregel eindigde" : "maatregelen eindigden"} op 31 december ${year - 1}; verleng ${ended === 1 ? "die" : "ze"} in de stap Maatregelen.` : ""}`,
      )
    }

    // drop: only fields that were already in use in the year before
    if ("status" in field && field.status === "new") {
      return dataWithWarning(null, "Een nieuw perceel kan niet vóór het plan-jaar eindigen.")
    }
    const endOfPrevious = startOfDayInFdmTimeZone(year - 1, 12, 31)
    // End the field and its ongoing measures together, or not at all. A measure that starts after
    // the end is left for the user to review at Maatregelen.
    const { closed, startingAfterEnd } = await fdm.transaction(async (tx) => {
      const end = adjustEndDateAtYearStart(endOfPrevious).getTime()
      const measures = await getMeasures(tx, session.principal_id, b_id)
      const closed: string[] = []
      const startingAfterEnd: string[] = []
      for (const measure of measures) {
        if (measure.m_end && adjustEndDateAtYearStart(measure.m_end).getTime() <= end) continue
        if (measure.m_start && measure.m_start.getTime() > end) {
          startingAfterEnd.push(measure.b_id_measure)
          continue
        }
        await updateMeasure(
          tx,
          session.principal_id,
          measure.b_id_measure,
          undefined,
          endOfPrevious,
        )
        closed.push(measure.b_id_measure)
      }
      await updateField(
        tx,
        session.principal_id,
        b_id,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        endOfPrevious,
      )
      return { closed, startingAfterEnd }
    })
    if (startingAfterEnd.length > 0) {
      return dataWithWarning(
        null,
        `${field.b_name} is niet meer beschikbaar in ${year}. ${startingAfterEnd.length} ${startingAfterEnd.length === 1 ? "maatregel begint" : "maatregelen beginnen"} na 31 december ${year - 1}; controleer ze bij Maatregelen.`,
      )
    }
    return dataWithSuccess(
      null,
      `${field.b_name} is niet meer beschikbaar in ${year}.${closed.length > 0 ? ` ${closed.length} lopende ${closed.length === 1 ? "maatregel is" : "maatregelen zijn"} beëindigd per 31 december ${year - 1}.` : ""}`,
    )
  } catch (error) {
    return handleActionError(error)
  }
}

/** Returns the text of the confirmation to make a field unavailable in the target year. */
function getDropDescription(row: PlanFieldRow, year: number): string {
  const parts = [`Het perceel eindigt op 31 december ${year - 1}.`]
  if (row.measures > 0) {
    parts.push(
      `${row.measures} lopende ${row.measures === 1 ? "maatregel wordt" : "maatregelen worden"} op dezelfde dag beëindigd.`,
    )
  }
  if (row.targetYearData) {
    parts.push(
      `Er zijn al gegevens voor ${year} vastgelegd op dit perceel; die vallen daarna buiten de periode van het perceel.`,
    )
  }
  parts.push("Gegevens van eerdere jaren blijven bewaard.")
  return parts.join(" ")
}

/** Formats an area in hectares. */
function formatArea(b_area: number | null): string {
  if (b_area === null) return "–"
  return `${formatHa(b_area)} ha`
}

/** Step 2: keep, drop or add fields for the target year. */
export default function PlanNextFields() {
  const { b_id_farm, year, rows, canWrite } = useLoaderData<typeof loader>()
  const step = getPlanNextStep("fields")
  const kept = rows.filter((row) => row.status !== "dropped")

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{step.title}</h2>
        <p className="text-muted-foreground text-sm">{step.description}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Percelen in {year}</CardTitle>
          <CardDescription>
            Percelen lopen door, tenzij je aangeeft dat ze niet meer beschikbaar zijn (bijvoorbeeld
            omdat de pacht stopt). Een perceel dat niet meer beschikbaar is, eindigt op 31 december{" "}
            {year - 1}; lopende maatregelen eindigen dan ook. Gegevens van eerdere jaren blijven
            bewaard.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Er zijn nog geen percelen. Voeg hieronder percelen toe.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Perceel</TableHead>
                  <TableHead className="hidden md:table-cell">Oppervlakte</TableHead>
                  <TableHead className="hidden md:table-cell">Status</TableHead>
                  <TableHead className="text-right">In {year}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <FieldRow key={row.b_id} row={row} year={year} canWrite={canWrite} />
                ))}
              </TableBody>
            </Table>
          )}
          <p className="text-muted-foreground mt-4 text-sm">
            {`${kept.length} ${kept.length === 1 ? "perceel" : "percelen"} in gebruik in ${year}.`}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Nieuwe percelen</CardTitle>
          <CardDescription>
            Ga je in {year} nieuwe percelen gebruiken, bijvoorbeeld door pacht? Voeg ze toe voor{" "}
            {year}; ze beginnen op 1 januari {year} en verschijnen daarna hier als nieuw perceel.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {canWrite ? (
            <>
              <NavLink
                to={`/farm/${b_id_farm}/${year}/field/new`}
                className={buttonVariants({ variant: "outline" })}
              >
                <span>Kies op de kaart</span>
              </NavLink>
              <NavLink
                to={`/farm/${b_id_farm}/${year}/rvo`}
                className={buttonVariants({ variant: "outline" })}
              >
                <span>Ophalen bij RVO</span>
              </NavLink>
              <NavLink
                to={`/farm/${b_id_farm}/${year}/upload`}
                className={buttonVariants({ variant: "outline" })}
              >
                <span>Shapefile uploaden</span>
              </NavLink>
            </>
          ) : (
            <p className="text-muted-foreground text-sm">
              Je hebt geen schrijfrechten om percelen toe te voegen.
            </p>
          )}
        </CardContent>
      </Card>

      <PlanNextStepFooter b_id_farm={b_id_farm} calendar={String(year)} step="fields" />
    </div>
  )
}

/** A field with its status and the buttons to change it. */
function FieldRow({ row, year, canWrite }: { row: PlanFieldRow; year: number; canWrite: boolean }) {
  const fetcher = useFetcher()
  const [confirmDrop, setConfirmDrop] = useState(false)
  const isBusy = fetcher.state !== "idle"

  /** Submits the choice for this field. */
  const submit = (value: FieldChoice) => {
    void fetcher.submit(
      { intent: "set_field_choice", b_id: row.b_id, choice: value },
      { method: "post" },
    )
  }

  const statusLabel =
    row.status === "new" ? "Nieuw" : row.status === "dropped" ? "Niet beschikbaar" : "Loopt door"

  return (
    <TableRow>
      <TableCell className="font-medium">
        <div className="flex flex-col">
          <span className="whitespace-nowrap">{row.b_name}</span>
          {row.current ? (
            <span className="text-muted-foreground text-xs">{row.current}</span>
          ) : null}
          <span className="text-muted-foreground text-xs font-normal md:hidden">
            {formatArea(row.b_area)}
          </span>
          <Badge
            key={`${statusLabel}-compact`}
            variant={row.status === "dropped" ? "outline" : "secondary"}
            className="mt-1 md:hidden"
          >
            {statusLabel}
          </Badge>
        </div>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <span>{formatArea(row.b_area)}</span>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <Badge key={statusLabel} variant={row.status === "dropped" ? "outline" : "secondary"}>
          {statusLabel}
        </Badge>
      </TableCell>
      <TableCell className="text-right">
        <div className="flex flex-wrap justify-end gap-2">
          {row.status === "dropped"
            ? row.endedByPlan && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canWrite || isBusy}
                  onClick={() => submit("keep")}
                >
                  <span>Toch behouden</span>
                </Button>
              )
            : row.status === "kept" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canWrite || isBusy}
                  onClick={() => setConfirmDrop(true)}
                >
                  <span>Niet beschikbaar</span>
                </Button>
              )}
        </div>
        <AlertDialog open={confirmDrop} onOpenChange={setConfirmDrop}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{`${row.b_name} niet meer beschikbaar in ${year}?`}</AlertDialogTitle>
              <AlertDialogDescription>{getDropDescription(row, year)}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuleren</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setConfirmDrop(false)
                  submit("drop")
                }}
              >
                Niet beschikbaar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </TableCell>
    </TableRow>
  )
}
