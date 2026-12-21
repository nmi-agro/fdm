import { useLocation } from "react-router"
import { getPlanNextPath, getPlanNextStepBySlug } from "~/components/blocks/plan-next/steps"
import {
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "~/components/ui/breadcrumb"

/** Breadcrumbs of the season planning wizard: "Plan volgend seizoen" › step. */
export function HeaderPlanNext({ b_id_farm, calendar }: { b_id_farm: string; calendar: string }) {
  const { pathname } = useLocation()
  const step = getPlanNextStepBySlug(pathname.split("/plan-next/")[1]?.split("/")[0])

  return (
    <>
      <BreadcrumbSeparator className="hidden xl:block" />
      <BreadcrumbItem className="hidden xl:block">
        <BreadcrumbLink href={getPlanNextPath(b_id_farm, calendar)}>
          Plan volgend seizoen
        </BreadcrumbLink>
      </BreadcrumbItem>
      {step ? (
        <>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{step.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </>
      ) : null}
    </>
  )
}
