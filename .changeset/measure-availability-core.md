---
"@nmi-agro/fdm-core": minor
---

The measures catalogue stores the period in which a measure is available, in the new `date` columns `m_available_start` and `m_available_end` (`null` means no limit on that side). Both are returned by `getMeasureFromCatalogue`, `getMeasuresFromCatalogue`, `getMeasure`, `getMeasures` and `getMeasuresForFarm`.

- `getMeasuresFromCatalogue(fdm, year?)` takes an optional year and then returns only the measures available on at least one day of that year.
- `addMeasure` refuses a measure that is not available on its start date, and `updateMeasure` does so when the start date changes, with a `MeasureNotAvailableError` as the `cause` of the returned error. A recorded measure can still be ended after its period.
- New helpers `isMeasureAvailableOn` and `isMeasureAvailableInYear`, which compare calendar dates in Europe/Amsterdam.

Until the next catalogue sync fills the new columns, every measure counts as available.
