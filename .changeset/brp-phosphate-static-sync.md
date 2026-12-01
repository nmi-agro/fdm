---
"@nmi-agro/fdm-core": patch
---

`syncCatalogues` fills the phosphate contents of the BRP cultivations from fdm-data, also without an NMI API key and when the NMI API is unreachable. The `nmiApiKey` option is now used for the measures catalogue only. Every BRP row is updated once on the next sync, because its hash changes.
