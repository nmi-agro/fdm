import {
  findHoofdteelt,
  getFieldStatus,
  getFollowCrops,
  getSeasonPlanCatchCrops,
  getSeasonPlanData,
  getSeasonPlanProposal,
  isArable,
  isCatchCrop,
  isNormsYear,
} from "@nmi-agro/fdm-calculator"
import {
  addCultivation,
  checkPermission,
  getYearInFdmTimeZone,
  removeCultivation,
  startOfDayInFdmTimeZone,
  toFdmDateString,
} from "@nmi-agro/fdm-core"
import { addDays } from "date-fns"
import { useState } from "react"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  redirect,
  useFetcher,
  useLoaderData,
} from "react-router"
import { dataWithSuccess, dataWithWarning } from "remix-toast"
import { CropPicker, type CropOption } from "~/components/blocks/plan-next/crop-picker"
import { PlanNextStepFooter } from "~/components/blocks/plan-next/step-footer"
import {
  getPlanNextHandle,
  getPlanNextMeta,
  getPlanNextStep,
} from "~/components/blocks/plan-next/steps"
import { PeriodDateField } from "~/components/custom/period-date-field"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { getSession } from "~/lib/auth.server"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { formatLongDate } from "~/lib/mineralization"
import {
  getCultivationCatalogueForPlanYear,
  getPlanYear,
  parseFormDate,
} from "~/lib/season-plan.server"

export const handle = getPlanNextHandle("catch_crops")

export const meta = () => getPlanNextMeta("catch_crops")

/** A cultivation that follows the main cultivation, as shown in the step. */
type FollowCrop = {
  b_lu: string
  b_lu_name: string
  /** Sowing date (YYYY-MM-DD), or `null`. */
  b_lu_start: string | null
  /** End date (YYYY-MM-DD), or `null`. */
  b_lu_end: string | null
}

/** An arable field as shown in the step. */
type CatchCropRow = {
  b_id: string
  b_name: string
  mainCrop: string
  /** End date of the main cultivation (YYYY-MM-DD), or `null`. */
  mainEnd: string | null
  followCrops: FollowCrop[]
  /** Whether the field lies on sand or loess, or `null` when the region is unknown. */
  sandOrLoess: boolean | null
  /** Expected reduction of the nitrogen usage norm of the next year (kg N/ha), or `null`. */
  korting: number | null
  kortingDescription: string | null
  /** Default sowing and end date for a new catch crop (YYYY-MM-DD). */
  defaultStart: string
  defaultEnd: string
}

/**
 * Loads the arable fields of the target year with their main cultivation, the crops that follow
 * it, and the expected catch crop reduction (art. 28d Urm) on sand and loess.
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
    // The arable fields with their main cultivation, follow crops and expected reduction
    const [catchCropFields, proposal, catalogue, canWrite] = await Promise.all([
      getSeasonPlanCatchCrops(fdm, session.principal_id, b_id_farm, year),
      getSeasonPlanProposal(fdm, session.principal_id, b_id_farm, year),
      getCultivationCatalogueForPlanYear(fdm, session.principal_id, b_id_farm, year),
      checkPermission(fdm, "farm", "write", b_id_farm, session.principal_id, url.pathname, false),
    ])

    const rows: CatchCropRow[] = catchCropFields.map((field) => {
      const { main } = field
      const defaultStart = main.b_lu_end
        ? addDays(main.b_lu_end, 1)
        : startOfDayInFdmTimeZone(year, 9, 1)
      return {
        b_id: field.b_id,
        b_name: field.b_name,
        mainCrop: main.b_lu_name,
        mainEnd: main.b_lu_end ? toFdmDateString(main.b_lu_end) : null,
        followCrops: field.followCrops.map((crop) => ({
          b_lu: crop.b_lu,
          b_lu_name: crop.b_lu_name,
          b_lu_start: crop.b_lu_start ? toFdmDateString(crop.b_lu_start) : null,
          b_lu_end: crop.b_lu_end ? toFdmDateString(crop.b_lu_end) : null,
        })),
        // The reduction is only calculated on sand and loess
        sandOrLoess: field.sandOrLoess,
        korting: field.korting,
        kortingDescription: field.kortingDescription,
        defaultStart: toFdmDateString(defaultStart),
        // After 1 February, so destroying it does not cause a reduction (art. 28d lid 3)
        defaultEnd: `${year + 1}-03-01`,
      }
    })

    // Catch crops and green manures: the catch crop category and the statutory catch crop list
    const options: CropOption[] = catalogue
      .filter((entry) => isCatchCrop(entry, year))
      .map((entry) => ({ value: entry.b_lu_catalogue, label: entry.b_lu_name }))

    return {
      b_id_farm,
      year,
      rows,
      options,
      nonArableCount: proposal.fields.length - rows.length,
      reductionKnown: isNormsYear(String(year + 1)),
      canWrite,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/**
 * Adds a catch crop after the main cultivation of an arable field, or removes a crop that follows
 * the main cultivation. Only crops that count as a catch crop can be added, sown in the planned
 * year after the main cultivation ends.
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
    if (typeof b_id !== "string") {
      throw data("Ongeldige actie", { status: 400 })
    }
    // The field must be in use in the planned year and have an arable main cultivation
    const farmData = await getSeasonPlanData(fdm, session.principal_id, b_id_farm, year, year + 1)
    const field = farmData.fields.find((f) => f.b_id === b_id)
    const status = field ? getFieldStatus(field, year) : null
    if (!field || !status || status === "dropped") {
      throw data("Perceel niet gevonden", { status: 404 })
    }
    const cultivations = farmData.cultivations.get(b_id) ?? []
    const main = findHoofdteelt(cultivations, year, true)
    if (!main || !isArable(main)) {
      return dataWithWarning(
        null,
        `${field.b_name} heeft geen bouwlandteelt in ${year}. Leg eerst de hoofdteelt vast in de stap Gewassen.`,
      )
    }

    if (intent === "add_catch_crop") {
      const crop = formData.get("crop")
      const start = parseFormDate(formData.get("start"))
      const end = parseFormDate(formData.get("end"))
      if (typeof crop !== "string" || crop === "") {
        return dataWithWarning(null, "Kies een vanggewas of groenbemester.")
      }
      const catalogue = await getCultivationCatalogueForPlanYear(
        fdm,
        session.principal_id,
        b_id_farm,
        year,
      )
      const entry = catalogue.find((c) => c.b_lu_catalogue === crop)
      if (!entry || !isCatchCrop(entry, year)) {
        return dataWithWarning(null, "Kies een vanggewas of groenbemester uit de lijst.")
      }
      if (!start || getYearInFdmTimeZone(start) !== year) {
        return dataWithWarning(null, `Kies een zaaidatum in ${year}.`)
      }
      if (main.b_lu_end && start.getTime() <= main.b_lu_end.getTime()) {
        return dataWithWarning(
          null,
          `De zaaidatum moet na het einde van de hoofdteelt liggen (${formatLongDate(toFdmDateString(main.b_lu_end))}).`,
        )
      }
      if (!end || end.getTime() <= start.getTime()) {
        return dataWithWarning(null, "De einddatum moet na de zaaidatum liggen.")
      }
      await addCultivation(fdm, session.principal_id, crop, b_id, start, end)
      return dataWithSuccess(null, `Vanggewas toegevoegd aan ${field.b_name}.`)
    }

    if (intent === "remove_follow_crop") {
      const b_lu = formData.get("b_lu")
      if (typeof b_lu !== "string") {
        throw data("Ongeldige actie", { status: 400 })
      }
      // Only crops that follow the main cultivation, never the main cultivation of a year
      if (!getFollowCrops(cultivations, main, year).some((c) => c.b_lu === b_lu)) {
        throw data("Teelt niet gevonden", { status: 404 })
      }
      await removeCultivation(fdm, session.principal_id, b_lu)
      return dataWithSuccess(null, `Teelt verwijderd van ${field.b_name}.`)
    }

    throw data("Ongeldige actie", { status: 400 })
  } catch (error) {
    return handleActionError(error)
  }
}

/** Returns the explanation at the top of the step. */
function getIntroduction(year: number, nonArableCount: number, reductionKnown: boolean): string {
  const parts = [
    "Leg per bouwlandperceel een vanggewas of groenbemester vast; dat mag ook als het niet verplicht is.",
    `Op zand- en lössgrond geldt artikel 28d Urm: zonder vanggewas na de hoofdteelt, of bij inzaai na 1 oktober, volgt een korting op de stikstofgebruiksnorm van ${year + 1} (2–14 oktober 5, 15–31 oktober 10, vanaf 1 november of geen vanggewas 20 kg N/ha; vernietigen vóór 1 februari ${year + 1} geeft 20 kg N/ha).`,
    "Het artikel noemt ook uitzonderingen, zoals een wintergewas uit tabel 7 onder voorwaarden (lid 4), en een meldplicht (lid 5); die neemt de app niet mee.",
    reductionKnown
      ? "De korting wordt berekend met de regels die nu in de app beschikbaar zijn."
      : `De normen voor ${year + 1} zijn nog niet bekend, dus de korting wordt nog niet berekend.`,
  ]
  if (nonArableCount > 0) {
    parts.push(
      `${nonArableCount} ${nonArableCount === 1 ? "perceel met grasland of natuur staat" : "percelen met grasland of natuur staan"} hier niet bij.`,
    )
  }
  return parts.join(" ")
}

/** Step 4: catch crops and green manures after the main cultivation. */
export default function PlanNextCatchCrops() {
  const { b_id_farm, year, rows, options, nonArableCount, reductionKnown, canWrite } =
    useLoaderData<typeof loader>()
  const step = getPlanNextStep("catch_crops")

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{step.title}</h2>
        <p className="text-muted-foreground text-sm">{step.description}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Na de hoofdteelt in {year}</CardTitle>
          <CardDescription>{getIntroduction(year, nonArableCount, reductionKnown)}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Er zijn geen bouwlandpercelen met een hoofdteelt in {year}. Leg eerst de hoofdteelt
              vast in de stap Gewassen.
            </p>
          ) : (
            rows.map((row) => (
              <CatchCropField key={row.b_id} row={row} options={options} canWrite={canWrite} />
            ))
          )}
        </CardContent>
      </Card>

      <PlanNextStepFooter b_id_farm={b_id_farm} calendar={String(year)} step="catch_crops" />
    </div>
  )
}

/** An arable field with its following crops, the expected reduction and a form to add one. */
function CatchCropField({
  row,
  options,
  canWrite,
}: {
  row: CatchCropRow
  options: CropOption[]
  canWrite: boolean
}) {
  const fetcher = useFetcher()
  const isBusy = fetcher.state !== "idle"
  const [start, setStart] = useState(row.defaultStart)
  const [end, setEnd] = useState(row.defaultEnd)

  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-col">
          <span className="font-medium whitespace-nowrap">{row.b_name}</span>
          <span className="text-muted-foreground text-xs">
            {`Hoofdteelt: ${row.mainCrop}${row.mainEnd ? ` (tot ${formatLongDate(row.mainEnd)})` : ""}`}
          </span>
        </div>
        {row.korting !== null ? (
          <Badge
            key={row.korting > 0 ? "korting" : "geen"}
            variant={row.korting > 0 ? "outline" : "secondary"}
            className={row.korting > 0 ? "text-amber-700 dark:text-amber-400" : undefined}
          >
            {row.korting > 0 ? `Verwachte korting ${row.korting} kg N/ha` : "Geen korting"}
          </Badge>
        ) : (
          <Badge key={`region-${row.sandOrLoess}`} variant="secondary">
            {row.sandOrLoess === true
              ? "Korting nog niet bekend"
              : row.sandOrLoess === false
                ? "Geen zand of löss"
                : "Grondsoort onbekend"}
          </Badge>
        )}
      </div>
      {row.kortingDescription ? (
        <p className="text-muted-foreground text-xs">{row.kortingDescription}</p>
      ) : null}

      {row.followCrops.length > 0 ? (
        <ul className="space-y-1 text-sm">
          {row.followCrops.map((crop) => (
            <li key={crop.b_lu} className="flex flex-wrap items-center gap-2">
              <span>{crop.b_lu_name}</span>
              <span className="text-muted-foreground text-xs">
                {`${crop.b_lu_start ? formatLongDate(crop.b_lu_start) : "–"} – ${crop.b_lu_end ? formatLongDate(crop.b_lu_end) : "–"}`}
              </span>
              {canWrite ? (
                <fetcher.Form method="post">
                  <input type="hidden" name="intent" value="remove_follow_crop" />
                  <input type="hidden" name="b_id" value={row.b_id} />
                  <input type="hidden" name="b_lu" value={crop.b_lu} />
                  <Button
                    type="submit"
                    size="sm"
                    variant="ghost"
                    disabled={isBusy}
                    aria-label={`${crop.b_lu_name} op ${row.b_name} verwijderen`}
                  >
                    <span>Verwijderen</span>
                  </Button>
                </fetcher.Form>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">Geen vanggewas of groenbemester vastgelegd.</p>
      )}

      {canWrite ? (
        <fetcher.Form
          method="post"
          className="grid gap-2 sm:grid-cols-[minmax(12rem,1fr)_auto_auto_auto] sm:items-end"
        >
          <input type="hidden" name="intent" value="add_catch_crop" />
          <input type="hidden" name="b_id" value={row.b_id} />
          <label className="flex flex-col gap-1">
            <span className="text-sm leading-none font-medium">Vanggewas of groenbemester</span>
            <CropPicker
              name="crop"
              options={options}
              placeholder="Kies een gewas"
              label={`Vanggewas voor ${row.b_name}`}
            />
          </label>
          <div className="sm:w-48">
            <PeriodDateField
              label="Zaaidatum"
              name="start"
              value={start}
              onChange={setStart}
              required
            />
          </div>
          <div className="sm:w-48">
            <PeriodDateField label="Einddatum" name="end" value={end} onChange={setEnd} required />
          </div>
          <Button type="submit" variant="outline" disabled={isBusy}>
            <span key={isBusy ? "busy" : "idle"}>{isBusy ? "Opslaan..." : "Toevoegen"}</span>
          </Button>
        </fetcher.Form>
      ) : null}
    </div>
  )
}
