import { TriangleAlert } from "lucide-react"
import { useEffect, useId, useRef } from "react"
import {
  type MetaFunction,
  Navigate,
  NavLink,
  useFetcher,
  useLocation,
  useNavigate,
} from "react-router"
import type { PortalImportFarmDetailsInput } from "~/components/blocks/portal-import/farm-details"
import type {
  PortalImportCheckResult,
  PortalImportRetryState,
  PortalImportStartState,
} from "~/components/blocks/portal-import/run-import"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { PortalImportActions } from "~/components/blocks/portal-import/actions"
import {
  GrazingCountExplanation,
  PortalImportGrasslandForm,
} from "~/components/blocks/portal-import/grassland-form"
import { PortalImportPage } from "~/components/blocks/portal-import/page"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button, buttonVariants } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Spinner } from "~/components/ui/spinner"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
import { assertPortalImportConfigured } from "~/lib/portal-import.server"
import type { Route } from "./+types/farm.create.$calendar.import-from-portal.grassland"

export const handle: HelpHandle = { help: "nmi-portal" }

export const meta: MetaFunction = () => {
  return [
    { title: `Grasland controleren - Importeren uit NMI Portal | ${clientConfig.name}` },
    {
      name: "description",
      content: "Vul de gegevens over grasland en beweiding aan voordat u uw bedrijf importeert.",
    },
  ]
}

export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    assertPortalImportConfigured()
    await getSession(request)
    return { calendar: params.calendar }
  } catch (err) {
    throw handleLoaderError(err)
  }
}

/**
 * Between the farm details and the import: checks whether NMI Portal has mowings or grazings on
 * fields that were not grassland according to the BRP, and grazings without a number of animals, and
 * asks the user about those. Without any it goes straight on to the import, unless BRP crops could
 * not be looked up: then the user can try again first. Opened without the farm details, such as from
 * the history, it goes back to that step.
 */
export default function PortalImportGrasslandPage({ loaderData }: Route.ComponentProps) {
  const { calendar } = loaderData
  const location = useLocation()
  const state = location.state as Partial<PortalImportRetryState> | null

  if (!state?.details) {
    return <Navigate to={`/farm/create/${calendar}/import-from-portal/details`} replace />
  }
  return (
    <GrasslandCheck
      calendar={calendar}
      details={state.details}
      previousAnswers={state.grassland}
      previousCount={state.grazingCount}
    />
  )
}

function GrasslandCheck({
  calendar,
  details,
  previousAnswers,
  previousCount,
}: {
  calendar: string
  details: PortalImportFarmDetailsInput
  /** The answers of an earlier attempt that failed. */
  previousAnswers: Record<string, boolean> | undefined
  previousCount: number | undefined
}) {
  const navigate = useNavigate()
  const formId = useId()
  const { data: result, load, state: fetchState } = useFetcher<PortalImportCheckResult>()

  const checkPath = `/api/portal-import/check?calendar=${calendar}`
  const requested = useRef(false)
  useEffect(() => {
    if (requested.current) return
    requested.current = true
    void load(checkPath)
  }, [checkPath, load])

  const reviewPath = `/farm/create/${calendar}/import-from-portal/review`
  const startState = (grassland: Record<string, boolean>, grazingCount?: number) =>
    ({ startImport: true, details, grassland, grazingCount }) satisfies PortalImportStartState
  const backLink = (
    <NavLink
      to={`/farm/create/${calendar}/import-from-portal/details`}
      state={
        {
          details,
          grassland: previousAnswers,
          grazingCount: previousCount,
        } satisfies PortalImportRetryState
      }
      className={buttonVariants({ variant: "ghost" })}
    >
      Terug
    </NavLink>
  )

  if (!result || fetchState !== "idle") {
    return (
      <PortalImportPage step="details">
        <Empty role="status">
          <EmptyHeader>
            <EmptyTitle className="flex items-center gap-2">
              <Spinner
                aria-hidden="true"
                role="presentation"
                className="motion-reduce:animate-none"
              />
              <h3>Gewassen controleren…</h3>
            </EmptyTitle>
            <EmptyDescription>
              Uw percelen worden vergeleken met de BRP. Bij een groot bedrijf kan dit even duren.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </PortalImportPage>
    )
  }

  if (result.result === "error") {
    return (
      <PortalImportPage step="details">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              <h3>Het controleren is niet gelukt</h3>
            </EmptyTitle>
            <EmptyDescription role="alert">{result.error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row flex-wrap justify-center">
            <Button variant="outline" onClick={() => void load(checkPath)}>
              Opnieuw proberen
            </Button>
            {backLink}
          </EmptyContent>
        </Empty>
      </PortalImportPage>
    )
  }

  const { conflicts, failedFields, grazingsWithoutCount } = result
  const nothingToAsk = conflicts.length === 0 && grazingsWithoutCount.count === 0
  if (nothingToAsk && failedFields === 0) {
    return <Navigate to={reviewPath} state={startState({})} replace />
  }

  const failedTitle =
    failedFields === 1
      ? "Van 1 perceel is het gewas niet opgehaald"
      : `Van ${failedFields} percelen is het gewas niet opgehaald`
  const failedText =
    "De BRP was even niet bereikbaar. Gaat u nu verder, dan krijgen deze percelen geen gewas uit de BRP."

  // Nothing to ask, but a farm can be imported only once, so the user decides whether to go on
  if (nothingToAsk) {
    return (
      <PortalImportPage step="details">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              <h3>{failedTitle}</h3>
            </EmptyTitle>
            <EmptyDescription role="alert">{failedText}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row flex-wrap justify-center">
            <Button onClick={() => void load(checkPath)}>Opnieuw ophalen</Button>
            <NavLink
              to={reviewPath}
              state={startState({})}
              className={buttonVariants({ variant: "outline" })}
            >
              Importeren starten
            </NavLink>
            {backLink}
          </EmptyContent>
        </Empty>
      </PortalImportPage>
    )
  }

  return (
    <PortalImportPage step="details">
      <Card className="mx-auto w-full max-w-3xl overflow-visible pb-0">
        <CardHeader>
          <CardTitle>
            <h3>
              {conflicts.length === 0
                ? "Met hoeveel dieren heeft u ongeveer beweid?"
                : conflicts.length === 1
                  ? "Was dit perceel grasland?"
                  : "Waren deze percelen grasland?"}
            </h3>
          </CardTitle>
          <CardDescription className="max-w-prose space-y-2">
            {conflicts.length === 0 ? (
              <GrazingCountExplanation grazings={grazingsWithoutCount} />
            ) : (
              <>
                <p>
                  Volgens NMI Portal is hier gemaaid of beweid, maar in de BRP staat voor dat jaar
                  geen grasland.
                </p>
                <p>
                  Kiest u Grasland, dan wordt grasland het gewas van dat jaar. Kiest u Geen
                  grasland, dan blijft het gewas uit de BRP staan en worden het maaien en beweiden
                  niet overgenomen.
                </p>
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {failedFields > 0 && (
            <Alert>
              <TriangleAlert aria-hidden="true" />
              <AlertTitle>{failedTitle}</AlertTitle>
              <AlertDescription>
                <p>{failedText}</p>
                <Button variant="outline" size="sm" onClick={() => void load(checkPath)}>
                  Opnieuw ophalen
                </Button>
              </AlertDescription>
            </Alert>
          )}
          <PortalImportGrasslandForm
            id={formId}
            conflicts={conflicts}
            grazingsWithoutCount={grazingsWithoutCount}
            initialAnswers={previousAnswers}
            initialGrazingCount={previousCount}
            onSubmit={(answers, grazingCount) =>
              void navigate(reviewPath, { state: startState(answers, grazingCount) })
            }
          />
        </CardContent>
        <PortalImportActions className="rounded-b-xl px-(--card-spacing)">
          <Button type="submit" form={formId}>
            Importeren starten
          </Button>
          {backLink}
        </PortalImportActions>
      </Card>
    </PortalImportPage>
  )
}
