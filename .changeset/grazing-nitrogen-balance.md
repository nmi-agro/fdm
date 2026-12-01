---
"@nmi-agro/fdm-calculator": minor
---

Include grazing in the nitrogen balance. The input collection adds the grazings of each field with their herds and number of animals per day, and the balance gets the N excreted by grazing animals on the field (`supply.grazing`), the N removed with the grass they ate (`removal.grazing`), and the NH₃ and N₂O emission from urine and dung on pasture (`emission.ammonia.grazing`, which is no longer `undefined`, and `emission.nitrous_oxide.grazing`, also in the CO₂-equivalent). Each term has a breakdown per grazing with the planned part, and the farm balance has the area-weighted averages. With effective nitrogen, the supply by grazing uses a working coefficient of 45 %; the nitrate leaching keeps using the total nitrogen. A field with grazing also reports skipped grazings, missing data, grass-check warnings and the defaults used (`grazing`). The types `NitrogenGrazingTermNumeric` and `NitrogenGrazingInfo` are exported.
