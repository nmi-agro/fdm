---
"@nmi-agro/fdm-portal-import": minor
---

`revalidateImportSteps` and `validateImportedMeasures` check each measure against its availability period in the catalogue. A measure that is not available on any day of its period becomes invalid with the warning `measure_not_valid_in_time_period`. A measure that is available for part of its period becomes corrected: its start and end dates are clipped to the availability period and `measure_time_period_clipped` is added; a measure without end date gets the last day of availability. A measure that was set to inactive (its availability ended before 1 January 1980) keeps its own period and is not checked against its availability; `runImportSteps` records it with `addMeasureWithAvailabilityUnchecked`. The new `isInactiveMeasure` tells whether a catalogue entry is such a measure. The measure entries of `ImportCatalogues` take the optional `m_available_start` and `m_available_end`.
