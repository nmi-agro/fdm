import { useEffect, useRef, useState } from "react"
import {
  type MetaFunction,
  Navigate,
  NavLink,
  useBeforeUnload,
  useBlocker,
  useLocation,
  useNavigate,
  useParams,
} from "react-router"
import type { PortalImportFarmDetailsInput } from "~/components/blocks/portal-import/farm-details"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { PortalImportPage } from "~/components/blocks/portal-import/page"
import {
  type PortalImportRetryState,
  type PortalImportStartState,
  runPortalImport,
} from "~/components/blocks/portal-import/run-import"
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
import { buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Progress } from "~/components/ui/progress"
import { Spinner } from "~/components/ui/spinner"
import { useMarkPortalImportDone } from "~/hooks/use-portal-import-offer"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  assertPortalImportConfigured,
  getLookupRefusal,
  lookupLegacyFarmOfUser,
} from "~/lib/portal-import.server"
import { usePortalImportSummaryStore } from "~/store/portal-import-summary"
import type { Route } from "./+types/farm.create.$calendar.import-from-portal.review"

export const handle: HelpHandle = { help: "nmi-portal" }

export const meta: MetaFunction = () => {
  return [
    { title: `Bedrijf importeren uit NMI Portal | ${clientConfig.name}` },
    { name: "description", content: "Uw bedrijf wordt geïmporteerd uit NMI Portal." },
  ]
}

/**
 * Looks the legacy farm up again before the import starts, so a farm that was already imported,
 * or can't be found, is not imported.
 */
export async function loader({ request }: Route.LoaderArgs) {
  try {
    assertPortalImportConfigured()
    const session = await getSession(request)
    const lookup = await lookupLegacyFarmOfUser(fdm, session.principal_id)
    return { refusal: getLookupRefusal(lookup) ?? null }
  } catch (err) {
    throw handleLoaderError(err)
  }
}

type ImportState =
  | { status: "export" }
  | {
      status: "running"
      phase: "crops" | "import" | "estimates"
      completed: number
      total: number
    }
  | { status: "error"; error: string }

/** Text for screen readers: only the phase and every quarter, not every percent. */
function announcement(state: ImportState, percentage: number | null) {
  if (state.status === "error") return ""
  if (state.status === "export" || percentage === null)
    return "Bedrijf wordt opgehaald uit NMI Portal."
  const done = Math.floor(percentage / 25) * 25
  if (state.phase === "crops") return `Gewassen ophalen: ${done}% klaar.`
  return `Importeren: ${done}% klaar.`
}

/** Heading of the progress, per phase. */
function progressTitle(state: ImportState) {
  if (state.status === "running" && state.phase === "estimates") {
    return "Bodemgegevens per perceel schatten…"
  }
  if (state.status === "running" && state.phase === "crops") {
    return "Gewassen ophalen uit de BRP…"
  }
  if (state.status === "running") return "Bedrijf importeren…"
  return "Bedrijf ophalen uit NMI Portal…"
}

/**
 * Progress page of the import. The import starts only when the user opened this page with the
 * farm details step, with the details the user confirmed; opened in another way, such as from the
 * history or a bookmark, the page goes back to that step.
 */
export default function PortalImportProgressPage({ loaderData }: Route.ComponentProps) {
  const location = useLocation()
  const { calendar } = useParams()
  const startState = location.state as Partial<PortalImportStartState> | null
  const details = startState?.startImport === true ? startState.details : undefined
  const grassland = startState?.grassland ?? NO_ANSWERS

  if (!details && loaderData.refusal === null) {
    return <Navigate to={`/farm/create/${calendar}/import-from-portal/details`} replace />
  }
  return (
    <PortalImportProgress
      refusal={loaderData.refusal}
      details={details}
      grassland={grassland}
      grazingCount={startState?.grazingCount}
    />
  )
}

/** The same empty value on every render, so the import effect stays stable. */
const NO_ANSWERS: Record<string, boolean> = {}

function PortalImportProgress({
  refusal,
  details,
  grassland,
  grazingCount,
}: {
  refusal: string | null
  /** The farm details the user confirmed; there are none when the import is refused. */
  details: PortalImportFarmDetailsInput | undefined
  /** Whether the fields without grassland in the BRP were grassland, by conflict key. */
  grassland: Record<string, boolean>
  /** The number of animals of the grazings without one, when the user gave it. */
  grazingCount: number | undefined
}) {
  const { calendar } = useParams()
  const navigate = useNavigate()
  const setResult = usePortalImportSummaryStore((state) => state.setResult)
  const markImportDone = useMarkPortalImportDone()
  // When the farm can't be imported, the import is never started.
  const [state, setState] = useState<ImportState>(
    refusal === null ? { status: "export" } : { status: "error", error: refusal },
  )

  // Set when the import is done, so the navigation to the new farm is not blocked.
  const finished = useRef(false)
  const active = state.status !== "error"

  useBeforeUnload(
    (event) => {
      if (active && !finished.current) event.preventDefault()
    },
    { capture: true },
  )
  const blocker = useBlocker(() => active && !finished.current)

  // The import must run once, also when React runs effects twice in development.
  const alreadyRequested = useRef(false)
  // Cleared on unmount, so a `done` that arrives after the user left does not navigate them away.
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (refusal !== null || !details || !calendar || alreadyRequested.current) return
    alreadyRequested.current = true

    const confirmed = Object.keys(grassland).filter((key) => grassland[key])
    void runPortalImport({ details, calendar, grassland: confirmed, grazingCount }, (event) => {
      if (!mounted.current) return
      if (event.type === "export") {
        setState({ status: "export" })
      } else if (event.type === "progress") {
        setState({
          status: "running",
          phase: event.phase,
          completed: event.completed,
          total: event.total,
        })
      } else if (event.type === "error") {
        setState({ status: "error", error: event.error })
      } else {
        finished.current = true
        // Both are kept in sessionStorage, which can refuse to write; the import is done anyway, so
        // a failure must not keep the user from the new farm.
        // For the next steps: the summary and the advisors to invite.
        try {
          setResult(event.b_id_farm, {
            summary: event.summary,
            invitations: event.invitations,
          })
        } catch (err) {
          console.error(err)
        }
        // No page offers the import any more.
        try {
          markImportDone()
        } catch (err) {
          console.error(err)
        }
        void navigate(`/farm/create/${event.b_id_farm}/${calendar}/import-overview`, {
          replace: true,
        })
      }
    })
  }, [calendar, details, grassland, grazingCount, markImportDone, navigate, refusal, setResult])

  const percentage =
    state.status === "running" && state.total > 0
      ? Math.min(100, Math.round((state.completed / state.total) * 100))
      : null

  return (
    <PortalImportPage step={refusal === null ? "import" : undefined}>
      <p className="sr-only" aria-live="polite">
        {announcement(state, percentage)}
      </p>

      {state.status === "error" ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              <h3>
                {refusal === null
                  ? "Het importeren is niet gelukt"
                  : "Het importeren is niet gestart"}
              </h3>
            </EmptyTitle>
            <EmptyDescription role="alert">{state.error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row flex-wrap justify-center">
            {/* A refused import is explained on the lookup page; a failed one can be retried with
                the same details, or may have added the farm after all (a lost connection). */}
            {refusal === null ? (
              <>
                <NavLink
                  to={`/farm/create/${calendar}/import-from-portal/details`}
                  state={
                    details
                      ? ({ details, grassland, grazingCount } satisfies PortalImportRetryState)
                      : undefined
                  }
                  className={buttonVariants({ variant: "outline" })}
                >
                  Opnieuw proberen
                </NavLink>
                <NavLink to="/farm" className={buttonVariants({ variant: "outline" })}>
                  Naar mijn bedrijven
                </NavLink>
                <NavLink to="/support/new" className={buttonVariants({ variant: "ghost" })}>
                  Naar ondersteuning
                </NavLink>
              </>
            ) : (
              <NavLink
                to={`/farm/create/${calendar}/import-from-portal`}
                className={buttonVariants({ variant: "outline" })}
              >
                Terug
              </NavLink>
            )}
          </EmptyContent>
        </Empty>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle className="flex items-center gap-2">
              <Spinner
                aria-hidden="true"
                role="presentation"
                className="motion-reduce:animate-none"
              />
              <h3 key={progressTitle(state)}>{progressTitle(state)}</h3>
            </EmptyTitle>
            <EmptyDescription>
              Bij een groot bedrijf kan dit enkele minuten duren. Houd deze pagina open tot het
              importeren klaar is.
            </EmptyDescription>
          </EmptyHeader>
          {percentage !== null && (
            <EmptyContent className="w-full max-w-md">
              <Progress
                value={percentage}
                aria-label="Voortgang van het importeren"
                className="h-2 w-full"
              />
              <p className="text-muted-foreground text-sm tabular-nums">{percentage}%</p>
            </EmptyContent>
          )}
        </Empty>
      )}

      <AlertDialog open={blocker.state === "blocked"}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Het importeren is nog bezig</AlertDialogTitle>
            <AlertDialogDescription>
              Als u deze pagina verlaat, gaat het importeren door, maar ziet u niet wanneer het
              klaar is. U vindt het bedrijf daarna bij uw bedrijven. Het overzicht van wat is
              overgenomen en de adviseurs uit NMI Portal om uit te nodigen ziet u dan niet.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>
              Op deze pagina blijven
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => blocker.proceed?.()}
              className={buttonVariants({ variant: "destructive" })}
            >
              Pagina verlaten
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PortalImportPage>
  )
}
