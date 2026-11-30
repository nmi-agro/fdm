import { SearchParamTabs, useSearchParamChoice } from "~/components/custom/search-param-tabs"

/**
 * Search parameter that selects the livestock units of today on the herd cards. Its name and
 * values are Dutch, as the user sees them in the URL.
 */
const LSU_PARAM = "gve"
const LSU_AVERAGE = "gemiddeld" as const
const LSU_TODAY = "vandaag" as const

/** The moments the herd cards can show the livestock units (GVE) for, in display order. */
const LSU_MOMENTS = [
  { value: LSU_AVERAGE, label: "Gemiddeld" },
  { value: LSU_TODAY, label: "Vandaag" },
] as const
export type LsuMoment = (typeof LSU_MOMENTS)[number]["value"]

/**
 * The moment the herd cards show the livestock units for: the average over the year (default) or
 * today, read from the URL (`?gve=vandaag`).
 */
export function useLsuMoment(): LsuMoment {
  return useSearchParamChoice<LsuMoment>(LSU_PARAM, LSU_MOMENTS, LSU_AVERAGE)
}

/**
 * Choice between the livestock units (GVE) of a herd averaged over the year and those of today.
 * Only useful in the current year, where the average runs up to today and differs from today's
 * animals. The choice is stored in the URL, so it is kept on reload and when the page is shared.
 */
export function LsuMomentToggle() {
  return (
    <SearchParamTabs<LsuMoment>
      param={LSU_PARAM}
      options={LSU_MOMENTS}
      defaultValue={LSU_AVERAGE}
      label="GVE"
      labelId="lsu-moment-label"
    />
  )
}
