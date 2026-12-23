import { create } from "zustand"
import type {
  AdvisedFarmerRow,
  AdvisedFarmersLookup,
  AdvisorInvitationResult,
} from "~/lib/portal-advice.server"

/** After how long the list is looked up again when the user opens a page that shows it. */
const MAX_AGE_MS = 10 * 60 * 1000

interface AdvisedFarmersState {
  /** The user whose farmers were looked up. */
  principal_id: string | null
  farmers: AdvisedFarmerRow[]
  /** When the farmers were looked up, in milliseconds; `null` when that never succeeded. */
  lookedUpAt: number | null
  /** Whether the last lookup failed; the farmers are then those of an earlier one. */
  hasError: boolean
  /** The outcomes of the invitations since the lookup, by lookup reference. */
  results: Record<string, AdvisorInvitationResult>
  /** The outcomes that were added last, so they are handled once. */
  lastResults: AdvisorInvitationResult[] | null
  /** Whether invitations were sent whose outcome is not known yet. */
  isInviting: boolean
  setLookup: (principal_id: string, lookup: AdvisedFarmersLookup) => void
  /** Marks that invitations are being sent, so a page opened before the outcome looks up again. */
  startInviting: () => void
  addResults: (results: AdvisorInvitationResult[]) => void
}

/**
 * Keeps the farmers whom the user advised in NMI Portal while the user moves between the pages
 * that show them. In memory only: the names are personal data, so they are never written to the
 * browser's storage.
 */
export const useAdvisedFarmersStore = create<AdvisedFarmersState>()((set) => ({
  principal_id: null,
  farmers: [],
  lookedUpAt: null,
  hasError: false,
  results: {},
  lastResults: null,
  isInviting: false,
  setLookup: (principal_id, lookup) =>
    set((state) => {
      if (lookup.result === "error") {
        return state.principal_id === principal_id
          ? { hasError: true }
          : { principal_id, farmers: [], lookedUpAt: null, hasError: true, results: {} }
      }
      return {
        principal_id,
        farmers: lookup.result === "found" ? lookup.farmers : [],
        lookedUpAt: Date.now(),
        hasError: false,
        results: {},
        isInviting: false,
      }
    }),
  startInviting: () => set({ isInviting: true }),
  addResults: (results) =>
    set((state) => ({
      isInviting: false,
      lastResults: results,
      results: {
        ...state.results,
        ...Object.fromEntries(results.map((result) => [result.lookup_reference, result])),
      },
    })),
}))

/**
 * Whether the farmers of this user must be looked up: never done, too old, of another user, or
 * with invitations whose outcome never arrived.
 *
 * @param state - State of {@link useAdvisedFarmersStore}.
 * @param principal_id - ID of the signed-in user.
 * @param now - The current time in milliseconds.
 */
export function needsLookup(
  state: Pick<AdvisedFarmersState, "principal_id" | "lookedUpAt" | "isInviting">,
  principal_id: string,
  now: number,
): boolean {
  return (
    state.principal_id !== principal_id ||
    state.lookedUpAt === null ||
    state.isInviting ||
    now - state.lookedUpAt > MAX_AGE_MS
  )
}
