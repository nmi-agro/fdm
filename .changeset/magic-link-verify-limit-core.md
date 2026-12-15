---
"@nmi-agro/fdm-core": patch
---

Raise the limit on verifying a magic link or sign-in code from 5 requests per 15 minutes to 50 requests per 5 minutes per client IP address, so users who sign in from one network (such as a workshop on shared WiFi) no longer block each other.
