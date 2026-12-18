import type { ReactNode } from "react"
import {
  animalCoatColorOptions,
  animalSpeciesOptions,
  arrivingMethodOptions,
  getFarm,
  getFarms,
  leavingMethodOptions,
} from "@nmi-agro/fdm-core"
import {
  data,
  type LoaderFunctionArgs,
  type ActionFunctionArgs,
  type MetaFunction,
  NavLink,
  redirect,
  type ShouldRevalidateFunctionArgs,
  useActionData,
  useLoaderData,
  useLocation,
  useNavigation,
  useSearchParams,
} from "react-router"
import { dataWithError, redirectWithSuccess } from "remix-toast"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import {
  AnimalImportFetching,
  AnimalImportReviewView,
  RvoAnimalDevCard,
  useAnimalImportStream,
} from "~/components/blocks/rvo/animal-import-review"
import { parseRvoRequestMode, RvoConnectCard } from "~/components/blocks/rvo/connect-card"
import { RvoErrorAlert } from "~/components/blocks/rvo/error-alert"
import { PageContainer } from "~/components/custom/page-container"
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbSeparator } from "~/components/ui/breadcrumb"
import {
  createConfiguredRvoClient,
  createRvoState,
  getRvoCredentials,
  getRvoIenrDevClient,
  getRvoPermissionDeniedMessage,
  parseRvoToken,
  RvoRequestModeSchema,
  rvoTokenCookie,
} from "~/integrations/rvo.server"
import { getSession } from "~/lib/auth.server"
import { getCalendar } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { handleActionError, handleLoaderError, reportError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  type AnimalImportActionResult,
  type AnimalImportFetchResult,
  assertCanImportAnimals,
  getAnimalFetch,
  getAnimalImportYear,
  RVO_IENR_DEV_PARAM,
  saveAnimalImport,
} from "~/lib/rvo-animal-import.server"
import { describeRvoMaintenance } from "~/lib/rvo-maintenance"
import { getRvoMaintenance } from "~/lib/rvo-maintenance.server"
import {
  AnimalImportChoicesSchema,
  generateAuthUrl,
  RVO_ANIMAL_SERVICES,
  RvoImportAnimalSchema,
} from "~/lib/rvo.server"

export const handle: HelpHandle = { help: "veestapel-rvo" }

export const meta: MetaFunction = () => {
  return [
    { title: `Dieren ophalen bij RVO | ${clientConfig.name}` },
    {
      name: "description",
      content:
        "Haal de runderen, schapen, geiten en paarden van dit bedrijf op uit de I&R-registratie van RVO.",
    },
  ]
}

export function shouldRevalidate({
  formData,
  actionResult,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  // After a failed save the review stays: running the loader again would need a new login
  const failedSave =
    formData?.get("intent") === "apply_changes" &&
    typeof actionResult === "object" &&
    actionResult !== null &&
    "success" in actionResult &&
    actionResult.success === false
  return failedSave ? false : defaultShouldRevalidate
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }
    const calendar = getCalendar(params)
    const year = getAnimalImportYear(calendar)
    const session = await getSession(request)
    await assertCanImportAnimals(request, session.principal_id, b_id_farm)

    const [farm, farms, rvoMaintenance] = await Promise.all([
      getFarm(fdm, session.principal_id, b_id_farm),
      getFarms(fdm, session.principal_id),
      getRvoMaintenance(session.principal_id, "ienr"),
    ])

    const credentials = getRvoCredentials()
    const dev = getRvoIenrDevClient()
    const rvoToken = await parseRvoToken(request.headers.get("Cookie"), "animals")

    // The page fetches through the stream route, to show its progress. During active
    // maintenance nothing is fetched, also for a login that started before it: the token is
    // cleared and the card shows the maintenance.
    const inMaintenance = rvoMaintenance?.status === "active"
    const animalFetch = inMaintenance
      ? null
      : await getAnimalFetch(request, farm.b_businessid_farm, year)
    const streamUrl = animalFetch
      ? `/farm/${b_id_farm}/${calendar}/livestock/rvo/stream${
          animalFetch.source === "development" ? `?${RVO_IENR_DEV_PARAM}=1` : ""
        }`
      : null

    const clearedTokenCookie = await rvoTokenCookie.serialize("", { maxAge: 0 })
    return data(
      {
        b_id_farm,
        b_name_farm: farm.b_name_farm,
        b_businessid_farm: farm.b_businessid_farm,
        calendar,
        farmOptions: farms.map((f) => ({ b_id_farm: f.b_id_farm, b_name_farm: f.b_name_farm })),
        isRvoConfigured: credentials !== undefined,
        isDevMode: dev !== undefined,
        rvoMode: rvoToken?.mode ?? null,
        rvoMaintenance,
        labels: {
          species: Object.fromEntries(animalSpeciesOptions.map((o) => [o.value, o.label])),
          arriving: Object.fromEntries(arrivingMethodOptions.map((o) => [o.value, o.label])),
          leaving: Object.fromEntries(leavingMethodOptions.map((o) => [o.value, o.label])),
          coatColor: Object.fromEntries(animalCoatColorOptions.map((o) => [o.value, o.label])),
        },
        permissionDeniedMessage: rvoToken
          ? getRvoPermissionDeniedMessage(rvoToken.mode, farm.b_name_farm)
          : null,
        streamUrl,
        // New on every visit, so the page starts one stream per visit; a failed save does not
        // run the loader again (see shouldRevalidate), so the review stays
        streamKey: crypto.randomUUID(),
      },
      // The stream uses the token once and clears it; during maintenance nothing uses it
      rvoToken && inMaintenance ? { headers: { "Set-Cookie": clearedTokenCookie } } : undefined,
    )
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export default function RvoAnimalImportPage() {
  const {
    b_id_farm,
    b_name_farm,
    b_businessid_farm,
    calendar,
    farmOptions,
    isRvoConfigured,
    isDevMode,
    rvoMode,
    rvoMaintenance,
    labels,
    permissionDeniedMessage,
    streamUrl,
    streamKey,
  } = useLoaderData<typeof loader>()
  const actionData = useActionData<typeof action>()
  const navigation = useNavigation()
  const location = useLocation()
  const [searchParams] = useSearchParams()

  const isStarting =
    navigation.state !== "idle" &&
    (navigation.formData?.get("intent") === "start_import" ||
      navigation.formData?.get("intent") === "start_dev_import")
  const farmName = b_name_farm?.trim() || "dit bedrijf"
  const livestockHref = `/farm/${b_id_farm}/${calendar}/livestock/animals`

  return (
    <PageContainer className="bg-background">
      <Header
        action={{ to: livestockHref, label: "Terug naar Vee", disabled: false, variant: "outline" }}
      >
        <HeaderFarm b_id_farm={b_id_farm} farmOptions={farmOptions} />
        <BreadcrumbSeparator className="hidden xl:block" />
        <BreadcrumbItem className="hidden xl:block">
          <BreadcrumbLink render={<NavLink to={`/farm/${b_id_farm}/${calendar}/livestock`} />}>
            Melkvee
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className="hidden md:block" />
        <BreadcrumbItem className="hidden md:block">
          <BreadcrumbLink render={<NavLink to={livestockHref} />}>Vee</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>Ophalen bij RVO</BreadcrumbItem>
      </Header>

      <div>
        {streamUrl === null ? (
          <>
            <FarmTitle
              title="Dieren ophalen bij RVO"
              description={`Haal de runderen, schapen, geiten en paarden van ${farmName} in ${calendar} op uit de I&R-registratie en vergelijk ze met uw dieren in ${clientConfig.name}.`}
            />
            <FarmContent>
              <div className="mx-auto flex w-full flex-col items-center gap-6 py-6 sm:w-[600px]">
                {isDevMode ? (
                  <RvoAnimalDevCard
                    calendar={calendar}
                    isStarting={isStarting}
                    maintenance={rvoMaintenance}
                  />
                ) : (
                  <RvoConnectCard
                    kind="animals"
                    b_name_farm={b_name_farm}
                    b_businessid_farm={b_businessid_farm}
                    calendar={calendar}
                    kvkHref={`/farm/${b_id_farm}/settings/properties`}
                    defaultMode={parseRvoRequestMode(searchParams.get("rvo_mode"))}
                    isImporting={isStarting}
                    isRvoConfigured={isRvoConfigured}
                    maintenance={rvoMaintenance}
                  />
                )}
              </div>
            </FarmContent>
          </>
        ) : (
          <FetchedAnimals
            // One stream per visit: a new login or a retry starts a new one
            streamKey={streamKey}
            streamUrl={streamUrl}
            farmName={farmName}
            calendar={calendar}
          >
            {(result) =>
              result.status === "error" ? (
                <>
                  <FarmTitle
                    title={
                      result.accessDenied ? "Geen toegang bij RVO" : "Dieren ophalen is mislukt"
                    }
                    description={
                      result.accessDenied
                        ? "RVO heeft de aanvraag voor dit bedrijf geweigerd."
                        : "Er is iets misgegaan bij het ophalen van de dieren."
                    }
                  />
                  <FarmContent>
                    <RvoErrorAlert
                      error={
                        result.ubnNotFound
                          ? "Bij RVO is voor dit UBN geen houder gevonden. Controleer het UBN."
                          : result.accessDenied && permissionDeniedMessage
                            ? permissionDeniedMessage
                            : result.message
                      }
                      accessDenied={result.accessDenied || result.ubnNotFound}
                      retryPath={
                        result.accessDenied && rvoMode
                          ? // The other option, as a wrong choice is the most likely cause
                            `${location.pathname}?rvo_mode=${rvoMode === "own_farm" ? "machtiging" : "own_farm"}`
                          : location.pathname
                      }
                      retryLabel={result.accessDenied ? "Opnieuw verbinden" : undefined}
                    />
                  </FarmContent>
                </>
              ) : (
                <AnimalImportReviewView
                  key={result.review.reviewHash}
                  review={result.review}
                  farmName={farmName}
                  calendar={calendar}
                  actionPath={`/farm/${b_id_farm}/${calendar}/livestock/rvo`}
                  doneHref={livestockHref}
                  labels={labels}
                  saveResult={actionData && "success" in actionData ? actionData : undefined}
                />
              )
            }
          </FetchedAnimals>
        )}
      </div>
    </PageContainer>
  )
}

/** Fetches the animals through the stream, shows its progress, then renders the result. */
function FetchedAnimals({
  streamKey,
  streamUrl,
  farmName,
  calendar,
  children,
}: {
  streamKey: string
  streamUrl: string
  farmName: string
  calendar: string
  children: (result: AnimalImportFetchResult) => ReactNode
}) {
  const state = useAnimalImportStream(streamKey, streamUrl)
  if (state.phase === "running") {
    return (
      <AnimalImportFetching
        farmName={farmName}
        calendar={calendar}
        progress={state.progress}
        secondsLeft={state.secondsLeft}
      />
    )
  }
  return children(state.result)
}

export async function action({ request, params }: ActionFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }
    const calendar = getCalendar(params)
    const year = getAnimalImportYear(calendar)
    const session = await getSession(request)
    await assertCanImportAnimals(request, session.principal_id, b_id_farm)

    const formData = await request.formData()
    const intent = formData.get("intent")

    // Fetching waits for active maintenance of I&R; saving animals that were already fetched
    // doesn't call RVO, so it stays possible.
    if (intent === "start_import" || intent === "start_dev_import") {
      const rvoMaintenance = await getRvoMaintenance(session.principal_id, "ienr")
      if (rvoMaintenance?.status === "active") {
        return dataWithError(null, describeRvoMaintenance(rvoMaintenance, "ienr"))
      }
    }

    if (intent === "start_import") {
      const credentials = getRvoCredentials()
      if (!credentials) {
        throw data("De koppeling met RVO is op deze server niet beschikbaar.", { status: 503 })
      }
      const farm = await getFarm(fdm, session.principal_id, b_id_farm)
      if (!farm.b_businessid_farm) {
        throw data("Geen KvK-nummer gevonden voor dit bedrijf.", { status: 400 })
      }
      const rvoMode = RvoRequestModeSchema.safeParse(formData.get("rvo_mode"))
      if (!rvoMode.success) {
        throw data("Kies met welke eHerkenning u inlogt bij RVO.", { status: 400 })
      }
      const returnUrl = new URL(request.url)
      returnUrl.search = ""
      const { state, cookieHeader } = await createRvoState(
        b_id_farm,
        returnUrl.toString(),
        rvoMode.data,
        "animals",
      )
      const authUrl = generateAuthUrl(
        createConfiguredRvoClient(credentials),
        state,
        RVO_ANIMAL_SERVICES,
      )
      return redirect(authUrl, { headers: { "Set-Cookie": cookieHeader } })
    }

    if (intent === "start_dev_import") {
      if (!getRvoIenrDevClient()) {
        throw data("De I&R-ontwikkelmodus staat niet aan.", { status: 400 })
      }
      return redirect(`/farm/${b_id_farm}/${calendar}/livestock/rvo?${RVO_IENR_DEV_PARAM}=1`)
    }

    if (intent === "apply_changes") {
      const remoteAnimalsJson = formData.get("remoteAnimals")
      const choicesJson = formData.get("choices")
      const reviewHash = formData.get("reviewHash")
      if (
        typeof remoteAnimalsJson !== "string" ||
        typeof choicesJson !== "string" ||
        typeof reviewHash !== "string"
      ) {
        return { success: false, reason: "missing" } satisfies AnimalImportActionResult
      }

      const remoteAnimals = RvoImportAnimalSchema.array().safeParse(JSON.parse(remoteAnimalsJson))
      const choices = AnimalImportChoicesSchema.safeParse(JSON.parse(choicesJson))
      if (!remoteAnimals.success || !choices.success) {
        return { success: false, reason: "missing" } satisfies AnimalImportActionResult
      }

      try {
        const result = await saveAnimalImport(session.principal_id, b_id_farm, year, {
          remoteAnimals: remoteAnimals.data,
          choices: choices.data,
          reviewHash,
        })
        if (result.status === "stale") {
          return { success: false, reason: "stale" } satisfies AnimalImportActionResult
        }
        if (result.status === "invalid") {
          return {
            success: false,
            reason: "invalid",
            issues: result.issues.map(({ item_id, code }) => ({ item_id, code })),
          } satisfies AnimalImportActionResult
        }
        const changed = result.added + result.updated + result.removed
        return redirectWithSuccess(
          `/farm/${b_id_farm}/${calendar}/livestock/animals`,
          changed > 0
            ? `De dieren zijn bijgewerkt met de gegevens van RVO: ${result.added} toegevoegd, ${result.updated} bijgewerkt en ${result.removed} verwijderd.`
            : "Er zijn geen wijzigingen opgeslagen.",
        )
      } catch (error) {
        // The review stays on the page, so the user can change a choice and try again; the
        // error id lets support find the cause
        const errorId = reportError(error, { scope: "livestock-rvo" }, { b_id_farm, year })
        return {
          success: false,
          reason: "failed",
          message: `Het opslaan van de dieren is mislukt; er is niets gewijzigd. Uw keuzes zijn bewaard. Probeer het opnieuw of neem contact op met de ondersteuning (foutcode ${errorId}).`,
        } satisfies AnimalImportActionResult
      }
    }

    throw data("Ongeldige actie", { status: 400 })
  } catch (error) {
    return handleActionError(error)
  }
}
