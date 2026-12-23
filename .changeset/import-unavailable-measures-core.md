---
"@nmi-agro/fdm-core": minor
---

`addMeasure` takes the optional `allowUnavailable` (default `false`), which accepts a measure that is not available in the catalogue on its start date. It is meant for imports of measures that were recorded elsewhere.

Adding and removing cultivations and harvests is much faster for farms with many fields: `cultivation_starting`, `cultivation_harvesting` and `harvestable_sampling` have indexes on the columns that these functions look up. This needs a migration.
