---
"@nmi-agro/fdm-calculator": minor
---

Extend the farm indicator scores for reports such as the BedrijfsBodemWaterPlan (BBWP):

- The farm scores of `aggregateFarmScores` also give the area-weighted `index` per indicator: the score without the adopted measures, next to the score with them.
- `getFarmIndicators` also returns the fields that are left out (`excluded`, with their reason), and per scored field whether its soil data is measured or only estimated (`soil_status`) and whether a BodemConditieScore was used (`has_bcs`).
- New `getFarmIndicatorsFromInput` scores input collected earlier with `collectInputForBln3ScoreForFarm`, so the input can be hashed before the scores are requested.
- `getSoilStatus` (measured, estimated or missing) and `NMI_ESTIMATE_SOURCE` are now exported, also from the browser entry point.

Existing scores do not change.
