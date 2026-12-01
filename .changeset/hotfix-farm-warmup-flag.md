---
"@nmi-agro/fdm-app": patch
---

The warm-up of the calculation cache, which the farm dashboard starts after it has rendered, now only runs when the PostHog feature flag `farm-warmup` is on. Without the flag, or without PostHog, it is off. The warm-up runs the calculations inside the web server, where it slowed down the page requests of other users; the flag lets it be switched off and on again without a deploy. With the warm-up off, the calculation pages calculate their results on their first visit, as before.

Fix the `MaxListenersExceededWarning` ("11 close listeners added to [ServerResponse]") that the server logged for every analytics request under `/ingest`. The PostHog proxy now writes the response with a single `close` listener instead of `stream.pipeline`, which added seven and, together with the listeners of the Sentry instrumentation, exceeded Node's limit of 10. It was not a memory leak: the listeners belonged to one response and were released with it.
