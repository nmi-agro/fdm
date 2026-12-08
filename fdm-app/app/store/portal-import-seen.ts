import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import { ssrSafeJSONStorage } from "./storage"

interface PortalImportSeenState {
  /** Whether the user has seen the announcement of the NMI Portal import. Persisted. */
  seen: boolean
  /** Hides the announcement for good. */
  markAsSeen: () => void
}

/**
 * Remembers in localStorage whether the user has seen the announcement of the farm import from
 * NMI Portal in the sidebar. Closing the announcement, following its link or opening the import
 * page marks it as seen.
 */
export const usePortalImportSeenStore = create<PortalImportSeenState>()(
  persist(
    (set) => ({
      seen: false,
      markAsSeen: () => set({ seen: true }),
    }),
    {
      name: "portal-import-seen",
      storage: createJSONStorage(() => ssrSafeJSONStorage),
      partialize: (state) => ({ seen: state.seen }),
    },
  ),
)
