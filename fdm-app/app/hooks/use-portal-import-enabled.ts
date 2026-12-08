import { useFeatureFlagEnabled } from "posthog-js/react"

/** The PostHog feature flag that shows the entry points to the NMI Portal import. */
export const PORTAL_IMPORT_FLAG = "portal-import"

/**
 * Whether to show the entry points to the NMI Portal import: the import buttons and the sidebar
 * announcement.
 *
 * They show only when the import is configured in this environment and the PostHog feature flag
 * {@link PORTAL_IMPORT_FLAG} is on. Without PostHog, or before the flags have loaded, they are
 * hidden. The flag hides the entry points only; the import pages themselves stay reachable.
 *
 * @param isPortalImportConfigured - Whether the NMI Portal import is configured on the server.
 * @returns `true` when the entry points should be shown.
 */
export function usePortalImportEnabled(isPortalImportConfigured: boolean): boolean {
  const flagEnabled = useFeatureFlagEnabled(PORTAL_IMPORT_FLAG) === true
  return isPortalImportConfigured && flagEnabled
}
