import { Suspense, use } from "react"
import { Form, NavLink, useNavigation } from "react-router"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Spinner } from "~/components/ui/spinner"
import { AppLookupResult } from "~/lib/portal-import.server"

/** Props for the LookupResult component. */
interface LookupResultProps {
  calendar: string
  result: Promise<AppLookupResult>
}

/**
 * Component to provide user interaction with LookupResult. It shows a
 * Suspense fallback while the lookup happens and the Promise hasn't been
 * resolved yet.
 */
export function LookupResult(props: LookupResultProps) {
  return (
    <Suspense
      fallback={
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              <Spinner />
              Bezig met opzoeken...
            </EmptyTitle>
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
  variant,
  pendingIntent,
}: {
  intent: string
  variant: "default" | "outline"
  pendingIntent: string | undefined
}) {
  return (
    <Button
      type="submit"
      variant={variant}
      name="intent"
      value={intent}
      disabled={pendingIntent !== undefined}
    >
      {pendingIntent === intent && <Spinner />}
      Naar ondersteuning
    </Button>
  )
}

/** Component to provide user interaction with LookupResult. */
function LookupResultInner({ calendar, result: resultPromise }: LookupResultProps) {
  const result = use(resultPromise)
  const navigation = useNavigation()
  // Cleared again when the navigation to the support page completes.
  const submittedIntent = navigation.formData?.get("intent")
  const pendingIntent =
    navigation.state !== "idle" && typeof submittedIntent === "string" ? submittedIntent : undefined

  const importHref = `/farm/create/${calendar}/import-from-portal/review`

  if (result.result === "error") {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Er is iets misgegaan tijdens het opzoeken.</EmptyTitle>
          <EmptyDescription>{result.error}</EmptyDescription>
        </EmptyHeader>
        <Form method="POST">
          <EmptyContent className="flex-row gap-2">
            <SupportButton intent="support_error" variant="outline" pendingIntent={pendingIntent} />
            <NavLink to={importHref} className={buttonVariants({ variant: "outline" })}>
              Probeer te importeren
            </NavLink>
          </EmptyContent>
        </Form>
      </Empty>
    )
  }

  if (result.result === "none") {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Het lijkt erop dat u geen bedrijven in het portaal had staan.</EmptyTitle>
          <EmptyDescription>
            Probeer in te loggen met een ander e-mailadres, of neem contact op met de ondersteuning.
          </EmptyDescription>
        </EmptyHeader>
        <Form method="POST">
          <EmptyContent className="flex-row gap-2">
            <SupportButton intent="support_none" variant="outline" pendingIntent={pendingIntent} />
          </EmptyContent>
        </Form>
      </Empty>
    )
  }

  if (result.result === "already_imported") {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            {!result.farm?.b_name_farm ? (
              <span key="farm-is-unknown">U heeft al een bedrijf geïmporteerd.</span>
            ) : (
              <span key="farm-is-known">
                U heeft al een bedrijf met de naam {result.farm.b_name_farm} geïmporteerd.
              </span>
            )}
          </EmptyTitle>
          <EmptyDescription>
            Probeer in te loggen met een ander e-mailadres, of neem contact op met de ondersteuning.
          </EmptyDescription>
        </EmptyHeader>
        <Form method="POST">
          <EmptyContent className="flex-row gap-2">
            <SupportButton
              intent="support_already_imported"
              variant="default"
              pendingIntent={pendingIntent}
            />
          </EmptyContent>
        </Form>
      </Empty>
    )
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardDescription>Bedrijf uit NMI Portal</CardDescription>
        <CardTitle>{result.farm.b_name_farm ?? "Onbekend Bedrijf"}</CardTitle>
      </CardHeader>
      <CardContent>
        Het lijkt erop dat dit bedrijf {result.farm.counts.fields}{" "}
        {result.farm.counts.fields === 1 ? "perceel" : "percelen"} heeft, maar sommige zullen bij
        het importeren waarschijnlijk worden samengevoegd.
      </CardContent>
      <CardFooter>
        <NavLink to={importHref} className={buttonVariants({ variant: "default" })}>
          Doorgaan met importeren
        </NavLink>
      </CardFooter>
    </Card>
  )
}
