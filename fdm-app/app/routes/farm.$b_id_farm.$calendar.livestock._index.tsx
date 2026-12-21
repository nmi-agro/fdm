import { checkPermission, getAnimalCategoriesForFarm, getFarms } from "@nmi-agro/fdm-core"
import { cn } from "cn"
import { ChartColumn, Plus, Warehouse } from "lucide-react"
import { useState } from "react"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  NavLink,
  useLoaderData,
} from "react-router"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { FieldPickerButton } from "~/components/blocks/grazing/field-picker-button"
import { GrazingPopover } from "~/components/blocks/grazing/grazing-popover"
import { GrazingWindow } from "~/components/blocks/grazing/grazing-window"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { AddAnimalDialog } from "~/components/blocks/livestock/add-animal-dialog"
import { AddHerdDialog } from "~/components/blocks/livestock/add-herd-dialog"
import { HerdCard } from "~/components/blocks/livestock/herd-card"
import { LsuMomentToggle } from "~/components/blocks/livestock/lsu-moment-toggle"
import {
  RvoAnimalImportButton,
  useRvoAnimalImportEnabled,
} from "~/components/blocks/livestock/rvo-import-button"
import { StatTile } from "~/components/blocks/livestock/stat-tile"
import { PageContainer } from "~/components/custom/page-container"
import { BreadcrumbItem, BreadcrumbSeparator } from "~/components/ui/breadcrumb"
import { Button } from "~/components/ui/button"
import { Card } from "~/components/ui/card"
import { Progress } from "~/components/ui/progress"
import { getSession } from "~/lib/auth.server"
import { getCalendar, getFarmDashboardPath, getTimeframe } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  fetchGrazingCalendarMatrix,
  type GrazingCalendarMatrix,
} from "~/lib/grazing-calendar.server"
import { birthDefaultKey, farmTodayKey, herdArrivalDefaultKey } from "~/lib/grazing-dates"
import { handleGrazingEvent, isGrazingIntent } from "~/lib/grazing-events.server"
import { defaultMapDay } from "~/lib/grazing-map"
import { getHerdCards } from "~/lib/herd-cards.server"
import { filterGrazingCategories } from "~/lib/livestock-categories"
import { handleLivestockEvent, isLivestockIntent } from "~/lib/livestock-events.server"
import { serverNow } from "~/lib/server-now.server"

export const handle: HelpHandle = { help: "veestapel" }

export const meta: MetaFunction = () => {
  return [
    { title: `Melkvee | ${clientConfig.name}` },
    {
      name: "description",
      content:
        "Overzicht van uw melkvee: koppels en dieren, de beweiding van de afgelopen en komende dagen en de kengetallen voor weidegang.",
    },
  ]
}

/** The key figures of a farm without a herd, which has no grazing calendar yet. */
const EMPTY_SUMMARY: GrazingCalendarMatrix["summary"] = {
  weidedagen: 0,
  weidedagenPlanned: 0,
  averageHours: 0,
  weidemelkDays: 0,
  weidemelkPlannedDays: 0,
  weidemelkTodayQualifies: false,
  platformArea: 0,
  platformGvePerHa: null,
  totalLsu: 0,
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    const calendar = getCalendar(params)
    const calendarYear = Number.parseInt(calendar, 10) || new Date().getFullYear()
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }

    const session = await getSession(request)
    const timeframe = getTimeframe(params)

    const herdCardsPromise = getHerdCards(session.principal_id, b_id_farm, timeframe, calendarYear)
    const [farms, herdCards, categories, matrix] = await Promise.all([
      getFarms(fdm, session.principal_id),
      herdCardsPromise,
      getAnimalCategoriesForFarm(fdm, session.principal_id, b_id_farm),
      // Days, fields and key figures of the grazing calendar; a farm without a herd only gets
      // the first-herd form, so it skips these reads
      herdCardsPromise.then((cards) =>
        cards.length > 0
          ? fetchGrazingCalendarMatrix(session.principal_id, b_id_farm, calendarYear)
          : null,
      ),
    ])

    const farmOptions = farms.map((f) => ({
      b_id_farm: f.b_id_farm,
      b_name_farm: f.b_name_farm,
    }))

    const farmWritePermission = await checkPermission(
      fdm,
      "farm",
      "write",
      b_id_farm,
      session.principal_id,
      new URL(request.url).pathname,
      false,
    )

    return {
      b_id_farm,
      calendar,
      calendarYear,
      farmOptions,
      herds: herdCards,
      categories: filterGrazingCategories(categories),
      defaultArrivalDay: herdArrivalDefaultKey(calendar, serverNow()),
      defaultBirthDay: birthDefaultKey(calendar, serverNow()),
      // Today in the Netherlands, the centre of the grazing window
      todayKey: matrix?.todayKey ?? farmTodayKey(serverNow()),
      // The grazing fields with their days, and the herds as the grazing dialog needs them
      grazingFields: matrix?.fields ?? [],
      grazingHerds: matrix?.herds ?? [],
      summary: matrix?.summary ?? EMPTY_SUMMARY,
      farmWritePermission,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/** Saves the quick entries of the overview: herds, animals and the grazing dialog. */
export async function action({ request, params }: ActionFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }

    const session = await getSession(request)
    const farmWritePermission = await checkPermission(
      fdm,
      "farm",
      "write",
      b_id_farm,
      session.principal_id,
      new URL(request.url).pathname,
      false,
    )
    if (!farmWritePermission) {
      throw data("U heeft geen schrijfrechten op dit bedrijf.", { status: 403 })
    }

    const formData = await request.formData()
    const intent = formData.get("intent")
    if (isLivestockIntent(intent)) {
      return await handleLivestockEvent(formData, { principal_id: session.principal_id, b_id_farm })
    }
    if (isGrazingIntent(intent)) {
      return await handleGrazingEvent(formData, {
        principal_id: session.principal_id,
        b_id_farm,
        calendar: getCalendar(params),
      })
    }
    throw data("Ongeldige actie", { status: 400 })
  } catch (error) {
    return handleActionError(error)
  }
}

export default function MelkveeOverview() {
  const {
    b_id_farm,
    calendar,
    calendarYear,
    farmOptions,
    herds,
    categories,
    defaultArrivalDay,
    defaultBirthDay,
    grazingFields,
    grazingHerds,
    summary,
    todayKey,
    farmWritePermission,
  } = useLoaderData<typeof loader>()
  const canImportFromRvo = useRvoAnimalImportEnabled(calendar)

  const [isAddHerdOpen, setIsAddHerdOpen] = useState(false)
  const [isAddAnimalOpen, setIsAddAnimalOpen] = useState(false)

  // The grazing dialog for a field picked with "Beweiding toevoegen"
  const [grazingField, setGrazingField] = useState<{
    b_id: string
    b_name: string
    b_area: number
  } | null>(null)
  const [grazingSession, setGrazingSession] = useState(0)

  // The overview is centred on today in the Netherlands, or on the same day in another year
  const centerDay = defaultMapDay(todayKey, calendarYear)

  const totalAnimals = herds.reduce((acc, h) => acc + h.count, 0)
  const hasDairyCows = herds.some((h) => h.l_id_category === "rvo_100")
  // The average over the year, of all herds that had animals in it, and in the current year also
  // the livestock units of today. A future year has no average yet and counts today.
  const formatLsu = (lsu: number) => lsu.toLocaleString("nl-NL", { maximumFractionDigits: 1 })
  const totalLsuToday = herds.some((h) => h.lsuToday !== null)
    ? herds.reduce((acc, h) => acc + (h.lsuToday ?? 0), 0)
    : null
  const totalLsuDetail =
    totalLsuToday !== null
      ? `${formatLsu(summary.totalLsu)} GVE gemiddeld, ${formatLsu(totalLsuToday)} vandaag`
      : herds.some((h) => h.lsuBasis === "today")
        ? `${formatLsu(summary.totalLsu)} GVE vandaag`
        : `${formatLsu(summary.totalLsu)} GVE gemiddeld`
  const calendarHref = `/farm/${b_id_farm}/${calendar}/livestock/grazing`
  const insightsHref = `/farm/${b_id_farm}/${calendar}/livestock/grazing/insights`

  return (
    <PageContainer className="bg-background">
      <Header
        action={{
          to: getFarmDashboardPath(b_id_farm, calendar),
          label: "Terug naar bedrijf",
          disabled: false,
        }}
      >
        <HeaderFarm b_id_farm={b_id_farm} farmOptions={farmOptions} />
        <BreadcrumbSeparator />
        <BreadcrumbItem>Melkvee</BreadcrumbItem>
      </Header>

      <div>
        <FarmTitle
          title={`Melkvee ${calendar}`}
          description="Uw koppels en dieren, de beweiding van deze dagen en de kengetallen voor weidegang."
          rightNode={
            herds.length > 0 && farmWritePermission ? (
              <div className="flex flex-wrap items-center gap-2">
                {grazingFields.length > 0 && (
                  <FieldPickerButton
                    label="Beweiding toevoegen"
                    icon={<Plus className="h-3.5 w-3.5" />}
                    variant="default"
                    fields={grazingFields}
                    onPick={(b_id) => {
                      const field = grazingFields.find((f) => f.b_id === b_id)
                      if (!field) return
                      setGrazingSession((s) => s + 1)
                      setGrazingField({ b_id, b_name: field.b_name, b_area: field.b_area })
                    }}
                  />
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={() => setIsAddAnimalOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Dier toevoegen</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={() => setIsAddHerdOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Koppel toevoegen</span>
                </Button>
                <RvoAnimalImportButton b_id_farm={b_id_farm} calendar={calendar} />
              </div>
            ) : undefined
          }
        />

        <FarmContent>
          {herds.length === 0 ? (
            <div className="rounded-xl border border-dashed p-12 text-center">
              <Warehouse className="text-muted-foreground mx-auto h-12 w-12" />
              <h3 className="mt-4 text-lg font-semibold">Nog geen koppels aanwezig</h3>
              {farmWritePermission ? (
                <>
                  <p
                    key={canImportFromRvo ? "rvo" : "manual"}
                    className="text-muted-foreground mt-2 text-sm"
                  >
                    {canImportFromRvo
                      ? "Haal uw dieren op bij RVO, of voeg zelf een eerste koppel toe om te starten met veestapel- en beweidingsbeheer."
                      : "Voeg een eerste koppel toe om te starten met veestapel- en beweidingsbeheer."}
                  </p>
                  {/* With the I&R import on, fetching from RVO is the first step */}
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                    <RvoAnimalImportButton
                      b_id_farm={b_id_farm}
                      calendar={calendar}
                      variant="default"
                      size="default"
                      className="gap-1.5"
                    />
                    <Button
                      variant={canImportFromRvo ? "outline" : "default"}
                      className="gap-1.5"
                      nativeButton={false}
                      render={<NavLink to={`/farm/${b_id_farm}/${calendar}/livestock/new`} />}
                    >
                      <Plus className="h-4 w-4" />
                      <span>Melkvee toevoegen</span>
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground mt-2 text-sm">
                  Dit bedrijf heeft nog geen koppels.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {/* Key figures */}
              <section className="space-y-3" aria-labelledby="melkvee-kengetallen">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="melkvee-kengetallen" className="text-lg font-semibold">
                    Kengetallen {calendar}
                  </h2>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs"
                    nativeButton={false}
                    render={<NavLink to={insightsHref} />}
                  >
                    <ChartColumn className="h-3.5 w-3.5" />
                    Weidegang
                  </Button>
                </div>
                <div
                  className={cn(
                    "grid grid-cols-2 gap-3",
                    hasDairyCows ? "lg:grid-cols-4" : "lg:grid-cols-3",
                  )}
                >
                  <StatTile
                    label="Dieren"
                    value={totalAnimals.toLocaleString("nl-NL")}
                    detail={<span key={totalLsuDetail}>{totalLsuDetail}</span>}
                  />
                  <StatTile
                    label="Weidedagen"
                    value={summary.weidedagen.toLocaleString("nl-NL")}
                    detail={`gemiddeld ${summary.averageHours.toLocaleString("nl-NL")} uur per dag`}
                  />
                  {/* Weidemelk is about dairy cows, so only a farm with dairy cows sees it */}
                  {hasDairyCows && (
                    <Card className="gap-2 p-4">
                      <p className="text-muted-foreground text-xs">Weidemelk (120 dagen × 6 uur)</p>
                      <p className="text-2xl font-semibold tabular-nums">
                        {summary.weidemelkDays}
                        <span className="text-muted-foreground text-sm font-normal">
                          /120 dagen
                        </span>
                      </p>
                      <Progress
                        value={Math.min(100, (summary.weidemelkDays / 120) * 100)}
                        aria-label="Voortgang naar Weidemelk"
                      />
                    </Card>
                  )}
                  <StatTile
                    label="Beweidingsplatform"
                    value={`${summary.platformArea.toLocaleString("nl-NL", { maximumFractionDigits: 2 })} ha`}
                    detail={
                      summary.platformGvePerHa !== null
                        ? `${summary.platformGvePerHa.toLocaleString("nl-NL")} GVE/ha op het platform`
                        : "Nog geen beweiding"
                    }
                  />
                </div>
              </section>

              {/* Grazing of the last and coming days */}
              <GrazingWindow
                centerDay={centerDay}
                fields={grazingFields}
                calendarHref={calendarHref}
              />

              {/* Herds */}
              <section className="space-y-3" aria-labelledby="melkvee-koppels">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="melkvee-koppels" className="text-lg font-semibold">
                    Koppels
                  </h2>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {totalLsuToday !== null && <LsuMomentToggle />}
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-xs"
                      nativeButton={false}
                      render={<NavLink to={`/farm/${b_id_farm}/${calendar}/livestock/animals`} />}
                    >
                      <Warehouse className="h-3.5 w-3.5" />
                      Al het vee bekijken
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                  {herds.map((herd) => (
                    <HerdCard
                      key={herd.l_id_herd}
                      b_id_farm={b_id_farm}
                      calendar={calendar}
                      herd={herd}
                      allHerds={herds}
                      status={herd.status}
                      canWrite={farmWritePermission}
                    />
                  ))}
                </div>
              </section>
            </div>
          )}
        </FarmContent>
      </div>

      <GrazingPopover
        key={grazingSession}
        open={grazingField !== null}
        onOpenChange={(open) => {
          if (!open) setGrazingField(null)
        }}
        b_id_farm={b_id_farm}
        calendar={calendar}
        field={grazingField}
        initialStartDate={centerDay}
        initialEndDate={centerDay}
        herds={grazingHerds}
        canWrite={farmWritePermission}
      />
      <AddAnimalDialog
        open={isAddAnimalOpen}
        onOpenChange={setIsAddAnimalOpen}
        herds={herds}
        defaultArrivalDay={defaultArrivalDay}
        defaultBirthDay={defaultBirthDay}
      />
      <AddHerdDialog
        open={isAddHerdOpen}
        onOpenChange={setIsAddHerdOpen}
        categories={categories}
        defaultArrivalDay={defaultArrivalDay}
        allowEmpty={herds.some((h) => h.identified > 0)}
      />
    </PageContainer>
  )
}
