import { Suspense } from "react"
import { Await } from "react-router"
import type { SeasonPlanNorms } from "~/lib/season-plan.server"
import { FarmNorms } from "~/components/blocks/norms/farm-norms"
import { NormsDisclaimer } from "~/components/blocks/norms/norms-disclaimer"
import { FarmNormsSkeleton } from "~/components/blocks/norms/skeletons"

/**
 * The filling of the usage norms of the farm in the planned year, as on the Gebruiksruimte page,
 * with a provisional label for a year whose norms are not yet published. The norms are streamed:
 * the rest of the step shows while they are calculated.
 */
export function PlanNextNorms({
  calendar,
  provisionalBase,
  norms,
}: {
  calendar: string
  /** The year whose norms are used for a provisional year, or `null`. */
  provisionalBase: string | null
  /** The norms and fillings, resolving to `null` when they could not be calculated. */
  norms: Promise<SeasonPlanNorms | null>
}) {
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-lg font-semibold tracking-tight">{`Gebruiksruimte ${calendar}`}</h3>
        <p
          key={provisionalBase ? "provisional" : "published"}
          className="text-muted-foreground text-sm"
        >
          {provisionalBase
            ? `Voorlopig, gebaseerd op normen ${provisionalBase}: voor ${calendar} zijn nog geen gebruiksnormen gepubliceerd.`
            : "Vulling van de gebruiksnormen van het bedrijf met de bemesting die nu is vastgelegd."}
        </p>
      </div>
      <Suspense fallback={<FarmNormsSkeleton />}>
        <Await resolve={norms} errorElement={<NormsUnavailable />}>
          {(resolved) =>
            resolved ? (
              <FarmNorms
                farmNorms={resolved.farmNorms}
                farmFillings={resolved.farmFillings}
                hasFieldNormErrors={resolved.hasFieldNormErrors}
                fieldErrorMessages={resolved.fieldErrorMessages}
                fieldWarningMessages={resolved.fieldWarningMessages}
                showRenure={Number.parseInt(calendar, 10) >= 2026}
              />
            ) : (
              <NormsUnavailable />
            )
          }
        </Await>
      </Suspense>
      <NormsDisclaimer />
    </section>
  )
}

/** The message shown when the norms could not be calculated. */
function NormsUnavailable() {
  return (
    <p className="text-muted-foreground text-sm">
      De gebruiksruimte kon niet worden berekend. Controleer de bodemanalyses en gewassen op de
      pagina Gebruiksruimte.
    </p>
  )
}
