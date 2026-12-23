import type { ReactNode } from "react"
import { cn } from "cn"
import { ArrowRight, Check, ChevronDown, ChevronUp } from "lucide-react"
import { Link } from "react-router"
import { Button } from "~/components/ui/button"
import { useHydrated } from "~/hooks/use-hydrated"
import { useFarmDashboardStore } from "~/store/farm-dashboard"
import { AddFieldsButtons } from "./add-fields-menu"

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * Which checklist the dashboard shows:
 * - `onboarding`: "Aan de slag met dit bedrijf", all steps, for a farm without a fertilizer
 *   application or harvest in any year;
 * - `year`: "Klaar voor {jaar}", the steps that belong to the year (main cultivations, and with
 *   grassland and livestock the grazing intention), for a farm that is under way, until they are
 *   done;
 * - `null`: no checklist.
 */
export type ChecklistKind = "onboarding" | "year"

export function getChecklistKind(facts: {
  hasHistory: boolean
  steps: GettingStartedSteps
  needsGrazingIntention: boolean
}): ChecklistKind | null {
  if (!facts.hasHistory) return "onboarding"
  const yearDone =
    facts.steps.mainCultivations && (!facts.needsGrazingIntention || facts.steps.characteristics)
  return yearDone ? null : "year"
}

/**
 * The rules of "Dit vraagt aandacht" whose subject is an open step of the checklist. A step that
 * is done hides its details, so its rule shows in the attention list again: one measured field
 * ticks off the soil step, while other fields may still lack an analysis.
 */
export function getChecklistRules(kind: ChecklistKind, steps: GettingStartedSteps): string[] {
  return kind === "onboarding" && !steps.soil
    ? ["missing-main-cultivation", "soil-estimated"]
    : ["missing-main-cultivation"]
}

export type GettingStartedSteps = {
  fields: boolean
  mainCultivations: boolean
  /** The grazing intention of the year is filled in. */
  characteristics: boolean
  soil: boolean
  fertilizer: boolean
}

type Step = {
  key: string
  done: boolean
  title: string
  description: string
  href: string
  /** Opens a dialog on the page instead of following `href`. */
  onClick?: () => void
}

/**
 * The checklist of the dashboard (see {@link ChecklistKind}): the steps that make the
 * calculations work, in order, ticked off as the data comes in. While it shows, it is the only
 * place for the rules of {@link getChecklistRules}; the attention list leaves them out. A farm
 * without fields gets the three ways to add them as full buttons. Users who may only view the
 * farm see the steps as a status.
 */
export function GettingStarted({
  kind = "onboarding",
  b_id_farm,
  calendar,
  canWrite,
  isRvoConfigured,
  steps,
  needsGrazingIntention = false,
  missingMainCultivation = 0,
  fieldsWithEstimatedSoil = 0,
  cultivationSuggestions,
  onReviewSuggestions,
  collapsible = false,
}: {
  kind?: ChecklistKind
  b_id_farm: string
  calendar: string
  canWrite: boolean
  isRvoConfigured: boolean
  steps: GettingStartedSteps
  /** Whether the year checklist asks for the grazing intention. */
  needsGrazingIntention?: boolean
  /** Fields without a main cultivation in the year. */
  missingMainCultivation?: number
  /** Production fields without a measured or recent soil analysis. */
  fieldsWithEstimatedSoil?: number
  /** Fields with a main cultivation suggestion; `undefined` while they load. */
  cultivationSuggestions?: number
  onReviewSuggestions?: () => void
  /**
   * Whether the user can fold the checklist to one line, kept in this browser per farm, and for
   * the year checklist per year, so a new year opens it again.
   */
  collapsible?: boolean
}) {
  const yearPath = `/farm/${b_id_farm}/${calendar}`
  const isHydrated = useHydrated()
  const collapseKey = kind === "year" ? `${b_id_farm}:${calendar}` : b_id_farm
  const storedCollapsed = useFarmDashboardStore((state) => !!state.collapsedChecklists[collapseKey])
  const setCollapsed = useFarmDashboardStore((state) => state.setChecklistCollapsed)
  // Folded lives in this browser only; it counts once hydrated, so both renders agree
  const collapsed = collapsible && isHydrated && storedCollapsed

  const canReview = canWrite && !!onReviewSuggestions && (cultivationSuggestions ?? 0) > 0
  const fieldsStep: Step = {
    key: "fields",
    done: steps.fields,
    title: "Percelen toevoegen",
    description: "Kies de percelen op de kaart, haal ze op bij RVO of upload een shapefile.",
    href: `${yearPath}/field/new`,
  }
  const mainStep: Step = {
    key: "main",
    done: steps.mainCultivations,
    title: `Hoofdteelten vastleggen voor ${calendar}`,
    description: canReview
      ? `Voor ${count(cultivationSuggestions ?? 0, "perceel staat", "percelen staan")} een voorstel uit de BRP klaar. Zonder hoofdteelt tellen percelen niet mee voor de gebruiksruimte en het advies.`
      : missingMainCultivation > 0
        ? `${count(missingMainCultivation, "perceel heeft", "percelen hebben")} nog geen hoofdteelt. Die bepaalt de gebruiksnormen en het bemestingsadvies.`
        : "De hoofdteelt bepaalt de gebruiksnormen en het bemestingsadvies.",
    href: `${yearPath}/rotation`,
    onClick: canReview ? onReviewSuggestions : undefined,
  }
  const items: Step[] =
    kind === "year"
      ? [
          mainStep,
          ...(needsGrazingIntention
            ? [
                {
                  key: "grazing",
                  done: steps.characteristics,
                  title: `Aangeven of u in ${calendar} gaat weiden`,
                  description: "Dit telt mee voor de stikstofnorm van grasland.",
                  href: `/farm/${b_id_farm}/settings/grazing-intention`,
                },
              ]
            : []),
        ]
      : [
          fieldsStep,
          mainStep,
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
            description:
              fieldsWithEstimatedSoil > 0
                ? `Voor ${count(fieldsWithEstimatedSoil, "perceel", "percelen")} rekenen we nu met een schatting van de bodem.`
                : "Zonder analyse rekenen we met een schatting van de bodem.",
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
  const openCount = items.length - doneCount
  const nextKey = items.find((item) => !item.done)?.key

  return (
    <section aria-labelledby="getting-started-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="getting-started-title" className="text-lg font-semibold tracking-tight">
          <span key={kind}>
            {kind === "year" ? `Klaar voor ${calendar}` : "Aan de slag met dit bedrijf"}
          </span>
        </h2>
        <div className="flex items-center gap-2">
          {/* Text that changes is keyed, so a translated node is replaced instead of patched */}
          <p className="text-muted-foreground text-sm tabular-nums">
            <span key={`${doneCount}/${items.length}`}>
              {`${doneCount} van ${items.length} klaar`}
            </span>
          </p>
          {collapsible && (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(collapseKey, !collapsed)}
            >
              {collapsed ? (
                <ChevronDown className="size-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="size-4" aria-hidden="true" />
              )}
              <span key={collapsed ? "show" : "hide"}>
                {collapsed ? "Toon stappen" : "Inklappen"}
              </span>
            </Button>
          )}
        </div>
      </div>

      {collapsed ? (
        <p className="text-muted-foreground text-sm">
          <span key={`${kind}:${openCount}`}>
            {kind === "year"
              ? `Nog ${count(openCount, "stap", "stappen")} voor de normen en het advies van ${calendar}.`
              : `Nog ${count(openCount, "stap", "stappen")} tot complete berekeningen.`}
          </span>
        </p>
      ) : !steps.fields && canWrite ? (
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
          {items.map((item, index) => (
            <li key={item.key} className={cn(item.key === nextKey && "bg-muted/40")}>
              <StepRow
                item={item}
                index={index}
                isNext={item.key === nextKey}
                canWrite={canWrite}
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** One step: a link (or a button for a dialog) for users who may change the farm, else a status. */
function StepRow({
  item,
  index,
  isNext,
  canWrite,
}: {
  item: Step
  index: number
  isNext: boolean
  canWrite: boolean
}) {
  const content: ReactNode = (
    <>
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums",
          item.done && "bg-primary border-primary text-primary-foreground",
        )}
      >
        {item.done ? <Check className="size-3.5" aria-label="Klaar" /> : <span>{index + 1}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm font-medium", item.done && "text-muted-foreground")}>
          {item.title}
        </span>
        {!item.done && (
          <span key={item.description} className="text-muted-foreground block text-xs text-pretty">
            {item.description}
          </span>
        )}
      </span>
      {canWrite && isNext && !item.onClick && (
        <ArrowRight className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
      )}
    </>
  )
  const rowClass = "flex w-full items-center gap-3 px-4 py-3 text-left"
  const interactiveClass =
    "hover:bg-muted/60 focus-visible:ring-ring/50 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset"

  if (!canWrite) return <div className={rowClass}>{content}</div>
  if (item.onClick && !item.done) {
    return (
      <button
        type="button"
        className={cn(rowClass, interactiveClass, "cursor-pointer")}
        onClick={item.onClick}
      >
        {content}
      </button>
    )
  }
  return (
    <Link to={item.href} className={cn(rowClass, interactiveClass)}>
      {content}
    </Link>
  )
}
