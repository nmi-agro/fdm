---
"@nmi-agro/fdm-app": patch
---

Pause fetching fields from RVO during maintenance at RVO. The `rvo_maintenance` PostHog feature flag turns the pause on; its optional JSON payload sets the window (`start`, `end` as ISO 8601 date-times with a UTC offset) and an extra `message`. Before the window the RVO import pages announce the maintenance; during it they explain why and disable "Verbinden met RVO", also for new farms. Without PostHog, fetching fields stays available.
