import type { ReactNode } from "react"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { PageContainer } from "~/components/custom/page-container"
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbSeparator } from "~/components/ui/breadcrumb"
import { clientConfig } from "~/lib/config"

/**
 * Frame of the NMI Portal import pages: the header with the trail from "Maak een bedrijf" and a
 * help link, and the title block.
 */
export function PortalImportPage({ children }: { children: ReactNode }) {
  return (
    <PageContainer>
      <Header action={undefined} help="nmi-portal">
        <BreadcrumbItem className="hidden xl:block">
          <BreadcrumbLink href="/farm/create">Maak een bedrijf</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className="hidden xl:block" />
        <BreadcrumbItem>
          <BreadcrumbLink>Importeren uit NMI Portal</BreadcrumbLink>
        </BreadcrumbItem>
      </Header>
      <div className="flex-1 overflow-y-auto">
        <FarmTitle
          title="Importeer uit NMI Portal"
          description={`NMI Portal is niet meer beschikbaar sinds 2027. Neem uw bedrijf in één keer mee naar ${clientConfig.name}, met percelen, gewassen, bemestingen en bodemanalyses.`}
        />
        <div className="p-4 pb-8 md:px-8">{children}</div>
      </div>
    </PageContainer>
  )
}
