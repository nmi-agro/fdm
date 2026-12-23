---
"@nmi-agro/fdm-app": patch
---

Signing out, or signing in as another user, now resets the open tabs of the browser, so they no longer show the previous user's data. Signing out also clears the browser's cache of the app. Signing out in the browser now also completes when better-auth responds with an error, and that error is reported.
