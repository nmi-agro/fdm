---
"@nmi-agro/fdm-app": minor
---

Farms from NMI Portal can be imported via the @nmi-agro/fdm-portal-import package. First the farm that can be imported is shown on the /farm/create/:calendar/import-from-portal page. Once the user proceeds with the import, the import steps are requested from the legacy farm export service and are run against the fdm-app database. The real-time progress is shown in a progress bar. Once the import is complete, the /farm/create/:b_id_farm/:calendar/fields page is shown. When no farm is found, the lookup fails or the farm was imported before, the user can go to a new support ticket whose message is pre-filled with the reason and, when known, the farm name. The /support/new page accepts a `body` search parameter for this pre-filled message, which is masked in analytics and error reports.
