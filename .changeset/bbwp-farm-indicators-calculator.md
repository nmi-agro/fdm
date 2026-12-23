---
"@nmi-agro/fdm-calculator": minor
---

Extend the farm indicator scores for reports such as the BedrijfsBodemWaterPlan (BBWP):

- The farm scores of `aggregateFarmScores` also give the area-weighted `index` per indicator: the score without the adopted measures, next to the score with them. Both cover the same fields; when a field that counts for the score has no index, the farm has no `index` for that indicator.
- `getFarmIndicators` also returns the fields that are left out (`excluded`, with their reason), and per scored field whether its soil data is measured or only estimated (`soil_status`) and whether a BodemConditieScore was used (`has_bcs`).
- New `getFarmIndicatorsFromInput` scores input collected earlier with `collectInputForBln3ScoreForFarm`, so the input can be hashed before the scores are requested.
- New `summarizeFarmMeasures` summarizes the measures of a farm from fields, measures and cultivations read earlier, as `getFarmMeasureSummary` does after reading them. Both count a field once per measure, also when it holds that measure in more than one period, and give the total area of those fields per measure (`b_area`, in ha).
- New `calculateBbwpIndex` gives the BBWP score of a field without the adopted measures, from the `index` of its indicators.
- `getSoilStatus` (measured, estimated or missing) and `NMI_ESTIMATE_SOURCE` are now exported, also from the browser entry point.

Existing scores do not change.
