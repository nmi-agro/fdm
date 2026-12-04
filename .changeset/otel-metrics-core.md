---
"@nmi-agro/fdm-core": minor
---

Cached calculations record the OpenTelemetry metrics `fdm.calculation.duration` (per call or batch) and `fdm.calculation.inputs` (inputs read from the cache or calculated), per calculation function. Without a metrics setup in the service, this does nothing.
