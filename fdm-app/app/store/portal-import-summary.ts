import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import type { PortalImportSummary } from "~/components/blocks/portal-import/run-import"
import { ssrSafeSessionJSONStorage } from "./storage"

interface PortalImportSummaryState {
  /** Summary of the import per new farm, until the user closes it. Persisted for the session. */
  summaries: Record<string, PortalImportSummary>
  /** Keeps the summary of the import of a farm, to show it on the farm's pages. */
  setSummary: (b_id_farm: string, summary: PortalImportSummary) => void
  /** Removes the summary of a farm when the user closes it. */
  dismiss: (b_id_farm: string) => void
}

/**
 * Remembers what the NMI Portal import added to a new farm and what it left out, so the field
 * pages of the farm creation wizard can show it until the user closes it, also after moving
 * between fields or a reload. Kept in sessionStorage.
 */
export const usePortalImportSummaryStore = create<PortalImportSummaryState>()(
  persist(
    (set) => ({
      summaries: {},
      setSummary: (b_id_farm, summary) =>
        set((state) => ({ summaries: { ...state.summaries, [b_id_farm]: summary } })),
      dismiss: (b_id_farm) =>
        set((state) => {
          const { [b_id_farm]: _dismissed, ...summaries } = state.summaries
          return { summaries }
        }),
    }),
    {
      name: "portal-import-summary",
      storage: createJSONStorage(() => ssrSafeSessionJSONStorage),
      partialize: (state) => ({ summaries: state.summaries }),
    },
  ),
)
