---
"@nmi-agro/fdm-app": patch
---

Pause fetching fields from RVO during maintenance of EDI-Crop. The `rvo_maintenance` PostHog feature flag turns the pause on; its optional JSON payload is a list of maintenance windows, each with the RVO `services` it covers (such as `edicrop`), a `start` and `end` (ISO 8601 date-times with a UTC offset) and an extra `message`, so each RVO service can get its own window. Before a window the RVO import pages announce the maintenance; during it they explain why and disable "Verbinden met RVO", also for new farms. Without PostHog, fetching fields stays available.
