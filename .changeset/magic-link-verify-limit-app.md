---
"@nmi-agro/fdm-app": patch
---

Only rejected sign-in codes count towards the limit on sign-in attempts, so more than five users on one network (such as a workshop on shared WiFi) can sign in within 15 minutes. After five rejected codes from one address within 15 minutes, further attempts from that address get "Te veel pogingen. Probeer het later opnieuw." until the window has passed. The limits can be set with `MAGIC_LINK_VERIFY_WINDOW`, `MAGIC_LINK_VERIFY_MAX_FAILED` and `MAGIC_LINK_VERIFY_MAX`.
