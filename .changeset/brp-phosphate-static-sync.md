---
"@nmi-agro/fdm-core": patch
---

`syncCatalogues` fills the phosphate contents of the BRP cultivations from fdm-data, also without an NMI API key and when the NMI API is unreachable. The `nmiApiKey` option is now used for the measures catalogue only. On the next sync, BRP rows whose stored phosphate contents differ from fdm-data (for example rows synced without a key) get a new hash and are updated; rows that already store the same contents are left as they are.
