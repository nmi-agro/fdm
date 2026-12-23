import {
  checkPermission,
  getAnimalCategoriesForFarm,
  getAnimalsForFarm,
  getAnimalsForFarmInPeriod,
  getFarm,
  getFarms,
  leavingMethodOptions,
} from "@nmi-agro/fdm-core"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Filter, Plus, Search } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  NavLink,
  useLoaderData,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { AddAnimalDialog } from "~/components/blocks/livestock/add-animal-dialog"
import { AddHerdDialog } from "~/components/blocks/livestock/add-herd-dialog"
import { HerdCard } from "~/components/blocks/livestock/herd-card"
import { LsuMomentToggle } from "~/components/blocks/livestock/lsu-moment-toggle"
import { RvoAnimalImportButton } from "~/components/blocks/livestock/rvo-import-button"
import { PageContainer } from "~/components/custom/page-container"
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbSeparator } from "~/components/ui/breadcrumb"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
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
import { getCalendar, getTimeframe } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { birthDefaultKey, herdArrivalDefaultKey } from "~/lib/grazing-dates"
import { getHerdCards } from "~/lib/herd-cards.server"
import { handleLivestockEvent, isLivestockIntent } from "~/lib/livestock-events.server"
import { serverNow } from "~/lib/server-now.server"

export const handle: HelpHandle = { help: "veestapel-dieren" }

export const meta: MetaFunction = () => {
  return [
    { title: `Vee | ${clientConfig.name}` },
    {
      name: "description",
      content: "Bekijk alle individuele dieren en koppels op dit bedrijf.",
    },
  ]
}

/** A date in the list, e.g. "3 mei 2024". */
const formatAnimalDate = (iso: string) => format(new Date(iso), "d MMM yyyy", { locale: nl })

/** A number as typed or printed: without spaces and in lower case, so "NL 5420 8592 9" matches. */
const normalizeNumber = (value: string) => value.replace(/\s+/g, "").toLowerCase()

/** The value of the herd filter that shows the animals that left the farm in the year. */
const DEPARTED = "departed"

type SortKey = "worknumber" | "eartag" | "herd" | "birth" | "arrival"

export async function loader({ request, params }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    const calendar = getCalendar(params)

    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }

    const session = await getSession(request)
    const timeframe = getTimeframe(params)
    const period = {
      start: timeframe.start ?? new Date(`${calendar}-01-01T00:00:00`),
      end: timeframe.end ?? serverNow(),
    }
    const [farm, farms, herds, animals, animalsInYear, categories] = await Promise.all([
      getFarm(fdm, session.principal_id, b_id_farm),
      getFarms(fdm, session.principal_id),
      // The herds with their number of animals and today's grazing, for the herd cards
      getHerdCards(
        session.principal_id,
        b_id_farm,
        timeframe,
        Number.parseInt(calendar, 10) || new Date().getFullYear(),
      ),
      getAnimalsForFarm(fdm, session.principal_id, b_id_farm),
      // Also the animals that left the farm during the year, for the "Afgevoerd" view
      getAnimalsForFarmInPeriod(fdm, session.principal_id, b_id_farm, period),
      getAnimalCategoriesForFarm(fdm, session.principal_id, b_id_farm),
    ])
    const activeIds = new Set(animals.map((a) => a.l_id_animal))
    const toRow = (a: (typeof animals)[number]) => ({
      l_id_animal: a.l_id_animal,
      l_id_eartag: a.l_id_eartag,
      l_id_worknumber: a.l_id_worknumber,
      l_specie: a.l_specie,
      l_birth_date: a.l_birth_date ? new Date(a.l_birth_date).toISOString() : null,
      l_sex: a.l_sex,
      l_arriving_date: a.l_arriving_date ? new Date(a.l_arriving_date).toISOString() : null,
      l_leaving_date: a.l_leaving_date ? new Date(a.l_leaving_date).toISOString() : null,
      l_leaving_method: a.l_leaving_method,
      // The Dutch label, so fdm-core stays out of the browser bundle
      leavingLabel: leavingMethodOptions.find((o) => o.value === a.l_leaving_method)?.label ?? null,
      l_id_herd: a.l_id_herd,
      l_category: a.l_category,
    })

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
      b_name_farm: farm.b_name_farm,
      calendar,
      farmOptions,
      herds,
      categories,
      defaultArrivalDay: herdArrivalDefaultKey(calendar, serverNow()),
      defaultBirthDay: birthDefaultKey(calendar, serverNow()),
      animals: animals.map(toRow),
      // Animals that left in the year and are not on the farm now; not those that left later
      departed: animalsInYear
        .filter(
          (a) =>
            !activeIds.has(a.l_id_animal) &&
            a.l_leaving_date &&
            new Date(a.l_leaving_date) <= period.end,
        )
        .map(toRow),
      farmWritePermission,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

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

    // Animals and the herd actions of the herd cards
    const formData = await request.formData()
    if (isLivestockIntent(formData.get("intent"))) {
      return await handleLivestockEvent(formData, {
        principal_id: session.principal_id,
        b_id_farm,
      })
    }

    throw data("Ongeldige actie", { status: 400 })
  } catch (error) {
    return handleActionError(error)
  }
}

export default function AnimalsOverviewPage() {
  const {
    b_id_farm,
    calendar,
    farmOptions,
    herds,
    categories,
    defaultArrivalDay,
    defaultBirthDay,
    animals: activeAnimals,
    departed,
    farmWritePermission,
  } = useLoaderData<typeof loader>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()

  // "Dieren bekijken" links to the list (#vee-dieren). The app restores the scroll position per
  // path, which wins over the hash on a second visit or a click on this page itself, so scroll to
  // the list after that restore (a layout effect) on every such navigation
  useEffect(() => {
    if (location.hash !== "#vee-dieren") return
    document.getElementById("vee-dieren")?.scrollIntoView()
  }, [location.key, location.hash])

  // The herd filter lives in the URL, so "Dieren bekijken" on a herd card filters the table, and
  // so does the search, so the back link of an animal returns to the same list
  const selectedHerdFilter = searchParams.get("herd") ?? "all"
  const showDeparted = selectedHerdFilter === DEPARTED
  const animals = showDeparted ? departed : activeAnimals
  const [search, setSearch] = useState(() => searchParams.get("q") ?? "")
  // No sort chosen: by herd (in the order of the cards), then by work number
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null)

  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isAddHerdOpen, setIsAddHerdOpen] = useState(false)

  const herdNameMap = useMemo(
    () => new Map(herds.map((h) => [h.l_id_herd, h.l_herd_name])),
    [herds],
  )
  // The animals per herd now, as the filter counts them (the same count as on the cards)
  const herdCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const a of activeAnimals) {
      if (a.l_id_herd) counts.set(a.l_id_herd, (counts.get(a.l_id_herd) ?? 0) + 1)
    }
    return counts
  }, [activeAnimals])
  const herdOrder = useMemo(() => new Map(herds.map((h, i) => [h.l_id_herd, i])), [herds])

  // Columns that no animal has a value for stay hidden
  const hasBirthDates = animals.some((a) => a.l_birth_date)
  const hasSexes = animals.some((a) => a.l_sex)
  const columnCount = 5 + (hasBirthDates ? 1 : 0) + (hasSexes ? 1 : 0)

  const filteredAnimals = useMemo(() => {
    const q = search.toLowerCase().trim()
    const qNumber = normalizeNumber(search)
    const matches = animals.filter((a) => {
      if (!showDeparted && selectedHerdFilter !== "all" && a.l_id_herd !== selectedHerdFilter) {
        return false
      }
      if (!q) return true
      // Numbers also match when typed with or without spaces
      if (
        [a.l_id_worknumber, a.l_id_eartag].some(
          (value) => value && normalizeNumber(value).includes(qNumber),
        )
      ) {
        return true
      }
      // The other columns as they are shown: herd, category, dates and sex
      const shown = [
        a.l_id_herd ? herdNameMap.get(a.l_id_herd) : null,
        a.l_category,
        a.l_birth_date ? formatAnimalDate(a.l_birth_date) : null,
        a.l_sex === "female" ? "Vrouwelijk" : a.l_sex === "male" ? "Mannelijk" : null,
        a.l_arriving_date ? formatAnimalDate(a.l_arriving_date) : null,
        a.l_leaving_date ? formatAnimalDate(a.l_leaving_date) : null,
      ]
      return shown.some((value) => value?.toLowerCase().includes(q))
    })

    // Work numbers as the farmer counts (2 before 10); empty values always last
    const byText = (a: string | null | undefined, b: string | null | undefined) => {
      if (!a) return b ? 1 : 0
      if (!b) return -1
      return a.localeCompare(b, "nl", { numeric: true })
    }
    const byWorknumber = (a: (typeof matches)[number], b: (typeof matches)[number]) =>
      byText(a.l_id_worknumber, b.l_id_worknumber)
    const byHerd = (a: (typeof matches)[number], b: (typeof matches)[number]) =>
      (a.l_id_herd ? (herdOrder.get(a.l_id_herd) ?? herds.length) : herds.length) -
      (b.l_id_herd ? (herdOrder.get(b.l_id_herd) ?? herds.length) : herds.length)

    if (!sort) return matches.sort((a, b) => byHerd(a, b) || byWorknumber(a, b))
    const direction = sort.desc ? -1 : 1
    const compare = {
      worknumber: byWorknumber,
      eartag: (a: (typeof matches)[number], b: (typeof matches)[number]) =>
        byText(a.l_id_eartag, b.l_id_eartag),
      herd: byHerd,
      birth: (a: (typeof matches)[number], b: (typeof matches)[number]) =>
        byText(a.l_birth_date, b.l_birth_date),
      arrival: (a: (typeof matches)[number], b: (typeof matches)[number]) =>
        showDeparted
          ? byText(a.l_leaving_date, b.l_leaving_date)
          : byText(a.l_arriving_date, b.l_arriving_date),
    }[sort.key]
    return matches.sort((a, b) => direction * compare(a, b) || byWorknumber(a, b))
  }, [
    animals,
    showDeparted,
    selectedHerdFilter,
    search,
    herdNameMap,
    herdOrder,
    herds.length,
    sort,
  ])

  // "Dieren van Melkkoeien (60 van 80)": the herd that is chosen, and how many of all animals
  // the list shows when a filter or search leaves some out
  const selectedHerdName = showDeparted
    ? null
    : selectedHerdFilter === "all"
      ? null
      : (herdNameMap.get(selectedHerdFilter) ?? null)
  const listTotal = showDeparted
    ? departed.length
    : selectedHerdFilter === "all"
      ? activeAnimals.length
      : (herdCounts.get(selectedHerdFilter) ?? 0)
  const shownCount = filteredAnimals.length
  const animalsHeading = `${
    showDeparted
      ? `Afgevoerd in ${calendar}`
      : selectedHerdName
        ? `Dieren van ${selectedHerdName}`
        : "Dieren"
  } (${shownCount === listTotal ? shownCount : `${shownCount} van ${listTotal}`})`

  const handleHerdFilterChange = (val: string) => {
    if (val === "all") {
      searchParams.delete("herd")
    } else {
      searchParams.set("herd", val)
    }
    setSearchParams(searchParams, { replace: true })
  }
  const handleSearchChange = (value: string) => {
    setSearch(value)
    if (value) searchParams.set("q", value)
    else searchParams.delete("q")
    setSearchParams(searchParams, { replace: true, preventScrollReset: true })
  }
  const toggleSort = (key: SortKey) =>
    setSort((current) =>
      current?.key === key ? (current.desc ? null : { key, desc: true }) : { key, desc: false },
    )

  // The list as it is now, so the back link of an animal returns to it
  const listQuery = searchParams.toString()
  const animalHref = (l_id_animal: string) =>
    `/farm/${b_id_farm}/${calendar}/livestock/animal/${l_id_animal}${listQuery ? `?${listQuery}` : ""}`

  const handleRowClick = (l_id_animal: string) => {
    void navigate(animalHref(l_id_animal))
  }

  const sortHeader = (key: SortKey, label: string, className?: string) => {
    const active = sort?.key === key
    const Icon = active ? (sort.desc ? ArrowDown : ArrowUp) : ArrowUpDown
    return (
      <TableHead
        className={cn("max-md:h-auto max-md:w-auto max-md:p-0", className)}
        aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}
      >
        <button
          type="button"
          onClick={() => toggleSort(key)}
          className={cn(
            "hover:text-foreground focus-visible:ring-ring -mx-1 inline-flex items-center gap-1 rounded px-1 focus-visible:ring-2 focus-visible:outline-none pointer-coarse:min-h-11",
            active && "text-foreground",
          )}
        >
          <span>{label}</span>
          <Icon
            aria-hidden="true"
            className={active ? "h-3.5 w-3.5" : "text-muted-foreground/60 h-3.5 w-3.5"}
          />
        </button>
      </TableHead>
    )
  }

  return (
    <PageContainer className="bg-background">
      <Header
        action={{
          to: `/farm/${b_id_farm}/${calendar}/livestock`,
          label: "Terug naar Melkvee",
          disabled: false,
          variant: "outline",
        }}
      >
        <HeaderFarm b_id_farm={b_id_farm} farmOptions={farmOptions} />
        <BreadcrumbSeparator className="hidden xl:block" />
        <BreadcrumbItem className="hidden xl:block">
          <BreadcrumbLink render={<NavLink to={`/farm/${b_id_farm}/${calendar}/livestock`} />}>
            Melkvee
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>Vee</BreadcrumbItem>
      </Header>

      <div>
        <FarmTitle
          title="Vee"
          description="Uw koppels en de dieren erin. Verplaats dieren tussen koppels, bekijk een dier of haal uw dieren op bij RVO."
          rightNode={
            farmWritePermission && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsAddHerdOpen(true)}
                  className="gap-1.5 text-xs pointer-coarse:h-10"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Koppel toevoegen</span>
                </Button>
                <Button
                  size="sm"
                  onClick={() => setIsAddOpen(true)}
                  disabled={herds.length === 0}
                  className="gap-1.5 text-xs pointer-coarse:h-10"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Dier toevoegen</span>
                </Button>
                <RvoAnimalImportButton b_id_farm={b_id_farm} calendar={calendar} />
              </div>
            )
          }
        />

        <FarmContent>
          <div className="space-y-8">
            {/* Herds first: how many animals each has, and the actions to manage them */}
            <section className="space-y-3" aria-labelledby="vee-koppels">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <h2 id="vee-koppels" className="text-lg font-semibold">
                    Koppels
                  </h2>
                  <p className="text-muted-foreground text-xs text-pretty">
                    {herds.some((h) => h.identified === 0) &&
                      "Bij een koppel zonder levensnummers voert u met − en + een dier af of voegt u er een toe. "}
                    Via het menu van een koppel wijzigt u de naam, verplaatst u alle dieren naar een
                    andere koppel of verwijdert u de koppel.
                  </p>
                </div>
                {herds.some((h) => h.lsuToday !== null) && <LsuMomentToggle />}
              </div>
              {herds.length === 0 ? (
                <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-sm">
                  Nog geen koppels. Voeg een koppel toe om dieren te registreren.
                </p>
              ) : (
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
              )}
            </section>

            <section className="space-y-4" aria-labelledby="vee-dieren">
              <div className="space-y-0.5">
                {/* The heading says which animals the list shows: of one herd, and how many of
                    all animals when a filter or search hides some. "Dieren bekijken" on a herd
                    card links here (#vee-dieren). */}
                <h2 id="vee-dieren" className="scroll-mt-4 text-lg font-semibold">
                  <span key={`${selectedHerdName ?? "all"}-${shownCount}`}>{animalsHeading}</span>
                </h2>
                <p
                  key={showDeparted ? "departed" : "active"}
                  className="text-muted-foreground text-xs"
                >
                  {showDeparted
                    ? `De dieren die in ${calendar} het bedrijf hebben verlaten.`
                    : "Alle dieren in uw koppels. Kies een koppel om alleen de dieren van die koppel te zien."}
                </p>
              </div>
              {/* Filters Bar */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex max-w-md flex-1 items-center gap-3">
                  <div className="relative flex-1">
                    <Search
                      aria-hidden="true"
                      className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4"
                    />
                    <Input
                      type="search"
                      placeholder="Zoek op nummer, koppel of datum"
                      aria-label="Zoek een dier op werknummer, levensnummer, koppel of datum"
                      value={search}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      // 16px on a phone, so iOS does not zoom in when the field gets focus
                      className="pl-9 md:text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Filter aria-hidden="true" className="text-muted-foreground h-4 w-4" />
                  <Select
                    value={selectedHerdFilter}
                    items={[
                      { value: "all", label: `Alle koppels (${activeAnimals.length})` },
                      ...herds.map((h) => ({
                        value: h.l_id_herd,
                        label: `${h.l_herd_name} (${herdCounts.get(h.l_id_herd) ?? 0})`,
                      })),
                      ...(departed.length > 0
                        ? [
                            {
                              value: DEPARTED,
                              label: `Afgevoerd in ${calendar} (${departed.length})`,
                            },
                          ]
                        : []),
                    ]}
                    onValueChange={(v) => {
                      if (v !== null) handleHerdFilterChange(v)
                    }}
                  >
                    <SelectTrigger
                      className="w-full text-xs sm:w-64"
                      aria-label="Toon de dieren van"
                    >
                      <SelectValue placeholder="Filter op koppel" />
                    </SelectTrigger>
                    <SelectContent align="end" className="w-auto max-w-[min(28rem,90vw)]">
                      <SelectItem value="all">Alle koppels ({activeAnimals.length})</SelectItem>
                      {herds.map((h) => (
                        <SelectItem key={h.l_id_herd} value={h.l_id_herd}>
                          {h.l_herd_name} ({herdCounts.get(h.l_id_herd) ?? 0})
                        </SelectItem>
                      ))}
                      {departed.length > 0 && (
                        <SelectItem value={DEPARTED}>
                          Afgevoerd in {calendar} ({departed.length})
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Animals Table */}
              <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
                {/* On a phone every animal is a two-line item (work number and koppel on the
                    left, life number and date on the right) and the headings become a row of
                    sort buttons. Birth date and sex stay on the animal's own page there. */}
                <Table className="whitespace-nowrap max-md:block">
                  <TableHeader className="max-md:block">
                    <TableRow className="max-md:flex max-md:flex-wrap max-md:gap-x-4 max-md:px-3 max-md:py-2 max-md:hover:bg-transparent">
                      {sortHeader("worknumber", "Werknr", "w-24")}
                      {sortHeader("eartag", "Levensnummer", "w-44")}
                      {sortHeader("herd", "Koppel")}
                      {hasBirthDates && sortHeader("birth", "Geboortedatum", "max-md:hidden")}
                      {hasSexes && <TableHead className="max-md:hidden">Geslacht</TableHead>}
                      {sortHeader("arrival", showDeparted ? "Afgevoerd" : "Op bedrijf sinds")}
                      <TableHead className="w-12 text-right max-md:hidden">
                        <span className="sr-only">Openen</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="max-md:block">
                    {filteredAnimals.length === 0 ? (
                      <TableRow className="max-md:block">
                        <TableCell
                          colSpan={columnCount}
                          className="text-muted-foreground py-12 text-center whitespace-normal max-md:block"
                        >
                          {search || (selectedHerdFilter !== "all" && !showDeparted)
                            ? "Geen dieren gevonden voor deze selectie."
                            : "Nog geen dieren geregistreerd op dit bedrijf."}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredAnimals.map((animal) => {
                        const herdName = animal.l_id_herd
                          ? (herdNameMap.get(animal.l_id_herd) ?? "Koppel")
                          : "—"
                        return (
                          <TableRow
                            key={animal.l_id_animal}
                            onClick={() => handleRowClick(animal.l_id_animal)}
                            className={cn(
                              "hover:bg-muted/50 cursor-pointer transition-colors",
                              "max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto_auto] max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:px-3 max-md:py-2.5 max-md:[grid-template-areas:'work_tag_open''herd_date_open']",
                              showDeparted && "text-muted-foreground",
                            )}
                          >
                            <TableCell className="text-xs font-semibold tabular-nums max-md:p-0 max-md:text-sm max-md:[grid-area:work]">
                              {/* The link makes the row reachable by keyboard */}
                              <NavLink
                                to={animalHref(animal.l_id_animal)}
                                onClick={(e) => e.stopPropagation()}
                                className="underline-offset-2 hover:underline focus-visible:underline"
                              >
                                {animal.l_id_worknumber ?? "Zonder werknr"}
                              </NavLink>
                            </TableCell>
                            <TableCell className="text-xs tabular-nums max-md:p-0 max-md:text-right max-md:[grid-area:tag]">
                              {animal.l_id_eartag ? (
                                <span>{animal.l_id_eartag}</span>
                              ) : (
                                <span className="text-muted-foreground">
                                  <span aria-hidden="true">—</span>
                                  <span className="sr-only">Geen levensnummer</span>
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="max-w-56 text-xs font-medium max-md:max-w-none max-md:min-w-0 max-md:p-0 max-md:font-normal max-md:[grid-area:herd]">
                              <span className="block truncate" title={herdName}>
                                {herdName}
                              </span>
                            </TableCell>
                            {hasBirthDates && (
                              <TableCell className="text-muted-foreground text-xs tabular-nums max-md:hidden">
                                {animal.l_birth_date ? formatAnimalDate(animal.l_birth_date) : "—"}
                              </TableCell>
                            )}
                            {hasSexes && (
                              <TableCell className="text-xs max-md:hidden">
                                {animal.l_sex === "female"
                                  ? "Vrouwelijk"
                                  : animal.l_sex === "male"
                                    ? "Mannelijk"
                                    : "—"}
                              </TableCell>
                            )}
                            <TableCell className="text-muted-foreground text-xs tabular-nums max-md:p-0 max-md:text-right max-md:whitespace-normal max-md:[grid-area:date]">
                              {showDeparted ? (
                                <span>
                                  {animal.l_leaving_date
                                    ? formatAnimalDate(animal.l_leaving_date)
                                    : "—"}
                                  {animal.leavingLabel && ` · ${animal.leavingLabel}`}
                                </span>
                              ) : animal.l_arriving_date ? (
                                formatAnimalDate(animal.l_arriving_date)
                              ) : (
                                "—"
                              )}
                            </TableCell>
                            <TableCell className="text-right max-md:p-0 max-md:[grid-area:open]">
                              <ChevronRight
                                aria-hidden="true"
                                className="text-muted-foreground inline-block h-4 w-4"
                              />
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </section>
          </div>
        </FarmContent>
      </div>

      <AddAnimalDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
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
