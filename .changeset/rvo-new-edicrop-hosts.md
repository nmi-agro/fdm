---
"@nmi-agro/fdm-rvo": patch
---

Use `@nmi-agro/rvo-connector` 2.4.2, which sends EDI-Crop requests to RVO's new hosts (`edicrop-s.rvo.nl` in production, `edicrop-s-acc.rvo.nl` in acceptance). RVO switched off the old URLs after 1 December 2026, so requesting fields from RVO failed with `fetch failed`.
