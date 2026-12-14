---
"@nmi-agro/fdm-core": minor
---

`createFdmAuth` takes an optional limit on verifying a magic link or sign-in code (`magicLinkVerifyRateLimit`, at most `max` requests per `window` seconds per client IP address). The default, `DEFAULT_MAGIC_LINK_VERIFY_RATE_LIMIT`, is raised from 5 to 50 requests per 15 minutes, so users who sign in from one network no longer block each other. Applications should limit failed attempts separately.
