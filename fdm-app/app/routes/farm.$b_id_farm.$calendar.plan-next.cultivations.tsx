import { getSeasonPlanProposal, type SeasonPlanFieldType } from "@nmi-agro/fdm-calculator"
import {
  addCultivation,
  checkPermission,
  getDefaultDatesOfCultivation,
  removeCultivation,
  startOfDayInFdmTimeZone,
  updateCultivation,
} from "@nmi-agro/fdm-core"
import { addDays } from "date-fns"
import { useState } from "react"
import {
  type ActionFunctionArgs,
  data,
  Form,
  type LoaderFunctionArgs,
  redirect,
  useLoaderData,
  useNavigation,
  useSearchParams,
  useSubmit,
} from "react-router"
import { dataWithError, dataWithWarning, redirectWithSuccess } from "remix-toast"
import { CropPicker, type CropOption } from "~/components/blocks/plan-next/crop-picker"
import { getFieldTypeLabel } from "~/components/blocks/plan-next/format"
import { PlanNextStepFooter } from "~/components/blocks/plan-next/step-footer"
import {
  getPlanNextHandle,
  getPlanNextMeta,
  getPlanNextPath,
  getPlanNextStep,
} from "~/components/blocks/plan-next/steps"
import { PeriodDateField } from "~/components/custom/period-date-field"
import { useUnsavedChangesGuard } from "~/components/custom/use-unsaved-changes-guard"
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
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { getSession } from "~/lib/auth.server"
import { handleActionError, handleLoaderError, reportError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  getCultivationCatalogueForPlanYear,
  getPlanYear,
  parseFormDate,
} from "~/lib/season-plan.server"

export const handle = getPlanNextHandle("cultivations")

export const meta = () => getPlanNextMeta("cultivations")

/** Prefix of the search parameters with the source year chosen per field. */
const SOURCE_PARAM_PREFIX = "source."

/** A field as shown in the step. */
type PlanCultivationRow = {
  b_id: string
  b_name: string
  status: "kept" | "new"
  fieldType: SeasonPlanFieldType
  sequenceCycle: number | null
  sourceYear: number | null
  availableSourceYears: number[]
  history: { year: number; b_lu_name: string }[]
  current: { b_lu: string; b_lu_catalogue: string; b_lu_name: string } | null
  continuing: boolean
  suggested: { b_lu_catalogue: string; b_lu_name: string } | null
  sequenceWarnings: { minYearsBetween: number; lastYear: number }[]
}

/** Reads the source years chosen per field from the search parameters. */
function getSourceYears(searchParams: URLSearchParams): Map<string, number> {
  const sourceYears = new Map<string, number>()
  for (const [key, value] of searchParams) {
    if (key.startsWith(SOURCE_PARAM_PREFIX) && /^\d{4}$/.test(value)) {
      sourceYears.set(key.slice(SOURCE_PARAM_PREFIX.length), Number(value))
    }
  }
  return sourceYears
}

/** Loads the proposal per field and the cultivations that can be chosen in the target year. */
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

    const [proposal, catalogue, canWrite] = await Promise.all([
      getSeasonPlanProposal(
        fdm,
        session.principal_id,
        b_id_farm,
        year,
        getSourceYears(url.searchParams),
      ),
      getCultivationCatalogueForPlanYear(fdm, session.principal_id, b_id_farm, year),
      checkPermission(fdm, "farm", "write", b_id_farm, session.principal_id, url.pathname, false),
    ])

    const rows: PlanCultivationRow[] = proposal.fields.map((field) => ({
      b_id: field.b_id,
      b_name: field.b_name,
      status: field.status === "new" ? "new" : "kept",
      fieldType: field.fieldType,
      sequenceCycle: field.sequenceCycle,
      sourceYear: field.sourceYear,
      availableSourceYears: field.availableSourceYears,
      history: field.history.slice(-3).map((entry) => ({
        year: entry.year,
        b_lu_name: entry.b_lu_name,
      })),
      current: field.current
        ? {
            b_lu: field.current.b_lu,
            b_lu_catalogue: field.current.b_lu_catalogue,
            b_lu_name: field.current.b_lu_name,
          }
        : null,
      continuing: field.continuing,
      suggested: field.suggested
        ? { b_lu_catalogue: field.suggested.b_lu_catalogue, b_lu_name: field.suggested.b_lu_name }
        : null,
      sequenceWarnings: field.sequenceWarnings.map((warning) => ({
        minYearsBetween: warning.minYearsBetween,
        lastYear: warning.lastYear,
      })),
    }))

    const options: CropOption[] = catalogue.map((entry) => ({
      value: entry.b_lu_catalogue,
      label: entry.b_lu_name,
    }))

    return { b_id_farm, year, rows, options, canWrite }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/**
 * Saves the main cultivation of each field for the target year:
 * - a field without a main cultivation gets the chosen cultivation with its default dates;
 * - a recorded cultivation of the target year can be replaced by another one;
 * - a continuing cultivation (such as grassland) can be ended on a date and replaced.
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
    if (formData.get("intent") !== "save_cultivations") {
      throw data("Ongeldige actie", { status: 400 })
    }

    const proposal = await getSeasonPlanProposal(fdm, session.principal_id, b_id_farm, year)
    const failed: string[] = []
    let saved = 0

    // A continuing cultivation may end after the main crop period of the year before (15 July),
    // so earlier seasons keep their main crop, and no later than the end of the planned year
    const earliestEnd = startOfDayInFdmTimeZone(year - 1, 7, 16)
    const latestEnd = startOfDayInFdmTimeZone(year, 12, 31)
    for (const field of proposal.fields) {
      if (!field.continuing || formData.get(`mode.${field.b_id}`) !== "replace") continue
      const end = parseFormDate(formData.get(`end.${field.b_id}`))
      if (end && (end < earliestEnd || end > latestEnd)) {
        return dataWithWarning(
          null,
          `Kies voor ${field.b_name} een laatste dag tussen 16 juli ${year - 1} en 31 december ${year}. Er is niets opgeslagen.`,
        )
      }
    }

    for (const field of proposal.fields) {
      const crop = formData.get(`crop.${field.b_id}`)
      const mode = formData.get(`mode.${field.b_id}`)
      if (typeof crop !== "string" || crop === "") continue

      try {
        if (!field.current) {
          const dates = await getDefaultDatesOfCultivation(
            fdm,
            session.principal_id,
            b_id_farm,
            crop,
            year,
          )
          await addCultivation(
            fdm,
            session.principal_id,
            crop,
            field.b_id,
            dates.b_lu_start,
            dates.b_lu_end,
          )
          saved++
          continue
        }

        if (mode !== "replace") continue

        const dates = await getDefaultDatesOfCultivation(
          fdm,
          session.principal_id,
          b_id_farm,
          crop,
          year,
        )

        if (field.continuing) {
          // End the continuing cultivation on the chosen date, or the day before the new one starts
          const b_lu_end_current =
            parseFormDate(formData.get(`end.${field.b_id}`)) ?? addDays(dates.b_lu_start, -1)
          const b_lu_start =
            dates.b_lu_start.getTime() > b_lu_end_current.getTime()
              ? dates.b_lu_start
              : addDays(b_lu_end_current, 1)
          const b_lu_end =
            dates.b_lu_end && dates.b_lu_end.getTime() > b_lu_start.getTime()
              ? dates.b_lu_end
              : undefined
          const current = field.current
          // End the old cultivation and add the new one together, or not at all
          await fdm.transaction(async (tx) => {
            await updateCultivation(
              tx,
              session.principal_id,
              current.b_lu,
              undefined,
              undefined,
              b_lu_end_current,
            )
            await addCultivation(tx, session.principal_id, crop, field.b_id, b_lu_start, b_lu_end)
          })
          saved++
          continue
        }

        if (crop === field.current.b_lu_catalogue) continue
        const current = field.current
        // Replace the cultivation together with adding the new one, or not at all
        await fdm.transaction(async (tx) => {
          await removeCultivation(tx, session.principal_id, current.b_lu)
          await addCultivation(
            tx,
            session.principal_id,
            crop,
            field.b_id,
            dates.b_lu_start,
            dates.b_lu_end,
          )
        })
        saved++
      } catch (error) {
        reportError(
          error,
          { page: "farm/{b_id_farm}/{calendar}/plan-next/cultivations", scope: "action" },
          { b_id_farm, b_id: field.b_id },
        )
        failed.push(field.b_name)
      }
    }

    if (failed.length > 0) {
      return dataWithError(
        null,
        `${saved} ${saved === 1 ? "gewas is" : "gewassen zijn"} opgeslagen. Niet gelukt voor: ${failed.join(", ")}. Controleer de datums en probeer het opnieuw.`,
      )
    }
    return redirectWithSuccess(
      getPlanNextPath(b_id_farm, year, "catch_crops"),
      saved > 0
        ? `${saved} ${saved === 1 ? "gewas is" : "gewassen zijn"} opgeslagen voor ${year}.`
        : "Er waren geen wijzigingen om op te slaan.",
    )
  } catch (error) {
    return handleActionError(error)
  }
}

/** Step 3: the main cultivation of each field in the target year. */
export default function PlanNextCultivations() {
  const { b_id_farm, year, rows, options, canWrite } = useLoaderData<typeof loader>()
  const navigation = useNavigation()
  const step = getPlanNextStep("cultivations")
  const isSaving = navigation.state === "submitting"
  const submit = useSubmit()
  const [pendingForm, setPendingForm] = useState<HTMLFormElement | null>(null)
  const [replacedNames, setReplacedNames] = useState<string[]>([])
  const [dirty, setDirty] = useState(false)
  const markDirty = () => setDirty(true)
  const unsavedDialog = useUnsavedChangesGuard(
    dirty && navigation.state === "idle",
    "Je gekozen gewassen zijn nog niet opgeslagen. Als je deze stap verlaat, gaan ze verloren.",
  )

  /** Asks for confirmation first when a recorded crop, and its harvests, would be replaced. */
  const confirmReplacements = (event: React.FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget
    const names = Array.from(form.querySelectorAll<HTMLInputElement>("input[data-replaces]")).map(
      (input) => input.dataset.replaces ?? "",
    )
    if (names.length === 0) return
    event.preventDefault()
    setReplacedNames(names)
    setPendingForm(form)
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{step.title}</h2>
        <p className="text-muted-foreground text-sm">{step.description}</p>
      </div>

      {unsavedDialog}

      <AlertDialog
        open={pendingForm !== null}
        onOpenChange={(open) => {
          if (!open) setPendingForm(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Gewassen en oogsten vervangen?</AlertDialogTitle>
            <AlertDialogDescription>
              {`Op ${replacedNames.join(", ")} wordt het vastgelegde gewas van ${year} vervangen. De oogsten van dat gewas worden verwijderd. Dit kun je niet ongedaan maken.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuleren</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingForm) void submit(pendingForm)
                setPendingForm(null)
              }}
            >
              Vervangen en opslaan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Form method="post" className="space-y-6" onSubmit={confirmReplacements}>
        <input type="hidden" name="intent" value="save_cultivations" />
        <Card>
          <CardHeader>
            <CardTitle>Hoofdteelt {year}</CardTitle>
            <CardDescription>
              Het voorstel gaat uit van het uitgangsjaar van het perceel: vorig jaar bij doorlopende
              teelten, het jaar dat in de vruchtwisseling terugkomt bij rotatiepercelen. Kies een
              ander uitgangsjaar om het voorstel aan te passen. Doorlopende teelten, zoals grasland,
              kun je beëindigen en vervangen door een ander gewas. Zaai- en oogstdata worden de
              standaarddata in {year}; je kunt ze daarna in het bouwplan aanpassen. Bij Opslaan en
              verder worden de gekozen en voorgestelde gewassen opgeslagen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {rows.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Er zijn geen percelen in gebruik in {year}. Voeg percelen toe in de stap Percelen.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Perceel</TableHead>
                    <TableHead className="hidden md:table-cell">Vorige jaren</TableHead>
                    <TableHead>Uitgangsjaar</TableHead>
                    <TableHead className="min-w-52 md:min-w-72">Hoofdteelt {year}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <CultivationRow
                      key={`${row.b_id}-${row.sourceYear ?? "none"}`}
                      row={row}
                      year={year}
                      options={options}
                      canWrite={canWrite}
                      onEdit={markDirty}
                    />
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <PlanNextStepFooter
          b_id_farm={b_id_farm}
          calendar={String(year)}
          step="cultivations"
          primary={
            canWrite ? (
              <Button type="submit" disabled={isSaving}>
                <span key={isSaving ? "saving" : "idle"}>
                  {isSaving ? "Opslaan..." : "Opslaan en verder"}
                </span>
              </Button>
            ) : undefined
          }
        />
      </Form>
    </div>
  )
}

/** A field with its history, source year and the main cultivation for the target year. */
function CultivationRow({
  row,
  year,
  options,
  canWrite,
  onEdit,
}: {
  row: PlanCultivationRow
  year: number
  options: CropOption[]
  canWrite: boolean
  onEdit: () => void
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [replace, setReplace] = useState(false)
  const [end, setEnd] = useState("")

  /** Shows the proposal of another source year for this field. */
  const changeSourceYear = (value: string | null) => {
    if (value === null) return
    const next = new URLSearchParams(searchParams)
    next.set(`${SOURCE_PARAM_PREFIX}${row.b_id}`, value)
    setSearchParams(next, { preventScrollReset: true, replace: true })
  }

  return (
    <TableRow className="align-top">
      <TableCell className="font-medium">
        <div className="flex flex-col gap-1">
          <span className="whitespace-nowrap">{row.b_name}</span>
          <span className="text-muted-foreground text-xs">
            {getFieldTypeLabel(row.fieldType, row.sequenceCycle, row.continuing)}
          </span>
          {row.history.length > 0 ? (
            <span className="text-muted-foreground text-xs font-normal md:hidden">
              {row.history.map((entry) => `${entry.year}: ${entry.b_lu_name}`).join(" · ")}
            </span>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
        {row.history.length > 0 ? (
          <span>{row.history.map((entry) => `${entry.year}: ${entry.b_lu_name}`).join(" · ")}</span>
        ) : (
          <span>Geen gegevens</span>
        )}
      </TableCell>
      <TableCell>
        {row.availableSourceYears.length > 0 ? (
          <Select
            value={row.sourceYear ? String(row.sourceYear) : null}
            onValueChange={changeSourceYear}
          >
            <SelectTrigger className="w-28" aria-label={`Uitgangsjaar van ${row.b_name}`}>
              <SelectValue placeholder="–" />
            </SelectTrigger>
            <SelectContent>
              {row.availableSourceYears.map((option) => (
                <SelectItem key={option} value={String(option)}>
                  {String(option)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="text-muted-foreground">–</span>
        )}
      </TableCell>
      <TableCell>
        <div className="flex flex-col gap-2">
          {row.current ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span>{row.current.b_lu_name}</span>
                <Badge
                  key={row.continuing ? "continuing" : "recorded"}
                  variant={row.continuing ? "outline" : "secondary"}
                >
                  {row.continuing ? "Loopt door" : "Vastgelegd"}
                </Badge>
                {canWrite ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setReplace((value) => !value)
                      onEdit()
                    }}
                  >
                    <span key={replace ? "cancel" : "change"}>
                      {replace ? "Annuleren" : row.continuing ? "Beëindigen" : "Wijzigen"}
                    </span>
                  </Button>
                ) : null}
              </div>
              {replace ? (
                <div className="bg-muted/40 flex flex-col gap-2 rounded-md p-3">
                  <input
                    type="hidden"
                    name={`mode.${row.b_id}`}
                    value="replace"
                    data-replaces={row.continuing ? undefined : row.b_name}
                  />
                  {row.continuing ? (
                    <div className="sm:w-64">
                      <PeriodDateField
                        label={`Laatste dag van ${row.current.b_lu_name}`}
                        name={`end.${row.b_id}`}
                        value={end}
                        onChange={(value) => {
                          setEnd(value)
                          onEdit()
                        }}
                        description={`Tussen 16 juli ${year - 1} en 31 december ${year}. Leeg laten: de dag vóór de zaaidatum van het nieuwe gewas.`}
                      />
                    </div>
                  ) : (
                    <span className="text-sm">
                      {`${row.current.b_lu_name} wordt vervangen; de oogsten ervan worden verwijderd.`}
                    </span>
                  )}
                  <CropPicker
                    name={`crop.${row.b_id}`}
                    options={options}
                    defaultValue={
                      row.suggested && row.suggested.b_lu_catalogue !== row.current.b_lu_catalogue
                        ? row.suggested.b_lu_catalogue
                        : null
                    }
                    placeholder="Kies het nieuwe gewas"
                    label={`Nieuw gewas voor ${row.b_name}`}
                    onChange={onEdit}
                  />
                </div>
              ) : null}
            </>
          ) : (
            <>
              <CropPicker
                name={`crop.${row.b_id}`}
                options={options}
                defaultValue={row.suggested?.b_lu_catalogue ?? null}
                disabled={!canWrite}
                label={`Hoofdteelt ${year} voor ${row.b_name}`}
                onChange={onEdit}
              />
              {row.suggested ? (
                <span className="text-muted-foreground text-xs">
                  {`Voorstel op basis van ${row.sourceYear}: ${row.suggested.b_lu_name}`}
                </span>
              ) : (
                <span className="text-muted-foreground text-xs">
                  Geen voorstel; kies zelf een gewas.
                </span>
              )}
            </>
          )}
          {row.sequenceWarnings.map((warning) => (
            <span
              key={`${warning.lastYear}-${warning.minYearsBetween}`}
              className="text-xs text-amber-700 dark:text-amber-400"
            >
              {`Rotatieadvies: dit gewastype hooguit 1 op ${warning.minYearsBetween} jaar (laatst in ${warning.lastYear}).`}
            </span>
          ))}
        </div>
      </TableCell>
    </TableRow>
  )
}
