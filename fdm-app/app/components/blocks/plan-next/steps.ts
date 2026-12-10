import type { MetaDescriptor } from "react-router"
import type { HelpHandle, HelpTargetId } from "~/lib/manual/help-targets"
import { clientConfig } from "~/lib/config"

/**
 * The steps of the season planning wizard, in the order in which they are shown.
 *
 * - `start`: choose the year and review the source of each field.
 * - `fields`: keep fields, mark them as no longer available, or add new ones.
 * - `cultivations`: record the main cultivation (hoofdteelt) of each field.
 * - `catch_crops`: record catch crops (vanggewassen) and green manures after the main cultivation.
 * - `measures`: review the measures that continue, expire or have ended.
 * - `fertilizers`: record the fertilizer applications of each field.
 * - `harvests`: record the expected harvests and review the plan.
 */
export type SeasonPlanStep =
  | "start"
  | "fields"
  | "cultivations"
  | "catch_crops"
  | "measures"
  | "fertilizers"
  | "harvests"

/** A step of the season planning wizard, as shown in the app. */
export type PlanNextStep = {
  key: SeasonPlanStep
  /** URL segment of the step. */
  slug: string
  title: string
  description: string
  /** The section of the manual about the step. */
  help: HelpTargetId
}

/** The steps of the season planning wizard, in order. */
export const PLAN_NEXT_STEPS: PlanNextStep[] = [
  {
    key: "start",
    slug: "start",
    title: "Start",
    description: "Kies het jaar en bekijk per perceel waar het voorstel op is gebaseerd.",
    help: "plan-volgend-seizoen-start",
  },
  {
    key: "fields",
    slug: "fields",
    title: "Percelen",
    description: "Behoud percelen, geef aan welke niet meer beschikbaar zijn en voeg nieuwe toe.",
    help: "plan-volgend-seizoen-percelen",
  },
  {
    key: "cultivations",
    slug: "cultivations",
    title: "Gewassen",
    description: "Leg per perceel de hoofdteelt vast.",
    help: "plan-volgend-seizoen-gewassen",
  },
  {
    key: "catch_crops",
    slug: "catch-crops",
    title: "Vanggewas/groenbemester",
    description: "Leg vanggewassen en groenbemesters na de hoofdteelt vast.",
    help: "plan-volgend-seizoen-vanggewas",
  },
  {
    key: "measures",
    slug: "measures",
    title: "Maatregelen",
    description: "Bekijk welke maatregelen doorlopen, aflopen of zijn beëindigd.",
    help: "plan-volgend-seizoen-maatregelen",
  },
  {
    key: "fertilizers",
    slug: "fertilizers",
    title: "Bemesting",
    description: "Leg per perceel de bemesting vast.",
    help: "plan-volgend-seizoen-bemesting",
  },
  {
    key: "harvests",
    slug: "harvests",
    title: "Oogst & overzicht",
    description: "Leg de verwachte opbrengsten vast en bekijk het plan.",
    help: "plan-volgend-seizoen-oogst",
  },
]

/** Returns the step with a URL segment, or `undefined`. */
export function getPlanNextStepBySlug(slug: string | undefined): PlanNextStep | undefined {
  return PLAN_NEXT_STEPS.find((step) => step.slug === slug)
}

/** Returns the step with a key. */
export function getPlanNextStep(key: SeasonPlanStep): PlanNextStep {
  return PLAN_NEXT_STEPS.find((step) => step.key === key) ?? PLAN_NEXT_STEPS[0]
}

/** Returns the path of the wizard of a farm in a year, or of one of its steps. */
export function getPlanNextPath(
  b_id_farm: string,
  calendar: number | string,
  key?: SeasonPlanStep,
) {
  const base = `/farm/${b_id_farm}/${calendar}/plan-next`
  return key ? `${base}/${getPlanNextStep(key).slug}` : base
}

/** Returns the step before and after a step, or `undefined` at the start or end. */
export function getAdjacentPlanNextSteps(key: SeasonPlanStep): {
  previous: PlanNextStep | undefined
  next: PlanNextStep | undefined
} {
  const index = PLAN_NEXT_STEPS.findIndex((step) => step.key === key)
  return {
    previous: index > 0 ? PLAN_NEXT_STEPS[index - 1] : undefined,
    next: index >= 0 && index < PLAN_NEXT_STEPS.length - 1 ? PLAN_NEXT_STEPS[index + 1] : undefined,
  }
}

/** Returns the route handle of a step, which links the manual section about the step. */
export function getPlanNextHandle(key: SeasonPlanStep): HelpHandle {
  return { help: getPlanNextStep(key).help }
}

/** Returns the page title and description of a step, for the `meta` export of its route. */
export function getPlanNextMeta(key: SeasonPlanStep): MetaDescriptor[] {
  const step = getPlanNextStep(key)
  return [
    { title: `${step.title} | Plan volgend seizoen | ${clientConfig.name}` },
    { name: "description", content: step.description },
  ]
}
