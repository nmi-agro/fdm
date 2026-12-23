---
"@nmi-agro/fdm-app": patch
---

Opening a farm page with a year outside the supported range in its URL, such as `/farm/:b_id_farm/2019/atlas/fields`, shows "page unavailable" instead of the unexpected-error page, and is no longer reported as a server error.
