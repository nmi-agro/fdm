import { cn } from "cn"
import { Check } from "lucide-react"

/** The steps of the NMI Portal import, in order. */
const STEPS = [
  { id: "details", label: "Gegevens" },
  { id: "import", label: "Importeren" },
  { id: "overview", label: "Overzicht" },
  { id: "advisors", label: "Adviseurs" },
] as const

export type PortalImportStep = (typeof STEPS)[number]["id"]

/**
 * Where the user is in the NMI Portal import: the steps before the current one are done, the
 * ones after it are to come. On a phone only the label of the current step is shown.
 *
 * @param current - The step of the page.
 */
export function PortalImportWizardSteps({ current }: { current: PortalImportStep }) {
  const currentIndex = STEPS.findIndex((step) => step.id === current)

  return (
    <nav aria-label="Stappen van het importeren">
      <ol className="flex items-center gap-2 text-sm sm:gap-3">
        {STEPS.map((step, index) => {
          const state = index < currentIndex ? "done" : index === currentIndex ? "current" : "todo"
          return (
            <li
              key={step.id}
              aria-current={state === "current" ? "step" : undefined}
              className="flex items-center gap-2 sm:gap-3"
            >
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-px w-4 shrink-0 sm:w-8",
                    state === "todo" ? "bg-border" : "bg-foreground/40",
                  )}
                />
              )}
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums",
                  state === "done" && "border-primary bg-primary text-primary-foreground",
                  state === "current" && "border-primary text-foreground",
                  state === "todo" && "text-muted-foreground",
                )}
              >
                {state === "done" ? <Check className="size-3.5" /> : <span>{index + 1}</span>}
              </span>
              <span
                className={cn(
                  state === "current"
                    ? "text-foreground font-medium"
                    : "text-muted-foreground sr-only sm:not-sr-only",
                )}
              >
                <span>{step.label}</span>
                {state === "done" && <span className="sr-only"> (klaar)</span>}
              </span>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
