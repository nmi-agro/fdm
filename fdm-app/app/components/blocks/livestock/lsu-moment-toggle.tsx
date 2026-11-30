import { SearchParamTabs, useSearchParamChoice } from "~/components/custom/search-param-tabs"

/** Search parameter that selects the livestock units of today on the herd cards. */
const GVE_PARAM = "gve"
const GVE_AVERAGE = "gemiddeld" as const
const GVE_TODAY = "vandaag" as const

/** The moments the herd cards can show the livestock units (GVE) for, in display order. */
const GVE_MOMENTS = [
  { value: GVE_AVERAGE, label: "Gemiddeld" },
  { value: GVE_TODAY, label: "Vandaag" },
] as const
export type GveMoment = (typeof GVE_MOMENTS)[number]["value"]

/**
 * The moment the herd cards show the livestock units for: the average over the year (default) or
 * today, read from the URL (`?gve=vandaag`).
 */
export function useGveMoment(): GveMoment {
  return useSearchParamChoice<GveMoment>(GVE_PARAM, GVE_MOMENTS, GVE_AVERAGE)
}

/**
 * Choice between the livestock units (GVE) of a herd averaged over the year and those of today.
 * Only useful in the current year, where the average runs up to today and differs from today's
 * animals. The choice is stored in the URL, so it is kept on reload and when the page is shared.
 */
export function GveMomentToggle() {
  return (
    <SearchParamTabs<GveMoment>
      param={GVE_PARAM}
      options={GVE_MOMENTS}
      defaultValue={GVE_AVERAGE}
      label="GVE"
      labelId="gve-moment-label"
    />
  )
}
