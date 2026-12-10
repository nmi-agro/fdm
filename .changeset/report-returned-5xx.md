---
"@nmi-agro/fdm-app": patch
---

A server error during sign-in with the emailed code now shows "Er is iets misgegaan. Probeer het opnieuw of vraag een nieuwe code aan." on the form, so the user can try again, instead of the error page. The failure is now reported, with its status and better-auth's error code and message, but without the sign-in code, request headers or e-mail address.

A 5xx response that a loader or action returns, instead of throws, is now reported to Sentry once. Errors that were already reported are not reported again, and 4xx responses, such as a denied permission or invalid input, are still not reported.
