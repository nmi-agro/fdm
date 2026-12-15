import { getSeasonPlanProposal } from "@nmi-agro/fdm-calculator"
import {
  addHarvest,
  checkPermission,
  type Cultivation,
  getCultivationsForFarm,
  getCultivationsFromCatalogue,
  getDefaultsForHarvestParameters,
  getFields,
  getHarvestsForFarm,
  getYearInFdmTimeZone,
  type Harvest,
  shiftDateToYear,
  startOfDayInFdmTimeZone,
  toFdmDateString,
} from "@nmi-agro/fdm-core"
import { Suspense } from "react"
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
import { dataWithError, dataWithSuccess } from "remix-toast"
import { getHarvestTerm } from "~/components/blocks/harvest/utils"
import { PlanNextNorms } from "~/components/blocks/plan-next/season-norms"
import { PlanNextStepFooter } from "~/components/blocks/plan-next/step-footer"
import {
  getPlanNextHandle,
  getPlanNextMeta,
  getPlanNextPath,
  getPlanNextStep,
  PLAN_NEXT_STEPS,
} from "~/components/blocks/plan-next/steps"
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
import { getNitrogenBalanceForFarm } from "~/integrations/calculator"
import { getSession } from "~/lib/auth.server"
import { getTimeframeForYears } from "~/lib/calendar"
import { handleActionError, handleLoaderError, reportError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { formatBalanceValue } from "~/lib/format"
import { getMainCultivation } from "~/lib/hoofdteelt.server"
import { formatLongDate } from "~/lib/mineralization"
import {
  getSeasonPlanProgress,
  summarizeSeasonPlanProgress,
} from "~/lib/season-plan-progress.server"
import { getProvisionalNormsBase, getSeasonPlanNorms, getPlanYear } from "~/lib/season-plan.server"

export const handle = getPlanNextHandle("harvests")

export const meta = () => getPlanNextMeta("harvests")

/** A harvest as shown in the step. */
type HarvestItem = {
  b_id_harvesting: string
  /** Date (YYYY-MM-DD), or `null`. */
  date: string | null
  /** Dry matter yield (kg DS/ha), or `null`. */
  yield: number | null
}

/** A field with the harvests of its main cultivation in the target year. */
type HarvestRow = {
  b_id: string
  b_name: string
  b_lu: string
  b_lu_name: string
  b_lu_croprotation: Cultivation["b_lu_croprotation"]
  b_lu_harvestable: Cultivation["b_lu_harvestable"]
  harvests: HarvestItem[]
  /** Whether a harvest is expected but none is recorded yet. */
  missing: boolean
  /** Number of harvests of the year before that will be copied, or 0 for the catalogue default. */
  copyCount: number
}

/** Nitrogen balance figures of the farm (kg N/ha) for one year. */
type BalanceFigures = { balance: number; ammonia: number; nitrate: number }

/** The nitrogen balance of the planned year and the year before; `null` when not calculated. */
type BalanceComparison = { target: BalanceFigures | null; previous: BalanceFigures | null }

/** Returns whether a moment lies in a calendar year (Europe/Amsterdam). */
function isInYear(date: Date | null, year: number): date is Date {
  return date !== null && getYearInFdmTimeZone(date) === year
}

/** The analysis values of a harvest that are copied to the target year. */
function getHarvestProperties(harvest: Harvest) {
  const analysis = harvest.harvestable.harvestable_analyses[0]
  if (!analysis) return {}
  const keys = [
    "b_lu_yield",
    "b_lu_yield_bruto",
    "b_lu_yield_fresh",
    "b_lu_tarra",
    "b_lu_dm",
    "b_lu_moist",
    "b_lu_uww",
    "b_lu_cp",
    "b_lu_n_harvestable",
    "b_lu_n_residue",
    "b_lu_p_harvestable",
    "b_lu_p_residue",
    "b_lu_k_harvestable",
    "b_lu_k_residue",
  ] as const
  const properties: Partial<Record<(typeof keys)[number], number>> = {}
  for (const key of keys) {
    const value = (analysis as unknown as Partial<Record<(typeof keys)[number], number | null>>)[
      key
    ]
    if (typeof value === "number") properties[key] = value
  }
  return properties
}

/**
 * Loads the harvests of the main cultivations of the target year and the overview of the plan:
 * progress per step, filling of the legal norms, nitrogen balance compared to the year before,
 * and the points that need attention.
 */
export async function loader({ request, params, url, context }: LoaderFunctionArgs) {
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
    const target = getTimeframeForYears(year, year)
    const both = getTimeframeForYears(year - 1, year)

    const [progress, proposal, fields, cultivationsByField, harvestsByCultivation, canWrite] =
      await Promise.all([
        getSeasonPlanProgress(fdm, session.principal_id, b_id_farm, year, context),
        getSeasonPlanProposal(fdm, session.principal_id, b_id_farm, year),
        getFields(fdm, session.principal_id, b_id_farm, target),
        getCultivationsForFarm(fdm, session.principal_id, b_id_farm, both),
        getHarvestsForFarm(fdm, session.principal_id, b_id_farm, both),
        checkPermission(fdm, "farm", "write", b_id_farm, session.principal_id, url.pathname, false),
      ])
    const summary = summarizeSeasonPlanProgress(progress)
    const missingHarvests = new Set(
      progress.steps.find((step) => step.step === "harvests")?.pending ?? [],
    )

    const rows: HarvestRow[] = proposal.fields.flatMap((field) => {
      const cultivations = cultivationsByField.get(field.b_id) ?? []
      const main = getMainCultivation(cultivations, String(year))
      if (!main || main.b_lu_harvestable === "none") return []
      const harvests = harvestsByCultivation.get(main.b_lu) ?? []
      const previousMain = getMainCultivation(cultivations, String(year - 1))
      const previousHarvests =
        previousMain?.b_lu === main.b_lu
          ? harvests.filter((harvest) => isInYear(harvest.b_lu_harvest_date, year - 1))
          : []
      return [
        {
          b_id: field.b_id,
          b_name: field.b_name,
          b_lu: main.b_lu,
          b_lu_name: main.b_lu_name,
          b_lu_croprotation: main.b_lu_croprotation,
          b_lu_harvestable: main.b_lu_harvestable,
          harvests: harvests
            .filter((harvest) => isInYear(harvest.b_lu_harvest_date, year))
            .sort(
              (a, b) =>
                (a.b_lu_harvest_date?.getTime() ?? 0) - (b.b_lu_harvest_date?.getTime() ?? 0),
            )
            .map((harvest) => ({
              b_id_harvesting: harvest.b_id_harvesting,
              date: harvest.b_lu_harvest_date ? toFdmDateString(harvest.b_lu_harvest_date) : null,
              yield: harvest.harvestable.harvestable_analyses[0]?.b_lu_yield ?? null,
            })),
          missing: missingHarvests.has(main.b_lu),
          copyCount: previousHarvests.length,
        },
      ]
    })

    // Points that need attention
    const fieldNames = new Map(proposal.fields.map((field) => [field.b_id, field.b_name]))
    const expiredMeasures = proposal.fields.flatMap((field) =>
      field.measures.expiring.map((measure) => `${measure.m_name} (${field.b_name})`),
    )
    const namesOf = (step: string) =>
      (progress.steps.find((s) => s.step === step)?.pending ?? []).map(
        (b_id) => fieldNames.get(b_id) ?? b_id,
      )
    const withoutCatchCrop = (
      progress.steps.find((step) => step.step === "catch_crops")?.notices ?? []
    ).map((b_id) => fieldNames.get(b_id) ?? b_id)

    // Nitrogen balance of the farm compared to the year before
    const getBalance = async (balanceYear: number): Promise<BalanceFigures | null> => {
      try {
        const result = await getNitrogenBalanceForFarm({
          fdm,
          principal_id: session.principal_id,
          b_id_farm,
          timeframe: getTimeframeForYears(balanceYear, balanceYear),
        })
        return {
          balance: result.balance,
          ammonia: result.emission.ammonia.total,
          nitrate: result.emission.nitrate,
        }
      } catch (error) {
        // The overview is still useful without the balance
        reportError(
          error,
          { page: "farm/{b_id_farm}/{calendar}/plan-next/harvests", scope: "loader" },
          { b_id_farm, balanceYear },
        )
        return null
      }
    }
    // The norms and the balances are calculated on the fly, so they are streamed to the page
    const norms = getSeasonPlanNorms(fdm, session.principal_id, b_id_farm, String(year), fields)
    const balance: Promise<BalanceComparison> = Promise.all([
      getBalance(year),
      getBalance(year - 1),
    ]).then(([target, previous]) => ({ target, previous }))

    return {
      b_id_farm,
      year,
      rows,
      summary,
      norms,
      provisionalBase: getProvisionalNormsBase(String(year)),
      balance,
      attention: {
        fieldsWithoutCrop: namesOf("cultivations"),
        fieldsWithoutFertilizer: namesOf("fertilizers"),
        withoutCatchCrop,
        expiredMeasures,
      },
      canWrite,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/**
 * Adds the missing harvests of the main cultivations of the target year: a cultivation that
 * continues from the year before (such as grassland) gets the harvests of that year with their
 * values, moved to the target year; other cultivations get one harvest with the standard values
 * of the cultivation catalogue. The values can be changed on the harvest page afterwards.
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
    if (formData.get("intent") !== "add_missing_harvests") {
      throw data("Ongeldige actie", { status: 400 })
    }

    const both = getTimeframeForYears(year - 1, year)
    const [progress, cultivationsByField, harvestsByCultivation, catalogue] = await Promise.all([
      getSeasonPlanProgress(fdm, session.principal_id, b_id_farm, year),
      getCultivationsForFarm(fdm, session.principal_id, b_id_farm, both),
      getHarvestsForFarm(fdm, session.principal_id, b_id_farm, both),
      getCultivationsFromCatalogue(fdm, session.principal_id, b_id_farm),
    ])
    const missing = new Set(progress.steps.find((step) => step.step === "harvests")?.pending ?? [])

    let added = 0
    const failed: string[] = []
    for (const [, cultivations] of cultivationsByField) {
      const main = getMainCultivation(cultivations, String(year))
      if (!main || !missing.has(main.b_lu)) continue
      try {
        const previousMain = getMainCultivation(cultivations, String(year - 1))
        const previousHarvests =
          previousMain?.b_lu === main.b_lu
            ? (harvestsByCultivation.get(main.b_lu) ?? []).filter((harvest) =>
                isInYear(harvest.b_lu_harvest_date, year - 1),
              )
            : []
        if (previousHarvests.length > 0) {
          // Copy all harvests of the cultivation together, or none of them
          added += await fdm.transaction(async (tx) => {
            let copied = 0
            for (const harvest of previousHarvests) {
              if (!harvest.b_lu_harvest_date) continue
              await addHarvest(
                tx,
                session.principal_id,
                main.b_lu,
                shiftDateToYear(harvest.b_lu_harvest_date, year),
                getHarvestProperties(harvest),
              )
              copied++
            }
            return copied
          })
          continue
        }

        // One harvest with the standard values of the catalogue
        const entry = catalogue.find((item) => item.b_lu_catalogue === main.b_lu_catalogue)
        const [month, day] = (entry?.b_date_harvest_default ?? "09-15").split("-").map(Number)
        const date = isInYear(main.b_lu_end, year)
          ? main.b_lu_end
          : startOfDayInFdmTimeZone(year, month, day)
        await addHarvest(
          fdm,
          session.principal_id,
          main.b_lu,
          date,
          getDefaultsForHarvestParameters(main.b_lu_catalogue, catalogue),
        )
        added++
      } catch (error) {
        reportError(
          error,
          { page: "farm/{b_id_farm}/{calendar}/plan-next/harvests", scope: "action" },
          { b_id_farm, b_lu: main.b_lu },
        )
        failed.push(main.b_lu_name)
      }
    }

    if (failed.length > 0) {
      return dataWithError(
        null,
        `${added} ${added === 1 ? "oogst" : "oogsten"} toegevoegd. Niet gelukt voor: ${failed.join(", ")}.`,
      )
    }
    return dataWithSuccess(
      null,
      added > 0
        ? `${added} ${added === 1 ? "oogst" : "oogsten"} toegevoegd voor ${year}.`
        : "Er ontbraken geen oogsten.",
    )
  } catch (error) {
    return handleActionError(error)
  }
}

/** Step 7: expected harvests and the overview of the plan. */
export default function PlanNextHarvests() {
  const { b_id_farm, year, rows, summary, norms, provisionalBase, balance, attention, canWrite } =
    useLoaderData<typeof loader>()
  const navigation = useNavigation()
  const step = getPlanNextStep("harvests")
  const isSaving = navigation.state === "submitting"
  const missingCount = rows.filter((row) => row.missing).length

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{step.title}</h2>
        <p className="text-muted-foreground text-sm">{step.description}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Verwachte oogst {year}</CardTitle>
          <CardDescription>
            {`Ontbrekende oogsten worden aangevuld met de oogsten van ${year - 1} bij doorlopende teelten, zoals grasland, en anders met de standaardopbrengst uit de gewascatalogus. Pas de verwachte opbrengst daarna aan op de oogstpagina.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Er zijn geen hoofdteelten met een oogst in {year}. Leg eerst de gewassen vast.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Perceel</TableHead>
                  <TableHead className="hidden md:table-cell">Hoofdteelt</TableHead>
                  <TableHead>Oogsten {year}</TableHead>
                  <TableHead className="text-right">Actie</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.b_id} className="align-top">
                    <TableCell className="font-medium">
                      <div className="flex flex-col">
                        <span className="whitespace-nowrap">{row.b_name}</span>
                        <span className="text-muted-foreground text-xs font-normal md:hidden">
                          {row.b_lu_name}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{row.b_lu_name}</TableCell>
                    <TableCell>
                      {row.harvests.length > 0 ? (
                        <ul className="space-y-0.5 text-xs">
                          {row.harvests.map((harvest) => (
                            <li key={harvest.b_id_harvesting}>
                              {`${harvest.date ? formatLongDate(harvest.date) : "–"} · ${harvest.yield !== null ? `${formatBalanceValue(harvest.yield)} kg DS/ha` : "geen opbrengst"}`}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          {row.copyCount > 0
                            ? `Wordt aangevuld met ${row.copyCount} ${getHarvestTerm(row.b_lu_croprotation, row.copyCount !== 1, row.b_lu_harvestable)} van ${year - 1}`
                            : "Wordt aangevuld met de standaardopbrengst"}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <NavLink
                        to={`/farm/${b_id_farm}/${year}/field/${row.b_id}/cultivation/${row.b_lu}`}
                        className={buttonVariants({ size: "sm", variant: "ghost" })}
                      >
                        <span>{`${getHarvestTerm(row.b_lu_croprotation, false, row.b_lu_harvestable, true)} bewerken`}</span>
                      </NavLink>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {canWrite && missingCount > 0 ? (
            <Form method="post">
              <input type="hidden" name="intent" value="add_missing_harvests" />
              <Button type="submit" disabled={isSaving}>
                <span key={isSaving ? "saving" : "idle"}>
                  {isSaving
                    ? "Aanvullen..."
                    : `Ontbrekende oogsten aanvullen (${missingCount} ${missingCount === 1 ? "perceel" : "percelen"})`}
                </span>
              </Button>
            </Form>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Aandachtspunten</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {getAttentionLines(year, attention).length === 0 ? (
            <p className="text-muted-foreground">Geen aandachtspunten.</p>
          ) : (
            <ul className="list-disc space-y-1 pl-5">
              {getAttentionLines(year, attention).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Overzicht {year}</CardTitle>
          <CardDescription>
            {summary.complete
              ? `Het plan voor ${year} is compleet. Je kunt elke stap blijven aanpassen.`
              : `Het plan voor ${year} heeft nog ${summary.openItems} open ${summary.openItems === 1 ? "punt" : "punten"}.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-border divide-y text-sm">
            {PLAN_NEXT_STEPS.map((planStep, index) => {
              const progress = summary.steps.find((s) => s.step === planStep.key)
              return (
                <li key={planStep.key} className="flex items-center justify-between gap-2 py-2">
                  <NavLink
                    to={getPlanNextPath(b_id_farm, year, planStep.key)}
                    className="hover:underline"
                  >
                    {`${index + 1}. ${planStep.title}`}
                  </NavLink>
                  <Badge
                    key={progress?.done ? "done" : "open"}
                    variant={progress?.done ? "secondary" : "outline"}
                  >
                    {progress?.done ? "Klaar" : `${progress?.pending ?? 0} open`}
                  </Badge>
                </li>
              )
            })}
          </ul>
        </CardContent>
      </Card>

      <PlanNextNorms calendar={String(year)} provisionalBase={provisionalBase} norms={norms} />

      <Card>
        <CardHeader>
          <CardTitle>Stikstofbalans</CardTitle>
          <CardDescription>
            {`Gemiddeld over het bedrijf, ${year} vergeleken met ${year - 1}, op basis van de vastgelegde gegevens.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense
            fallback={
              <p className="text-muted-foreground text-sm">Stikstofbalans wordt berekend...</p>
            }
          >
            <Await resolve={balance} errorElement={<BalanceUnavailable />}>
              {(resolved) => <BalanceTable year={year} balance={resolved} />}
            </Await>
          </Suspense>
        </CardContent>
      </Card>

      <PlanNextStepFooter b_id_farm={b_id_farm} calendar={String(year)} step="harvests" />
    </div>
  )
}

/** The message shown when the nitrogen balance could not be calculated. */
function BalanceUnavailable() {
  return (
    <p className="text-muted-foreground text-sm">
      De stikstofbalans kon niet worden berekend. Bekijk de details op de pagina Stikstofbalans.
    </p>
  )
}

/** The nitrogen balance of the planned year next to the year before. */
function BalanceTable({ year, balance }: { year: number; balance: BalanceComparison }) {
  if (!balance.target && !balance.previous) return <BalanceUnavailable />
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>kg N/ha</TableHead>
          <TableHead className="text-right">{year - 1}</TableHead>
          <TableHead className="text-right">{year}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {(
          [
            ["Balans", "balance"],
            ["Ammoniakemissie", "ammonia"],
            ["Nitraatuitspoeling", "nitrate"],
          ] as const
        ).map(([label, key]) => (
          <TableRow key={key}>
            <TableCell>{label}</TableCell>
            <TableCell className="text-right">
              {balance.previous ? formatBalanceValue(balance.previous[key]) : "–"}
            </TableCell>
            <TableCell className="text-right">
              {balance.target ? formatBalanceValue(balance.target[key]) : "–"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** Returns the points that need attention as lines of text. */
function getAttentionLines(
  year: number,
  attention: {
    fieldsWithoutCrop: string[]
    fieldsWithoutFertilizer: string[]
    withoutCatchCrop: string[]
    expiredMeasures: string[]
  },
): string[] {
  const lines: string[] = []
  if (attention.fieldsWithoutCrop.length > 0) {
    lines.push(`Geen hoofdteelt in ${year}: ${attention.fieldsWithoutCrop.join(", ")}.`)
  }
  if (attention.fieldsWithoutFertilizer.length > 0) {
    lines.push(`Nog geen bemesting in ${year}: ${attention.fieldsWithoutFertilizer.join(", ")}.`)
  }
  if (attention.withoutCatchCrop.length > 0) {
    lines.push(
      `Geen vanggewas of groenbemester na de hoofdteelt: ${attention.withoutCatchCrop.join(", ")}. Op zand- en lössgrond kan dit een korting op de stikstofgebruiksnorm van ${year + 1} geven.`,
    )
  }
  if (attention.expiredMeasures.length > 0) {
    lines.push(
      `Verlopen en niet verlengd (vervallen in ${year}): ${attention.expiredMeasures.join(", ")}.`,
    )
  }
  return lines
}
