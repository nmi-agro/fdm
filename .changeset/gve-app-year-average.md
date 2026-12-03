---
"@nmi-agro/fdm-app": minor
---

GVE now follows RVO's conversion table, with young cattle counted by age. The GVE per animal shown when you create a herd is the estimate for an animal of unknown age in that category.

The GVE totals on "Melkvee", the herd cards and the stocking density on "Weidegang" are an average over the year (up to today for the current year, today for a future year) instead of a count on one day. In the current year, the key figure also shows today's GVE, and a "Gemiddeld" / "Vandaag" toggle above the herd cards switches them to today's GVE. "Dier toevoegen" now asks how the animal came to the farm ("Herkomst"). An animal born on the farm needs a birth date; a purchased or imported animal needs its arrival date and keeps an unknown birth date when none is given, instead of being recorded as a calf born on the day it was entered. "Herkomst" starts unchosen; the birth date of an animal born on the farm defaults to today in the current year and 1 January of an earlier year, and the arrival date to 1 January of the chosen year, as for a new herd. The manual explains the table, the estimates, the year average and the new field.

On "Vee", the column "Sinds" is now called "Op bedrijf sinds": it shows the day the animal came to the farm. The nitrogen-method toggle on the balance pages now uses English URL values, like the new GVE toggle (`?nitrogen=effective`, `?lsu=today`); an old link with `?stikstof=werkzaam` opens the balance with total nitrogen.
