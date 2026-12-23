import { useCallback, useEffect, useMemo, useRef } from "react"
import { type FetcherWithComponents, useFetcher } from "react-router"
import { toast } from "sonner"
import type { AdvisedFarmersLookup } from "~/lib/portal-advice.server"
import type { InviteActionData } from "~/routes/api.portal-import.advised-farmers"
import { usePortalImportEnabled } from "~/hooks/use-portal-import-enabled"
import { useShellPrincipalId } from "~/hooks/use-portal-import-offer"
import {
  type AdvisedFarmerView,
  getOpenInvitations,
  INVITATIONS_PER_FARM,
  toAdvisedFarmerViews,
} from "~/lib/advised-farmers"
import { needsLookup, useAdvisedFarmersStore } from "~/store/advised-farmers"

/** The farmers whom the signed-in user advised in NMI Portal, for the pages that show them. */
export interface AdvisedFarmers {
  /** Empty while they are not known yet, and for a user who advised nobody. */
  farmers: AdvisedFarmerView[]
  /** How many of them were not invited yet and can be invited now. */
  openCount: number
  /** Whether the last lookup failed. */
  hasError: boolean
  isLoading: boolean
  /** Sends the invitations; shared by the pages, so the outcomes arrive on any of them. */
  inviteFetcher: FetcherWithComponents<InviteActionData>
  /** Looks the farmers up again. */
  refresh: () => void
}

/**
 * The farmers whom the signed-in user advised in NMI Portal, so a page can offer to invite them.
 *
 * They are looked up after the page renders and kept while the user moves between pages (see
 * {@link useAdvisedFarmersStore}). Nothing is asked when the import is not configured or its
 * feature flag is off. Use it once per page.
 *
 * @param isPortalImportConfigured - Whether the NMI Portal import is configured on the server.
 */
export function useAdvisedFarmers(isPortalImportConfigured: boolean): AdvisedFarmers {
  const enabled = usePortalImportEnabled(isPortalImportConfigured)
  const principal_id = useShellPrincipalId()
  const state = useAdvisedFarmersStore()
  const { setLookup } = state
  const { load, data, state: fetchState } = useFetcher<AdvisedFarmersLookup>()

  const refresh = useCallback(() => void load("/api/portal-import/advised-farmers"), [load])

  // Keyed, so invitations that are still being sent when the user goes to another page are followed
  // there. Before the lookup below, which is not needed once the outcomes arrived.
  const inviteFetcher = useFetcher<InviteActionData>({ key: "portal-advisor-invite" })
  const isInviting = inviteFetcher.state !== "idle"
  const lastResults = inviteFetcher.data?.results
  useEffect(() => {
    const { lastResults: handled, addResults } = useAdvisedFarmersStore.getState()
    if (!lastResults || lastResults === handled) return
    addResults(lastResults)
    if (lastResults.some(({ invite_limit: limit }) => limit && limit !== "advisor_day")) {
      toast.warning(
        `Een teler kan één keer per 7 dagen en hooguit ${INVITATIONS_PER_FARM} keer worden uitgenodigd. Uitnodigingen van andere adviseurs tellen mee.`,
      )
    }
    // New references are needed to invite anyone from an expired list
    if (lastResults.some((result) => result.expired)) refresh()
  }, [lastResults, refresh])

  // Once per page: a failed lookup is asked again on a later page, not over and over
  const requested = useRef(false)
  useEffect(() => {
    if (!enabled || principal_id === undefined || isInviting || requested.current) return
    requested.current = true
    if (needsLookup(useAdvisedFarmersStore.getState(), principal_id, Date.now())) refresh()
  }, [enabled, principal_id, isInviting, refresh])

  useEffect(() => {
    if (data && principal_id) setLookup(principal_id, data)
  }, [data, principal_id, setLookup])

  const isShown = enabled && principal_id !== undefined && state.principal_id === principal_id
  const farmers = useMemo(
    () => (isShown ? toAdvisedFarmerViews(state.farmers, state.results) : []),
    [isShown, state.farmers, state.results],
  )
  return {
    farmers,
    openCount: getOpenInvitations(farmers).length,
    hasError: isShown && state.hasError,
    isLoading: fetchState !== "idle",
    inviteFetcher,
    refresh,
  }
}
