import { useCallback, useEffect, useSyncExternalStore } from "react"
import { useFetcher, useRouteLoaderData } from "react-router"
import type { PortalImportOfferLookup } from "~/routes/api.portal-import.lookup"
import type { loader as farmShellLoader } from "~/routes/farm"
import { usePortalImportEnabled } from "~/hooks/use-portal-import-enabled"
import { lookupOf, usePortalImportLookupStore } from "~/store/portal-import-lookup"

const { persist } = usePortalImportLookupStore

/** Whether the stored lookup has been read from sessionStorage; never on the server. */
function useHasHydrated() {
  return useSyncExternalStore(
    (onChange) => persist.onFinishHydration(onChange),
    () => persist.hasHydrated(),
    () => false,
  )
}

/** ID of the signed-in user, from the loader of the farm shell. */
export function useShellPrincipalId(): string | undefined {
  const shell = useRouteLoaderData<typeof farmShellLoader>("routes/farm")
  return shell && "user" in shell ? shell.user.id : undefined
}

/** The farm in NMI Portal that the signed-in user can import. */
export type PortalImportOfferFarm = Extract<PortalImportOfferLookup, { result: "found" }>["farm"]

/**
 * The NMI Portal farm of the signed-in user, when it can be imported, so a page can offer the
 * import.
 *
 * The legacy service is asked after the page renders, at most once per browser session and user
 * (see {@link usePortalImportLookupStore}); a failed lookup is asked again on a later page. Nothing
 * is asked when the import is not configured or its feature flag is off.
 *
 * @param isPortalImportConfigured - Whether the NMI Portal import is configured on the server.
 * @returns The summary of the farm, or `null` when there is none to import or it is not known yet.
 */
export function usePortalImportOffer(
  isPortalImportConfigured: boolean,
): PortalImportOfferFarm | null {
  const enabled = usePortalImportEnabled(isPortalImportConfigured)
  const principal_id = useShellPrincipalId()
  const hasHydrated = useHasHydrated()
  const stored = usePortalImportLookupStore((state) => lookupOf(state, principal_id))
  const setLookup = usePortalImportLookupStore((state) => state.setLookup)
  // Keyed per user, so pages that mount while a lookup is pending share it instead of asking again.
  const fetcher = useFetcher<PortalImportOfferLookup>({
    key: `portal-import-lookup:${principal_id ?? ""}`,
  })

  const needsLookup = enabled && hasHydrated && principal_id !== undefined && stored === null
  const { load } = fetcher
  const isIdle = fetcher.state === "idle"
  const hasData = fetcher.data !== undefined
  useEffect(() => {
    if (needsLookup && isIdle && !hasData) void load("/api/portal-import/lookup")
  }, [needsLookup, isIdle, hasData, load])

  // Kept for the session, so the other pages don't ask again.
  const fetched = fetcher.data
  useEffect(() => {
    if (fetched && principal_id) setLookup(principal_id, fetched)
  }, [fetched, principal_id, setLookup])

  // Nothing before hydration, so the first render on the client matches the server's.
  const lookup = hasHydrated ? (stored ?? fetched ?? null) : null
  return enabled && lookup?.result === "found" ? lookup.farm : null
}

/**
 * Records that the signed-in user imported their NMI Portal farm, so no page offers the import
 * any more.
 */
export function useMarkPortalImportDone() {
  const principal_id = useShellPrincipalId()
  const setLookup = usePortalImportLookupStore((state) => state.setLookup)
  return useCallback(() => {
    if (principal_id) setLookup(principal_id, { result: "already_imported" })
  }, [principal_id, setLookup])
}
