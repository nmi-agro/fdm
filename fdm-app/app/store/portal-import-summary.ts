import { useSyncExternalStore } from "react"
import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import type {
  PortalImportInvitation,
  PortalImportSummary,
} from "~/components/blocks/portal-import/run-import"
import { ssrSafeSessionJSONStorage } from "./storage"

/** What the import of one farm reported, for the steps after it. */
export interface PortalImportResult {
  summary: PortalImportSummary
  /** The fields that got a BRP-based main cultivation, per calendar year. */
  autoAssigned: Record<string, string[]>
  /** The advisors of the farm in NMI Portal, to invite in the last step. */
  invitations: PortalImportInvitation[]
}

interface PortalImportSummaryState {
  /** Summary of the import per new farm, until the user closes it. Persisted for the session. */
  summaries: Record<string, PortalImportSummary>
  /** The fields that got a main cultivation during the import, per new farm and year. */
  autoAssigned: Record<string, Record<string, string[]>>
  /** The advisors to invite per new farm, until the user invites them or skips the step. */
  invitations: Record<string, PortalImportInvitation[]>
  /** Keeps what the import of a farm reported, to show it on the next steps. */
  setResult: (b_id_farm: string, result: PortalImportResult) => void
  /** Removes the summary of a farm when the user closes it. */
  dismiss: (b_id_farm: string) => void
  /** Removes the advisors of a farm once the user invited them or skipped the step. */
  clearInvitations: (b_id_farm: string) => void
}

/** `record` without the entry of `b_id_farm`. */
function without<T>(record: Record<string, T>, b_id_farm: string): Record<string, T> {
  const { [b_id_farm]: _removed, ...rest } = record
  return rest
}

/**
 * Remembers what the NMI Portal import added to a new farm, what it left out, which fields got a
 * BRP-based main cultivation and which advisors to invite, so the next steps of the import can
 * show it, also after a reload. Kept in sessionStorage.
 *
 * The advisors are personal data: they are kept only until the user invites them or skips that
 * step.
 */
export const usePortalImportSummaryStore = create<PortalImportSummaryState>()(
  persist(
    (set) => ({
      summaries: {},
      autoAssigned: {},
      invitations: {},
      setResult: (b_id_farm, { summary, autoAssigned, invitations }) =>
        set((state) => ({
          summaries: { ...state.summaries, [b_id_farm]: summary },
          autoAssigned: { ...state.autoAssigned, [b_id_farm]: autoAssigned },
          invitations: { ...state.invitations, [b_id_farm]: invitations },
        })),
      dismiss: (b_id_farm) => set((state) => ({ summaries: without(state.summaries, b_id_farm) })),
      clearInvitations: (b_id_farm) =>
        set((state) => ({ invitations: without(state.invitations, b_id_farm) })),
    }),
    {
      name: "portal-import-summary",
      storage: createJSONStorage(() => ssrSafeSessionJSONStorage),
      partialize: (state) => ({
        summaries: state.summaries,
        autoAssigned: state.autoAssigned,
        invitations: state.invitations,
      }),
    },
  ),
)

const { persist: summaryPersist } = usePortalImportSummaryStore

/** Whether the store has been read from sessionStorage; never on the server. */
export function usePortalImportStoreHydrated() {
  return useSyncExternalStore(
    (onChange) => summaryPersist.onFinishHydration(onChange),
    () => summaryPersist.hasHydrated(),
    () => false,
  )
}
