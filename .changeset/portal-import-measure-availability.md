---
"@nmi-agro/fdm-portal-import": minor
---

`revalidateImportSteps` and `validateImportedMeasures` check each measure against its availability period in the catalogue. A measure that is not available on any day of its period, such as a withdrawn measure, is imported as it was recorded: it stays visible as history and doesn't count in the scores. It conflicts only with the same measure in an overlapping period. A measure that is available for part of its period becomes corrected: its start and end dates are clipped to the availability period and `measure_time_period_clipped` is added; a measure without end date gets the last day of availability. Of measures that conflict on a field, the one with the most effect in the catalogue is kept, and of a measure that was recorded twice one is kept; before, all of them were left out. The measure entries of `ImportCatalogues` take the optional `m_available_start`, `m_available_end` and `m_effect_size`.
