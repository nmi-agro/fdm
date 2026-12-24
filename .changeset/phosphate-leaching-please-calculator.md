---
"@nmi-agro/fdm-calculator": minor
---

Estimate the phosphate leaching of the phosphate balance with the PLEASE model (Schoumans et al., 2013), and count it in the balance:

- The leaching is the dissolved phosphate that the precipitation surplus carries through the groundwater to ditches and trenches: the lateral water discharge per 5 cm slice times the total dissolved P of that slice. The concentration follows from P-CaCl₂ and the phosphate saturation of the topsoil, and declines over 20–50 cm (to the oxalate analysis of a 20–50 cm sample, or a default ratio) and below 50 cm to a background of 0.05 mg P / L. The groundwater levels (GHG, GLG) set the depth of the discharge; the amount is the precipitation surplus of the main cultivation of the year.
- The leaching is a removal term of the balance (`balance = supply + removal + leaching`), also at a negative balance. Over a timeframe of several years the leaching of each calendar year is summed with the main cultivation of that year (`leaching_in_balance`). The long-term balance, the projection and the needed balance include it, so the effective balance is the long-term balance minus fixation.
- The result type `PhosphateLeaching` changes: instead of the saturation class, fraction and groundwater factor it gives the leaching as P₂O₅ and as P, per layer, the flux-weighted concentrations, the water discharge, the inputs with their sources and warnings.
- New exports: `buildPhosphateLeachingInput`, `calculatePhosphateLeaching`, `calculatePrecipitationSurplus` (a port of the precipitation surplus of the Open Bodem Index, for one year), `calculateLangmuirAffinity` (with the concentration in mg P / L), their types, and `P_TO_P2O5` (also from the browser entry point). Over a timeframe of several years, the leaching warnings of the other years are kept, with their year.

Changes outcomes: the leaching no longer depends on the surplus and is now subtracted from the phosphate balance of every field, on the test fields by 1.0–1.7 kg P₂O₅ / ha / year (sand, clay and peat), so balances and trends are lower by that amount. Without a 20–50 cm analysis, the concentration of that layer is 0.28 × that of the topsoil (one median value for all fields). Fields without P-CaCl₂, a phosphate saturation or groundwater levels get no leaching, with a warning.
