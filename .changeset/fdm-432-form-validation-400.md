---
"@nmi-agro/fdm-app": patch
---

Invalid form input now answers with status 400 and a message that the input is invalid, keeps the field issues as `validationErrors`, and is no longer reported as an unexpected error.
