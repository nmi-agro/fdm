import { useEffect } from "react"
import { useFetcher } from "react-router"
import type { DashboardBlock, DashboardBlockResult } from "~/lib/farm-dashboard-blocks.server"

/** A block while it loads, or its result. */
export type DashboardBlockState<T> = { status: "loading" } | DashboardBlockResult<T>

/**
 * Loads one calculated block of the farm dashboard from its resource route after render. The
 * fetcher key includes the farm and year, so a block of another year is never shown. Pass
 * `enabled: false` to skip a block, for example one behind a feature flag.
 *
 * @returns The block's state (`null` when it is not enabled), and `reload` to calculate it again,
 *   for example after an error. While it loads again, the state is "loading".
 */
export function useDashboardBlock<T>(
  b_id_farm: string,
  calendar: string,
  block: DashboardBlock,
  enabled = true,
): { state: DashboardBlockState<T> | null; reload: () => void } {
  const url = enabled ? `/farm/${b_id_farm}/${calendar}/dashboard/${block}` : null
  const fetcher = useFetcher<DashboardBlockResult<T>>({
    key: `farm-dashboard:${block}:${b_id_farm}:${calendar}`,
  })
  const { load } = fetcher
  useEffect(() => {
    if (url) void load(url)
  }, [url, load])

  const reload = () => {
    if (url) void load(url)
  }
  if (!url) return { state: null, reload }
  const state =
    fetcher.state === "loading" || !fetcher.data ? ({ status: "loading" } as const) : fetcher.data
  return { state, reload }
}

/**
 * The value of a block for the attention rules: `undefined` while it loads, `null` when it has
 * no data, otherwise the picked value.
 */
export function blockValue<T, R>(
  state: DashboardBlockState<T> | null,
  pick: (data: T) => R | null,
): R | null | undefined {
  if (!state) return null
  if (state.status === "loading") return undefined
  return state.status === "ready" ? pick(state.data) : null
}
