---
"@nmi-agro/fdm-app": patch
---

The phosphate balance now counts the phosphate removal with harvests and crop residues from the default phosphate contents of the crops, also when `NMI_API_KEY` is not set or the NMI API is unreachable at startup. The startup warning for a missing `NMI_API_KEY` now only mentions the measures catalogue.
