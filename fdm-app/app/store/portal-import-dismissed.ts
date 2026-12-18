import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import { ssrSafeJSONStorage } from "./storage"

interface PortalImportDismissedState {
  /** Whether the user closed the offer to import their NMI Portal farm. Persisted. */
  dismissed: boolean
  /** Hides the offer on Mijn bedrijven for good, in this browser. */
  dismiss: () => void
}

/**
 * Remembers in localStorage whether the user closed the offer to import their NMI Portal farm on
 * Mijn bedrijven. Only the dismissible banner for users who already have farms reads it.
 */
export const usePortalImportDismissedStore = create<PortalImportDismissedState>()(
  persist(
    (set) => ({
      dismissed: false,
      dismiss: () => set({ dismissed: true }),
    }),
    {
      name: "portal-import-offer-dismissed",
      storage: createJSONStorage(() => ssrSafeJSONStorage),
      partialize: (state) => ({ dismissed: state.dismissed }),
    },
  ),
)
