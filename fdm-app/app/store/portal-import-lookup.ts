import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import type { PortalImportOfferLookup } from "~/routes/api.portal-import.lookup"
import { ssrSafeSessionJSONStorage } from "./storage"

interface PortalImportLookupState {
  /** The user whose NMI Portal farm was looked up. */
  principal_id: string | null
  /** Result of the lookup for that user. Persisted for the session. */
  lookup: PortalImportOfferLookup | null
  /**
   * Keeps the result of the lookup for the user. A failed lookup or an import that is running is
   * not kept, so a later page asks again.
   */
  setLookup: (principal_id: string, lookup: PortalImportOfferLookup) => void
}

/** Results that can change soon, so they are not kept for the session. */
const TRANSIENT_RESULTS: ReadonlySet<PortalImportOfferLookup["result"]> = new Set([
  "error",
  "in_progress",
])

/**
 * The stored lookup of a user, or `null` when it has not been looked up for this user.
 *
 * @param state - State of {@link usePortalImportLookupStore}.
 * @param principal_id - ID of the signed-in user, if known.
 */
export function lookupOf(
  state: Pick<PortalImportLookupState, "principal_id" | "lookup">,
  principal_id: string | undefined,
): PortalImportOfferLookup | null {
  return principal_id !== undefined && state.principal_id === principal_id ? state.lookup : null
}

/**
 * Remembers for the browser session whether the user has an NMI Portal farm to import, so the pages
 * that offer the import ask the legacy service only once. The result belongs to one user: for
 * another user it is looked up again.
 */
export const usePortalImportLookupStore = create<PortalImportLookupState>()(
  persist(
    (set) => ({
      principal_id: null,
      lookup: null,
      setLookup: (principal_id, lookup) => {
        if (!TRANSIENT_RESULTS.has(lookup.result)) set({ principal_id, lookup })
      },
    }),
    {
      name: "portal-import-lookup",
      storage: createJSONStorage(() => ssrSafeSessionJSONStorage),
      partialize: (state) => ({ principal_id: state.principal_id, lookup: state.lookup }),
    },
  ),
)
