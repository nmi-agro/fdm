---
"@nmi-agro/fdm-app": minor
---

Users can import their farm from NMI Portal, using the `@nmi-agro/fdm-portal-import` package.

- An "Importeer uit NMI Portal" button on `/farm` (when the user has no farms yet) and on `/farm/create`, and an announcement in the farm sidebar that stays until the user closes it or follows its link (remembered in localStorage).
- The import page first shows the farm that can be imported. When the user continues, the import steps are requested from the legacy farm export service and run against the fdm-app database, with a real-time progress bar. After a successful import, `/farm/create/:b_id_farm/:calendar/fields` is shown.
- After a successful import, the legacy farm is claimed for the new farm, so it is not offered again. The import page looks the farm up before it starts, so a farm that was already imported can't be imported again.
- If no legacy farm is found, the lookup fails or the farm was imported before, the user can open a new support ticket pre-filled with the reason and, when known, the farm name. `/support/new` accepts a `body` search parameter for this message; it is masked in analytics and error reports.

To enable the portal import feature

- Set `LEGACY_SERVICE_BASE_URL` to enable the import. Without it, the buttons are hidden and the import routes return 404.'
- You may also set `LEGACY_SERVICE_ID_TOKEN` to a testing Cloud Run ID token if you want to test the Cloud Run setup locally.
- The buttons and the announcement show only when the `portal-import` PostHog feature flag is on for the logged-in user. Without PostHog, or before the flags have loaded, they are hidden. The server checks the same flag when looking up and importing a farm, so users without the flag also can't use the import by opening its pages directly; these return an error.
- Claiming is not gated by the flag. If the feature is switched off during an import, that import still finishes and claims the legacy farm, so the user can't import it again when the feature is enabled later.
