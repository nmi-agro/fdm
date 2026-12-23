import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import { ssrSafeJSONStorage } from "./storage"

interface PortalImportDismissedState {
  /** Whether the user closed the offer to import their NMI Portal farm. Persisted. */
  dismissed: boolean
  /** Hides the offer on Mijn bedrijven for good, in this browser. */
  dismiss: () => void
  /** Whether the user closed the notice about inviting their farmers. Persisted. */
  advisedFarmersDismissed: boolean
  /** Hides the notice about inviting farmers on Mijn bedrijven for good, in this browser. */
  dismissAdvisedFarmers: () => void
}

/**
 * Remembers in localStorage whether the user closed the offer to import their NMI Portal farm, or
 * the notice about inviting their farmers, on Mijn bedrijven. Only the dismissible banners for users
 * who already have farms read it.
 */
export const usePortalImportDismissedStore = create<PortalImportDismissedState>()(
  persist(
    (set) => ({
      dismissed: false,
      dismiss: () => set({ dismissed: true }),
      advisedFarmersDismissed: false,
      dismissAdvisedFarmers: () => set({ advisedFarmersDismissed: true }),
    }),
    {
      name: "portal-import-offer-dismissed",
      storage: createJSONStorage(() => ssrSafeJSONStorage),
      partialize: (state) => ({
        dismissed: state.dismissed,
        advisedFarmersDismissed: state.advisedFarmersDismissed,
      }),
    },
  ),
)
