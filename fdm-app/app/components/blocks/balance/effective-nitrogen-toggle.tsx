import { SearchParamTabs } from "~/components/custom/search-param-tabs"

/** Search parameter that selects the nitrogen balance with effective nitrogen. */
const EFFECTIVE_NITROGEN_PARAM = "stikstof"
const EFFECTIVE_NITROGEN_VALUE = "werkzaam" as const

/**
 * Returns whether the nitrogen balance should be calculated with effective nitrogen,
 * based on the search parameters of the request URL.
 *
 * @param request - The request of the loader.
 * @returns `true` when the URL contains `?stikstof=werkzaam`.
 */
export function isEffectiveNitrogenRequested(request: Request): boolean {
  return (
    new URL(request.url).searchParams.get(EFFECTIVE_NITROGEN_PARAM) === EFFECTIVE_NITROGEN_VALUE
  )
}

/** The two methods to calculate the nitrogen balance, in display order. */
const NITROGEN_METHODS = [
  { value: "totaal", label: "Totale stikstof" },
  { value: EFFECTIVE_NITROGEN_VALUE, label: "Werkzame stikstof" },
] as const
type NitrogenMethod = (typeof NITROGEN_METHODS)[number]["value"]

/**
 * Choice between the two methods to calculate the nitrogen balance: with total nitrogen or with
 * effective nitrogen (total N × N-werkingscoëfficiënt of the fertilizer). Shown as tabs, like the
 * other view choices in the app, because both options are a method rather than a setting that is
 * on or off. The choice is stored in the URL, so the loaders recalculate the balance and the
 * choice is kept when the page is shared.
 */
export function EffectiveNitrogenToggle() {
  return (
    <SearchParamTabs<NitrogenMethod>
      param={EFFECTIVE_NITROGEN_PARAM}
      options={NITROGEN_METHODS}
      defaultValue="totaal"
      label="Berekenen met"
      labelId="nitrogen-method-label"
    />
  )
}
