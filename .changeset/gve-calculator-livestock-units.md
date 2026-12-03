---
"@nmi-agro/fdm-calculator": minor
---

Add livestock-unit (GVE) calculations: `getLivestockUnitFactor` gives the livestock units of an animal on a day, and `calculateAverageLivestockUnits` averages them over a period, per herd and in total. The Dutch method `nl-rvo` follows RVO's "Omrekentabel grootvee-eenheid": cattle and water buffalo count 0.4 under 6 months, 0.6 up to their 2nd birthday and 1.0 from then on; animals without a birth date get a time-weighted value for their category. Deer follow the Subsidieregeling extensivering melkveehouderij. Other methods can be added later. Both functions are also in the browser entry.

`calculateGrazingMetrics` now takes the animals' herd assignments (`assignments`) instead of `count` and `l_lsu` per herd, and reports GVE and GVE/ha as an average over the year, up to today for the current year.
