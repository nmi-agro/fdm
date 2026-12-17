import { cn } from "cn"
import { ArrowRight, Check } from "lucide-react"
import { Link } from "react-router"
import { AddFieldsButtons } from "./add-fields-menu"

/**
 * Whether the farm still looks new in the year: no main cultivation or no farm characteristics
 * yet, and nothing applied or harvested. Then the checklist shows.
 */
export function isNewFarm(facts: {
  withMainCultivation: number
  grazingIntentionRecorded: boolean
  applicationCount: number
  harvestCount: number
}): boolean {
  return (
    (facts.withMainCultivation === 0 || !facts.grazingIntentionRecorded) &&
    facts.applicationCount === 0 &&
    facts.harvestCount === 0
  )
}

/**
 * "Aan de slag met dit bedrijf": the steps that make the calculations work, in order, ticked off
 * as the data comes in. A farm without fields gets the three ways to add them as full buttons.
 */
export function GettingStarted({
  b_id_farm,
  calendar,
  canWrite,
  isRvoConfigured,
  steps,
}: {
  b_id_farm: string
  calendar: string
  canWrite: boolean
  isRvoConfigured: boolean
  steps: {
    fields: boolean
    mainCultivations: boolean
    characteristics: boolean
    soil: boolean
    fertilizer: boolean
  }
}) {
  const yearPath = `/farm/${b_id_farm}/${calendar}`
  const items = [
    {
      key: "fields",
      done: steps.fields,
      title: "Percelen toevoegen",
      description: "Kies de percelen op de kaart, haal ze op bij RVO of upload een shapefile.",
      href: `${yearPath}/field/new`,
    },
    {
      key: "main",
      done: steps.mainCultivations,
      title: `Hoofdteelten vastleggen voor ${calendar}`,
      description: "De hoofdteelt bepaalt de gebruiksnormen en het bemestingsadvies.",
      href: `${yearPath}/rotation`,
    },
    {
      key: "characteristics",
      done: steps.characteristics,
      title: "Bedrijfskenmerken controleren",
      description: "Beweiding en een bio-certificaat tellen mee voor de normen.",
      href: `/farm/${b_id_farm}/settings`,
    },
    {
      key: "soil",
      done: steps.soil,
      title: "Bodemanalyses uploaden",
      description: "Zonder analyse rekenen we met een schatting van de bodem.",
      href: `/farm/${b_id_farm}/soil-analysis/bulk`,
    },
    {
      key: "fertilizer",
      done: steps.fertilizer,
      title: "Bemesting vastleggen",
      description: "Dan zijn gebruiksruimte, balansen en advies compleet.",
      href: `${yearPath}/field/fertilizer`,
    },
  ]
  const doneCount = items.filter((item) => item.done).length
  const nextKey = items.find((item) => !item.done)?.key

  return (
    <section aria-labelledby="getting-started-title" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="getting-started-title" className="text-lg font-semibold tracking-tight">
          Aan de slag met dit bedrijf
        </h2>
        <p className="text-muted-foreground text-sm tabular-nums">{`${doneCount} van ${items.length} klaar`}</p>
      </div>

      {!steps.fields && canWrite ? (
        <div className="space-y-3">
          <p className="text-muted-foreground text-sm">
            Begin met de percelen. Daarna kunt u teelten, bodemanalyses en bemesting vastleggen.
          </p>
          <AddFieldsButtons
            b_id_farm={b_id_farm}
            calendar={calendar}
            isRvoConfigured={isRvoConfigured}
          />
        </div>
      ) : (
        <ol className="divide-y overflow-hidden rounded-xl border">
          {items.map((item, index) => {
            const isNext = item.key === nextKey
            return (
              <li key={item.key} className={cn(isNext && "bg-muted/40")}>
                <Link
                  to={item.href}
                  className="hover:bg-muted/60 flex items-center gap-3 px-4 py-3 transition-colors"
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums",
                      item.done && "bg-primary border-primary text-primary-foreground",
                    )}
                  >
                    {item.done ? (
                      <Check className="size-3.5" aria-label="Klaar" />
                    ) : (
                      <span>{index + 1}</span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block text-sm font-medium",
                        item.done && "text-muted-foreground",
                      )}
                    >
                      {item.title}
                    </span>
                    {!item.done && (
                      <span className="text-muted-foreground block text-xs">
                        {item.description}
                      </span>
                    )}
                  </span>
                  {isNext && (
                    <ArrowRight
                      className="text-muted-foreground size-4 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </Link>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
