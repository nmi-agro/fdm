---
"@nmi-agro/fdm-core": minor
---

Cached calculations create an OpenTelemetry span with the function, the calculator version, whether the result came from the cache and, for a batch, the number of cache hits and misses. Without a tracing setup in the service, this does nothing.
