---
"@nmi-agro/fdm-calculator": patch
---

The organic matter and pH scores of the BodemConditieScore (BCS) now use the main cultivation (hoofdteelt) of each of the last five years, up to and including the BCS year, instead of only the years in which a cultivation starts. Grassland that was sown in an earlier year and is still on the field was scored as arable land. Years without a main cultivation no longer lower the crop plan fractions (`d_cp_*`), catch crops no longer count as main cultivation, and `b_lu_is_clover` also recognizes clover sown in an earlier year.

The organic matter score, the pH score and the total of existing assessments can change. For example, grassland sown on 15 October 2025 on marine clay (28% clay, 5.9% organic matter, pH-CaCl₂ 5.6) and assessed in 2026 goes from 2 to 0 for organic matter and from 0 to 2 for pH.
