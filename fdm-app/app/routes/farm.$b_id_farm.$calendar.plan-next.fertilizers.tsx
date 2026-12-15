import { getSeasonPlanProposal } from "@nmi-agro/fdm-calculator"
import {
  checkPermission,
  getFertilizerApplicationsForFarm,
  getFields,
  toFdmDateString,
} from "@nmi-agro/fdm-core"
import { Suspense, useState } from "react"
import {
  type ActionFunctionArgs,
  Await,
  data,
  Form,
  type LoaderFunctionArgs,
  NavLink,
  redirect,
  useLoaderData,
  useNavigation,
} from "react-router"
import { dataWithError, redirectWithSuccess } from "remix-toast"
import { PlanNextNorms } from "~/components/blocks/plan-next/season-norms"
import { PlanNextStepFooter } from "~/components/blocks/plan-next/step-footer"
import {
  getPlanNextHandle,
  getPlanNextMeta,
  getPlanNextPath,
  getPlanNextStep,
} from "~/components/blocks/plan-next/steps"
import { useUnsavedChangesGuard } from "~/components/custom/use-unsaved-changes-guard"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button, buttonVariants } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { getSession } from "~/lib/auth.server"
import { getTimeframeForYears } from "~/lib/calendar"
import { handleActionError, handleLoaderError, reportError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { formatBalanceValue } from "~/lib/format"
import { formatLongDate } from "~/lib/mineralization"
import { startFarmNutrientAdviceRows } from "~/lib/nutrient-advice.server"
import {
  copyFertilizerApplicationsToYear,
  getPlanYear,
  getProvisionalNormsBase,
  getSeasonPlanNorms,
} from "~/lib/season-plan.server"

export const handle = getPlanNextHandle("fertilizers")

export const meta = () => getPlanNextMeta("fertilizers")

/** Number of earlier years whose fertilizer applications can be copied. */
const COPY_HISTORY_YEARS = 6

/** A fertilizer application as shown in the step. */
type ApplicationItem = {
  p_app_id: string
  p_name_nl: string
  /** Amount in the unit of the fertilizer, or `null`. */
  amount: number | null
  unit: string
  /** Date (YYYY-MM-DD). */
  date: string
}

/** A field with its fertilizer plan as shown in the step. */
type FertilizerRow = {
  b_id: string
  b_name: string
  mainCrop: string | null
  /** Applications already recorded for the target year. */
  existing: ApplicationItem[]
  /** Applications proposed for copying, with the dates of the target year. */
  template: {
    b_id: string
    b_name: string
    year: number
    sameField: boolean
    applications: ApplicationItem[]
  } | null
  /** Whether the remaining nutrient advice is shown: no template and nothing recorded yet. */
  showAdvice: boolean
}

/** The remaining nutrient advice of a field (kg/ha), or an error. */
type AdviceItem = {
  b_id: string
  error: boolean
  N?: number
  P?: number
  K?: number
}

/** Returns the advice that is not yet covered by the applied dose (kg/ha). */
function getRemaining(value: { filling: number; advice: number } | undefined): number | undefined {
  return value ? Math.max(value.advice - value.filling, 0) : undefined
}

/**
 * Loads per field the fertilizer applications of the target year, the applications proposed for
 * copying, the remaining nutrient advice for fields without a proposal, and the filling of the
 * legal norms of the farm.
 */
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
    const calendar = String(year)
    const targetTimeframe = getTimeframeForYears(year, year)

    const [proposal, fields, applicationsByField, canWrite] = await Promise.all([
      getSeasonPlanProposal(fdm, session.principal_id, b_id_farm, year),
      getFields(fdm, session.principal_id, b_id_farm, targetTimeframe),
      getFertilizerApplicationsForFarm(
        fdm,
        session.principal_id,
        b_id_farm,
        getTimeframeForYears(year - COPY_HISTORY_YEARS, year),
      ),
      checkPermission(fdm, "farm", "write", b_id_farm, session.principal_id, url.pathname, false),
    ])
    const fieldById = new Map(fields.map((field) => [field.b_id, field]))
    const applicationById = new Map(
      [...applicationsByField.values()]
        .flat()
        .map((application) => [application.p_app_id, application]),
    )
    const nameById = new Map(proposal.fields.map((field) => [field.b_id, field.b_name]))

    /** Reduces an application to what the step shows, with an optional other date. */
    const toItem = (p_app_id: string, date?: Date): ApplicationItem | null => {
      const application = applicationById.get(p_app_id)
      if (!application) return null
      return {
        p_app_id,
        p_name_nl: application.p_name_nl ?? "Onbekende meststof",
        amount: application.p_app_amount_display,
        unit: application.p_app_amount_unit,
        date: toFdmDateString(date ?? application.p_app_date),
      }
    }

    const planFields = proposal.fields.filter((field) => !fieldById.get(field.b_id)?.b_bufferstrip)

    // Remaining nutrient advice for fields without a proposal and without applications. It calls
    // an external API, so it is streamed to the page instead of awaited here.
    const adviceFieldIds = new Set(
      planFields
        .filter((field) => !field.fertilizerTemplate && field.existingApplications === 0)
        .map((field) => field.b_id),
    )
    const advice: Promise<AdviceItem[]> = Promise.all(
      startFarmNutrientAdviceRows(
        { principal_id: session.principal_id, b_id_farm, calendar, timeframe: targetTimeframe },
        fields.filter((field) => adviceFieldIds.has(field.b_id)),
      ),
    ).then((adviceRows) =>
      adviceRows.map((row) => ({
        b_id: row.b_id,
        error: row.errorMessage !== undefined,
        N: getRemaining(row.values.N),
        P: getRemaining(row.values.P),
        K: getRemaining(row.values.K),
      })),
    )

    const rows: FertilizerRow[] = planFields.map((field) => {
      const existing = (applicationsByField.get(field.b_id) ?? [])
        // Only the applications of the planned year (calendar date in Europe/Amsterdam)
        .filter((application) => toFdmDateString(application.p_app_date).startsWith(`${year}-`))
        .sort((a, b) => a.p_app_date.getTime() - b.p_app_date.getTime())
        .flatMap((application) => toItem(application.p_app_id) ?? [])
      const template = field.fertilizerTemplate
      return {
        b_id: field.b_id,
        b_name: field.b_name,
        mainCrop: field.current?.b_lu_name ?? null,
        existing,
        template: template
          ? {
              b_id: template.b_id,
              b_name: nameById.get(template.b_id) ?? fieldById.get(template.b_id)?.b_name ?? "",
              year: template.year,
              sameField: template.b_id === field.b_id,
              applications: template.applications.flatMap(
                (application) => toItem(application.p_app_id, application.p_app_date) ?? [],
              ),
            }
          : null,
        showAdvice: adviceFieldIds.has(field.b_id),
      }
    })

    // Filling of the usage norms of the farm (provisional for a year without published norms),
    // streamed to the page
    const norms = getSeasonPlanNorms(fdm, session.principal_id, b_id_farm, calendar, fields)

    return {
      b_id_farm,
      year,
      rows,
      advice,
      bufferstrips: proposal.fields.length - planFields.length,
      norms,
      provisionalBase: getProvisionalNormsBase(calendar),
      canWrite,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/**
 * Copies the proposed fertilizer applications to the target year for the selected fields:
 * the applications of the same field when its crop is unchanged, otherwise those of the most
 * recent field and year with the same crop.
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
    if (formData.get("intent") !== "copy_fertilizer_applications") {
      throw data("Ongeldige actie", { status: 400 })
    }

    // The proposal decides which applications of which field and year are copied, so only
    // applications of this farm can be copied
    const [proposal, applicationsByField] = await Promise.all([
      getSeasonPlanProposal(fdm, session.principal_id, b_id_farm, year),
      getFertilizerApplicationsForFarm(
        fdm,
        session.principal_id,
        b_id_farm,
        getTimeframeForYears(year - COPY_HISTORY_YEARS, year - 1),
      ),
    ])
    const applicationById = new Map(
      [...applicationsByField.values()]
        .flat()
        .map((application) => [application.p_app_id, application]),
    )

    const failed: string[] = []
    let copiedFields = 0
    let copiedApplications = 0
    for (const field of proposal.fields) {
      const template = field.fertilizerTemplate
      if (!template || formData.get(`copy.${field.b_id}`) !== "on") continue
      try {
        const added = await copyFertilizerApplicationsToYear(
          fdm,
          session.principal_id,
          field.b_id,
          template.applications.flatMap(
            (application) => applicationById.get(application.p_app_id) ?? [],
          ),
          year,
        )
        if (added > 0) copiedFields++
        copiedApplications += added
      } catch (error) {
        reportError(
          error,
          { page: "farm/{b_id_farm}/{calendar}/plan-next/fertilizers", scope: "action" },
          { b_id_farm, b_id: field.b_id },
        )
        failed.push(field.b_name)
      }
    }

    if (failed.length > 0) {
      return dataWithError(
        null,
        `Niet gelukt voor: ${failed.join(", ")}. De andere percelen zijn opgeslagen; probeer het opnieuw.`,
      )
    }
    return redirectWithSuccess(
      getPlanNextPath(b_id_farm, year, "harvests"),
      copiedApplications > 0
        ? `${copiedApplications} ${copiedApplications === 1 ? "bemesting" : "bemestingen"} overgenomen op ${copiedFields} ${copiedFields === 1 ? "perceel" : "percelen"}.`
        : "Er waren geen bemestingen om over te nemen.",
    )
  } catch (error) {
    return handleActionError(error)
  }
}

/** Formats an application as one line of text. */
function formatApplication(application: ApplicationItem): string {
  const amount =
    application.amount !== null
      ? `${formatBalanceValue(application.amount)} ${application.unit}`
      : ""
  return `${formatLongDate(application.date)} ·${application.p_name_nl}${amount ? ` · ${amount}` : ""}`
}

/** Step 6: the fertilizer plan of each field and the filling of the legal norms. */
export default function PlanNextFertilizers() {
  const { b_id_farm, year, rows, advice, bufferstrips, norms, provisionalBase, canWrite } =
    useLoaderData<typeof loader>()
  const navigation = useNavigation()
  const step = getPlanNextStep("fertilizers")
  const isSaving = navigation.state === "submitting"
  const [dirty, setDirty] = useState(false)
  const unsavedDialog = useUnsavedChangesGuard(
    dirty && navigation.state === "idle",
    "Je keuze welke bemestingen je overneemt is nog niet opgeslagen. Als je deze stap verlaat, gaat die verloren.",
  )

  return (
    <div className="space-y-6">
      {unsavedDialog}
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{step.title}</h2>
        <p className="text-muted-foreground text-sm">{step.description}</p>
      </div>

      <PlanNextNorms calendar={String(year)} provisionalBase={provisionalBase} norms={norms} />

      <Tabs defaultValue="previous">
        <TabsList>
          <TabsTrigger value="previous">Vorig jaar overnemen</TabsTrigger>
          <TabsTrigger value="gerrit">Gerrit</TabsTrigger>
        </TabsList>

        <TabsContent value="previous">
          <Form method="post" className="space-y-6">
            <input type="hidden" name="intent" value="copy_fertilizer_applications" />
            <Card>
              <CardHeader>
                <CardTitle>Bemesting per perceel</CardTitle>
                <CardDescription>{getIntroduction(year, bufferstrips)}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {rows.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Er zijn geen percelen in gebruik in {year}.
                  </p>
                ) : (
                  rows.map((row) => (
                    <FertilizerField
                      key={row.b_id}
                      row={row}
                      advice={advice}
                      b_id_farm={b_id_farm}
                      year={year}
                      canWrite={canWrite}
                      onEdit={() => setDirty(true)}
                    />
                  ))
                )}
              </CardContent>
            </Card>
            <PlanNextStepFooter
              b_id_farm={b_id_farm}
              calendar={String(year)}
              step="fertilizers"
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
        </TabsContent>

        <TabsContent value="gerrit">
          <Card>
            <CardHeader>
              <CardTitle>Bemestingsplan met Gerrit</CardTitle>
              <CardDescription>
                {`Gerrit, de AI-assistent, stelt een bemestingsplan voor ${year} op dat rekening houdt met het bemestingsadvies en de gebruiksnormen${provisionalBase ? ` (voorlopig de normen van ${provisionalBase})` : ""}. Dit kan enkele minuten duren. Na het toepassen kom je terug in deze stap.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert>
                <AlertTitle>{`Gerrit vervangt alle bemestingen van ${year}`}</AlertTitle>
                <AlertDescription>
                  Als je het plan van Gerrit toepast, worden alle bemestingen van dit jaar op dit
                  bedrijf vervangen, ook de bemestingen die je hier hebt overgenomen.
                </AlertDescription>
              </Alert>
              <NavLink
                to={`/farm/${b_id_farm}/${year}/gerrit?returnUrl=${encodeURIComponent(getPlanNextPath(b_id_farm, year, "fertilizers"))}`}
                className={buttonVariants()}
              >
                <span>{`Gerrit openen voor ${year}`}</span>
              </NavLink>
            </CardContent>
          </Card>
          <PlanNextStepFooter b_id_farm={b_id_farm} calendar={String(year)} step="fertilizers" />
        </TabsContent>
      </Tabs>
    </div>
  )
}

/** Returns the explanation of the copy tab. */
function getIntroduction(year: number, bufferstrips: number): string {
  const parts = [
    "Neem de bemesting van een eerder jaar over.",
    "Is het gewas gelijk aan het uitgangsjaar van het perceel, dan is dat de bemesting van hetzelfde perceel; is het gewas veranderd, dan de bemesting van het meest recente perceel met hetzelfde gewas.",
    `De data worden verschoven naar ${year}. Zonder voorbeeld blijft het plan leeg en zie je het resterende bemestingsadvies.`,
  ]
  if (bufferstrips > 0) {
    parts.push(
      `${bufferstrips} ${bufferstrips === 1 ? "bufferstrook staat" : "bufferstroken staan"} hier niet bij.`,
    )
  }
  return parts.join(" ")
}

/** A field with its recorded and proposed applications, or the remaining nutrient advice. */
function FertilizerField({
  row,
  advice,
  b_id_farm,
  year,
  canWrite,
  onEdit,
}: {
  row: FertilizerRow
  advice: Promise<AdviceItem[]>
  b_id_farm: string
  year: number
  canWrite: boolean
  onEdit: () => void
}) {
  const hasExisting = row.existing.length > 0

  return (
    <div className="space-y-2 rounded-md border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-col">
          <span className="font-medium whitespace-nowrap">{row.b_name}</span>
          <span className="text-muted-foreground text-xs">
            {row.mainCrop
              ? `Hoofdteelt ${year}: ${row.mainCrop}`
              : `Nog geen hoofdteelt in ${year}`}
          </span>
        </div>
        <NavLink
          to={`/farm/${b_id_farm}/${year}/field/${row.b_id}/fertilizer`}
          className={buttonVariants({ size: "sm", variant: "ghost" })}
          aria-label={`Bemesting van ${row.b_name} bewerken`}
        >
          <span>Bemesting bewerken</span>
        </NavLink>
      </div>

      {hasExisting ? (
        <div className="space-y-1">
          <span className="text-xs font-medium">{`Vastgelegd voor ${year}`}</span>
          <ul className="text-muted-foreground space-y-0.5 text-xs">
            {row.existing.map((application) => (
              <li key={application.p_app_id}>{formatApplication(application)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {row.template ? (
        <div className="space-y-1">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              name={`copy.${row.b_id}`}
              defaultChecked={!hasExisting}
              disabled={!canWrite}
              onCheckedChange={onEdit}
            />
            <span>
              {row.template.sameField
                ? `Bemesting van ${row.template.year} overnemen`
                : `Bemesting van ${row.template.b_name} (${row.template.year}, zelfde gewas) overnemen`}
            </span>
          </label>
          <ul className="text-muted-foreground space-y-0.5 pl-6 text-xs">
            {row.template.applications.map((application) => (
              <li key={application.p_app_id}>{formatApplication(application)}</li>
            ))}
          </ul>
        </div>
      ) : hasExisting ? null : (
        <div className="space-y-1 text-sm">
          <span className="text-muted-foreground">
            Geen eerdere bemesting met dit gewas om over te nemen.
          </span>
          {row.showAdvice ? (
            <Suspense
              fallback={
                <p className="text-muted-foreground text-xs">Bemestingsadvies wordt berekend...</p>
              }
            >
              <Await
                resolve={advice}
                errorElement={
                  <p className="text-muted-foreground text-xs">
                    Het bemestingsadvies is niet beschikbaar.
                  </p>
                }
              >
                {(items) => <RemainingAdvice item={items.find((item) => item.b_id === row.b_id)} />}
              </Await>
            </Suspense>
          ) : null}
        </div>
      )}
    </div>
  )
}

/** The nutrient advice of a field that is not yet covered by its applications. */
function RemainingAdvice({ item }: { item: AdviceItem | undefined }) {
  const parts = item
    ? [
        item.N !== undefined ? `N ${formatBalanceValue(item.N)} kg/ha` : null,
        item.P !== undefined ? `P₂O₅ ${formatBalanceValue(item.P)} kg/ha` : null,
        item.K !== undefined ? `K₂O ${formatBalanceValue(item.K)} kg/ha` : null,
      ].filter((part) => part !== null)
    : []

  if (item?.error) {
    return (
      <p className="text-muted-foreground text-xs">
        Het bemestingsadvies is niet beschikbaar voor dit perceel (controleer hoofdteelt en
        bodemgegevens).
      </p>
    )
  }
  if (parts.length === 0) {
    return (
      <p className="text-muted-foreground text-xs">
        Leg eerst de hoofdteelt vast om het bemestingsadvies te zien.
      </p>
    )
  }
  return <p className="text-xs">{`Resterend bemestingsadvies: ${parts.join(" · ")}`}</p>
}
