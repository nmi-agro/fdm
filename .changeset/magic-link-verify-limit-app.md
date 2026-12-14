---
"@nmi-agro/fdm-app": patch
---

Only rejected sign-in codes count towards the limit on sign-in attempts, so more than five users on one network (such as a workshop on shared WiFi) can sign in within 15 minutes. After five rejected codes from one address within 15 minutes, further attempts from that address get "Te veel pogingen. Probeer het later opnieuw." until the window has passed. The limits can be set with `MAGIC_LINK_VERIFY_WINDOW`, `MAGIC_LINK_VERIFY_MAX_FAILED` and `MAGIC_LINK_VERIFY_MAX`. Direct requests to `/api/auth/magic-link/verify` now get `404`: codes and the links in sign-in emails are verified through `/signin/verify`, where the limit applies.

At most one sign-in email goes to an address per 2 minutes (`MAGIC_LINK_EMAIL_INTERVAL`), however it is requested, counted per address, so users on one network don't block each other. Signing in again within that time sends no new email and says that a code was just sent, which stays valid. The resend link on "Controleer je e-mail inbox" counts down the time left, also after a reload, instead of a fixed 30 seconds after a resend.
