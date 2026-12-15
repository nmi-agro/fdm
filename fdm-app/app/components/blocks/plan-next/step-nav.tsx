import { cn } from "cn"
import { Circle, CircleCheck } from "lucide-react"
import { NavLink } from "react-router"
import type { SeasonPlanStepSummary } from "~/lib/season-plan-progress.server"
import { buttonVariants } from "~/components/ui/button"
import { getPlanNextPath, PLAN_NEXT_STEPS } from "./steps"

/**
 * Navigation between the steps of the season planning wizard. Each step shows whether it is done
 * or how many items are still open; every step can be opened at any time.
 */
export function PlanNextStepNav({
  b_id_farm,
  calendar,
  steps,
}: {
  b_id_farm: string
  calendar: string
  steps: Pick<SeasonPlanStepSummary, "step" | "done" | "pending">[]
}) {
  return (
    <nav
      aria-label="Stappen"
      className="flex space-x-2 overflow-x-auto pb-2 lg:flex-col lg:space-y-1 lg:space-x-0 lg:overflow-visible lg:pb-0"
    >
      {PLAN_NEXT_STEPS.map((step, index) => {
        const progress = steps.find((s) => s.step === step.key)
        const pending = progress?.pending ?? 0
        return (
          <NavLink
            key={step.key}
            to={getPlanNextPath(b_id_farm, calendar, step.key)}
            className={({ isActive }) =>
              cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                isActive ? "bg-muted hover:bg-muted" : "hover:bg-transparent hover:underline",
                "relative shrink-0 justify-start gap-2",
              )
            }
          >
            {progress?.done ? (
              <CircleCheck className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{`${index + 1}. ${step.title}`}</span>
            {progress?.done ? <span className="sr-only">(klaar)</span> : null}
            {pending > 0 ? (
              <span
                className="bg-secondary text-secondary-foreground ml-auto rounded-md px-1.5 text-xs"
                title={`${pending} open`}
              >
                <span aria-hidden="true">{pending}</span>
                <span className="sr-only">{`(${pending} open)`}</span>
              </span>
            ) : null}
          </NavLink>
        )
      })}
    </nav>
  )
}
