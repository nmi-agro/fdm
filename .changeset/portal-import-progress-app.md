---
"@nmi-agro/fdm-app": minor
---

Users can import their farm from NMI Portal, using the `@nmi-agro/fdm-portal-import` package.

- The import is offered only to users with a farm in NMI Portal, with the farm's name. After the page renders, `/farm` and `/farm/create` look the farm up through the new resource route `/api/portal-import/lookup` (at most once per browser session and user, kept in sessionStorage). A user without farms gets the import as the main choice on `/farm`, with creating a farm by hand as the alternative; a user with farms gets a banner above them that can be closed (remembered in localStorage); `/farm/create` shows a banner above the form. After an import, the offers are gone.
- The import page first shows the farm that can be imported: its name, years and numbers of fields, cultivations, fertilizer applications and measures, and what the import does. The import starts only when the user clicks "Bedrijf importeren"; opening the progress page in another way, such as from the history, goes back to this page. The import steps are then requested from the legacy farm export service and run against the fdm-app database, with a real-time progress bar that names the phase. After a successful import, `/farm/create/:b_id_farm/:calendar/fields` is shown with a summary of what was imported and what was left out per kind, until the user closes it.
- After the import, the new wizard step "Gewassen aanvullen" (`/farm/create/:b_id_farm/:calendar/crop-years`) shows, per year after the farm's last cultivation up to the calendar year, the fields without a main cultivation, with the Teeltassistent to add the BRP-based crops in one go. Without such years the step goes straight on to the fields.
- After a successful import, the legacy farm is claimed for the new farm, so it is not offered again. The import page looks the farm up before it starts, so a farm that was already imported can't be imported again. While an import of a user runs, a second one of the same user is refused, so a reload or a second tab doesn't import the farm twice. This guard is kept per server process.
- If no legacy farm is found, the lookup fails or the farm was imported before, the page says so and offers the next step: create a farm, search again or open the imported farm. The user can also open a new support ticket pre-filled with the reason and, when known, the farm name. `/support/new` accepts a `message` search parameter for this message; it is masked in analytics and error reports.
- The import pages have the header, breadcrumb, page title and help link of the other farm creation pages.

To enable the portal import feature

- Set `LEGACY_SERVICE_BASE_URL` to enable the import. Without it, the offers are hidden and the import routes return 404.
- You may also set `LEGACY_SERVICE_ID_TOKEN` to a testing Cloud Run ID token if you want to test the Cloud Run setup locally.
- The `portal-import` PostHog feature flag can switch the import off per user: when it is off for the logged-in user, the offers are hidden. Without PostHog, before the flags have loaded, or when the flag is not set, they show. The server checks the same flag when looking up and importing a farm, so users with the flag off also can't use the import by opening its pages directly; these say that the import is not available for their account.
- Running the import steps and claiming are not gated by the flag. Once the export has been requested with the flag on, switching the flag off doesn't stop the import into the database or the attempt to claim the legacy farm afterwards, so the user can't import it again when the feature is enabled later. A claim that fails is reported, and the import is kept. If the flag is off before the export is requested, nothing is imported.
