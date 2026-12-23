---
"@nmi-agro/fdm-app": patch
---

Without an NMI API key, the measure applicability of a field that BLN3 scores is reported as unavailable instead of as an empty result, so the measures pages no longer read a check that did not run as "no applicable measures".
