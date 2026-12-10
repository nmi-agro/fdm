---
"@nmi-agro/fdm-app": patch
---

A server error during sign-in with the emailed code now shows "Er is iets misgegaan. Probeer het opnieuw of vraag een nieuwe code aan." on the form, so the user can try again, instead of the error page. The failure is now reported, with its status and better-auth's error code, but without the error message, the sign-in code, request headers or e-mail address.

A 5xx response that a loader or action returns, instead of throws, is now reported to Sentry once. Errors that were already reported are not reported again, and 4xx responses, such as a denied permission or invalid input, are still not reported. Neither are 502, 503 and 504, which mean that another service is down or slow.

Failed soil and BCS image uploads are now reported with their error. A soil image upload without write access answers 403 instead of 500.
