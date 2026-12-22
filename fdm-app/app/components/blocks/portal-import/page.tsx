import type { ReactNode } from "react"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { PageContainer } from "~/components/custom/page-container"
import {
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "~/components/ui/breadcrumb"
import { clientConfig } from "~/lib/config"
import { type PortalImportStep, PortalImportWizardSteps } from "./wizard-steps"

/**
 * Frame of the NMI Portal import pages before the farm exists: the header with the trail from
 * "Maak een bedrijf" and a help link, the title block and, once the user chose to import, the
 * step of the import.
 *
 * @param step - Optional. The step of the import the page is in.
 */
export function PortalImportPage({
  step,
  children,
}: {
  step?: PortalImportStep
  children: ReactNode
}) {
  return (
    <PageContainer>
      <Header action={undefined} help="nmi-portal">
        <BreadcrumbItem className="hidden xl:block">
          <BreadcrumbLink href="/farm/create">Maak een bedrijf</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className="hidden xl:block" />
        <BreadcrumbItem>
          <BreadcrumbPage>Importeren uit NMI Portal</BreadcrumbPage>
        </BreadcrumbItem>
      </Header>
      <div className="flex-1 overflow-y-auto">
        {/* Why to import is said once, before the user chooses to; the steps only name the task */}
        <FarmTitle
          title="Importeren uit NMI Portal"
          description={
            step
              ? `Neem uw bedrijf in één keer mee naar ${clientConfig.name}.`
              : `NMI Portal is vanaf 2027 niet meer beschikbaar. Neem uw bedrijf in één keer mee naar ${clientConfig.name}, met percelen, bemestingen, maatregelen en bodemanalyses.`
          }
        >
          {step && <PortalImportWizardSteps current={step} />}
        </FarmTitle>
        <div className="p-4 pb-8 md:px-8">{children}</div>
      </div>
    </PageContainer>
  )
}
