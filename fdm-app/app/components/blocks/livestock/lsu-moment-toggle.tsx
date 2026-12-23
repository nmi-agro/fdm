import { SearchParamTabs, useSearchParamChoice } from "~/components/custom/search-param-tabs"

/** Search parameter that selects the livestock units of today on the herd cards. */
const LSU_PARAM = "lsu"
const LSU_AVERAGE = "average" as const
const LSU_TODAY = "today" as const

/** The moments the herd cards can show the livestock units (GVE) for, in display order. */
const LSU_MOMENTS = [
  { value: LSU_AVERAGE, label: "Gemiddeld" },
  { value: LSU_TODAY, label: "Vandaag" },
] as const
export type LsuMoment = (typeof LSU_MOMENTS)[number]["value"]

/**
 * The moment the herd cards show the livestock units for: the average over the year (default) or
 * today, read from the URL (`?lsu=today`).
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
