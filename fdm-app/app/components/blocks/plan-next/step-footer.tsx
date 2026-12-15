import type { ReactNode } from "react"
import { ArrowLeft, ArrowRight } from "lucide-react"
import { NavLink } from "react-router"
import { buttonVariants } from "~/components/ui/button"
import { Separator } from "~/components/ui/separator"
import { getAdjacentPlanNextSteps, getPlanNextPath, type SeasonPlanStep } from "./steps"

/**
 * Footer of a step of the season planning wizard: back to the previous step, skip to the next
 * step without saving, and a primary action. When no primary action is given, the primary button
 * goes to the next step (or back to the farm after the last step).
 */
export function PlanNextStepFooter({
  b_id_farm,
  calendar,
  step,
  primary,
}: {
  b_id_farm: string
  calendar: string
  step: SeasonPlanStep
  /** The primary action, such as a submit button "Opslaan en verder". */
  primary?: ReactNode
}) {
  const { previous, next } = getAdjacentPlanNextSteps(step)

  return (
    <div className="space-y-4 pt-2">
      <Separator />
      <div className="flex flex-wrap items-center gap-2">
        {previous ? (
          <NavLink
            to={getPlanNextPath(b_id_farm, calendar, previous.key)}
            className={buttonVariants({ variant: "ghost" })}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Terug</span>
          </NavLink>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {next && primary ? (
            <NavLink
              to={getPlanNextPath(b_id_farm, calendar, next.key)}
              className={buttonVariants({ variant: "outline" })}
            >
              <span>Overslaan</span>
            </NavLink>
          ) : null}
          {primary ??
            (next ? (
              <NavLink
                to={getPlanNextPath(b_id_farm, calendar, next.key)}
                className={buttonVariants()}
              >
                <span>Verder</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </NavLink>
            ) : (
              <>
                <NavLink
                  to={`/farm/${b_id_farm}`}
                  className={buttonVariants({ variant: "outline" })}
                >
                  <span>Naar bedrijf</span>
                </NavLink>
                <NavLink to={`/farm/${b_id_farm}/bemestingsplan`} className={buttonVariants()}>
                  <span>Bemestingsplan (PDF)</span>
                </NavLink>
              </>
            ))}
        </div>
      </div>
    </div>
  )
}
