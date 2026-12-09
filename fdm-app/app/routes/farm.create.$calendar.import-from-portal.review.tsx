import { useEffect, useRef, useState } from "react"
import { NavLink, useBeforeUnload, useBlocker, useNavigate, useParams } from "react-router"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { runPortalImport } from "~/components/blocks/portal-import/run-import"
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
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  assertPortalImportConfigured,
  getLookupRefusal,
  lookupLegacyFarmOfUser,
} from "~/lib/portal-import.server"
import type { Route } from "./+types/farm.create.$calendar.import-from-portal.review"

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
  | { status: "running"; completed: number; total: number }
  | { status: "error"; error: string }

/** Text for screen readers: only the phase and every quarter, not every percent. */
function announcement(state: ImportState, percentage: number | null) {
  if (state.status === "error") return ""
  if (state.status === "export" || percentage === null)
    return "Bedrijf wordt opgehaald uit NMI Portal."
  return `Importeren: ${Math.floor(percentage / 25) * 25}% klaar.`
}

export default function PortalImportProgressPage({ loaderData }: Route.ComponentProps) {
  const { refusal } = loaderData
  const { calendar } = useParams()
  const navigate = useNavigate()
  // When the farm can't be imported, the import is never started.
  const [state, setState] = useState<ImportState>(
    refusal === null ? { status: "export" } : { status: "error", error: refusal },
  )

  // Set when the import is done, so the navigation to the new farm is not blocked.
  const finished = useRef(false)
  const active = state.status !== "error"

  // Reloading this page would start the import again and add the farm twice.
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
    if (refusal !== null || alreadyRequested.current) return
    alreadyRequested.current = true

    void runPortalImport((event) => {
      if (!mounted.current) return
      if (event.type === "export") {
        setState({ status: "export" })
      } else if (event.type === "progress") {
        setState({ status: "running", completed: event.completed, total: event.total })
      } else if (event.type === "error") {
        setState({ status: "error", error: event.error })
      } else {
        finished.current = true
        void navigate(`/farm/create/${event.b_id_farm}/${calendar}/fields`, { replace: true })
      }
    })
  }, [calendar, navigate, refusal])

  const percentage =
    state.status === "running" && state.total > 0
      ? Math.min(100, Math.round((state.completed / state.total) * 100))
      : null

  return (
    <>
      <FarmTitle
        title="Importeer uit NMI Portal"
        description={`NMI Portal is niet meer beschikbaar sinds 2027. U kunt hier uw bedrijf vanuit importeren naar ${clientConfig.name}.`}
      />
      <p className="sr-only" aria-live="polite">
        {announcement(state, percentage)}
      </p>

      {state.status === "error" ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              {refusal === null
                ? "Het importeren is niet gelukt"
                : "Dit bedrijf kan niet worden geïmporteerd"}
            </EmptyTitle>
            <EmptyDescription role="alert">{state.error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <NavLink
              to={`/farm/create/${calendar}/import-from-portal`}
              className={buttonVariants({ variant: "outline" })}
            >
              Terug
            </NavLink>
          </EmptyContent>
        </Empty>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle className="flex items-center gap-2">
              <Spinner aria-hidden="true" className="motion-reduce:animate-none" />
              {percentage === null ? "Bedrijf ophalen uit NMI Portal…" : "Bedrijf importeren…"}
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
              klaar is. Open deze pagina daarna niet opnieuw: dan wordt het bedrijf nog een keer
              geïmporteerd. U vindt het bedrijf later bij uw bedrijven.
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
    </>
  )
}
