import { useFarmSettingsPage } from "~/components/blocks/farm-settings/page"
import {
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "~/components/ui/breadcrumb"

/**
 * The breadcrumb of the farm settings, after the farm: "Instellingen", and on a settings page
 * that page. "Instellingen" leads back to the overview.
 */
export function HeaderFarmSettings({ b_id_farm }: { b_id_farm: string }) {
  const { title, isOverview } = useFarmSettingsPage()

  return (
    <>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        {isOverview ? (
          <BreadcrumbPage>Instellingen</BreadcrumbPage>
        ) : (
          <BreadcrumbLink href={`/farm/${b_id_farm}/settings`}>Instellingen</BreadcrumbLink>
        )}
      </BreadcrumbItem>
      {isOverview ? null : (
        <>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            {/* Keyed, so a translated title is replaced when the page changes */}
            <BreadcrumbPage key={title}>{title}</BreadcrumbPage>
          </BreadcrumbItem>
        </>
      )}
    </>
  )
}
