import type { ComponentType } from "react"
import { useMatches } from "react-router"
import type { HelpHandle } from "~/lib/manual/help-targets"

/** The title and description of a farm settings page, shown in the title block and breadcrumb. */
export type FarmSettingsPage = {
  title: string
  description: string
  /** Background to the page, shown in the side column beside it (below it in narrow space). */
  aside?: ComponentType
}

/** The `handle` of a farm settings route: its manual page and its title. */
export type FarmSettingsHandle = HelpHandle & { settingsPage?: FarmSettingsPage }

/**
 * The settings page that is open: the deepest route whose `handle` has a `settingsPage`.
 *
 * @returns The page, and whether it is the overview (`/farm/:id/settings`).
 */
export function useFarmSettingsPage(): FarmSettingsPage & { isOverview: boolean } {
  const matches = useMatches()
  const match = [...matches]
    .reverse()
    .find((candidate) => (candidate.handle as FarmSettingsHandle | undefined)?.settingsPage)
  const page = (match?.handle as FarmSettingsHandle | undefined)?.settingsPage
  return {
    title: page?.title ?? "Instellingen",
    description: page?.description ?? "",
    aside: page?.aside,
    isOverview: !page || match?.id === "routes/farm.$b_id_farm.settings._index",
  }
}
