import type {
  AnimalDiff,
  AnimalImportChoice,
  AnimalImportChoiceValues,
  ImportReviewAction,
  RvoAnimalReviewItem,
  RvoAnimalsProgress,
  RvoAnimalWarning,
  RvoImportAnimal,
} from "@nmi-agro/fdm-rvo"
import { getDefaultHerdName } from "@nmi-agro/fdm-data"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Info,
  Loader2,
  Search,
} from "lucide-react"
import {
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react"
import { Form, NavLink, useBlocker, useNavigation } from "react-router"
import type {
  AnimalImportActionResult,
  AnimalImportCategoryOption,
  AnimalImportFetchResult,
  AnimalImportHerdOption,
  AnimalImportReview,
} from "~/lib/rvo-animal-import.server"
import type { RvoMaintenance } from "~/lib/rvo-maintenance"
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { RvoMaintenanceNotice } from "~/components/blocks/rvo/connect-card"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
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
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { Progress } from "~/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { Switch } from "~/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { compareByAnimalCategory } from "~/lib/animal-category-order"
import { clientConfig } from "~/lib/config"

/** Dutch labels of the values the review shows, from the options of fdm-core. */
export interface AnimalImportLabels {
  species: Record<string, string>
  arriving: Record<string, string>
  leaving: Record<string, string>
  coatColor: Record<string, string>
}

type Status = `${RvoAnimalReviewItem["status"]}`

const STATUS_LABELS: Record<Status, string> = {
  NEW_REMOTE: "Nieuw",
  LINK_SUGGESTED: "Geteld dier",
  MATCH: "Gelijk",
  CONFLICT: "Verschilt",
  NEW_LOCAL: "Niet bij RVO",
}

const STATUS_DESCRIPTIONS: Record<Status, string> = {
  NEW_REMOTE: "Staat bij RVO, nog niet op het bedrijf",
  LINK_SUGGESTED: "Gekoppeld aan een geteld dier zonder levensnummer",
  MATCH: "Hetzelfde als bij RVO",
  CONFLICT: "Staat bij RVO met andere gegevens",
  NEW_LOCAL: "Staat niet bij RVO voor dit jaar",
}

// Quiet for the statuses that are common on a first import; filled only for a difference
const STATUS_VARIANTS: Record<Status, "default" | "secondary" | "outline" | "destructive"> = {
  NEW_REMOTE: "outline",
  LINK_SUGGESTED: "secondary",
  MATCH: "outline",
  CONFLICT: "default",
  NEW_LOCAL: "secondary",
}

/** No actions: one shared array, so a row without actions keeps the same props. */
const NO_ACTIONS: ImportReviewAction[] = []

function getActionLabel(action: ImportReviewAction, status: Status): string {
  switch (action) {
    case "ADD_REMOTE":
      return status === "LINK_SUGGESTED" ? "Als nieuw dier toevoegen" : "Toevoegen"
    case "UPDATE_FROM_REMOTE":
      return status === "LINK_SUGGESTED" ? "Koppelen en bijwerken" : "Bijwerken met RVO"
    case "KEEP_LOCAL":
      return "Laten zoals het is"
    case "REMOVE_LOCAL":
      return "Verwijderen"
    case "IGNORE":
      return "Niet toevoegen"
    default:
      return "Geen actie"
  }
}

const DIFF_LABELS: Record<AnimalDiff, string> = {
  l_id_worknumber: "Werknummer",
  l_birth_date: "Geboortedatum",
  l_sex: "Geslacht",
  l_coatcolor: "Haarkleur",
  l_id_eartag_mother: "Levensnummer moeder",
  l_arriving_date: "Aankomst",
  l_arriving_method: "Manier van aankomst",
  l_leaving_date: "Vertrek",
  l_leaving_method: "Manier van vertrek",
}

const DATE_DIFFS = new Set<AnimalDiff>([
  "l_arriving_date",
  "l_arriving_method",
  "l_leaving_date",
  "l_leaving_method",
])

const SEX_LABELS: Record<string, string> = { female: "Vrouwelijk", male: "Mannelijk" }

const formatDay = (date: Date | string) => format(new Date(date), "d MMM yyyy", { locale: nl })

// --- Fetching --------------------------------------------------------------------------------

/** Shown while the animals are requested at I&R. */
export function AnimalImportFetching({
  farmName,
  calendar,
  progress,
  secondsLeft = null,
}: {
  farmName: string
  calendar: string
  /** How far the request at I&R is; `null` before the first step is reported. */
  progress: RvoAnimalsProgress | null
  /** The estimated time left, once enough animals are done to tell; otherwise `null`. */
  secondsLeft?: number | null
}) {
  const step = describeProgress(progress)
  const timeLeft = describeTimeLeft(secondsLeft)
  // Only the details step can tell how much is left; the steps before it are short
  const value =
    progress?.step === "details"
      ? progress.total > 0
        ? Math.round((progress.done / progress.total) * 100)
        : 100
      : null
  return (
    <>
      <FarmTitle
        title="Dieren ophalen bij RVO"
        description={`De dieren van ${farmName} in ${calendar} worden opgehaald.`}
      />
      <FarmContent>
        <div className="mx-auto w-full py-6 sm:w-[600px]">
          <Card>
            <CardContent className="space-y-4">
              <Progress value={value} aria-label="Voortgang van het ophalen bij RVO">
                {/* Keyed text, so React replaces it instead of patching a translated node */}
                <p key={step} className="text-sm font-medium" aria-live="polite">
                  {step}
                </p>
              </Progress>
              {timeLeft && (
                <p key={timeLeft} className="text-muted-foreground text-sm tabular-nums">
                  {timeLeft}
                </p>
              )}
              <p className="text-muted-foreground text-sm text-pretty">
                Per dier vragen we de verblijven op het bedrijf en de reden van afvoer op. Bij een
                paar honderd dieren duurt dat een tot twee minuten. Laat deze pagina open.
              </p>
            </CardContent>
          </Card>
        </div>
      </FarmContent>
    </>
  )
}

/** The step of the request at I&R in Dutch, with its count where it has one. */
function describeProgress(progress: RvoAnimalsProgress | null): string {
  if (!progress || progress.step === "ubns") return "UBN's van het bedrijf opzoeken…"
  if (progress.step === "lists") {
    return progress.total > 1
      ? `Dierlijsten opvragen: ${progress.done} van ${progress.total}`
      : "Dierlijst opvragen…"
  }
  return `Gegevens per dier: ${progress.done.toLocaleString("nl-NL")} van ${progress.total.toLocaleString("nl-NL")}`
}

/** The estimated time left in Dutch, rounded as a person would say it. */
function describeTimeLeft(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds)) return null
  if (seconds < 50) return "Nog minder dan een minuut"
  const minutes = Math.round(seconds / 60)
  return minutes <= 1 ? "Nog ongeveer een minuut" : `Nog ongeveer ${minutes} minuten`
}

/** Animals that must be done before the rate of the details step says something. */
const ESTIMATE_AFTER = 20

/** A `YYYY-MM-DDTHH:mm:ss.sssZ` string, as `JSON.stringify` writes a `Date`. */
const ISO_MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

/** Reads the review that the stream sends, with its dates as `Date` again. */
function parseFetchResult(json: string): AnimalImportFetchResult {
  return JSON.parse(json, (_key, value: unknown) =>
    typeof value === "string" && ISO_MOMENT.test(value) ? new Date(value) : value,
  ) as AnimalImportFetchResult
}

/** The state of fetching the animals through the stream. */
type AnimalImportStreamState =
  | {
      phase: "running"
      progress: RvoAnimalsProgress | null
      /** The estimated seconds left, from the pace of the details step so far. */
      secondsLeft: number | null
    }
  | { phase: "done"; result: AnimalImportFetchResult }

const STREAM_START: AnimalImportStreamState = {
  phase: "running",
  progress: null,
  secondsLeft: null,
}

/** One stream: its state, the components that show it, and the connection while it runs. */
interface AnimalImportStream {
  state: AnimalImportStreamState
  listeners: Set<() => void>
  source: EventSource | null
  /** When the details step was first reported, and how many animals were done then. */
  detailsStart: { at: number; done: number } | null
}

/** The seconds left at the pace since the details step started; `null` until it says enough. */
function estimateSecondsLeft(
  start: AnimalImportStream["detailsStart"],
  progress: RvoAnimalsProgress,
  now: number,
): number | null {
  if (!start || progress.step !== "details") return null
  const done = progress.done - start.done
  if (done < ESTIMATE_AFTER || now <= start.at) return null
  const perAnimal = (now - start.at) / 1000 / done
  return (progress.total - progress.done) * perAnimal
}

/**
 * The streams by visit. The stream route uses the RVO token once, so a visit must open one
 * connection, also when React mounts the page twice (as it does in development).
 */
const animalImportStreams = new Map<string, AnimalImportStream>()

function openAnimalImportStream(streamUrl: string): AnimalImportStream {
  const stream: AnimalImportStream = {
    state: STREAM_START,
    listeners: new Set(),
    source: null,
    detailsStart: null,
  }
  const update = (state: AnimalImportStreamState) => {
    stream.state = state
    for (const listener of stream.listeners) listener()
  }
  const source = new EventSource(streamUrl)
  stream.source = source
  source.addEventListener("progress", (event) => {
    const progress = JSON.parse((event as MessageEvent<string>).data) as RvoAnimalsProgress
    const now = Date.now()
    if (progress.step === "details" && !stream.detailsStart) {
      stream.detailsStart = { at: now, done: progress.done }
    }
    update({
      phase: "running",
      progress,
      secondsLeft: estimateSecondsLeft(stream.detailsStart, progress, now),
    })
  })
  source.addEventListener("result", (event) => {
    // Closed before the server ends the stream, so the browser does not connect again
    source.close()
    stream.source = null
    update({ phase: "done", result: parseFetchResult((event as MessageEvent<string>).data) })
  })
  source.addEventListener("error", () => {
    source.close()
    stream.source = null
    if (stream.state.phase === "done") return
    update({
      phase: "done",
      result: {
        status: "error",
        accessDenied: false,
        ubnNotFound: false,
        message:
          "De verbinding met de server is verbroken tijdens het ophalen. Probeer het opnieuw.",
      },
    })
  })
  return stream
}

/**
 * Fetches the animals through the stream route, with its progress. One stream per `streamKey`:
 * the page gives a new key on every visit. The connection closes once the last component that
 * shows it is gone; a finished stream keeps its result for the visit.
 */
export function useAnimalImportStream(
  streamKey: string,
  streamUrl: string,
): AnimalImportStreamState {
  const subscribe = useCallback(
    (listener: () => void) => {
      let stream = animalImportStreams.get(streamKey)
      if (!stream) {
        stream = openAnimalImportStream(streamUrl)
        animalImportStreams.set(streamKey, stream)
      }
      const current = stream
      current.listeners.add(listener)
      return () => {
        current.listeners.delete(listener)
        // A remount follows right away in development: only close when nobody came back
        queueMicrotask(() => {
          if (current.listeners.size > 0 || current.state.phase === "done") return
          current.source?.close()
          animalImportStreams.delete(streamKey)
        })
      }
    },
    [streamKey, streamUrl],
  )
  const getSnapshot = useCallback(
    () => animalImportStreams.get(streamKey)?.state ?? STREAM_START,
    [streamKey],
  )
  return useSyncExternalStore(subscribe, getSnapshot, () => STREAM_START)
}

// --- Development mode ------------------------------------------------------------------------

/** Starts a request in the I&R development mode, on RVO's acceptance environment. */
export function RvoAnimalDevCard({
  calendar,
  isStarting,
  maintenance = null,
  actionPath,
}: {
  calendar: string
  isStarting: boolean
  /** Maintenance of I&R; while it is active, fetching is not possible, as on the real card. */
  maintenance?: RvoMaintenance | null
  /** Where the card posts to start; the current route when not set. */
  actionPath?: string
}) {
  const inMaintenance = maintenance?.status === "active"
  return (
    <Card className="w-full">
      <Form method="post" action={actionPath} className="flex flex-col gap-6">
        <input type="hidden" name="intent" value="start_dev_import" />
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle role="heading" aria-level={2}>
              Dieren ophalen bij RVO
            </CardTitle>
            <Badge variant="outline" className="text-muted-foreground gap-1 font-normal">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Testomgeving
            </Badge>
          </div>
          <CardDescription className="text-pretty">
            De I&amp;R-ontwikkelmodus staat aan. De dieren komen van het testbedrijf in de
            acceptatieomgeving van RVO, niet van dit bedrijf. U beoordeelt alle verschillen voordat
            er iets verandert.
          </CardDescription>
        </CardHeader>
        {maintenance && (
          <CardContent>
            <RvoMaintenanceNotice maintenance={maintenance} service="ienr" />
          </CardContent>
        )}
        <CardFooter>
          <Button type="submit" disabled={isStarting || inMaintenance} className="w-full">
            {isStarting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Ophalen…</span>
              </>
            ) : (
              <span>Dieren van {calendar} ophalen</span>
            )}
          </Button>
        </CardFooter>
      </Form>
    </Card>
  )
}

// --- Targets ---------------------------------------------------------------------------------

/** Whether a herd or category is for the species of an animal; a horse may become a pony. */
function fitsSpecies(target: string | null, remote: RvoImportAnimal): boolean {
  if (target === remote.l_specie) return true
  return remote.l_specie === "horse" && target === "pony"
}

function allowsSex(sexOptions: string[] | null, sex: string | null): boolean {
  return sex === null || sexOptions === null || sexOptions.includes(sex)
}

function dayKey(date: Date | string): string {
  return format(new Date(date), "yyyy-MM-dd")
}

/** Whether a herd runs during the stay of an animal, as fdm-core requires. */
function herdRunsDuring(herd: AnimalImportHerdOption, remote: RvoImportAnimal): boolean {
  if (herd.l_start && dayKey(herd.l_start) > dayKey(remote.l_arriving_date)) return false
  if (herd.l_end && (!remote.l_leaving_date || dayKey(herd.l_end) < dayKey(remote.l_leaving_date)))
    return false
  return true
}

interface TargetOption {
  value: string
  label: string
  values: AnimalImportChoiceValues
}

/** The herds and new herds an animal from I&R can go to. */
function getTargetOptions(
  remote: RvoImportAnimal,
  herds: AnimalImportHerdOption[],
  categories: AnimalImportCategoryOption[],
): TargetOption[] {
  const pony = (specie: string | null) =>
    remote.l_specie === "horse" && specie === "pony" ? { l_specie: "pony" as const } : {}
  const existing = herds
    .filter(
      (herd) =>
        fitsSpecies(herd.l_specie, remote) &&
        allowsSex(herd.l_sex_options, remote.l_sex) &&
        herdRunsDuring(herd, remote),
    )
    .map((herd) => ({
      value: `herd:${herd.l_id_herd}`,
      label: herd.l_herd_name ?? herd.l_category ?? "Koppel",
      values: { l_id_herd: herd.l_id_herd, ...pony(herd.l_specie) },
    }))
  const created = categories
    .filter(
      (category) =>
        fitsSpecies(category.l_specie, remote) && allowsSex(category.l_sex_options, remote.l_sex),
    )
    .map((category) => ({
      value: `category:${category.l_id_category}`,
      // The name the new herd gets, as the import names it
      label: `Nieuwe koppel: ${getDefaultHerdName(category.l_id_category, category.l_category)}`,
      values: { l_id_category: category.l_id_category, ...pony(category.l_specie) },
    }))
  return [...existing, ...created]
}

function getTargetValue(values: AnimalImportChoiceValues | undefined): string {
  if (values?.l_id_herd) return `herd:${values.l_id_herd}`
  if (values?.l_id_category) return `category:${values.l_id_category}`
  return ""
}

// --- Review ----------------------------------------------------------------------------------

type Filter = "review" | "all" | Status

function issueMessage(code: string): string {
  switch (code) {
    case "linked_twice":
      return "Dit getelde dier is aan meer dan één dier van RVO gekoppeld, of wordt ook verwijderd."
    case "invalid_value":
      return "De gekozen koppel of het gekozen dier past niet bij dit dier: kijk naar diersoort, geslacht en de periode van de koppel."
    default:
      return "Deze keuze past niet bij dit dier."
  }
}

/** A number as typed or printed: without spaces and in lower case, so "NL 5420 8592 9" matches. */
const normalizeNumber = (value: string) => value.replace(/\s+/g, "").toLowerCase()

/** The category an item belongs to: the one suggested at RVO, else the one of the farm. */
function itemCategory(item: RvoAnimalReviewItem): { key: string; l_id_category: string | null } {
  const l_id_category = item.remote?.suggestedCategory ?? item.local?.l_id_category ?? null
  const specie = item.remote?.l_specie ?? item.local?.l_specie ?? ""
  return { key: l_id_category ?? `specie:${specie}`, l_id_category }
}

/** Whether an item is added without a herd or category to go to. */
function lacksHerd(choice: AnimalImportChoice | undefined): boolean {
  return (
    choice?.action === "ADD_REMOTE" && !choice.values?.l_id_herd && !choice.values?.l_id_category
  )
}

function itemName(item: RvoAnimalReviewItem): string {
  if (item.remote) return item.remote.l_id_eartag
  if (item.local?.l_id_eartag) return item.local.l_id_eartag
  return item.local?.l_id_worknumber
    ? `Werknummer ${item.local.l_id_worknumber}`
    : "Dier zonder nummer"
}

/** Summaries of the warnings of I&R, one sentence per kind. */
function warningMessages(warnings: RvoAnimalWarning[]): string[] {
  const count = (code: RvoAnimalWarning["code"]) => warnings.filter((w) => w.code === code).length
  const animals = (n: number) => (n === 1 ? "1 dier" : `${n} dieren`)
  const messages: string[] = []
  if (count("truncated") > 0) {
    messages.push(
      "RVO gaf van één dag niet alle dieren terug. Mogelijk ontbreken er dieren; controleer de lijst.",
    )
  }
  if (count("details_failed") > 0) {
    messages.push(
      `Van ${animals(count("details_failed"))} konden de details niet worden opgehaald. Hun aankomst en vertrek komen uit de lijst van RVO, zonder de manier van aankomst en vertrek.`,
    )
  }
  if (count("withdrawn") > 0) {
    messages.push(
      `${animals(count("withdrawn"))} ${count("withdrawn") === 1 ? "is" : "zijn"} overgeslagen omdat de registratie bij RVO is ingetrokken.`,
    )
  }
  if (count("invalid_life_number") > 0) {
    messages.push(
      `${animals(count("invalid_life_number"))} ${count("invalid_life_number") === 1 ? "heeft" : "hebben"} een levensnummer dat niet geldig is. Deze dieren worden niet toegevoegd.`,
    )
  }
  if (count("unknown_end_reason") > 0) {
    messages.push(
      `Van ${animals(count("unknown_end_reason"))} is de reden van afvoer onbekend. De manier van vertrek blijft leeg.`,
    )
  }
  if (count("ienr_warning") > 0) {
    messages.push("RVO gaf een waarschuwing bij het ophalen van de dieren.")
  }
  return messages
}

interface AnimalImportReviewViewProps {
  review: AnimalImportReview
  labels: AnimalImportLabels
  farmName: string
  calendar: string
  actionPath: string
  /** Where "Klaar" leads when there is nothing to save. */
  doneHref: string
  saveResult: AnimalImportActionResult | undefined
}

/** The review of an animals import: the animals at I&R next to the farm's animals. */
export function AnimalImportReviewView({
  review,
  labels,
  farmName,
  calendar,
  actionPath,
  doneHref,
  saveResult,
}: AnimalImportReviewViewProps) {
  const navigation = useNavigation()
  const isSaving =
    navigation.state !== "idle" && navigation.formData?.get("intent") === "apply_changes"

  const [choices, setChoices] = useState<Record<string, AnimalImportChoice>>(
    () => review.defaultChoices,
  )
  const [filter, setFilter] = useState<Filter>("review")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [isSubmitted, setIsSubmitted] = useState(false)

  // Stable, so a row that did not change keeps its props and does not render again
  const setChoice = useCallback(
    (item_id: string, choice: AnimalImportChoice) =>
      setChoices((current) => ({ ...current, [item_id]: choice })),
    [],
  )

  /** The label of a category, or of the species for animals without one. */
  const categoryLabel = useCallback(
    (l_id_category: string | null, specie: string) =>
      review.categories.find((c) => c.l_id_category === l_id_category)?.l_category ??
      labels.species[specie] ??
      specie,
    [review.categories, labels.species],
  )

  const herdNames = useMemo(
    () => new Map(review.herds.map((h) => [h.l_id_herd, h.l_herd_name ?? h.l_category ?? ""])),
    [review.herds],
  )

  // Animals without a life number that an item can be linked to instead of the suggested one
  const linkCandidates = useMemo(() => {
    const seen = new Map<string, NonNullable<RvoAnimalReviewItem["local"]>>()
    for (const item of review.items) {
      if (item.local && !item.local.l_id_eartag) seen.set(item.local.l_id_animal, item.local)
    }
    return [...seen.values()].sort((a, b) =>
      (a.l_id_worknumber ?? "").localeCompare(b.l_id_worknumber ?? "", "nl", { numeric: true }),
    )
  }, [review.items])

  const counts = useMemo(() => {
    const byStatus = new Map<Status, number>()
    for (const item of review.items) {
      byStatus.set(item.status, (byStatus.get(item.status) ?? 0) + 1)
    }
    return byStatus
  }, [review.items])

  const summary = useMemo(() => {
    let add = 0
    let addDeparted = 0
    let update = 0
    let remove = 0
    let withoutHerd = 0
    // The new herds, with the number of animals that go into each
    const newHerds = new Map<string, number>()
    for (const item of review.items) {
      const choice = choices[item.item_id]
      if (!choice) continue
      if (choice.action === "ADD_REMOTE") {
        add++
        if (item.remote?.l_leaving_date) addDeparted++
        const l_id_category = choice.values?.l_id_category
        if (l_id_category) newHerds.set(l_id_category, (newHerds.get(l_id_category) ?? 0) + 1)
        if (lacksHerd(choice)) withoutHerd++
      } else if (choice.action === "UPDATE_FROM_REMOTE") {
        update++
      } else if (choice.action === "REMOVE_LOCAL") {
        remove++
      }
    }
    return {
      add,
      addDeparted,
      update,
      remove,
      withoutHerd,
      // In the order of the categories, as the koppels will be shown
      newHerds: [...newHerds]
        .map(([l_id_category, count]) => ({
          l_id_category,
          name: getDefaultHerdName(
            l_id_category,
            review.categories.find((c) => c.l_id_category === l_id_category)?.l_category,
          ),
          count,
        }))
        .sort((a, b) =>
          compareByAnimalCategory(
            { l_id_category: a.l_id_category, name: a.name },
            { l_id_category: b.l_id_category, name: b.name },
          ),
        ),
    }
  }, [choices, review.items, review.categories])

  // The categories of the animals, to show the animals of one
  const categoryOptions = useMemo(() => {
    const byKey = new Map<string, { label: string; l_id_category: string | null; count: number }>()
    for (const item of review.items) {
      const { key, l_id_category } = itemCategory(item)
      const option = byKey.get(key) ?? {
        label: categoryLabel(l_id_category, item.remote?.l_specie ?? item.local?.l_specie ?? ""),
        l_id_category,
        count: 0,
      }
      option.count++
      byKey.set(key, option)
    }
    return [...byKey]
      .sort(([, a], [, b]) =>
        compareByAnimalCategory(
          { l_id_category: a.l_id_category, name: a.label },
          { l_id_category: b.l_id_category, name: b.label },
        ),
      )
      .map(([value, option]) => ({ value, label: `${option.label} (${option.count})` }))
  }, [review.items, categoryLabel])

  const visibleItems = useMemo(() => {
    const query = normalizeNumber(search)
    return review.items.filter((item) => {
      if (filter === "review" && item.status === "MATCH") return false
      if (filter !== "review" && filter !== "all" && item.status !== filter) return false
      if (categoryFilter !== "all" && itemCategory(item).key !== categoryFilter) return false
      if (!query) return true
      // Life number and work number, at RVO and on the farm, also typed with spaces
      return [
        item.remote?.l_id_eartag,
        item.remote?.l_id_worknumber,
        item.local?.l_id_eartag,
        item.local?.l_id_worknumber,
      ].some((value) => value && normalizeNumber(value).includes(query))
    })
  }, [review.items, filter, categoryFilter, search])

  // The new animals per suggested category, to choose one herd for each group at once
  const groups = useMemo(() => {
    const byKey = new Map<
      string,
      { label: string; l_id_category: string | null; items: RvoAnimalReviewItem[] }
    >()
    for (const item of review.items) {
      if (item.status !== "NEW_REMOTE" || !item.remote) continue
      const category = review.categories.find(
        (c) => c.l_id_category === item.remote?.suggestedCategory,
      )
      const key = `${item.remote.l_specie}:${item.remote.l_sex ?? ""}:${item.remote.suggestedCategory ?? ""}`
      const label =
        category?.l_category ?? labels.species[item.remote.l_specie] ?? item.remote.l_specie
      const group = byKey.get(key) ?? {
        label,
        l_id_category: item.remote.suggestedCategory ?? null,
        items: [],
      }
      group.items.push(item)
      byKey.set(key, group)
    }
    // In the order of the RVO table: rvo_100 first
    return [...byKey.values()].sort((a, b) =>
      compareByAnimalCategory(
        { l_id_category: a.l_id_category, name: a.label },
        { l_id_category: b.l_id_category, name: b.label },
      ),
    )
  }, [review.items, review.categories, labels.species])

  // A first import over counted animals: no animal of the farm has a life number yet. The page
  // then shows what happens per category, with the animals one by one on request.
  const isFirstImport = useMemo(
    () => review.items.every((item) => !item.local?.l_id_eartag),
    [review.items],
  )
  const toReview = review.items.length - (counts.get("MATCH") ?? 0)
  // Animals counted on the farm without a life number, which the import can link
  const hasCountedAnimals = review.items.some((item) => item.local && !item.local.l_id_eartag)
  // A first import, or a farm that is the same as at RVO, shows the animals per category, with
  // the animals one by one on request
  const isSummaryView = isFirstImport || toReview === 0
  const [showDetails, setShowDetails] = useState(false)

  // Per category: the animals at I&R, and what the choices do with them
  const categoryRows = useMemo(() => {
    if (!isSummaryView) return []
    const byCategory = new Map<string, CategoryRow>()
    for (const item of review.items) {
      const { key, l_id_category } = itemCategory(item)
      const row = byCategory.get(key) ?? {
        key,
        l_id_category,
        label: categoryLabel(l_id_category, item.remote?.l_specie ?? item.local?.l_specie ?? ""),
        atRvo: 0,
        departed: 0,
        linked: 0,
        added: 0,
        ignored: 0,
        removed: 0,
        newItems: [],
      }
      if (item.remote) {
        row.atRvo++
        if (item.remote.l_leaving_date) row.departed++
      }
      if (item.status === "NEW_REMOTE") row.newItems.push(item)
      const action = choices[item.item_id]?.action
      if (action === "UPDATE_FROM_REMOTE") row.linked++
      else if (action === "ADD_REMOTE") row.added++
      else if (action === "REMOVE_LOCAL") row.removed++
      else if (action === "IGNORE" && item.status === "NEW_REMOTE") row.ignored++
      byCategory.set(key, row)
    }
    return [...byCategory.values()].sort((a, b) =>
      compareByAnimalCategory(
        { l_id_category: a.l_id_category, name: a.label },
        { l_id_category: b.l_id_category, name: b.label },
      ),
    )
  }, [isSummaryView, review.items, categoryLabel, choices])

  const setGroupTarget = (items: RvoAnimalReviewItem[], values: AnimalImportChoiceValues) =>
    setChoices((current) => {
      const next = { ...current }
      for (const item of items) {
        if (next[item.item_id]?.action === "ADD_REMOTE") {
          next[item.item_id] = { action: "ADD_REMOTE", values }
        }
      }
      return next
    })

  const issuesByItem = useMemo(() => {
    const map = new Map<string, string>()
    if (saveResult?.success === false && saveResult.reason === "invalid") {
      for (const issue of saveResult.issues) map.set(issue.item_id, issueMessage(issue.code))
    }
    return map
  }, [saveResult])

  const hasChanges = summary.add + summary.update + summary.remove > 0

  // Leaving the page loses the fetched animals and the chosen changes, so ask first; with
  // nothing to save, don't. A reload or closing the tab gets the browser's question, a link in
  // the app gets the dialog below
  const guardArmed = hasChanges && (!isSubmitted || saveResult?.success === false)
  useEffect(() => {
    if (!guardArmed) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [guardArmed])
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      guardArmed && currentLocation.pathname !== nextLocation.pathname,
  )

  // The group or row of the first new animal without a herd, to go to from the status bar
  const goToMissingHerd = () => {
    const missing = review.items.find((item) => lacksHerd(choices[item.item_id]))
    if (!missing) return
    const group = (
      isSummaryView ? categoryRows.map((row) => row.newItems) : groups.map((g) => g.items)
    ).find((items) => items.some((item) => item.item_id === missing.item_id))
    const target = group
      ? document.getElementById(`group-${group[0].item_id}`)
      : document.getElementById(`target-${missing.item_id}`)
    if (target) {
      target.scrollIntoView({ block: "center" })
      target.focus()
      return
    }
    // Not on screen: show that animal in the list
    setShowDetails(true)
    setFilter("all")
    setCategoryFilter("all")
    setSearch(missing.remote?.l_id_eartag ?? "")
  }

  const filterOptions = useMemo(
    () =>
      (["review", "all", ...(Object.keys(STATUS_LABELS) as Status[])] as Filter[])
        .filter((option): boolean => option === "review" || option === "all" || counts.has(option))
        .map((option) => ({
          value: option,
          label: filterLabel(option, counts, review.items.length),
        })),
    [counts, review.items.length],
  )

  const canSave = summary.withoutHerd === 0 && !isSaving

  // What saving does, in one line: "372 dieren · 372 toevoegen · 7 nieuwe koppels"
  const statusLine = [
    review.items.length === 1 ? "1 dier" : `${review.items.length} dieren`,
    review.ubnCount > 1 && `${review.ubnCount} UBN's`,
    !isFirstImport && toReview > 0 && `${toReview} te beoordelen`,
    summary.add > 0 && `${summary.add} toevoegen`,
    summary.update > 0 && `${summary.update} bijwerken`,
    summary.remove > 0 && `${summary.remove} verwijderen`,
    summary.newHerds.length > 0 &&
      (summary.newHerds.length === 1
        ? "1 nieuwe koppel"
        : `${summary.newHerds.length} nieuwe koppels`),
  ]
    .filter((part): part is string => typeof part === "string")
    .join(" · ")
  const isInSync = toReview === 0 && !hasChanges

  return (
    <>
      <FarmTitle
        title={`Dieren bij RVO voor ${farmName}`}
        description={`Vergelijk de dieren in de I&R-registratie van ${calendar} met uw dieren in ${clientConfig.name}. Er verandert niets tot u de wijzigingen opslaat.`}
      />
      <FarmContent>
        <div className="space-y-6 pb-10">
          {saveResult?.success === false && <SaveResultAlert result={saveResult} />}

          <WarningsAlert warnings={review.warnings} />

          {review.items.length === 0 ? (
            <Alert>
              <Info className="h-4 w-4" />
              <AlertTitle>Geen dieren gevonden</AlertTitle>
              <AlertDescription>
                Bij RVO staan voor {calendar} geen runderen, schapen, geiten of paarden op de UBN's
                van dit bedrijf, en op het bedrijf staan ook geen dieren in dat jaar.
              </AlertDescription>
            </Alert>
          ) : (
            <>
              {isInSync ? (
                // Nothing differs from RVO: say so once, with the one way on
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 size-5 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <p className="font-medium">
                        {review.items.length === 1
                          ? "Het dier is gelijk aan RVO"
                          : `Alle ${review.items.length} dieren zijn gelijk aan RVO`}
                      </p>
                      <p className="text-muted-foreground text-sm">Er is niets om op te slaan.</p>
                    </div>
                  </div>
                  <Button nativeButton={false} render={<NavLink to={doneHref} />}>
                    <span>Klaar</span>
                  </Button>
                </div>
              ) : (
                // What saving does, and the button to save it
                <div className="bg-background sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b py-3">
                  <div className="min-w-0 space-y-0.5" aria-live="polite">
                    <p key={statusLine} className="text-sm tabular-nums">
                      {statusLine}
                    </p>
                    {summary.withoutHerd > 0 && (
                      <p className="text-destructive text-sm">
                        <span key={summary.withoutHerd}>
                          {summary.withoutHerd === 1
                            ? "1 nieuw dier heeft nog geen koppel."
                            : `${summary.withoutHerd} nieuwe dieren hebben nog geen koppel.`}
                        </span>{" "}
                        <button
                          type="button"
                          onClick={goToMissingHerd}
                          // A larger hit area on touch screens, without moving the line
                          className="font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:-my-3 pointer-coarse:py-3"
                        >
                          Koppel kiezen
                        </button>
                      </p>
                    )}
                  </div>
                  {hasChanges ? (
                    <SaveDialog
                      summary={summary}
                      calendar={calendar}
                      hasChanges={hasChanges}
                      canSave={canSave}
                      isSaving={isSaving}
                      actionPath={actionPath}
                      remoteAnimals={review.remoteAnimals}
                      choices={choices}
                      reviewHash={review.reviewHash}
                      onSubmit={() => setIsSubmitted(true)}
                    />
                  ) : (
                    // Nothing to save: say so, and offer the way back instead of a disabled save
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-sm">U heeft geen wijzigingen gekozen.</p>
                      <Button nativeButton={false} render={<NavLink to={doneHref} />}>
                        <span>Klaar</span>
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {isSummaryView && (
                <section className="space-y-3" aria-labelledby="rvo-per-categorie">
                  <div className="space-y-0.5">
                    <h2 id="rvo-per-categorie" className="scroll-mt-24 text-lg font-semibold">
                      Per diercategorie
                    </h2>
                    {isFirstImport && !isInSync && (
                      <p className="text-muted-foreground text-sm text-pretty">
                        {hasCountedAnimals &&
                          "Uw getelde dieren krijgen het levensnummer van een dier bij RVO. "}
                        Kies per categorie in welke koppel de nieuwe dieren komen.
                      </p>
                    )}
                  </div>
                  <div className="divide-y rounded-lg border">
                    {categoryRows.map((row) => {
                      const count =
                        row.atRvo === 1 ? "1 dier bij RVO" : `${row.atRvo} dieren bij RVO`
                      const details = <CategoryEffects row={row} calendar={calendar} />
                      return row.newItems.length > 0 ? (
                        <GroupTarget
                          key={row.key}
                          label={row.label}
                          count={count}
                          details={details}
                          note={row.l_id_category === null ? NO_CATEGORY_NOTE : undefined}
                          items={row.newItems}
                          choices={choices}
                          herds={review.herds}
                          categories={review.categories}
                          onChange={(values) => setGroupTarget(row.newItems, values)}
                        />
                      ) : (
                        <div key={row.key} className="space-y-1 p-3">
                          <p className="text-sm">
                            <span className="font-medium">{row.label}</span>
                            <span className="text-muted-foreground"> · {count}</span>
                          </p>
                          {details}
                        </div>
                      )
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      id="rvo-details"
                      checked={showDetails}
                      onCheckedChange={setShowDetails}
                    />
                    <Label htmlFor="rvo-details">Details per dier</Label>
                  </div>
                </section>
              )}

              {!isSummaryView && groups.length > 0 && (
                <section className="space-y-3" aria-labelledby="rvo-nieuwe-koppels">
                  <div className="space-y-0.5">
                    <h2 id="rvo-nieuwe-koppels" className="scroll-mt-24 text-lg font-semibold">
                      Koppels voor nieuwe dieren
                    </h2>
                    <p className="text-muted-foreground text-sm">
                      Kies per groep in welke koppel de nieuwe dieren komen. Per dier kunt u dat in
                      de lijst nog aanpassen.
                    </p>
                  </div>
                  <div className="divide-y rounded-lg border">
                    {groups.map((group) => (
                      <GroupTarget
                        key={group.items[0].item_id}
                        label={group.label}
                        note={group.l_id_category === null ? NO_CATEGORY_NOTE : undefined}
                        items={group.items}
                        choices={choices}
                        herds={review.herds}
                        categories={review.categories}
                        onChange={(values) => setGroupTarget(group.items, values)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {(!isSummaryView || showDetails) && (
                <section className="space-y-3" aria-labelledby="rvo-dieren">
                  <h2 id="rvo-dieren" className="scroll-mt-24 text-lg font-semibold">
                    Dieren
                  </h2>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative w-full sm:w-72">
                      <Search
                        className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4"
                        aria-hidden="true"
                      />
                      <Input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Levens- of werknummer"
                        aria-label="Zoek een dier op levensnummer of werknummer"
                        className="pl-9"
                      />
                    </div>
                    <Select
                      value={categoryFilter}
                      items={[{ value: "all", label: "Alle categorieën" }, ...categoryOptions]}
                      onValueChange={(value) => {
                        if (value !== null) setCategoryFilter(value)
                      }}
                    >
                      <SelectTrigger
                        className="w-full sm:w-64"
                        aria-label="Toon de dieren van één categorie"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="w-auto max-w-[min(36rem,90vw)]">
                        <SelectItem value="all">Alle categorieën</SelectItem>
                        {categoryOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={filter}
                      items={filterOptions}
                      onValueChange={(value) => {
                        if (value !== null) setFilter(value as Filter)
                      }}
                    >
                      <SelectTrigger
                        className="w-full sm:w-56"
                        aria-label="Toon de dieren met een status"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {filterOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <AnimalTable
                    // A new selection starts at the top of the list again
                    key={`${filter}|${categoryFilter}|${search}`}
                    items={visibleItems}
                    showFarmColumn={review.items.some((item) => item.local)}
                    emptyText={
                      search || categoryFilter !== "all" || filter !== "review"
                        ? "Geen dieren gevonden voor deze selectie."
                        : "Geen dieren om te beoordelen: alle dieren zijn gelijk aan RVO."
                    }
                    labels={labels}
                    allowedActions={review.allowedActions}
                    choices={choices}
                    onChange={setChoice}
                    herds={review.herds}
                    categories={review.categories}
                    herdNames={herdNames}
                    linkCandidates={linkCandidates}
                    issuesByItem={issuesByItem}
                  />
                </section>
              )}
            </>
          )}
        </div>
      </FarmContent>

      {/* Leaving through a link in the app: the fetched animals and the choices would be lost */}
      <AlertDialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.state === "blocked") blocker.reset()
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Wijzigingen niet opgeslagen</AlertDialogTitle>
            <AlertDialogDescription>
              Als u deze pagina verlaat, gaan de opgehaalde dieren en uw keuzes verloren. Om verder
              te gaan haalt u de dieren daarna opnieuw op bij RVO.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.state === "blocked" && blocker.reset()}>
              Op deze pagina blijven
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => blocker.state === "blocked" && blocker.proceed()}
            >
              Pagina verlaten
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/** Shown with the animals for which RVO gives too little to suggest a category. */
const NO_CATEGORY_NOTE =
  "Geslacht of geboortedatum is bij RVO niet bekend, daarom is er geen diercategorie voorgesteld. Kies zelf een koppel."

/** Rows shown at first, and added with each "show more". */
const PAGE_SIZE = 100

/** The animals of the review, a page at a time, so a farm with many animals stays quick. */
function AnimalTable({
  items,
  showFarmColumn,
  emptyText,
  labels,
  allowedActions,
  choices,
  onChange,
  herds,
  categories,
  herdNames,
  linkCandidates,
  issuesByItem,
}: {
  items: RvoAnimalReviewItem[]
  /** Whether a column with the animals of the farm is useful; not on a farm without animals. */
  showFarmColumn: boolean
  emptyText: string
  labels: AnimalImportLabels
  allowedActions: Record<string, ImportReviewAction[]>
  choices: Record<string, AnimalImportChoice>
  onChange: (item_id: string, choice: AnimalImportChoice) => void
  herds: AnimalImportHerdOption[]
  categories: AnimalImportCategoryOption[]
  herdNames: Map<string, string>
  linkCandidates: NonNullable<RvoAnimalReviewItem["local"]>[]
  issuesByItem: Map<string, string>
}) {
  const [limit, setLimit] = useState(PAGE_SIZE)
  const shown = items.slice(0, limit)
  const rest = items.length - shown.length
  const columns = showFarmColumn ? 4 : 3

  return (
    <div className="space-y-3">
      {/* A table on a laptop; on a phone every animal is a card with its parts stacked */}
      <div className="rounded-lg border">
        <Table className="max-md:block md:min-w-[44rem] md:table-fixed">
          <TableHeader className="max-md:hidden">
            <TableRow>
              <TableHead className={showFarmColumn ? "w-[30%]" : "w-[38%]"}>Dier</TableHead>
              {showFarmColumn && <TableHead className="w-[22%]">Op het bedrijf</TableHead>}
              <TableHead>Bij RVO</TableHead>
              <TableHead className="w-64">Keuze</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block">
            {shown.length === 0 ? (
              <TableRow className="max-md:block">
                <TableCell
                  colSpan={columns}
                  className="text-muted-foreground py-8 text-center max-md:block"
                >
                  {emptyText}
                </TableCell>
              </TableRow>
            ) : (
              shown.map((item) => (
                <AnimalRow
                  key={item.item_id}
                  item={item}
                  showFarmColumn={showFarmColumn}
                  labels={labels}
                  allowed={allowedActions[item.item_id] ?? NO_ACTIONS}
                  choice={choices[item.item_id]}
                  onChange={onChange}
                  herds={herds}
                  categories={categories}
                  herdNames={herdNames}
                  linkCandidates={linkCandidates}
                  issue={issuesByItem.get(item.item_id)}
                />
              ))
            )}
          </TableBody>
        </Table>
      </div>
      {rest > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            className="max-sm:w-full pointer-coarse:h-11"
            onClick={() => setLimit((current) => current + PAGE_SIZE)}
          >
            <span key={Math.min(rest, PAGE_SIZE)}>
              Nog {Math.min(rest, PAGE_SIZE)} {Math.min(rest, PAGE_SIZE) === 1 ? "dier" : "dieren"}{" "}
              tonen
            </span>
          </Button>
          <p key={rest} className="text-muted-foreground text-sm tabular-nums">
            {shown.length} van {items.length} getoond
          </p>
        </div>
      )}
    </div>
  )
}

/** One category in the summary of a first import. */
interface CategoryRow {
  key: string
  l_id_category: string | null
  label: string
  /** Animals at I&R in this category. */
  atRvo: number
  /** Of those, the animals that left the farm in the year. */
  departed: number
  /** Counted animals that get the life number of an animal at I&R. */
  linked: number
  added: number
  /** New animals at I&R that are not added. */
  ignored: number
  /** Counted animals that are removed. */
  removed: number
  /** The new animals, to choose their herd at once. */
  newItems: RvoAnimalReviewItem[]
}

const animals = (n: number, one: string, more: string) => (n === 1 ? `1 ${one}` : `${n} ${more}`)

/** What the chosen actions do with the animals of one category. */
function CategoryEffects({ row, calendar }: { row: CategoryRow; calendar: string }) {
  const effects = [
    row.linked > 0 &&
      `${animals(row.linked, "geteld dier krijgt", "getelde dieren krijgen")} een levensnummer`,
    row.added > 0 && `${animals(row.added, "nieuw dier", "nieuwe dieren")}`,
    row.ignored > 0 && `${animals(row.ignored, "dier", "dieren")} niet toevoegen`,
    row.removed > 0 &&
      `${animals(row.removed, "geteld dier", "getelde dieren")} verwijderen (niet bij RVO)`,
    row.departed > 0 && `${animals(row.departed, "dier", "dieren")} afgevoerd in ${calendar}`,
  ].filter((effect): effect is string => typeof effect === "string")
  if (effects.length === 0) {
    return <p className="text-muted-foreground text-sm">Geen wijzigingen</p>
  }
  return (
    <ul className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 text-sm">
      {effects.map((effect) => (
        <li key={effect}>{effect}</li>
      ))}
    </ul>
  )
}

function filterLabel(filter: Filter, counts: Map<Status, number>, total: number): string {
  if (filter === "all") return `Alle dieren (${total})`
  if (filter === "review") return `Te beoordelen (${total - (counts.get("MATCH") ?? 0)})`
  return `${STATUS_LABELS[filter]} (${counts.get(filter) ?? 0})`
}

function WarningsAlert({ warnings }: { warnings: RvoAnimalWarning[] }) {
  const messages = warningMessages(warnings)
  if (messages.length === 0) return null
  return (
    <Alert>
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle>Let op bij deze gegevens van RVO</AlertTitle>
      <AlertDescription>
        <ul className="list-disc space-y-1 pl-4">
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}

function SaveResultAlert({
  result,
}: {
  result: Extract<AnimalImportActionResult, { success: false }>
}) {
  const message =
    result.reason === "failed"
      ? result.message
      : result.reason === "stale"
        ? "De dieren van het bedrijf zijn veranderd sinds u ze bij RVO ophaalde. Haal de dieren opnieuw op; er is niets gewijzigd."
        : result.reason === "missing"
          ? "De gegevens van RVO ontbreken. Haal de dieren opnieuw op; er is niets gewijzigd."
          : "Een paar keuzes passen niet. Ze staan in de lijst gemarkeerd; er is niets gewijzigd."
  return (
    <Alert variant="destructive">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle>Niet opgeslagen</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}

interface SaveSummary {
  add: number
  /** Of the added animals, those that already left the farm in the year. */
  addDeparted: number
  update: number
  remove: number
  /** The new herds by name, with the number of animals that go into each. */
  newHerds: Array<{ l_id_category: string; name: string; count: number }>
}

function SaveDialog({
  summary,
  calendar,
  hasChanges,
  canSave,
  isSaving,
  actionPath,
  remoteAnimals,
  choices,
  reviewHash,
  onSubmit,
}: {
  summary: SaveSummary
  calendar: string
  hasChanges: boolean
  canSave: boolean
  isSaving: boolean
  actionPath: string
  remoteAnimals: RvoImportAnimal[]
  choices: Record<string, AnimalImportChoice>
  reviewHash: string
  onSubmit: () => void
}) {
  const removes = summary.remove > 0
  const dieren = (n: number) => (n === 1 ? "1 dier" : `${n} dieren`)
  const lines = [
    summary.add > 0 &&
      `${dieren(summary.add)} toevoegen${
        summary.addDeparted > 0
          ? `, waarvan ${summary.addDeparted} al afgevoerd in ${calendar}, met de datum en reden van RVO`
          : ""
      }`,
    summary.update > 0 && `${dieren(summary.update)} bijwerken`,
    summary.remove > 0 && `${dieren(summary.remove)} verwijderen`,
  ].filter((line): line is string => Boolean(line))

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button disabled={!canSave}>
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span>Opslaan…</span>
              </>
            ) : (
              <span key="save">Wijzigingen opslaan</span>
            )}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Wijzigingen opslaan</DialogTitle>
          <DialogDescription>
            Alles wordt in één keer opgeslagen. Lukt één wijziging niet, dan verandert er niets.
          </DialogDescription>
        </DialogHeader>
        {hasChanges ? (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
            {summary.newHerds.length > 0 && (
              <li>
                <span>
                  {summary.newHerds.length === 1
                    ? "1 nieuwe koppel aanmaken:"
                    : `${summary.newHerds.length} nieuwe koppels aanmaken:`}
                </span>
                <ul className="text-muted-foreground mt-1 space-y-0.5">
                  {summary.newHerds.map((herd) => (
                    <li key={herd.name} className="tabular-nums">
                      {herd.name}: {dieren(herd.count)}
                    </li>
                  ))}
                </ul>
              </li>
            )}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">Er zijn geen wijzigingen gekozen.</p>
        )}
        {removes && (
          <p className="text-destructive text-sm">
            Verwijderde dieren verdwijnen met hun geschiedenis. Dat kunt u niet ongedaan maken.
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline">Annuleren</Button>} />
          <Form method="post" action={actionPath}>
            <input type="hidden" name="intent" value="apply_changes" />
            <input type="hidden" name="remoteAnimals" value={JSON.stringify(remoteAnimals)} />
            <input type="hidden" name="choices" value={JSON.stringify(choices)} />
            <input type="hidden" name="reviewHash" value={reviewHash} />
            <Button
              type="submit"
              variant={removes ? "destructive" : "default"}
              disabled={!canSave || !hasChanges}
              onClick={onSubmit}
              // Full width on a phone, like the cancel button above it
              className="max-sm:w-full"
            >
              <span key={removes ? "remove" : "confirm"}>
                {removes ? "Opslaan en verwijderen" : "Opslaan"}
              </span>
            </Button>
          </Form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function GroupTarget({
  label,
  items,
  choices,
  herds,
  categories,
  onChange,
  count,
  details,
  note,
}: {
  label: string
  items: RvoAnimalReviewItem[]
  choices: Record<string, AnimalImportChoice>
  herds: AnimalImportHerdOption[]
  categories: AnimalImportCategoryOption[]
  onChange: (values: AnimalImportChoiceValues) => void
  /** Replaces the count of animals next to the label. */
  count?: string
  /** What happens to the group, under the label. */
  details?: ReactNode
  /** Why the group has no suggestion, under the label. */
  note?: string
}) {
  const first = items[0].remote as RvoImportAnimal
  // Only targets that fit every animal of the group
  const options = getTargetOptions(first, herds, categories).filter((option) =>
    items.every((item) =>
      getTargetOptions(item.remote as RvoImportAnimal, herds, categories).some(
        (o) => o.value === option.value,
      ),
    ),
  )
  const values = new Set(
    items
      .filter((item) => choices[item.item_id]?.action === "ADD_REMOTE")
      .map((item) => getTargetValue(choices[item.item_id]?.values)),
  )
  const current = values.size === 1 ? [...values][0] : ""
  const id = `group-${items[0].item_id}`
  // New animals of this group that still need a herd
  const missing = items.filter((item) => lacksHerd(choices[item.item_id])).length
  const describedBy = [note && `${id}-note`, missing > 0 && `${id}-missing`]
    .filter(Boolean)
    .join(" ")

  return (
    // The selects line up in one column, also when a label wraps
    <div className="grid gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_18rem] sm:items-center">
      <div className="min-w-0 space-y-1">
        <Label htmlFor={id} className="block font-normal text-pretty">
          <span className="font-medium">{label}</span>
          <span className="text-muted-foreground">
            {" "}
            · {count ?? (items.length === 1 ? "1 dier" : `${items.length} dieren`)}
          </span>
        </Label>
        {details}
        {note && (
          <p id={`${id}-note`} className="text-muted-foreground text-sm text-pretty">
            {note}
          </p>
        )}
        {missing > 0 && (
          <p id={`${id}-missing`} className="text-destructive text-sm">
            Kies een koppel voor {missing === 1 ? "dit dier" : `deze ${missing} dieren`}.
          </p>
        )}
      </div>
      <Select
        value={current || null}
        items={options}
        onValueChange={(value) => {
          const option = options.find((o) => o.value === value)
          if (option) onChange(option.values)
        }}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={missing > 0 || undefined}
          aria-describedby={describedBy || undefined}
        >
          <SelectValue
            placeholder={values.size > 1 ? "Verschillende koppels" : "Kies een koppel"}
          />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** One stay: arrival and departure, with how. */
function Stay({
  arrival,
  arrivingMethod,
  leaving,
  leavingMethod,
  labels,
}: {
  arrival: Date | string | null
  arrivingMethod: string | null
  leaving: Date | string | null
  leavingMethod: string | null
  labels: AnimalImportLabels
}) {
  return (
    <div className="space-y-0.5 text-sm">
      <div>
        {arrival ? formatDay(arrival) : "Onbekend"}
        {arrivingMethod && (
          <span className="text-muted-foreground">
            {" "}
            · {labels.arriving[arrivingMethod]?.toLowerCase() ?? arrivingMethod}
          </span>
        )}
      </div>
      <div className="text-muted-foreground">
        {leaving ? (
          <span>
            tot {formatDay(leaving)}
            {leavingMethod && (
              <> · {labels.leaving[leavingMethod]?.toLowerCase() ?? leavingMethod}</>
            )}
          </span>
        ) : (
          <span>nog op het bedrijf</span>
        )}
      </div>
    </div>
  )
}

/** A value of a difference as the user reads it: a date, a label, or the text itself. */
function formatDiffValue(
  key: AnimalDiff,
  value: string | Date | null | undefined,
  labels: AnimalImportLabels,
): string {
  if (value === null || value === undefined || value === "") return "leeg"
  if (value instanceof Date) return formatDay(value)
  if (key === "l_birth_date" || key === "l_arriving_date" || key === "l_leaving_date") {
    return formatDay(value)
  }
  if (key === "l_sex") return SEX_LABELS[value] ?? value
  if (key === "l_arriving_method") return labels.arriving[value] ?? value
  if (key === "l_leaving_method") return labels.leaving[value] ?? value
  if (key === "l_coatcolor") return labels.coatColor[value] ?? value
  return value
}

/** Whether the only choice is to add an animal or not, which a checkbox shows best. */
function isAddOrIgnore(allowed: ImportReviewAction[]): boolean {
  return allowed.length === 2 && allowed.includes("ADD_REMOTE") && allowed.includes("IGNORE")
}

// Memoized: a choice in one row renders that row again, not all rows
const AnimalRow = memo(function AnimalRow({
  item,
  showFarmColumn,
  labels,
  allowed,
  choice,
  onChange: onItemChange,
  herds,
  categories,
  herdNames,
  linkCandidates,
  issue,
}: {
  item: RvoAnimalReviewItem
  showFarmColumn: boolean
  labels: AnimalImportLabels
  allowed: ImportReviewAction[]
  choice: AnimalImportChoice | undefined
  onChange: (item_id: string, choice: AnimalImportChoice) => void
  herds: AnimalImportHerdOption[]
  categories: AnimalImportCategoryOption[]
  herdNames: Map<string, string>
  linkCandidates: NonNullable<RvoAnimalReviewItem["local"]>[]
  issue: string | undefined
}) {
  const onChange = (next: AnimalImportChoice) => onItemChange(item.item_id, next)
  const { local, remote, status } = item
  const action = choice?.action ?? allowed[0]
  const specie = remote?.l_specie ?? local?.l_specie
  const sex = remote?.l_sex ?? local?.l_sex
  const facts = [
    specie ? (labels.species[specie] ?? specie) : null,
    sex ? SEX_LABELS[sex] : null,
    (remote?.l_birth_date ?? local?.l_birth_date)
      ? `geboren ${formatDay((remote?.l_birth_date ?? local?.l_birth_date) as Date)}`
      : null,
  ].filter(Boolean)

  const linkedId = choice?.values?.l_id_animal ?? local?.l_id_animal
  const linked =
    status === "LINK_SUGGESTED"
      ? (linkCandidates.find((c) => c.l_id_animal === linkedId) ?? local)
      : local
  const targets =
    remote && action === "ADD_REMOTE" ? getTargetOptions(remote, herds, categories) : []
  const candidateOptions = linkCandidates
    .filter((candidate) => !remote || fitsSpecies(candidate.l_specie, remote))
    .map((candidate) => ({
      value: candidate.l_id_animal,
      label: candidateLabel(candidate, herdNames),
    }))
  const hasDateDiffs = item.diffs.some((diff) => DATE_DIFFS.has(diff))

  // Adding goes to the suggested herd or category, so the animal has a place right away
  const chooseAction = (next: ImportReviewAction) => {
    if (next === "ADD_REMOTE") {
      onChange({
        action: next,
        values: item.suggestedHerd
          ? { l_id_herd: item.suggestedHerd }
          : remote?.suggestedCategory
            ? { l_id_category: remote.suggestedCategory }
            : undefined,
      })
    } else {
      onChange({ action: next })
    }
  }

  return (
    <TableRow
      className={cn(
        "align-top max-md:flex max-md:flex-col max-md:gap-3 max-md:px-3 max-md:py-4",
        issue && "bg-destructive/5",
      )}
    >
      <TableCell className="space-y-1 max-md:p-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium tabular-nums">{itemName(item)}</span>
          <Badge variant={STATUS_VARIANTS[status]} title={STATUS_DESCRIPTIONS[status]}>
            {STATUS_LABELS[status]}
            <span className="sr-only">: {STATUS_DESCRIPTIONS[status]}</span>
          </Badge>
        </div>
        <div className="text-muted-foreground text-xs">
          {(remote?.l_id_worknumber ?? local?.l_id_worknumber) && (
            <span>Werknummer {remote?.l_id_worknumber ?? local?.l_id_worknumber} · </span>
          )}
          <span>{facts.join(" · ")}</span>
        </div>
        {issue && (
          <p className="text-destructive text-xs" role="alert">
            {issue}
          </p>
        )}
      </TableCell>

      {showFarmColumn && (
        <TableCell className="max-md:p-0">
          {/* The column heading, which a phone does not show */}
          <p className="text-muted-foreground mb-1 text-xs font-medium md:hidden">Op het bedrijf</p>
          {linked ? (
            <div className="space-y-1">
              <Stay
                arrival={linked.l_arriving_date}
                arrivingMethod={linked.l_arriving_method}
                leaving={linked.l_leaving_date}
                leavingMethod={linked.l_leaving_method}
                labels={labels}
              />
              <div className="text-muted-foreground text-xs">
                {linked.l_id_herd ? herdNames.get(linked.l_id_herd) : "Geen koppel"}
                {status === "LINK_SUGGESTED" && linked.l_id_worknumber && (
                  <span> · geteld als {linked.l_id_worknumber}</span>
                )}
              </div>
            </div>
          ) : (
            <span className="text-muted-foreground text-sm">Nog niet op het bedrijf</span>
          )}
        </TableCell>
      )}

      <TableCell className="max-md:p-0">
        <p className="text-muted-foreground mb-1 text-xs font-medium md:hidden">Bij RVO</p>
        {remote ? (
          <div className="space-y-1.5">
            <Stay
              arrival={remote.l_arriving_date}
              arrivingMethod={remote.l_arriving_method}
              leaving={remote.l_leaving_date}
              leavingMethod={remote.l_leaving_method}
              labels={labels}
            />
            {item.diffs.length > 0 && local && (
              <ul className="space-y-0.5 text-xs">
                {item.diffs.map((diff) => (
                  <li key={diff} className="flex flex-wrap items-center gap-1">
                    <span className="text-muted-foreground">{DIFF_LABELS[diff]}:</span>
                    <span>{formatDiffValue(diff, local[diff], labels)}</span>
                    <ArrowRight className="text-muted-foreground h-3 w-3" aria-label="wordt" />
                    <span className="font-medium">
                      {formatDiffValue(diff, remote[diff], labels)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground text-sm">Niet bij RVO in dit jaar</span>
        )}
      </TableCell>

      <TableCell className="space-y-2 max-md:p-0">
        {isAddOrIgnore(allowed) ? (
          <div className="flex items-center gap-2">
            <Checkbox
              id={`add-${item.item_id}`}
              checked={action === "ADD_REMOTE"}
              onCheckedChange={(checked) => chooseAction(checked ? "ADD_REMOTE" : "IGNORE")}
            />
            <Label htmlFor={`add-${item.item_id}`} className="font-normal pointer-coarse:min-h-11">
              Toevoegen
            </Label>
          </div>
        ) : allowed.length > 1 ? (
          <Select
            value={action}
            items={allowed.map((option) => ({
              value: option,
              label: getActionLabel(option, status),
            }))}
            onValueChange={(value) => {
              if (value !== null) chooseAction(value as ImportReviewAction)
            }}
          >
            <SelectTrigger className="w-full" aria-label={`Keuze voor ${itemName(item)}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {allowed.map((option) => (
                <SelectItem key={option} value={option}>
                  {getActionLabel(option, status)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="text-muted-foreground text-sm">{getActionLabel(action, status)}</p>
        )}

        {action === "ADD_REMOTE" && remote && (
          <>
            <Select
              value={getTargetValue(choice?.values) || null}
              items={targets}
              onValueChange={(value) => {
                const option = targets.find((o) => o.value === value)
                if (option) onChange({ action: "ADD_REMOTE", values: option.values })
              }}
            >
              <SelectTrigger
                id={`target-${item.item_id}`}
                className="w-full"
                aria-label={`Koppel voor ${itemName(item)}`}
                aria-invalid={!getTargetValue(choice?.values) || undefined}
                aria-describedby={
                  getTargetValue(choice?.values) ? undefined : `target-${item.item_id}-missing`
                }
              >
                <SelectValue placeholder="Kies een koppel" />
              </SelectTrigger>
              <SelectContent className="w-auto max-w-[min(32rem,90vw)]">
                {targets.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!getTargetValue(choice?.values) && (
              <p id={`target-${item.item_id}-missing`} className="text-destructive text-xs">
                Kies een koppel
              </p>
            )}
          </>
        )}

        {status === "LINK_SUGGESTED" && action === "ADD_REMOTE" && (
          <p className="text-muted-foreground text-xs text-pretty">
            Het getelde dier blijft ook staan. Verwijder het als het hetzelfde dier is.
          </p>
        )}

        {status === "LINK_SUGGESTED" &&
          action === "UPDATE_FROM_REMOTE" &&
          linkCandidates.length > 1 && (
            <Select
              value={linkedId ?? null}
              items={candidateOptions}
              onValueChange={(value) => {
                if (value === null) return
                onChange({
                  action: "UPDATE_FROM_REMOTE",
                  values: { ...choice?.values, l_id_animal: value },
                })
              }}
            >
              <SelectTrigger className="w-full" aria-label={`Geteld dier voor ${itemName(item)}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {candidateOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

        {action === "UPDATE_FROM_REMOTE" && item.localArrivalKept && (
          <p className="text-muted-foreground text-xs text-pretty">
            {item.localArrivalKept === "herd_start"
              ? `De aankomst bij RVO ligt voor de start van de koppel. De aankomst in ${clientConfig.name} blijft staan.`
              : `De aankomst bij RVO ligt na een verplaatsing van dit dier. De aankomst in ${clientConfig.name} blijft staan.`}
          </p>
        )}

        {action === "UPDATE_FROM_REMOTE" && hasDateDiffs && !item.localArrivalKept && (
          <div className="flex items-center gap-2">
            <Checkbox
              id={`keep-${item.item_id}`}
              checked={choice?.values?.keepLocalDates === true}
              onCheckedChange={(checked) =>
                onChange({
                  action: "UPDATE_FROM_REMOTE",
                  values: { ...choice?.values, keepLocalDates: checked === true },
                })
              }
            />
            <Label
              htmlFor={`keep-${item.item_id}`}
              className="text-xs font-normal pointer-coarse:min-h-11"
            >
              Eigen aankomst en vertrek houden
            </Label>
          </div>
        )}
      </TableCell>
    </TableRow>
  )
})

function candidateLabel(
  candidate: NonNullable<RvoAnimalReviewItem["local"]>,
  herdNames: Map<string, string>,
): string {
  const herd = candidate.l_id_herd ? herdNames.get(candidate.l_id_herd) : null
  return [
    candidate.l_id_worknumber ? `Geteld dier ${candidate.l_id_worknumber}` : "Geteld dier",
    herd,
  ]
    .filter(Boolean)
    .join(" · ")
}
