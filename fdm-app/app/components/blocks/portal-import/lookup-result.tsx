import type { ReactNode } from "react"
import { CircleAlert, CircleCheck, Clock, Lock, SearchX } from "lucide-react"
import { Suspense, use } from "react"
import { Form, NavLink, useNavigation, useRevalidator } from "react-router"
import type { AppLookupResult } from "~/lib/portal-import.server"
import { PortalImportActions } from "~/components/blocks/portal-import/actions"
import { PortalFarmFacts } from "~/components/blocks/portal-import/farm-facts"
import { Button, buttonVariants } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { Spinner } from "~/components/ui/spinner"

/** Props for the LookupResult component. */
interface LookupResultProps {
  calendar: string
  /** Email address of the user, with which the farm was looked up. */
  email: string
  result: Promise<AppLookupResult>
}

/**
 * Shows the legacy farm of the user and lets them start its import, or explains why it can't be
 * imported and what to do instead. While the lookup runs, it shows that it is searching.
 */
export function LookupResult(props: LookupResultProps) {
  return (
    <Suspense
      fallback={
        <Empty role="status">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Spinner
                aria-hidden="true"
                role="presentation"
                className="motion-reduce:animate-none"
              />
            </EmptyMedia>
            <EmptyTitle>Bedrijf opzoeken in NMI Portal…</EmptyTitle>
          </EmptyHeader>
        </Empty>
      }
    >
      <LookupResultInner {...props} />
    </Suspense>
  )
}

/**
 * Submits the form with a support intent. While the action looks the farm up again, every support
 * button is disabled and this one shows a spinner, so the user can't send it twice.
 */
function SupportButton({
  intent,
  pendingIntent,
}: {
  intent: string
  pendingIntent: string | undefined
}) {
  return (
    <Button
      type="submit"
      variant="outline"
      name="intent"
      value={intent}
      disabled={pendingIntent !== undefined}
    >
      {pendingIntent === intent && <Spinner aria-hidden="true" role="presentation" />}
      <span>Naar ondersteuning</span>
    </Button>
  )
}

/** A state in which the farm can't be imported: an icon, a title, an explanation and actions. */
function LookupState({
  icon,
  title,
  isError = false,
  children,
  actions,
}: {
  icon: ReactNode
  title: string
  /** Whether the state is a failure, which screen readers announce. */
  isError?: boolean
  children: ReactNode
  actions: ReactNode
}) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle>
          <h3>{title}</h3>
        </EmptyTitle>
        <EmptyDescription role={isError ? "alert" : undefined} className="space-y-2">
          {children}
        </EmptyDescription>
      </EmptyHeader>
      <Form method="POST">
        <EmptyContent className="flex-row flex-wrap justify-center gap-2">{actions}</EmptyContent>
      </Form>
    </Empty>
  )
}

function LookupResultInner({ calendar, email, result: resultPromise }: LookupResultProps) {
  const result = use(resultPromise)
  const navigation = useNavigation()
  const revalidator = useRevalidator()
  // Cleared again when the navigation to the support page completes.
  const submittedIntent = navigation.formData?.get("intent")
  const pendingIntent =
    navigation.state !== "idle" && typeof submittedIntent === "string" ? submittedIntent : undefined

  const createFarmLink = (
    <NavLink to="/farm/create" className={buttonVariants({ variant: "default" })}>
      Bedrijf aanmaken
    </NavLink>
  )

  if (result.result === "error") {
    return (
      <LookupState
        icon={<CircleAlert aria-hidden="true" />}
        title="Het opzoeken in NMI Portal is mislukt"
        isError
        actions={
          <>
            <Button
              type="button"
              onClick={() => void revalidator.revalidate()}
              disabled={revalidator.state !== "idle"}
            >
              Opnieuw zoeken
            </Button>
            <SupportButton intent="support_error" pendingIntent={pendingIntent} />
          </>
        }
      >
        <span className="block">{result.error}</span>
        <span className="block">
          Probeer het opnieuw. Lukt het dan nog niet, neem dan contact op met de ondersteuning.
        </span>
      </LookupState>
    )
  }

  if (result.result === "none") {
    return (
      <LookupState
        icon={<SearchX aria-hidden="true" />}
        title="Geen bedrijf gevonden in NMI Portal"
        actions={
          <>
            {createFarmLink}
            <SupportButton intent="support_none" pendingIntent={pendingIntent} />
          </>
        }
      >
        <span className="block">
          Bij <span className="text-foreground font-medium break-all">{email}</span> staat geen
          bedrijf in NMI Portal.
        </span>
        <span className="block">
          Gebruikte u in NMI Portal een ander e-mailadres van uzelf? Log dan met dat adres in. U
          kunt uw bedrijf ook zelf aanmaken.
        </span>
        <span className="block">
          Was u in NMI Portal adviseur van boeren?{" "}
          <NavLink
            to="/user/settings/portal-advice"
            className="hover:text-primary underline underline-offset-4"
          >
            Nodig ze uit om over te stappen
          </NavLink>
          .
        </span>
      </LookupState>
    )
  }

  if (result.result === "already_imported") {
    const farm = result.farm
    return (
      <LookupState
        icon={<CircleCheck aria-hidden="true" />}
        title="Uw bedrijf is al geïmporteerd"
        actions={
          <>
            {farm ? (
              <NavLink
                to={`/farm/${farm.b_id_farm}`}
                className={buttonVariants({ variant: "default" })}
              >
                <span>Naar {farm.b_name_farm ?? "het bedrijf"}</span>
              </NavLink>
            ) : (
              <NavLink to="/farm" className={buttonVariants({ variant: "default" })}>
                Naar mijn bedrijven
              </NavLink>
            )}
            <SupportButton intent="support_already_imported" pendingIntent={pendingIntent} />
          </>
        }
      >
        <span className="block">
          {farm?.b_name_farm
            ? `${farm.b_name_farm} is al uit NMI Portal overgenomen.`
            : "Uw bedrijf is al uit NMI Portal overgenomen."}
        </span>
        <span className="block">Een bedrijf kunt u één keer importeren.</span>
      </LookupState>
    )
  }

  if (result.result === "in_progress") {
    return (
      <LookupState
        icon={<Clock aria-hidden="true" />}
        title="Uw bedrijf wordt al geïmporteerd"
        actions={
          <NavLink to="/farm" className={buttonVariants({ variant: "default" })}>
            Naar mijn bedrijven
          </NavLink>
        }
      >
        Het importeren loopt nog. U vindt het bedrijf straks bij uw bedrijven.
      </LookupState>
    )
  }

  if (result.result === "not_enabled") {
    return (
      <LookupState
        icon={<Lock aria-hidden="true" />}
        title="Importeren is nog niet beschikbaar"
        actions={createFarmLink}
      >
        Het importeren uit NMI Portal is voor uw account nog niet beschikbaar. U kunt uw bedrijf wel
        zelf aanmaken.
      </LookupState>
    )
  }

  const { farm } = result

  return (
    <Card className="mx-auto w-full max-w-2xl overflow-visible pb-0">
      <CardHeader>
        <CardDescription>Gevonden in NMI Portal</CardDescription>
        <CardTitle>
          <h3 className="text-xl font-semibold tracking-tight wrap-break-word">
            {farm.b_name_farm ?? "Uw bedrijf"}
          </h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <PortalFarmFacts farm={farm} />
        <div className="text-muted-foreground space-y-2">
          <p>
            Dit wordt een nieuw bedrijf met de percelen, oogsten, bemestingen, maatregelen en
            bodemanalyses uit NMI Portal. De gewassen komen uit de BRP: per jaar het gewas dat er
            volgens de registratie op stond.
          </p>
          <p>
            NMI Portal bewaart een perceel per jaar apart. Bij het importeren worden die jaren
            samengevoegd tot één perceel, dus het aantal percelen kan lager uitvallen.
          </p>
          {farm.counts.advisors > 0 && (
            <p>
              Adviseurs die in NMI Portal aan het bedrijf gekoppeld waren, kunt u na het importeren
              uitnodigen.
            </p>
          )}
          {/* The one rule that can't be undone stands out from the explanation above */}
          <p className="text-foreground font-medium">Een bedrijf kunt u één keer importeren.</p>
        </div>
      </CardContent>
      <PortalImportActions className="rounded-b-xl px-(--card-spacing)">
        <NavLink
          to={`/farm/create/${calendar}/import-from-portal/details`}
          className={buttonVariants({ variant: "default" })}
        >
          Bedrijf importeren
        </NavLink>
        <NavLink to="/farm/create" className={buttonVariants({ variant: "ghost" })}>
          Annuleren
        </NavLink>
      </PortalImportActions>
    </Card>
  )
}
