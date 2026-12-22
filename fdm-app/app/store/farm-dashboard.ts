import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import type { AttentionRuleId } from "~/lib/farm-attention"
import { ssrSafeJSONStorage } from "./storage"

interface FarmDashboardState {
  /** Info rows of "Dit vraagt aandacht" the user hid, per farm and year (`farm:year`). */
  hiddenRules: Record<string, AttentionRuleId[]>
  /** Hides an info row for the farm and year. */
  hideRule: (key: string, rule: AttentionRuleId) => void
  /** Shows the hidden rows of the farm and year again. */
  showHiddenRules: (key: string) => void
  /**
   * Checklists the user folded to one line: per farm (`farm`) for the checklist of a new farm,
   * per farm and year (`farm:year`) for the checklist of the year.
   */
  collapsedChecklists: Record<string, true>
  /** Folds or unfolds a checklist. */
  setChecklistCollapsed: (key: string, collapsed: boolean) => void
}

/** The key under which the hidden rows of a farm and year are stored. */
export const farmDashboardKey = (b_id_farm: string, calendar: string) => `${b_id_farm}:${calendar}`

/**
 * Client state of the farm dashboard, kept in this browser: which info rows of the attention
 * list the user hid for a year, and which checklists are folded.
 */
export const useFarmDashboardStore = create<FarmDashboardState>()(
  persist(
    (set) => ({
      hiddenRules: {},
      hideRule: (key, rule) =>
        set((state) => {
          const current = state.hiddenRules[key] ?? []
          if (current.includes(rule)) return state
          return { hiddenRules: { ...state.hiddenRules, [key]: [...current, rule] } }
        }),
      showHiddenRules: (key) =>
        set((state) => {
          const { [key]: _removed, ...rest } = state.hiddenRules
          return { hiddenRules: rest }
        }),
      collapsedChecklists: {},
      setChecklistCollapsed: (key, collapsed) =>
        set((state) => {
          const { [key]: _removed, ...rest } = state.collapsedChecklists
          return { collapsedChecklists: collapsed ? { ...rest, [key]: true } : rest }
        }),
    }),
    {
      name: "farm-dashboard-storage",
      storage: createJSONStorage(() => ssrSafeJSONStorage),
    },
  ),
)
