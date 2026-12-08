import { Suspense, use } from "react"
import { Form, NavLink } from "react-router"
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

/** Component to provide user interaction with LookupResult. */
function LookupResultInner({ calendar, result: resultPromise }: LookupResultProps) {
  const result = use(resultPromise)

  const importHref = `/farm/create/${calendar}/import-from-portal/review`

  if (result.result === "error") {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Er is iets misgegaan tijdens het opzoeken.</EmptyTitle>
          <EmptyDescription>{result.error}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Form method="POST">
            <Button type="submit" variant="outline" name="intent" value="support_error">
              Naar ondersteuning
            </Button>
            <NavLink to={importHref} className={buttonVariants({ variant: "outline" })}>
              Probeer te importeren
            </NavLink>
          </Form>
        </EmptyContent>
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
          <EmptyContent>
            <Button type="submit" variant="outline" name="intent" value="support_none">
              Naar ondersteuning
            </Button>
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
          <EmptyContent>
            <Button type="submit" variant="default" name="intent" value="support_already_imported">
              Naar ondersteuning
            </Button>
            <NavLink to={importHref} className={buttonVariants({ variant: "outline" })}>
              Importeer een duplicaat
            </NavLink>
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
      <Form method="POST">
        <CardFooter>
          <NavLink to={importHref} className={buttonVariants({ variant: "default" })}>
            Doorgaan met importeren
          </NavLink>
        </CardFooter>
      </Form>
    </Card>
  )
}
