---
"@nmi-agro/fdm-app": patch
---

At most one sign-in email goes to an address per 2 minutes, however it is requested, counted per address, so users on one network don't block each other. Signing in again within that time sends no new email and says that a code was just sent, which stays valid. After a resend on "Controleer je e-mail inbox", the resend link counts down the time left before another code can be sent, instead of a fixed 30 seconds.
