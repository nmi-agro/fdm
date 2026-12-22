import { useFarmSettingsPage } from "./page"

/**
 * The side column of a farm settings page: the page's own background, from its
 * `settingsPage.aside`. Pages without one get no side column.
 */
export function FarmSettingsAside({ className }: { className?: string }) {
  const { aside: PageAside } = useFarmSettingsPage()
  if (!PageAside) return null

  return (
    <aside aria-label="Uitleg" className={className}>
      <PageAside />
    </aside>
  )
}
