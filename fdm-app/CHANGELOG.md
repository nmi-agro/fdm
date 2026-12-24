# Changelog fdm-app

## 0.43.1

### Patch Changes

- [#1098](https://github.com/nmi-agro/fdm/pull/1098) [`bc939f8`](https://github.com/nmi-agro/fdm/commit/bc939f8bed543b535ca4404f9327b0b22d47aa1c) Thanks [@SvenVw](https://github.com/SvenVw)! - The farm dashboard stays open when one of its calculations can't be fetched, for example because the server is briefly unavailable or the connection drops. Only that tile now shows a message with "Opnieuw proberen"; before, the whole dashboard was replaced by the error page.

## 0.43.0

### Minor Changes

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47) Thanks [@SvenVw](https://github.com/SvenVw)! - Organizations can choose which farm roles they accept when they are created ("Adviseur" and "Onderzoeker" by default) and later under "Instellingen" → "Toegang van bedrijven", and see the farms on which they still hold a role they no longer accept, where admins can give that role up ("Rol opgeven"). They can also choose a "Standaardrol" ("Adviseur" for new organizations). At "Toegang" of a farm, the role picker preselects that default role, shows the roles the organization does not accept greyed out with a tooltip that explains why, and says so when an organization accepts none.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`6178520`](https://github.com/nmi-agro/fdm/commit/61785201468a701627911a1b0dd0dcef573b7102) Thanks [@SvenVw](https://github.com/SvenVw)! - Adds data requests ("uitvragen"). Under "Uitvragen", an admin of a verified organization places a request for a report: a title and purpose, the report type and years, an optional deadline and end of access, and an optional target group (a region uploaded as GeoJSON and shown on a map, cultivations, crop groups, animal species and KvK numbers). With a region or crops, "Welke percelen?" chooses between a report of "Alle percelen van het bedrijf" and one of "Alleen passende percelen"; farm totals always cover the whole farm. Before taking part, a farm reads which of its fields such a report covers and how many, also in the consent text. On Rapporten such a report names its request, and "Actualiseren" opens the request to make a new version there. The KvK list is checked against the KvK number a farm entered in its own details, as the form says. The page of a request shows what farms see, an invitation link, the farms that take part with the reports they submitted (marked "Na de deadline" when late), and a download of all submitted reports as one JSON file. A new request waits for approval by the platform operator ("In afwachting van goedkeuring"): placing it opens a support ticket with what it asks, and the operator answers there. A rejected request shows the reason ("Afgewezen"); changing it offers it for approval again. Changing a request that waits for approval opens a new ticket with the changed terms. Until approval the admin can change everything; after approval only the title and "Alleen via de uitnodigingslink", so the terms farms saw stay the same. With "Beëindigen" an admin closes an open request after a confirmation: farms can no longer join or submit, the owners of the farms that take part get an e-mail, and the organization opens the submitted reports until the end of access. With "Alleen via de uitnodigingslink" a request is not listed for farms; the link is the same for every farm, so the KvK list is the way to limit it to certain farms. "Wijzigen" and "Verwijderen" are on the list of requests and on the page of a request; after deleting, the submitted reports stay in the organization's Rapporten as "Uitvraag verwijderd", without content. An organization that is not verified yet can ask for verification through a prefilled support ticket ("Verificatie aanvragen").

  A farm finds the requests it fits under "Uitvragen" on its Rapporten page, or through the invitation link. Before it takes part it sees who asks, why, which data the report contains, which fields ("Percelen"), for which years and until when. The farm owner takes part, generates and submits a report per year, submits again to replace it, withdraws it and ends the participation. For a request of only the matching fields, "Genereren en indienen" makes a report of those fields for that request, and only such a report can be submitted. Switching farms on a request offers only the farms it is open to. The organization's Rapporten page gets a filter per data request.

  "Rapporten" in the farm sidebar now sits between "Maatregelen" and "Meststoffen" and is inactive while a farm is being created, like "Bouwplan". The date a report was generated is labelled "Vastgelegd op".

  A farm learns when a request needs its attention: "Rapporten" in the sidebar and on the farm dashboard show how many requests are new, and the farm owners get an e-mail when the organization ends or deletes a request they take part in, or ends their participation; before taking part, the farm is told that the organization gets the e-mail addresses of its owners for these messages. The count loads after the page, so no page or save waits for it. With "Niet deelnemen" the farm owner says the farm does not take part: the organization does not see it, the request no longer counts and moves to the end of the list as "U neemt niet deel", and the farm can still join while it is open. When a farm cannot take part, the request says why: only the owner can, the farm no longer fits the target group (with the part it misses, never the KvK list), or the request is closed. An invitation link to a request the farm cannot see opens a page that explains why instead of an error. The request form shows on wide screens what farms will see, keeps the target group behind "Doelgroep beperken", picks the current year for a new request and has a "Bestand kiezen" button for the region. The list of requests shows how many farms take part and how many reports they submitted, and marks requests that are "Alleen via link". Ending a farm's participation asks for confirmation first.

  On "Rapporten" of a farm, each organization in the "Ingediend bij" column links to its data request, one per line, the PDF and JSON downloads sit in one "Downloaden" menu, and the date and document columns are left out on narrow screens. The texts for organizations and in the screens of this release address the user with "u". The save button of the organization details now reads "Opslaan".

  A request shows the logo of its organization, when it has one. A verified organization now has a black check mark after its name wherever it appears as an item: at "Toegang" and in its search list, in the "Ingediend bij" column, at a data request, on the organization cards and invitations, in the organization breadcrumb and sidebar, and on the farm cards and farm group headers.

- [#1065](https://github.com/nmi-agro/fdm/pull/1065) [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a) Thanks [@SvenVw](https://github.com/SvenVw)! - Fields have a new page "Drainage": record whether a field is drained and how ("Drainage toevoegen" or "Geen drainage"), correct, replace, take out of use ("Buiten gebruik stellen"), correct the end date ("Einddatum wijzigen") or put it back in use ("Weer in gebruik nemen"), or delete it, set the level of controlled drainage ("Peil instellen", with a chart of the level through the year), record flushings ("Doorspuiten vastleggen") and record whether the field lies in an area with onderbemaling ("Onderbemaling vastleggen"). A new drainage or onderbemaling status can also be saved for other fields of the farm at once ("Ook voor andere percelen"); a field that already has a drainage in that period, or a status on that date, is skipped. Only the first drainage of a field can be added without a start date; it then ends the day before a later drainage starts. "Geen drainage" after an earlier drainage starts the day after that one ended. On the fields list, a "Drainage" column (hidden by default, under "Bekijk") shows each field's drainage type, the row menu links to a field's drainage, and the new "Toevoegen" menu adds a drainage to the selected fields. On a phone, "Bemesting" and "Nieuw perceel" move into that menu too. The field overview has a "Drainage" tile, which shows the onderbemaling status at the end of the year, and the soil quality measures that require drainage are offered for drained fields. The manual describes the page in "Percelen beheren".

  Date fields across the app now link their label, hint and error message to the input, so screen readers announce which date is asked for. A typed date outside the allowed range now blocks saving until it is corrected, instead of saving the date that was there before.

- [#1070](https://github.com/nmi-agro/fdm/pull/1070) [`6e69e03`](https://github.com/nmi-agro/fdm/commit/6e69e03ab559764d3f6b979cf9a3c1d2e9bfbb6e) Thanks [@SvenVw](https://github.com/SvenVw)! - The farm dashboard now shows how the farm is doing in the selected year and what still needs to be done. "Dit vraagt aandacht" lists the open points, most urgent first, each as a short headline with its figures below it and one action. Examples are fields without a main cultivation, a data request that is waiting, a crop without a harvest, fields without a measured soil analysis, Weidemelk out of reach, and today's grazing. Info points can be hidden for the year. When a calculation fails, the list says that points may be missing and offers "Opnieuw proberen". The header counts the production fields; landscape elements, nature and buffer strips are listed apart, and the dashboard's counts and advice leave them out, as the calculations do. A grazing intention that is not filled in shows as "Beweiding: niet ingevuld". Buffer strips need no main cultivation, and only production fields are asked for a harvest or a soil analysis. The page also shows a farm map on the aerial photo, coloured by crop group, with a white dotted outline around every field and a legend of the area per crop; beyond six crops, the smaller ones fold out under "Overige gewassen", closed at first. Pointing at a field shows its name, area and main cultivation, in a badge in the colour of its crop group; on a touch screen a tap shows them with "Open perceel", and the map moves with two fingers, so one finger scrolls the page. The blocks size to the room beside the sidebar, so they also fit on a tablet with the sidebar open. It has a "Gegevens" strip with counts per data type: the production fields with their area, a line for fields without a main cultivation only when there are any, and the buffer strips, nature and landscape elements with their area. Under it, users who may change the farm get buttons to add fields (map, RVO, shapefile) and to upload soil analyses. Farms with herds get a "Weidegang" block with Weidemelk progress and the past and coming week; the progress bar is green when Weidemelk is reached or the planned days cover the rest ("Op schema"), orange when the missing days are not planned ("Risico") and red when they no longer fit in the season ("Niet meer haalbaar"). Below that, the calculations of the year load after the page, as tiles in the groups and shape of the field dashboard, each with a link to its page: "Gebruiksruimte" (usage per farm norm, with the green and red bars of the norms pages) and "Gebruikte meststoffen" (each fertilizer applied in the year with its total amount and the N and P₂O₅ it supplied, folding out to its fields, their main crop and the amount per ha); "BLN" (the score per theme and the insufficient indicators), "Maatregelen" (the active measures, the most chosen ones on the farm, and the most recommended ones, which open on the measures page for the fields they are recommended on) and, for users with the feature, "Mineralisatie" (the available N over the year per crop group, with today marked, the three largest crop groups apart and the rest together; a table per crop group with the available N on the date pointed at, uptake and leaching; and under "Aandachtspunten" the fields that need attention per kind of signal); then "Stikstofbalans", "Organische stofbalans" and "Fosfaatbalans" with their supply and removal, the phosphate balance also with its verdict ("Goede richting", or where to adjust) and the area per verdict. "Rapporten" closes the page: the fertilizer plan of the year with whether it is up to date, and the data requests the farm takes part in or that are new for it. Their results add the calculated points to "Dit vraagt aandacht": a usage norm that is exceeded or almost full, usage norms that could not be calculated for every field, a nitrogen surplus above the target, soil indicators that score insufficient on fields where a recommended measure can improve them (an info point: measures are a choice), an outdated fertilizer plan and the mineralization signals, the most urgent kind first. A new farm, without any fertilizer application or harvest, gets the checklist "Aan de slag met dit bedrijf", which takes over the points about main cultivations and soil analyses while it is shown. A farm that is under way gets a short checklist for the selected year, "Klaar voor {jaar}", with the main cultivations and, for farms with grassland and livestock, whether they plan to graze; it disappears once these are filled in. Both can be folded away. The dashboard now reads only the database, and the cultivation suggestions and calculations load after the page. The calculation warm-up now also calculates the phosphate balance. The button that brings the farm map, or the map on the field dashboard, back to the fields no longer changes the view the full Atlas opens with. The field dashboard now shows its groups in the same order as the farm dashboard, with "Balansen" below the soil groups.

  The farm settings open on an overview of the current values; "Instellingen" on the dashboard leads there, and each trait in the dashboard header ("Biologisch", only for organic farms, the grazing intention and derogation) opens its own setting. The settings pages share one layout under the title "Instellingen": a menu, grouped like the overview, sits beside the page when there is room for both and otherwise becomes a row of links that scrolls to the open page, and the open page's heading stands above its content. On touch screens the menu and the "Ja"/"Nee" choices are larger, and on narrow screens the invitation field and the people with access on "Toegang" wrap instead of squeezing. Grazing intention and derogation are chosen per year with "Ja" or "Nee", so "no grazing" can be filled in, and a year without an answer shows "Niet ingevuld". On "Gegevens" the KvK number and postal code get inputs that fit them, a bio-certificate is added in a form on the page instead of a dialog, and the year lists are narrower. On "Toegang" the card is titled "Wie heeft toegang" and the roles are listed one by one; on wide screens they stand in a column beside the list of who has access, and the settings use more of the screen's width. On the fields page, "Percelen toevoegen" offers the map, RVO and a shapefile upload. The user guide describes the new dashboard.

- [#1007](https://github.com/nmi-agro/fdm/pull/1007) [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4) Thanks [@SvenVw](https://github.com/SvenVw)! - GVE now follows RVO's conversion table, with young cattle counted by age. The GVE per animal shown when you create a herd is the estimate for an animal of unknown age in that category.

  The GVE totals on "Melkvee", the herd cards and the stocking density on "Weidegang" are an average over the year (up to today for the current year, today for a future year) instead of a count on one day. In the current year, the key figure also shows today's GVE, and a "Gemiddeld" / "Vandaag" toggle above the herd cards switches them to today's GVE. "Dier toevoegen" now asks how the animal came to the farm ("Herkomst"). An animal born on the farm needs a birth date; a purchased or imported animal needs its arrival date and keeps an unknown birth date when none is given, instead of being recorded as a calf born on the day it was entered. "Herkomst" starts unchosen; the birth date of an animal born on the farm defaults to today in the current year and 1 January of an earlier year, and the arrival date to 1 January of the chosen year, as for a new herd. The manual explains the table, the estimates, the year average and the new field.

  On "Vee", the column "Sinds" is now called "Op bedrijf sinds": it shows the day the animal came to the farm. The nitrogen-method toggle on the balance pages now uses English URL values, like the new GVE toggle (`?nitrogen=effective`, `?lsu=today`); an old link with `?stikstof=werkzaam` opens the balance with total nitrogen.

- [#1075](https://github.com/nmi-agro/fdm/pull/1075) [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad) Thanks [@SvenVw](https://github.com/SvenVw)! - Soil quality measures follow the period in which they are available. "Maatregel toevoegen" and the "Maatregelencatalogus" list only the measures available in the chosen year. A measure that was already recorded but is not available in the year stays visible, marked "Telt niet mee in" with the year, and is left out of the expected impact. The page of such a measure explains that it is not available in the year and offers no "Toevoegen aan percelen". A start date on which the measure is not available is refused with a warning; for a measure that becomes available during the year, the add dialog starts on its first available day. Measures that are not available in the year are no longer recommended on the measures and indicator pages. The manual describes this in "Bodemkwaliteit: indicatoren en maatregelen".

- [#1035](https://github.com/nmi-agro/fdm/pull/1035) [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264) Thanks [@SvenVw](https://github.com/SvenVw)! - The server can send OpenTelemetry metrics to the sink set in `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`: the duration and number of database queries of each request per route pattern, calculation and cache metrics, database and outgoing call durations, and Node.js runtime metrics. Sentry's OpenTelemetry integration is only added when tracing is on.

- [#1033](https://github.com/nmi-agro/fdm/pull/1033) [`754173c`](https://github.com/nmi-agro/fdm/commit/754173c845bbb767d938b0e905c4a66fb29489b3) Thanks [@SvenVw](https://github.com/SvenVw)! - The server can send OpenTelemetry traces over OTLP/HTTP (protobuf) to a sink of your choice: set `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` (and `OTEL_EXPORTER_OTLP_TRACES_HEADERS` for a key). Each request gets one trace named after its route pattern, with the user and session, its loaders and actions, calculations and database queries. posthog-js now sends its session id on the app's own requests (`tracing_headers`), and every span of the trace records it as `sessionId` with the user as `posthogDistinctId`, so PostHog links the spans to the person and the session replay. The timing of the farm warm-up and of the fertilizer impact is now a span in that trace; the PostHog events `farm_calculations_warmup` and `fertilizer_bulk_impact_timing` are no longer sent.

- [#1074](https://github.com/nmi-agro/fdm/pull/1074) [`8a82004`](https://github.com/nmi-agro/fdm/commit/8a82004b248a03380eade5fbb4d202748d3dfe3b) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Advisors from NMI Portal can invite the farmers they advised to switch, from the new block "Telers uit NMI Portal" on Mijn bedrijven. It shows below the farms, above the Atlas, and directly below the welcome text for an advisor without farms. A tab per status shows who was not invited yet, who was invited and who switched. A farmer who switched shows the name of the new farm, which opens it, or "Nog geen toegang" when the farmer gave the advisor no access. The advisor invites everyone at once, a selection or one farmer; each farmer gets an email with a link to import their farm. The email goes to the farmer's address from NMI Portal, which the advisor doesn't see and can't change. A notice on Mijn bedrijven and on the page for a new farm points advisors to the block. The block only shows for users who advised farmers in NMI Portal.

  The invitation limits come from the migration service: a farmer can be invited once per 7 days and 3 times in total, counted over all advisors, and an advisor can send at most 100 invitations per day. The list shows which limit applies and from when the farmer can be invited again; after the third invitation, "Extra uitnodiging vragen" opens a prefilled helpdesk ticket. An invitation that could not be sent is released, so it doesn't count. When no address is known, or the address can't receive email, a prefilled helpdesk ticket asks for the correct one.

  PostHog events, with counts only: `portal_advisor_lookup` (farmers per status), `portal_advisor_requests` (outcomes, and whether one farmer, a selection or everyone was invited), `portal_advisor_support_requested`, `portal_advisor_notice_clicked` and `portal_advisor_notice_dismissed`.

  The last two steps of the import, the overview and the advisors, are now also not found when `LEGACY_SERVICE_BASE_URL` is not set, like the rest of the import.

- [#1049](https://github.com/nmi-agro/fdm/pull/1049) [`764b2d3`](https://github.com/nmi-agro/fdm/commit/764b2d335891f5c2ae684432d47f980948588cf9) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users can import their farm from NMI Portal, using the `@nmi-agro/fdm-portal-import` package.

  - The import is offered only to users with a farm in NMI Portal, with the farm's name. After the page renders, `/farm` and `/farm/create` look the farm up through the new resource route `/api/portal-import/lookup` (at most once per browser session and user, kept in sessionStorage; pages that open while a lookup is pending share it, and a failed lookup or a running import is asked again on a later page). A user without farms gets the import as the main choice on `/farm`, with creating a farm by hand as the alternative; a user with farms gets a banner above them that can be closed (remembered in localStorage); `/farm/create` shows a banner above the form. After an import, the offers are gone.
  - The import page first shows the farm that can be imported: its name, years and numbers of fields, fertilizer applications and measures, and what the import does. A farm with the portal's default name "Farm 1", regardless of the casing, is shown without a name ("Uw bedrijf") and starts as "Mijn Bedrijf" in the farm details step, which says it had no name of its own. The banner offering the import reads "Neem {naam} mee uit NMI Portal", or "Neem uw bedrijf mee uit NMI Portal" without a name. "Bedrijf importeren" starts a wizard with a step indicator (Gegevens, Importeren, Overzicht, Adviseurs).
  - In the first step (`/farm/create/:calendar/import-from-portal/details`) the user confirms the farm name from NMI Portal and adds the KvK number, with "Ophalen uit KvK" filling in the address and postcode from the Handelsregister (an address without a postcode clears the postcode), or the address and postcode by hand. The address and KvK number of NMI Portal are not used. The page looks the farm up again and goes back to the import page when it can't be imported. Above the button it says that a new farm is created and that a farm can be imported once. "Verder" goes on, not Enter in a field; opening the progress page in another way, such as from the history, goes back to this step. When the import fails, "Opnieuw proberen" returns to this step with the details still filled in, next to links to the farms and to support. The import steps are then requested from the legacy farm export service and run against the fdm-app database, with a real-time progress bar that names the phase. The import route `/api/portal-import/run` takes a JSON body with the farm details the user confirmed (name, KvK number, address and postcode) and the calendar year; these details replace the farm details of the legacy portal, and a request with invalid details imports nothing. When the import is done, its last event also lists the advisors of the legacy farm to invite (users by email address, without the user themselves; an owner there is suggested as advisor). The summary and the advisors are kept in sessionStorage for the next steps; the advisors only until the user invites them or skips that step.
  - The crops come from the BRP, not from NMI Portal: before the import, the BRP crop of every field is looked up for each year up to the calendar year, with its own phase in the progress bar ("Gewassen ophalen uit de BRP…"). A grassland of several years becomes one cultivation, and a winter crop is sown in the year before. Harvests, mowings and grazings are kept when they fit the BRP crop, and are otherwise reported as left out. A field without a BRP crop in a year gets no main cultivation, and when the lookup of a field fails, the import goes on and its summary says how many fields got no crop.
  - Before the import, the page `/farm/create/:calendar/import-from-portal/grassland` checks through `/api/portal-import/check` whether NMI Portal has mowings or grazings in a year in which the field was not grassland in the BRP. It asks per field and year whether it was grassland, with buttons to answer all at once. "Grasland" makes grassland the crop of that year, with the code from NMI Portal or temporary grassland; "Geen grasland" keeps the BRP crop and leaves the mowings and grazings out. Without anything to ask the import starts right away, unless BRP crops could not be looked up: then the page says for how many fields, and the user can look them up again or go on without. The answers go to `/api/portal-import/run` as `grassland`, a list of keys that don't reveal the identifiers of the export, and are kept for "Opnieuw proberen". The `portal_import_completed` event counts them (`grassland_confirmed`).
  - When NMI Portal has grazings without a number of animals, the same page asks once with how many animals the user grazed approximately. The number (`grazingCount`, 1 to 5000) is used for all these grazings; when the field stays empty, they are left out and the summary counts them. It is also kept for "Opnieuw proberen".
  - After the import, the overview step (`/farm/create/:b_id_farm/:calendar/import-overview`) shows the summary of what was imported and what was left out per kind (as a warning when something was left out), until the user closes it, and the farm per year in tabs, from its first year up to the calendar year. It opens on the first year with fields without a main cultivation. Each tab shows the number of fields without a main cultivation, or a check mark. The table lists the fields of the year, those without a main cultivation first, with their cultivations, the fertilizers applied and the number of measures; with several crops the main cultivation is labelled. For a field still without a main cultivation, "Hoofdteelt toevoegen" opens a dialog in the overview. Choosing a crop fills in its default sowing and end dates for that year, fitted between the crops before and after it.
  - In the last step (`/farm/create/:b_id_farm/:calendar/import-advisors`) the user invites the advisors of the farm in NMI Portal, selected (at most 50 at once) and each with the role they had there (owner becomes advisor), which the user can change; each row says what the role may do. Users without an account get an email to sign up. Every user can also give the BodemUp organization (slug `bodemup`) access, as participants of that project do. BodemUp gets its default farm role, or researcher when it has none; the option names that role and what it may do. It is unchecked and only shown when the organization exists and has such a role. The form sends the role it showed: when BodemUp's role changed since, or it can no longer get one, BodemUp is not invited and the page says so. "Uitnodigen en voltooien" invites them one by one and goes to the farm. When not every invitation went out, the page says that the farm is ready and how many invitations were sent, moves the focus to that heading, and lists the advisors in two groups: invited but without an email (the invitation stays pending), and not invited, with the reason, such as the hourly invitation limit. When some can be tried again now, "{n} adviseur(s) opnieuw uitnodigen" shows the form again with those advisors and the roles the user chose; after the hourly limit the page says to try again in an hour instead. When 50 advisors are checked, the other checkboxes are disabled and a warning says the maximum is reached. Unexpected errors are reported with their messages only, without email addresses. "Overslaan" goes to the farm without inviting anyone, and "Terug naar het overzicht" to the previous step. The advisors are removed from sessionStorage once the invitations went out or the step was skipped, not when the request failed; after failed invitations only those that can be tried again stay, until the user leaves the step. When the browser can't read sessionStorage, the import steps show their content without the stored data instead of waiting. The export service doesn't export a farm again once it was imported, so in another browser tab the page says that the advisors are no longer available there and links to the access settings.
  - The invitation of a user or organization to a farm (the access step of farm creation, the farm's access settings and the advisors step) shares one function, `inviteToFarm`. When the address of a registered user is marked inactive, it now cancels the pending invitation; before, it tried to revoke a role the user didn't have yet, so the invitation stayed. When the email can't be sent for another reason, the invitation stays pending and the access pages say that the email was not sent and that inviting again sends it again, instead of reporting success.
  - After a successful import, the legacy farm is claimed for the new farm, so it is not offered again. The import page looks the farm up before it starts, so a farm that was already imported can't be imported again. While an import of a user runs, a second one of the same user is refused, so a reload or a second tab doesn't import the farm twice. This guard is kept per server process.
  - If no legacy farm is found, the lookup fails or the farm was imported before, the page says so and offers the next step: create a farm, search again or open the imported farm. The user can also open a new support ticket pre-filled with the reason and, when known, the farm name. `/support/new` accepts a `message` search parameter for this message; it is masked in analytics and error reports.
  - The buttons to go on stay in view at the bottom of the screen in every step of the import, also on a long page.
  - The import pages have the header, breadcrumb, page title ("Importeren uit NMI Portal") and help link of the other farm creation pages; the overview and advisors steps keep "Importeren uit NMI Portal" in the breadcrumb.
  - PostHog events for a funnel of the import, without names, email addresses or legacy identifiers: `portal_import_lookup` (`source` `offer` or `page`, the result, and for a farm that can be imported its number of years and counts), `portal_import_started` (whether a KvK number, address and postcode were given), `portal_import_completed` (per kind the numbers imported and left out, the duration, the fields whose BRP crops could not be looked up, the fields and years with mowings or grazings but no grassland, the number of advisors to invite and whether the name was changed; grouped by farm) and `portal_import_failed` (the stage and an error code). The advisors step captures `portal_import_advisors_invited` (the numbers of advisors suggested, selected, invited and failed, and whether BodemUp was invited) or `portal_import_advisors_skipped` (the number suggested).
  - When the Teeltassistent (on the farm dashboard) gives a field the same crop without a default end date (`b_lu_harvestable` not `once`, such as grassland) that the field grew until the year before or earlier in the year, with no other cultivation after it, it lets that cultivation run on without an end date instead of adding a second one. Crops that are harvested once, such as asparagus, still get a cultivation per year. The `cultivation_added` event gets the property `continued`. The first year of an imported farm counts a cultivation sown after 15 July for the next year, in which it can be the main cultivation.
  - `acceptCultivationSuggestions` also returns the fields that got their suggestion (`acceptedBIds`), so the accept action of the farm dashboard returns them too.

  To enable the portal import feature

  - Set `LEGACY_SERVICE_BASE_URL` to enable the import. Without it, the offers are hidden and the import routes return 404.
  - You may also set `LEGACY_SERVICE_ID_TOKEN` to a testing Cloud Run ID token if you want to test the Cloud Run setup locally.
  - The `portal-import` PostHog feature flag can switch the import off per user: when it is off for the logged-in user, the offers are hidden. Without PostHog, before the flags have loaded, or when the flag is not set, they show. The server checks the same flag when looking up and importing a farm, so users with the flag off also can't use the import by opening its pages directly; these say that the import is not available for their account.
  - Running the import steps and claiming are not gated by the flag. Once the export has been requested with the flag on, switching the flag off doesn't stop the import into the database or the attempt to claim the legacy farm afterwards, so the user can't import it again when the feature is enabled later. A claim that fails is reported, and the import is kept. If the flag is off before the export is requested, nothing is imported.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec) Thanks [@SvenVw](https://github.com/SvenVw)! - Give an organization a report without giving it access to the farm: a report reaches an organization only when the farm owner submits it for a data request of that organization. On "Rapporten" the column "Ingediend bij" shows where a report is submitted; a submitted report cannot be deleted until it is withdrawn. The owners and admins of the organization get an e-mail. Organizations get their own "Rapporten" page with the reports farms submitted to them, filtered by report type, year and group, where members view the PDF and download the PDF or JSON; withdrawn and replaced reports stay listed without content. A farm that submitted a report can be put in a group. "Toegang" sums up the shared reports with a link to "Rapporten", and the manual chapters "Rapporten" and "Samenwerken" open with a comparison of the two.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae) Thanks [@SvenVw](https://github.com/SvenVw)! - "Bemestingsplan" becomes "Rapporten": a page in the farm sidebar and on the farm dashboard where you generate a report per year, such as the bemestingsplan, and download it as PDF and JSON. Existing fertilizer plans are listed there; old links to the bemestingsplan pages, downloads and the manual chapter keep working.

- [#1077](https://github.com/nmi-agro/fdm/pull/1077) [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c) Thanks [@SvenVw](https://github.com/SvenVw)! - "Dieren ophalen bij RVO": fetch the cattle, sheep, goats and horses of a farm from I&R, compare them with the animals on the farm, link counted animals to their life numbers, and save the choices at once. A progress bar counts the animals while their details are requested. A first import over counted animals shows a summary per animal category, with the animals one by one behind "Details per dier". With the import on, "Melkvee toevoegen" starts from RVO ("Ophalen bij RVO" preselected, "Zelf een koppel invoeren" as the other choice) and the empty Melkvee overview offers RVO first. The screen is behind the feature flag `rvo-animal-import`, which is off by default. Maintenance of I&R pauses fetching animals: the `rvo_maintenance` flag takes the service `ienr` (or `I&R`) in a window's `services`, and the page then shows the maintenance instead of fetching, as the fields import does for `edicrop`. The review is built for farms with hundreds of animals: a status bar says what saving does and links to the first new animal without a koppel, the list of animals can be searched by life or work number, filtered by category and shows 100 animals at a time, the save dialog lists the new koppels with their number of animals, a farm that equals RVO gets one message with "Klaar", fetching shows the time left, and leaving the page before saving asks first. On a phone the review shows each animal as a card and the "Vee" list shows each animal on two lines, with the column headings as sort buttons; buttons on koppel cards and in these lists are larger on touch screens. The animal page shows the coat colour of cattle and equines, which can be chosen from the colours RVO accepts today for the species (the import compares it with RVO too), and the life number of the mother, with a link to her page when she is on the farm, its arrival and how it arrived, and when it was added to the app and last changed; for an animal with a life number it notes that changes show up as differences with RVO. The animal list ("Vee") sorts by koppel and work number, sorts by any column, finds life numbers with or without spaces, shows the animals that left in the year ("Afgevoerd in"), and keeps its koppel filter and search when you return from an animal. Koppel cards with animals with a life number show their number without − and +. New koppels are named after their category, also in "Koppel toevoegen", where a farm that already has animals with a life number may leave the number of animals empty for an empty koppel. The Weidemelk tile shows only on farms with dairy cows. The livestock and grazing screens address the user as "u". Koppels on Melkvee, Vee and the import follow the order of the RVO animal categories (100 first). The arrival and departure methods follow I&R ("Aangevoerd" and "Afgevoerd" replace "Aangekocht" and "Verkocht").

### Patch Changes

- [#1082](https://github.com/nmi-agro/fdm/pull/1082) [`a538305`](https://github.com/nmi-agro/fdm/commit/a538305a1991b89a301e4f9c95eaa0255c177859) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - - The soil status of fields when adding fields (measured, estimated or missing) now comes from `getSoilStatus` in fdm-calculator, so the app and the reports use the same rule.
  - The "BedrijfsBodemWaterPlan" is offered as a report type under "Rapporten", with a description of what it contains when a farm shares or submits it. It has its own cover photo and logo. When its soil scores are temporarily unavailable, generating it shows a message instead of an error page. The report-type menu is wide enough for the longer name and says in one line what each report shows.
  - "Rapporten": the button reads "Bezig met genereren…" while a report is being made; the "Verouderd" and "Onbekend" badges explain themselves in a popover that opens on hover, on a tap and with the keyboard; the list of what a BBWP contains says that it holds all measures, with the number and area of the fields per measure and the dates per field; and keyboard users can reach the reason why a submitted report cannot be deleted.

- [#1089](https://github.com/nmi-agro/fdm/pull/1089) [`37cb7bb`](https://github.com/nmi-agro/fdm/commit/37cb7bb1fc338eef3a5e939d53655f084e738870) Thanks [@SvenVw](https://github.com/SvenVw)! - The BodemConditieScore now scores organic matter and pH of grassland that was sown in an earlier year as grassland instead of arable land. The crop plan behind the pH score covers the last five years. The organic matter score, the pH score and the total score of existing assessments can change.

- [#1011](https://github.com/nmi-agro/fdm/pull/1011) [`18152d3`](https://github.com/nmi-agro/fdm/commit/18152d3a843d90ef5b05449619109c265009fcab) Thanks [@SvenVw](https://github.com/SvenVw)! - Date pickers without a date now open on the current month in the chosen calendar year instead of on January, so a date in spring or summer no longer takes many clicks on "Ga naar volgende maand". The date picker on the cultivation forms and the organic certification settings now has Dutch labels for its buttons and dropdowns, like the other date pickers.

  The "Ophalen uit KvK" button stays clickable while the KvK number is incomplete; a click then shows that a KvK number has 8 digits, instead of doing nothing. In the field overview, a year in the crop history with a cultivation registered in the app opens the field in that year; BRP years no longer change colour on hover, because they are not links.

- [#1067](https://github.com/nmi-agro/fdm/pull/1067) [`08081e5`](https://github.com/nmi-agro/fdm/commit/08081e59a882b752aef47bc6a8b7ecaaa5258194) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Keep the "Gewas toevoegen" dialog open when a crop cannot be saved. Adding a crop that the field already has with the same sowing date now shows the reason at the crop field, instead of closing the dialog without a message. Adding a crop on the timeline shows the same reason instead of a general error with an error code.

- [#1070](https://github.com/nmi-agro/fdm/pull/1070) [`042fd12`](https://github.com/nmi-agro/fdm/commit/042fd1242d3f72508cecfecc9a201c1f122f3612) Thanks [@SvenVw](https://github.com/SvenVw)! - Links to the farm dashboard (the sidebar, the breadcrumb, the farm list and "Terug naar bedrijf") now carry the selected year, so the dashboard opens in that year at once instead of first showing the current year and then switching.

- [#1070](https://github.com/nmi-agro/fdm/pull/1070) [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558) Thanks [@SvenVw](https://github.com/SvenVw)! - The maximum number of database connections per instance can be set with `POSTGRES_POOL_MAX` (default 10, as before; a value that is not a positive whole number keeps the default). Idle connections close after 30 seconds.

- [#1013](https://github.com/nmi-agro/fdm/pull/1013) [`3d53291`](https://github.com/nmi-agro/fdm/commit/3d53291fa7ab30ea9e9674d10254a2e4286d7e57) Thanks [@SvenVw](https://github.com/SvenVw)! - The farm dashboard loads faster: it reads the farm, its fields and cultivations, the farm list and the write permission at the same time instead of one after another.

- [#1086](https://github.com/nmi-agro/fdm/pull/1086) [`daf0a1f`](https://github.com/nmi-agro/fdm/commit/daf0a1f88d729ecaac35cc8af98cd5c2a0614778) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Invalid form input now answers with status 400 and a message that the input is invalid, keeps the field issues as `validationErrors`, and is no longer reported as an unexpected error.

- [#1059](https://github.com/nmi-agro/fdm/pull/1059) [`4721615`](https://github.com/nmi-agro/fdm/commit/4721615dcaaa32e020a5ed3821cf90c265b47883) Thanks [@SvenVw](https://github.com/SvenVw)! - Update `framer-motion` to version 15.

- [#1008](https://github.com/nmi-agro/fdm/pull/1008) [`4c5cb4d`](https://github.com/nmi-agro/fdm/commit/4c5cb4dfad7df337a2e1768f944d574756409bc3) Thanks [@SvenVw](https://github.com/SvenVw)! - Gerrit uses Gemini 4 Hydrogen and makes a plan faster and cheaper: the plan is taken from Gerrit's last calculation instead of being written out again, and the farm data (crop guide, nutrient advice, norms and fertilizers) is fetched in advance for both the questions and the plan. For grassland with cuts of known yield, Gerrit uses the advice per cut for the matching cut weight. The cut weight of a harvest is now classified by `classifyYieldClass` from `@nmi-agro/fdm-calculator`. The server now chooses the model: the Gerrit routes ignore the `geminiModel` request parameter, so a user can't pick a more expensive model. The clarify and plan runs of one attempt share a PostHog AI session, with properties to compare runs. Remove the unused `@langchain/google-genai` dependency.

- [#1014](https://github.com/nmi-agro/fdm/pull/1014) [`93db20d`](https://github.com/nmi-agro/fdm/commit/93db20d673359a0bec20998443c9a80d5009dddd) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - The grazing planner and the strip calculation use the same grass intake as the nitrogen, phosphate and organic matter balances instead of 1 kg DM per grazing hour: for dairy cows the rule of the KringloopWijzer, 1 kg DM per hour in the first 2 hours and 0.75 kg DM per further hour, at most 15.5 kg DM a day (Rekenregels van de KringloopWijzer 2026, Wageningen Research report WPR-1591). The manual on grazing explains the value, the choice and its range in the sources. Recording a grazing on days when the field has no grassland now shows a clear message instead of a general error.

- [#1019](https://github.com/nmi-agro/fdm/pull/1019) [`475592f`](https://github.com/nmi-agro/fdm/commit/475592f9549d7d7e9fa295764c9191b69a15d11d) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Show grazing in the nitrogen balance. On a farm or field with grazing, the chart gets a colour for grazing in the supply (manure dropped on pasture), the removal (grass eaten) and the ammonia emission, in the light green of grazing in the grazing calendar; harvests now have the dark green of mowing, and crop residues on a field the pink they already had on a farm, and the details of a field list each grazing with its period under supply, removal, ammonia and nitrous oxide. The manual chapters on balances and on the nitrogen balance describe grazing, with values of the KringloopWijzer per animal category (national values of CBS for dairy cattle), the N content of fresh grass of the KringloopWijzer, and a working coefficient of 15 % for manure dropped during grazing (pasture manure) with effective nitrogen. The chapter on the nitrogen balance now counts moerige klei as peat for the nitrous oxide emission and the nitrate leaching.

- [#1038](https://github.com/nmi-agro/fdm/pull/1038) [`5b87f18`](https://github.com/nmi-agro/fdm/commit/5b87f189f02ce728e631a9f984395100d43b0bd1) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Show how the grazing terms of a field were calculated on the nitrogen, phosphate and organic matter balance pages of a grazed field. Below the terms, a visible line says how many grazings are left out of the balance. Under "Aandachtspunten beweiding" are the grazings that were skipped (for example without hours on pasture or without an animal category) and grazings where the animals ate more grass than was estimated on offer, with links to the pages where a point can be resolved: the grazing or the herds. The manual chapter on balances describes it. The manual on the nitrogen balance explains the grass intake of dairy cows (as the Rekenregels van de KringloopWijzer 2026, WPR-1591, count it: 1 kg DM per hour in the first 2 hours on pasture and 0.75 kg DM per further hour, at most 15.5 kg DM a day) and that the manure of dairy cows counts at most 20 hours on pasture a day, as in the KringloopWijzer.

- [#1027](https://github.com/nmi-agro/fdm/pull/1027) [`601871d`](https://github.com/nmi-agro/fdm/commit/601871ddea744f17120a07088f32773a8d3a698b) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Show grazing in the phosphate and organic matter balances. On a farm or field with grazing, the phosphate chart gets a colour for grazing in the supply (manure dropped on pasture) and the removal (grass eaten), in the light green of grazing in the grazing calendar, with harvests in the dark green of mowing and crop residues in pink, as in the nitrogen chart, and the details of a field list each grazing with its period; the organic matter details list the supply by grazing per grazing. The field dashboard and the plan metrics read the grazing data once for all their balances. The link to the fertilizer applications in the organic matter details now opens the page of the right farm. The manual chapters on balances, the phosphate balance and the organic matter balance describe grazing.

- [#1009](https://github.com/nmi-agro/fdm/pull/1009) [`7699fdc`](https://github.com/nmi-agro/fdm/commit/7699fdcd96603f09674274b7c10f93b1e4e9f8f9) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve keyboard and screen-reader use: add a "Naar de inhoud" skip link, show a focus ring on the organization, balance and field dropdowns in the header, give icon-only buttons (delete BodemConditieScore, clear tags, edit and delete measures, revoke API key) a label for screen readers, and translate the remaining English screen-reader text and pagination labels to Dutch.

- [#1067](https://github.com/nmi-agro/fdm/pull/1067) [`fec6e41`](https://github.com/nmi-agro/fdm/commit/fec6e414c80942f2976a386d6b9178af66e73991) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - "Cultivation already exists" errors from fdm-core are now shown inline in the cultivation form and the timeline cultivation sheet, as "Dit gewas is al toegevoegd met deze zaaidatum", below the cultivation code combobox. Previously it showed the generic action error toast (Er is helaas iets misgegaan...).

- [#1063](https://github.com/nmi-agro/fdm/pull/1063) [`585e5e2`](https://github.com/nmi-agro/fdm/commit/585e5e2967368ed2f1029b5f91c253d278d1e2ff) Thanks [@SvenVw](https://github.com/SvenVw)! - At most one sign-in email goes to an address per 2 minutes, however it is requested, counted per address, so users on one network don't block each other. Signing in again within that time sends no new email and says that a code was just sent, which stays valid. After a resend on "Controleer je e-mail inbox", the resend link counts down the time left before another code can be sent, instead of a fixed 30 seconds.

- [#1055](https://github.com/nmi-agro/fdm/pull/1055) [`fb27a2a`](https://github.com/nmi-agro/fdm/commit/fb27a2a7df40906e2454b78d43e414a4b5a9644a) Thanks [@SvenVw](https://github.com/SvenVw)! - A server error during sign-in with the emailed code now shows "Er is iets misgegaan. Probeer het opnieuw of vraag een nieuwe code aan." on the form, so the user can try again, instead of the error page. The failure is now reported, with its status and better-auth's error code, but without the error message, the sign-in code, request headers or e-mail address.

  A 5xx response that a loader or action returns, instead of throws, is now reported to Sentry once. Errors that were already reported are not reported again, and 4xx responses, such as a denied permission or invalid input, are still not reported. Neither are 502, 503 and 504, which mean that another service is down or slow.

  Failed soil and BCS image uploads are now reported with their error. A soil image upload without write access answers 403 instead of 500.

- [#1095](https://github.com/nmi-agro/fdm/pull/1095) [`cfeb07f`](https://github.com/nmi-agro/fdm/commit/cfeb07ff75cdd7a09ab811fdf51935588c915692) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Signing out, or signing in as another user, now resets the open tabs of the browser, so they no longer show the previous user's data. Signing out also clears the browser's cache of the app. Signing out in the browser now also completes when better-auth responds with an error, and that error is reported.

- [#1046](https://github.com/nmi-agro/fdm/pull/1046) [`786e8ef`](https://github.com/nmi-agro/fdm/commit/786e8ef9bf60212059833ebcdc539a46862fdb3b) Thanks [@SvenVw](https://github.com/SvenVw)! - Soil analyses for zones of a field that were sampled in different years, up to four years apart, are now combined into one value per parameter. This affects the soil page, the nutrient advice, the norms, the balances and BLN3. The manual pages "Bodemanalyse" and "BLN3-bodemkwaliteit" describe the new rule.

- [#1085](https://github.com/nmi-agro/fdm/pull/1085) [`82314f7`](https://github.com/nmi-agro/fdm/commit/82314f71aa4f45976038ff04b903fc151be1d332) Thanks [@SvenVw](https://github.com/SvenVw)! - Opening a farm page with a year outside the supported range in its URL, such as `/farm/:b_id_farm/2019/atlas/fields`, shows "page unavailable" instead of the unexpected-error page, and is no longer reported as a server error.

- [#1078](https://github.com/nmi-agro/fdm/pull/1078) [`0657b96`](https://github.com/nmi-agro/fdm/commit/0657b96fd3ad4e2bc32c0a91b633962ae91a2519) Thanks [@SvenVw](https://github.com/SvenVw)! - Update the user guide for the drainage endpoints of the API and the drainage limitation of the AI assistants.
- Updated dependencies [[`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47), [`5005de1`](https://github.com/nmi-agro/fdm/commit/5005de1df2d4c8f16761175435bf77642ca7a8e0), [`387d4fc`](https://github.com/nmi-agro/fdm/commit/387d4fc4082db155dbc2e80e7247bd19527d6772), [`a538305`](https://github.com/nmi-agro/fdm/commit/a538305a1991b89a301e4f9c95eaa0255c177859), [`f6cb9bb`](https://github.com/nmi-agro/fdm/commit/f6cb9bb953fd0cf82eedb6d1b7f716915fdeab40), [`37cb7bb`](https://github.com/nmi-agro/fdm/commit/37cb7bb1fc338eef3a5e939d53655f084e738870), [`d4890cd`](https://github.com/nmi-agro/fdm/commit/d4890cd06bc5f4000464994bbccf70fb4ebf5e11), [`5005de1`](https://github.com/nmi-agro/fdm/commit/5005de1df2d4c8f16761175435bf77642ca7a8e0), [`0d23637`](https://github.com/nmi-agro/fdm/commit/0d236372ad905b6d87949a03b787f2f2520d4938), [`6178520`](https://github.com/nmi-agro/fdm/commit/61785201468a701627911a1b0dd0dcef573b7102), [`435e62e`](https://github.com/nmi-agro/fdm/commit/435e62e410c6d391d695f91d2e0cab6515dac324), [`435e62e`](https://github.com/nmi-agro/fdm/commit/435e62e410c6d391d695f91d2e0cab6515dac324), [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558), [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a), [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a), [`b4898ca`](https://github.com/nmi-agro/fdm/commit/b4898ca598769868424c730016eff9f84c65c2c2), [`af1b4b1`](https://github.com/nmi-agro/fdm/commit/af1b4b1984138d0fc7d7afd47bd012f43d09cd05), [`4c5cb4d`](https://github.com/nmi-agro/fdm/commit/4c5cb4dfad7df337a2e1768f944d574756409bc3), [`ad0c7e7`](https://github.com/nmi-agro/fdm/commit/ad0c7e73d769f8cfb0233bb8c2aa8bb590869de6), [`9b17d28`](https://github.com/nmi-agro/fdm/commit/9b17d287b051abc89e8c86bd0a713e3c7c3a57d0), [`465977d`](https://github.com/nmi-agro/fdm/commit/465977d08e4c75ea40c952ed00370ef127ba6510), [`475592f`](https://github.com/nmi-agro/fdm/commit/475592f9549d7d7e9fa295764c9191b69a15d11d), [`601871d`](https://github.com/nmi-agro/fdm/commit/601871ddea744f17120a07088f32773a8d3a698b), [`2d4c2db`](https://github.com/nmi-agro/fdm/commit/2d4c2db928fdce2004de8d7527d7debff8311265), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`419ab7c`](https://github.com/nmi-agro/fdm/commit/419ab7ca7d25c745d1c7ae74871b726f5e225112), [`585e5e2`](https://github.com/nmi-agro/fdm/commit/585e5e2967368ed2f1029b5f91c253d278d1e2ff), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e4494f4`](https://github.com/nmi-agro/fdm/commit/e4494f4345a445df07652ffd9c3d36e00ff30a68), [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a), [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a), [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`dd804a7`](https://github.com/nmi-agro/fdm/commit/dd804a76f6744c936ce00f539f774ac148c2b71d), [`7371de4`](https://github.com/nmi-agro/fdm/commit/7371de44ac9c05508bdfb04582a26ba2d12a9e0b), [`59e0ba6`](https://github.com/nmi-agro/fdm/commit/59e0ba6da56fcb310c57d09ab24b0c507dc0ad6d), [`370c0c2`](https://github.com/nmi-agro/fdm/commit/370c0c2017285e1426cd62abf856e8c4c26a5bc1), [`cca4470`](https://github.com/nmi-agro/fdm/commit/cca447014df2b94f0e5c8b7d0e4090457a50c8f7), [`ea80c39`](https://github.com/nmi-agro/fdm/commit/ea80c39456463b407ed538b529cc592e159e0c19), [`dbf5027`](https://github.com/nmi-agro/fdm/commit/dbf50270d9511068b91e9bd48ff75fc45913cf0d), [`53532db`](https://github.com/nmi-agro/fdm/commit/53532db7898566cb12b5f2805d3f91f6ad30c25d), [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec), [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae), [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`786e8ef`](https://github.com/nmi-agro/fdm/commit/786e8ef9bf60212059833ebcdc539a46862fdb3b), [`c403437`](https://github.com/nmi-agro/fdm/commit/c40343769a25986a31e0e5b3061c028c5269990b), [`de57bd0`](https://github.com/nmi-agro/fdm/commit/de57bd0c90137b8ab979f91f7bbe4420a3496261), [`2f02e84`](https://github.com/nmi-agro/fdm/commit/2f02e84e9e9be78fe9b1748d0dee97784bece81f)]:
  - @nmi-agro/fdm-core@0.42.0
  - @nmi-agro/fdm-agents@0.8.0
  - @nmi-agro/fdm-calculator@0.23.0
  - @nmi-agro/fdm-reports@0.2.0
  - @nmi-agro/fdm-portal-import@0.2.0
  - @nmi-agro/fdm-data@0.27.0
  - @nmi-agro/fdm-otel@0.1.0
  - @nmi-agro/fdm-rvo@0.8.0

## 0.42.9

### Patch Changes

- [#1069](https://github.com/nmi-agro/fdm/pull/1069) [`46eb285`](https://github.com/nmi-agro/fdm/commit/46eb285f1c7829ec33fbc3581b65205d3dd2d31f) Thanks [@SvenVw](https://github.com/SvenVw)! - Pause fetching fields from RVO during maintenance of EDI-Crop. The `rvo_maintenance` PostHog feature flag turns the pause on; its optional JSON payload is a list of maintenance windows, each with the RVO `services` it covers (such as `edicrop`), a `start` and `end` (ISO 8601 date-times with a UTC offset) and an extra `message`, so each RVO service can get its own window. Before a window the RVO import pages announce the maintenance; during it they explain why and disable "Verbinden met RVO", also for new farms. Without PostHog, fetching fields stays available.

## 0.42.8

### Patch Changes

- [#1057](https://github.com/nmi-agro/fdm/pull/1057) [`d7dc2fb`](https://github.com/nmi-agro/fdm/commit/d7dc2fb4096c97f57f53a01cf1252d9ea746d2dc) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix the layout of the "Gewasresten achterlaten" checkbox on the cultivation details card: the checkbox has its normal size again and its label no longer overlaps the "Variëteit" field. Also fix the spelling of the "Geen variëteiten beschikbaar" placeholder.

## 0.42.7

### Patch Changes

- [#1051](https://github.com/nmi-agro/fdm/pull/1051) [`71572a0`](https://github.com/nmi-agro/fdm/commit/71572a0039a680f35601472877ab810ce1013d1a) Thanks [@SvenVw](https://github.com/SvenVw)! - The Docker image now installs the pnpm version pinned in `packageManager` instead of the latest release.

## 0.42.6

### Patch Changes

- [#1048](https://github.com/nmi-agro/fdm/pull/1048) [`02eedb8`](https://github.com/nmi-agro/fdm/commit/02eedb80f5e4f8c8fe59e787bdbe90e53ac12a30) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix importing fields from RVO with eHerkenning: requesting the fields failed with "fetch failed" since RVO moved its EDI-Crop webservices to new URLs.
- Updated dependencies [[`02eedb8`](https://github.com/nmi-agro/fdm/commit/02eedb80f5e4f8c8fe59e787bdbe90e53ac12a30)]:
  - @nmi-agro/fdm-rvo@0.7.2

## 0.42.5

### Patch Changes

- [#1043](https://github.com/nmi-agro/fdm/pull/1043) [`3b6c7c6`](https://github.com/nmi-agro/fdm/commit/3b6c7c684f26b86c116986ac75f6a136493b47ca) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix the row menu on the fields overview, which showed the error page when opened. Dropdown menu labels are now placed inside a menu group, as Base UI requires; this also fixes the column pickers of the nutrient advice overview and the bulk fertilizer application table, and the sort and tag menus in the helpdesk.

## 0.42.4

### Patch Changes

- [#1030](https://github.com/nmi-agro/fdm/pull/1030) [`6a442ff`](https://github.com/nmi-agro/fdm/commit/6a442fffd0fa5a104a46b7566f5bd53908ddd659) Thanks [@SvenVw](https://github.com/SvenVw)! - The phosphate balance now counts the phosphate removal with harvests and crop residues from the default phosphate contents of the crops, also when `NMI_API_KEY` is not set. The startup warning for a missing `NMI_API_KEY` now only mentions the measures catalogue.
- Updated dependencies [[`6a442ff`](https://github.com/nmi-agro/fdm/commit/6a442fffd0fa5a104a46b7566f5bd53908ddd659), [`6a442ff`](https://github.com/nmi-agro/fdm/commit/6a442fffd0fa5a104a46b7566f5bd53908ddd659)]:
  - @nmi-agro/fdm-data@0.26.1
  - @nmi-agro/fdm-core@0.41.1
  - @nmi-agro/fdm-agents@0.7.3

## 0.42.3

### Patch Changes

- Updated dependencies [[`95f1871`](https://github.com/nmi-agro/fdm/commit/95f1871a72bfb43b8b0d904065706207327a1f8c)]:
  - @nmi-agro/fdm-agents@0.7.3

## 0.42.2

### Patch Changes

- [#1021](https://github.com/nmi-agro/fdm/pull/1021) [`6da9954`](https://github.com/nmi-agro/fdm/commit/6da99541504342aeccb0b83400f4ac77e5a6f77b) Thanks [@SvenVw](https://github.com/SvenVw)! - The warm-up of the calculation cache, which the farm dashboard starts after it has rendered, now only runs when the PostHog feature flag `farm-warmup` is on. Without the flag, or without PostHog, it is off. The warm-up runs the calculations inside the web server, where it slowed down the page requests of other users; the flag lets it be switched off and on again without a deploy. With the warm-up off, the calculation pages calculate their results on their first visit, as before.

  Fix the `MaxListenersExceededWarning` ("11 close listeners added to [ServerResponse]") that the server logged for every analytics request under `/ingest`. The PostHog proxy now writes the response with a single `close` listener instead of `stream.pipeline`, which added seven and, together with the listeners of the Sentry instrumentation, exceeded Node's limit of 10. It was not a memory leak: the listeners belonged to one response and were released with it.

## 0.42.1

### Patch Changes

- [#993](https://github.com/nmi-agro/fdm/pull/993) [`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb) Thanks [@SvenVw](https://github.com/SvenVw)! - Only offer herds an animal can move to. The "Doelkoppel" list on the animal page and in "Dieren verplaatsen" on a herd card shows only herds of the same category or of a next life stage that the sex of the animals allows. The form says when animals of unknown sex get a sex by the move, and when there is no herd to move to. A rejected move shows a Dutch warning, and the "Melkvee" chapter of the manual explains the rules.

- [#993](https://github.com/nmi-agro/fdm/pull/993) [`8aa28f4`](https://github.com/nmi-agro/fdm/commit/8aa28f4fee9019b8d1b0eff1ae1bc2fa56cfb014) Thanks [@SvenVw](https://github.com/SvenVw)! - Show the tabs under "Voor ontwikkelaars en lokale modellen" on the "AI-assistenten" page above their instructions instead of beside them, so the tab names and the code examples are readable again. The environment variable for the API key in the examples on that page and in the manual is now named after the application (for example `MY_APP_API_KEY`) instead of `FDM_API_KEY`; a name that starts with a digit gets a leading underscore, so it stays a valid shell variable name.
- Updated dependencies [[`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb), [`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb)]:
  - @nmi-agro/fdm-core@0.41.0
  - @nmi-agro/fdm-data@0.26.0
  - @nmi-agro/fdm-agents@0.7.2
  - @nmi-agro/fdm-calculator@0.22.1
  - @nmi-agro/fdm-reports@0.1.2
  - @nmi-agro/fdm-rvo@0.7.1

## 0.42.0

### Minor Changes

- [#995](https://github.com/nmi-agro/fdm/pull/995) [`ee0d090`](https://github.com/nmi-agro/fdm/commit/ee0d090c4d59719fbf67d92ad6d01eed9ac65617) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Now herds can only have the grazing animal categories, so for example you can't add a herd of swine. Client requests to add herds of other categories are rejected with a 400.

### Patch Changes

- [#995](https://github.com/nmi-agro/fdm/pull/995) [`ee0d090`](https://github.com/nmi-agro/fdm/commit/ee0d090c4d59719fbf67d92ad6d01eed9ac65617) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixed the animal categories not being displayed properly on the herd category dropdown.

## 0.41.0

### Minor Changes

- [#988](https://github.com/nmi-agro/fdm/pull/988) [`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072) Thanks [@SvenVw](https://github.com/SvenVw)! - Show the usage norms (gebruiksruimte) and use Gerrit for 2027. The 2027 norms are provisional: a copy of the 2026 norms until RVO publishes the 2027 tables. A field's norms for 2027 no longer fall back to the 2025 rules, and Gerrit no longer falls back to 2025 for an unsupported year.

  A plan that Gerrit generated is discarded when you switch to another year or farm, so it can no longer be accepted for a year it was not made for. Before, accepting such a plan replaced the fertilizer applications of the new year with those of the plan.

### Patch Changes

- Updated dependencies [[`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072), [`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072), [`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072)]:
  - @nmi-agro/fdm-agents@0.7.1
  - @nmi-agro/fdm-calculator@0.22.0
  - @nmi-agro/fdm-reports@0.1.1

## 0.40.0

### Minor Changes

- [#957](https://github.com/nmi-agro/fdm/pull/957) [`5f49cad`](https://github.com/nmi-agro/fdm/commit/5f49cad1db14554e56e9c514a23e57616f555c20) Thanks [@SvenVw](https://github.com/SvenVw)! - The Atlas "Hoogtekaart" now draws the AHN4 elevation with deck.gl-raster instead of a forked COG protocol. The colour scale follows the 2nd to 98th percentile of the elevation in view, so small height differences within a field stand out. The hover value no longer sends a request, and the field outlines are white dotted, as in the other thematic atlas layers.

- [#926](https://github.com/nmi-agro/fdm/pull/926) [`5e9629c`](https://github.com/nmi-agro/fdm/commit/5e9629c3d6cc36440726a505135735752ea55a95) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Migrate the user interface components of fdm-app from Radix UI to Base UI, which is better maintained. Menus, dialogs, selects, comboboxes, popovers and other controls look and behave slightly differently, and the crop, fertilizer and soil analysis forms get searchable select fields. Tailwind class names are now merged with the `cn` package instead of `clsx` and `tailwind-merge`. The design notes describe Base UI instead of Radix UI.

- [#736](https://github.com/nmi-agro/fdm/pull/736) [`5199d9c`](https://github.com/nmi-agro/fdm/commit/5199d9c4773f8b40800d901da3608807c693f9ca) Thanks [@SvenVw](https://github.com/SvenVw)! - Add dairy grazing and livestock interfaces:

  - **Melkvee overview** (`/livestock`): key figures (animals and GVE, grazing days, Weidemelk progress, grazing platform with its GVE/ha), the grazing of the last and the coming week per field with the planned grazing, and the herd cards with their count steppers (a count that was changed elsewhere in the meantime is not applied; the page asks to reload). A herd card shows "Loopt nu op …" for the whole last day of a grazing, also for a grazing of one day. Outside the grazing season the overview says so instead of showing an empty week. Add a grazing, an animal or a herd straight from the page. Also add a first-herd form (`/livestock/new`), a Vee page (`/livestock/animals`) with first the herds and their actions (count, rename, move animals, remove, add a herd) and then all animals, sorted by work number and searchable on every column and an animal page (`/livestock/animal/:l_id_animal`) with herd reassignment and departure. In "Dier toevoegen" and on the animal page, a Dutch levensnummer of a cattle animal fills in the werknummer (the 4 digits before the last digit), unless a werknummer of your own was typed; an invalid levensnummer is pointed out before saving, and an empty levensnummer removes it.
  - **Beweidingskalender** (`/livestock/grazing`, with the planner and insights under it): Add a calendar of the grassland fields with every day of the grazing season (1 March to 31 October), scrolling sideways on smaller screens. Grazing is green, a planned grazing hatched, mowing dark green, and a fertilizer application is a dot in the colour of its fertilizer badge (brown for manure, blue for mineral fertilizer). The Atlas layer, the field grazing page and the overview use the same colours. Grazed fields come first, then the largest fields. A click on an empty day adds a grazing, dragging adds a longer period, and a click on a day with a grazing, mowing or fertilizer application opens it; when a day has more than one, a short list asks which one to open. Hovering or focusing a day shows its date, field and use in a tooltip. With the keyboard, Tab (or "ga naar vandaag in de kalender") puts the focus on today, the arrow keys move between days and fields, Enter opens a day and Shift with an arrow selects several days. A right click offers to open what is recorded on that day, or to add a grazing, a mowing or a fertilizer application there. Mowing and fertilizing use the forms of the Tijdlijn in a dialog; the toolbar above the calendar has "Beweiding toevoegen", "Meer toevoegen" (mowing and fertilizing), the planner and the map, and "Uitleg" explains the calendar.- **Grazing dialog**: One dialog adds, changes and removes a grazing everywhere: from a calendar cell, "Beweiding toevoegen" on the calendar and the Atlas layer, and the field's grazing page, where every grazing of the year opens, also one outside the season of the calendar. It first asks for "1 dag" (one date, which is both the first and the last day) or "Meerdere dagen" (a first and last day); every grazing has a last day. It starts at "Beperkt (8u)". It says when a date falls outside the calendar, that the first grazing of a year turns grazing on for the stikstofgebruiksnorm, and why "Vastleggen" waits for a zone. Changing a grazing keeps hours that were never recorded unknown and keeps a stored partial area as it is, unless the user changes them; a date typed in and confirmed with Enter is saved as shown. Removing a grazing asks for confirmation. A herd can have more than one grazing on a field on a day (another zone, or the same zone again), as long as its grazings add up to at most 24 hours that day; otherwise the dialog says so. A typed date such as 2026-05-01 is the day shown, also in a browser west of UTC.
  - **Planner & Insights**: Add a Beweidingsplanner for the grazing systems (graslandgebruikssystemen, including Standweiden, Modern standweiden and Nieuw Nederlands Weiden); a plan for an earlier year records grazing that already happened, and once this year's season is over the planner points to next year. For Nieuw Nederlands Weiden the planner divides the chosen fields into plots of equal size ("Perceelsgrootte") and gives the herd a new plot every day, or every half day when it grazes day and night; each plot is its own grazing with its share of the hours. The plan runs up to and including its last day, a partial area is not rounded down to 0 ha, and a period the herd cannot graze (more than 24 hours on a day with its recorded grazing, a day before the herd started or after it ended, or a day without a grass cultivation on the field) is skipped with the reason. Add a Weidegang KPI dashboard, field grazing subpage, and Tijdlijn grazing lanes. The key figures of a past year count the herds of that year, also herds that have ended since, a grazing that started in the previous year counts its days in the selected year, the grazing hours of a herd on one day add up over its grazings, and zones count only within their field for the rest periods. The field's grazing page shows the rest before each use in growth days, with grazing on successive days as one period, and without a judgement: there are no rest alerts, as the app does not model grass growth. Weidegang says "Niet gehaald" only once 120 days can no longer be reached in the year, and the month bars follow the number of days in each month. The calendar hatches the days after today of a grazing that has started as planned, marks today as the server does, and "Gepland deze week" on the overview lists only grazings that have not started. The field's grazing map shows only zones grazed so far. Only grass harvests count as mowing, and "today" is the calendar day in the Netherlands, also for the centre of the overview and the default day of new entries. The planner waits for a valid period, start date and plot size before it makes a plan.
  - **Sidebar**: "Melkvee" opens the overview and expands to "Beweidingskalender", "Beweidingsplanner", "Weidegang" and "Vee" (the list of all animals); it is expanded while a Melkvee page is open. Without a herd the sidebar offers "Melkvee toevoegen".
  - **Atlas layer "Beweiding"**: Show per day which fields are grazed (with a dark outline), mown, resting or not yet used in the selected year, with the grazed zones, a legend with the number of fields per status and a popup per field. Pick the day with the arrows or a date picker; the layer opens on today's day and month in the selected year. Add a grazing for the shown day from the panel. The layer is greyed out until the farm has a herd.
  - **Farm page**: Add a "Beweiding vandaag" action that opens the Beweiding layer for the current year, for farms with a herd. Under "Overzichten", a "Beweidingskalender" card opens the calendar, for farms with a herd.
  - **Grazing zones**: Record which part of a field was grazed: the whole field, a zone drawn on the map, or a percentage without a location. While drawing, points snap to the corners and edges of the field, of recent strips and of the current zone, with a visible snap point (hold Alt to draw freely), and a finished zone is clipped to the field with a message when part was cut off. Drawing again replaces the zone, "Ongedaan maken" (or Ctrl+Z) undoes the last change or corner, Escape stops a drawing without closing the dialog, and "Aanpassen" selects the zone at once. Earlier zones show their date, herd and use count and are highlighted on the map on hover; the map has "Perceel in beeld" and a legend. Reuse zones from earlier grazings on the field, or let the strip builder cut a strip of the right size for the herd (grass intake × days ÷ grass on offer) next to the strips of the 28 days before the grazing, counted per grazing so a later use of the same zone does not hide an earlier one. When the earlier zones could not be loaded (or there are too many to take into account), the strip builder waits and "Opnieuw laden" tries again; while they are loaded for another date it waits too. Its herd size and grass intake follow the dialog until the user types a value, and its inputs never block saving the grazing; a zone that the map cannot fully load is shown but not edited, so no part of it is lost. The planner can generate successive strips on the map, the field grazing page and the Beweiding layer show the zones, and the grazing platform counts all strips on a field together.
  - **Phones and tablets**: The Melkvee pages fit a phone screen. Their breadcrumbs show only the farm and the current page below 1280 px, like the other pages. The Weidegang key figures and the field's grazing figures show two by two, the planner puts the period dates below each other and stacks its buttons, and the calendar pins a narrower field column. On every page a row of title buttons now wraps instead of running off the screen, and a long "Terug naar …" button moves to its own line below the breadcrumb.

  Third review round: the strip builder counts a grazing of the whole field in the 28 days before as occupied and says the free part is unknown after a grazing with only an area; it also finds grazings that started before that window. The field page shows the stored days in any time zone, counts the rest at the start of a year from a use in the year before, and only changes or removes a grazing of its own field. The calendar keeps the keyboard focus on its field when the fields are reordered. The planner checks the hours (above 0, at most 24), a period of at most 60 days and dates within the chosen year, with messages linked to their inputs; the fields are checkboxes; it starts again for another farm or year, uses the herds of the plan year and sizes a shorter last strip for its own days. The overview takes the grassland area and today from the calendar, and a reader without write access sees no add-herd action, also not in the sidebar. The Melkvee menu shows for a farm that has had a herd. The animal page only opens an animal of the farm, counts each realised grazing day once within the animal's time in the herd, keeps an animal with a future departure in its herd, and keeps the birth date as a calendar day.

  Fourth review round: every grazing is on a field, so the planner no longer checks for grazings without a field; it uses every herd that ran during the plan year and skips days before the herd started or after it ended, and days on which a field has no grass cultivation, with the reason, and a herd that disappears after a reload has to be chosen again. Mowing and fertilizer dates count on their calendar day in the Netherlands in the calendar, Weidegang, the Beweiding layer and the field page. The Beweiding layer counts only grass harvests as mowing, uses the fields of the selected year, opens on the server's today and reads only the herds and grassland fields for the dialog. The calendar opens the current year instead of all years, reads no grazing data for a farm without a herd, and offers "Melkvee toevoegen" only with write access; Weidegang without a herd goes to the Melkvee overview. In the calendar a long press opens the menu of the pressed day, "ga naar vandaag in de kalender" focuses today, leaving the calendar ends a Shift selection, a selection shows on days with a use, a drag only completes on a day of the same field, and the day chooser shows the hours, area and period of a grazing. The average grazing hours read "Gemiddeld per weidedag met vastgelegde uren". In the grazing dialog the hours and the percentage take any value above 0, a stored part keeps one decimal, and a new grazing on the field page starts on today's day in the selected year. The strip builder only waits when the land in use is unknown, still loading, or belongs to another date, and asks for a start date first; "Opnieuw laden" also shows when only the earlier zones failed. On the animal page a departure today is recorded now and one on another day at the end of that day, a cleared birth date is removed, and the days of the year and of a herd move follow the Dutch calendar. The herd cards and "Beweiding vandaag" on the farm page take the day from the server. A grazing without an end on the field page counts in its start year only. The Melkvee pages no longer add their own main landmark inside the farm shell.

  Layout: on wide screens the Beweidingsplanner shows the plan and map next to the steps, "Melkvee toevoegen" shows what it creates next to the form, Weidegang puts Weidemelk next to the points of attention, and the field's grazing page shows the zones map next to its history, with a planned grazing marked "Gepland". Decorative dots, icons and tints are gone from the herd cards, the calendar's herd filter, Weidegang and the planner, and the card footers on the animal page have space above their line. The departure date on the animal page starts empty, or at a planned departure, which the page now shows.

  A new herd ("Melkvee toevoegen" and the "Koppel toevoegen" dialog) asks "Aanwezig sinds": the day its animals arrived and joined the herd, by default 1 January of the selected year (or today for a year still to come), as the real day is often unknown. A day in the future is refused. The plus on a herd card now opens "Dieren toevoegen aan …" with the number of animals and "Aanwezig sinds", by default today, so animals that were already there earlier count from that day. The overview no longer repeats how the counts are derived below the herd cards.

  Design review: "Melkvee toevoegen" starts without a number of animals and marks the herd name as required, and the "Nieuwe koppel toevoegen" dialog also starts without a number of animals, which can now be cleared while typing; in both the animal category is a searchable list; on the Vee page the heading of the animal list names the chosen herd and shows how many of all animals it lists, and "Dieren bekijken" opens the list of that herd; mowing from the grazing calendar on a day without a grass cultivation says so instead of opening the form on another crop, and a changed mowing is checked against its own cultivation; "Afvoer vastleggen" sits in the card footer and waits for a date; herd cards keep the category on one line and their footers aligned; Weidegang uses the same compact key figures as the overview; the Weidemelk label reads "Weidemelk (120 dagen × 6 uur)" everywhere; the calendar's herd choice reads "Vastleggen voor:" and a field in use shows "in gebruik" instead of "0 dagen rust"; the strip builder keeps two columns in the narrow dialog; on a 1920 px screen the planner's sticky plan keeps its button in view; the field page's map is narrower at 1280 px and a grazing that can be opened is underlined; the month bars and "Gepland deze week" sit closer to their content.

  Fifth review round: mowing and fertilizing from the grazing calendar are saved again (their JSON-encoded intent was not recognised), and a mowing there belongs to the grass cultivation on its date and is refused for another crop. Grazing changes on the overview, the calendar, the Atlas layer and the field page only use a herd of the farm in the URL. The server refuses more than 5000 animals in one change, and the planner only saves periods on real days within the year of the page. Nieuw Nederlands Weiden with two sessions a day needs at least two plots. "Melkvee toevoegen" submits without a page reload, so its toast shows once, and its button waits while the herd is created.

- [#971](https://github.com/nmi-agro/fdm/pull/971) [`8135067`](https://github.com/nmi-agro/fdm/commit/81350675f729dec0285a8792c30843ea05dac39d) Thanks [@SvenVw](https://github.com/SvenVw)! - The calculation pages of a farm open faster after the farm dashboard has been visited. Once the dashboard has rendered, the app fills the calculation cache of the farm and the selected year in the background, through the new route `POST /api/farm/:b_id_farm/warm`. By the time the user opens "Indicatoren", "Maatregelen", "Bemestingsadvies", "Gebruiksruimte" or the nitrogen and organic matter balances ("Balans"), their results are usually already calculated, also right after creating a farm. The nitrogen balance is warmed for total nitrogen, the page's default.

  - The warm-up uses the same inputs and helpers as these pages, so the pages find its results in the cache. The calculations run one group at a time, so a warm-up never has more NMI API requests open at once than a page itself. Two server instances can warm the same farm at the same time; then the farm has the requests of both.
  - Nobody waits for the warm-up and a failure is only reported, never shown. The route checks the session and read permission on the farm.
  - A browser warms a farm and year at most once every 5 minutes (recorded in `localStorage`; a failed request is tried again on the next visit), and a warm-up that is already running on a server instance is joined instead of started again. The request stays open when the user leaves the page.
  - `getMeasureAdviceForFields` now takes the inputs from `collectFarmMeasureInputs`, like `getMeasureApplicabilityForFields`.
  - The duration of each warm-up is recorded in PostHog as `farm_calculations_warmup`.

  The "Bemestingsadvies" overview no longer shows "Geen gewas" for fields whose advice is still being calculated. It shows the main cultivation right away, or a placeholder when the field has none, until the advice of the field arrives.

- [#924](https://github.com/nmi-agro/fdm/pull/924) [`de94f43`](https://github.com/nmi-agro/fdm/commit/de94f43ff27e990e4a8cbf8de0c6fc31f12f3186) Thanks [@SvenVw](https://github.com/SvenVw)! - The user manual now shows screenshots of the app: every step of setting up a farm and the main screens of each chapter. Click a screenshot to see it at full size. The screenshots are captured automatically from the current version with a demo farm, so they stay in step with the app instead of going out of date.

  For developers:

  - fdm-app has a Playwright setup (`playwright.config.ts`, `e2e/`) that runs the production build against an empty PostGIS database. It has a seed for a demo farm (variants `minimal` and `demo`; the latter also has measures and BodemConditieScore assessments) and signs in through the normal magic-link flow, with the one-time code read from the database. The demo farm, user and data are made up; the field outlines are public BRP parcels near Wageningen.
  - The `screenshots` project captures every screenshot the manual uses on a 1920 × 1080 screen (`pnpm --filter @nmi-agro/fdm-app screenshots`). It writes WebP images plus `manifest.json`. A new workflow, `manual-screenshots.yml`, runs it on the release or hotfix branch when its pull request to `main` is opened, or on demand, and opens a pull request with the changed images into that branch.
  - Flows that read uploaded files, such as the review of lab reports, are captured with made-up reports: the run answers the app's reading endpoint itself, so no real report ever appears. The KvK lookup uses the public KvK test environment, which only returns fictional companies.
  - The unit tests check that every screenshot in the manual has a capture definition.
  - Atlas maps expose `data-map-idle` on their container, so automated tools can wait until the tiles have loaded.

- [#923](https://github.com/nmi-agro/fdm/pull/923) [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - New Maatregelencatalogus in the measures section of a farm, at `/farm/:b_id_farm/:calendar/measures/catalogue` and opened with the "Maatregelencatalogus" button next to "Wat is BLN3?" on the measures page. It is a searchable list of all soil measures with filters on status, effect type, costs (laag, gemiddeld, hoog) and theme, sortable by name, code or "Meest aanbevolen" (most recommended fields first; while the recommendations load or when they are unavailable, the option and the result line say so and the list stays alphabetical); `/` jumps to the search. Each measure shows its cost level, the themes it affects, and on how many fields of the farm it is applied (check mark), recommended (green sparkles, as in the recommended measures of the measures page) or applicable (open ring) in the selected year; the status filter shows how many measures have each status. Recommended and applicable use the same NMI calls and rules as the measures page.

  The catalogue renders right away and loads the status per field afterwards; the BLN3 scores load in parallel with the applicability, and a complete status is reused for two minutes while the applied measures, the fields and their cultivations stay the same, so opening several measures does not load it again each time. When the recommended or applicable measures cannot be loaded, a notice above the list says which status is missing (and for how many fields), the status filter marks it "(niet beschikbaar)", an empty result says why instead of "no measures found", and "Opnieuw proberen" loads the status again. Without an NMI API key the notice says the statuses are not available in this environment, without "Opnieuw proberen", and the measures page does not report the recommendations as failed.

  The detail page of a measure starts with its description and the fields on which it is applied, recommended or applicable, each linking to the measures of that field; the list shows about five fields and scrolls for more, and can be filtered by status (kept in the link). "Toevoegen aan percelen" opens the measures page with the add dialog on this measure and the recommended fields already selected; farm-level measures explain why they cannot be added per field. The page then shows the cost level, the effect type, the references (codes in related schemes and a link to the source), the indicators the measure affects with their theme, the range of effect sizes from the catalogue and on how many fields of the farm it is recommended for each indicator, the applicability conditions as a readable table, the conflicting measures that are in the catalogue and the other variants of the same measure. "Terug naar catalogus" returns to the list with the search and filters it was opened from.

  The effect types now have plain labels: "Vast effect", "Hangt af van perceel" and "Wijzigt berekening" (kwalitatief, geclassificeerd and kwantitatief in BLN). The measures page also accepts `?fields=` next to `?openMeasure=` to preselect fields in the add dialog, and its copy addresses the user as "u".

  Wherever a measure is shown on a farm — the Add Measure dialog, the active measures of a field, the farm measure table and the recommended measures — an icon opens its detail page in a new tab, so the current page and any open dialog stay as they are. The search of the Add Measure dialog also looks in the summary. The farm-wide measure recommendations moved to a shared module, so the measures page and the catalogue use the same rules.

  The farm-wide recommendations are stricter about missing data, also on the measures page ("Aanbevolen maatregelen") and the indicators page ("Waar te beginnen"): a field whose applicability check or BLN3 score could not be loaded is skipped instead of counted as having nothing to recommend, so when this fails for every field the recommendations are reported as unavailable. On the measures page and in the catalogue, a measure is only recommended on fields where its impact is positive.

- [#969](https://github.com/nmi-agro/fdm/pull/969) [`9cfdaba`](https://github.com/nmi-agro/fdm/commit/9cfdabaee21e6b5dd2e091180c054b8b3f493362) Thanks [@SvenVw](https://github.com/SvenVw)! - Pages feel faster and show the blurred "Even geduld…" overlay less often:

  - A navigation that takes longer than 300 ms now shows a slim progress bar at the top of the page. The blurred overlay only appears when opening a page takes longer than 2 seconds.
  - Saving a form never shows the overlay: the form shows its own submitting state instead. The invitation cards, the page to reject an organization invitation and the new helpdesk question now show a spinner on the button that was pressed.
  - Switching between fields or pages of the same farm no longer reloads the farm-wide data of the sidebar and of the atlas, indicators, measures and bouwplan layouts. Those reload when the farm or the year changes, or after saving. The farm layout also reads its data in parallel.
  - The farm "Maatregelen" page opens without waiting for the NMI API. Which measures apply to which fields is loaded in the background, and the inputs for it and for the recommended measures are collected once instead of twice. The scores and the recommendations are requested at the same time. Until the applicability is known, "Opslaan" in the add-measure dialog waits ("Toepasbaarheid controleren…"), and the delete button of a measure shows a spinner while the measure is being deleted.
  - The sidebar links "Mijn bedrijven", "Bouwplan", "Tijdlijn" and "Meststoffen" start loading their data on hover.
  - The PostHog proxy under `/ingest` now runs as Express middleware in `server.js`, before compression, request logging and React Router, so analytics traffic no longer goes through the page request handling. It is mounted when `PUBLIC_POSTHOG_HOST` is set; `react-router dev` keeps using the `/ingest` route.
  - The navigation metrics in Sentry now work: `navigation_progress.duration_ms` is recorded for every navigation that shows progress, and both metrics carry the destination page (`page`) and the source page (`from_page`) as attributes.

- [#951](https://github.com/nmi-agro/fdm/pull/951) [`e1d8e0c`](https://github.com/nmi-agro/fdm/commit/e1d8e0cda1ce0a21932f68a33dd3a0449d35bff2) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Show the nitrous oxide (N₂O) emission on the nitrogen balance of an organization, a farm and a field: a card "Lachgasemissie" in kg N/ha with the CO₂-equivalent next to the card "Nitraatuitspoeling", an N₂O bar in the balance chart, and "Lachgas" under the emissions in "Posten" with the emission from fertilizers, crop residues and soil. The N₂O emission now counts in the balance; the nitrate leaching card is marked as not part of the balance. The balance chart now also stays readable on phones. All values on the nitrogen and organic matter balance pages, including the chart tooltip and the difference from the organization average, use Dutch number formatting: whole numbers, with one decimal for a value between 0 and 5 that is not a whole number, so that a small value such as an N₂O emission does not show as 0, and without a minus sign for values that round to zero. In development, a change to the calculator code updates the calculator version, so cached calculations of the old code are not reused. The impact preview of the bulk fertilizer page keeps the RVO fertilizer type of a newly added fertilizer. The manual explains how the N₂O emission is calculated.

- [#878](https://github.com/nmi-agro/fdm/pull/878) [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Add an experimental phosphate balance ("Fosfaat" under Balans) for the farm, per field and for organisations, with a tile on the field overview.

  - The farm page starts with the area per verdict (Goed, Aandacht, Bijsturen) and lists the fields most urgent first, in a sortable and filterable table that becomes a compact list on narrow screens. The filter and sorting are kept in the URL, so they stay when you open a field and go back, and the sorted column shows its direction. Buffer strips, nature and landscape elements are listed separately and not counted.
  - The field page shows where the soil phosphorus is relative to the target zone, which way it goes and how long it takes: the PSD and P-AL now and over time (measured P-AL points included), the long-term average balance, possible approaches in kg P₂O₅ / ha per year, and a breakdown per fertilizer application and harvest with warnings for missing data.
  - The organisation page shows the area-weighted balance of the selected farms and the verdict per farm.
  - A help dialog and the user guide (chapter "Balansen" and the background page "Fosfaatbalans") explain the calculation and its limits.

  On the field overview the three balance tiles sit side by side on wide screens, and the tiles of a row are equally tall with their links aligned. The "Bekijk details" footer of a tile is more compact and links over its full width. The verdict badge of the phosphate tile explains itself on hover, keyboard focus and tap. The status badges of the nitrogen and organic matter tiles show an icon in both states, so they no longer rely on colour alone. The nitrogen, organic matter and phosphate balance charts show the supply and the removal (or degradation) as two labelled rows, "+ Aanvoer" and "− Afvoer", so it is clear which bar adds and which removes. Their bar tooltips share one compact layout: the term with its colour, the item details and the value with its unit (the organic matter chart now shows the hovered bar with its unit, like the other two).

  The app passes the NMI API key to the phosphate calculation for the soil estimates and the crop history of the fields, and passes it to the catalogue synchronisation at startup for the phosphate contents of the crops; it warns at startup when `NMI_API_KEY` is missing.

- [#912](https://github.com/nmi-agro/fdm/pull/912) [`06b5af6`](https://github.com/nmi-agro/fdm/commit/06b5af679259944b36df57734bb4a8e18ef0aa5d) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - `lookupPrincipal` now finds users only by their exact email address (case-insensitive) by default; organizations are still found by partial name or slug. Pass `{ includeUserNameSearch: true }` to keep the partial search on username, firstname, surname and name. `identifyPrincipal` is now exported and matches username, email and organization slug case-insensitively. On the access page, people are added with their full email address and organizations by name (including names with spaces); a matched user is shown with their name and the typed email address.

  `createInvitation` and `grantRoleToFarm` now reject a target that resolves to a registered user unless it is an email address, so users can no longer be invited by username. Organizations are still invited by slug. The principal lookup returns a user's email address as the selectable value.

- [#966](https://github.com/nmi-agro/fdm/pull/966) [`f5195af`](https://github.com/nmi-agro/fdm/commit/f5195aff1368b81b9bed618ea37e8b3a7f17376f) Thanks [@SvenVw](https://github.com/SvenVw)! - Redesign the sign-in page. The page now opens with what the app offers ("Inzicht in bodem, nutriënten en emissies") next to the sign-in card, and a header with the manual and sign-in stays visible while scrolling. The sections lead with the insights (balances, usage norms and advice, soil quality, atlas, fertilizer plan) and put data entry after them. The copy says plainly which data can be imported (fields, soil analyses) and which is entered by hand (fertilization, harvests). Features the page did not mention are added: the timeline, the organic matter balance, the phosphate balance (marked as experimental), dairy cattle and grazing, the fertilizer plan PDF, Gerrit, organizations, the API and AI assistants (MCP), plus an overview of the calculation models and data sources. The page title and description are shorter, and the canonical URL is now `/signin`, the address in the sitemap, instead of `/`, which redirects to it. The page also describes the app as a `SoftwareApplication` in structured data (JSON-LD), and it calls features that are still in development "experimenteel" throughout, including Gerrit. The welcome e-mail is rewritten in the same style: it explains how to start (create a farm, import fields, upload soil analyses, enter fertilization and harvests), links to the manual and describes inviting an advisor or an organization. On phones the sign-in card comes first, and the cookie banner is more compact there so it no longer covers the sign-in form.

- [#908](https://github.com/nmi-agro/fdm/pull/908) [`97153a3`](https://github.com/nmi-agro/fdm/commit/97153a35d202e5190829dede6e16bb2fdcee4edf) Thanks [@SvenVw](https://github.com/SvenVw)! - Adding and viewing a soil analysis is clearer and safer.

  - Uploading a PDF report now happens in two steps: the PDF is read first, then the values are shown next to the PDF to check and complete before anything is saved. Values that were not found are listed, values outside the usual range are marked without blocking the save, and when a PDF cannot be read the page links to manual entry. The page to add a soil analysis puts the upload first, with a clear link to upload the reports of several fields at once, and the manual forms next to it on wide screens. The form with all parameters, and from crop year 2026 on also the form for derogation, is behind "Meer opties".
  - Every manual form, including the one with all parameters, now starts with the sampling details (laboratory, date and depth), so it can always be saved. Fields are grouped by topic, as many per row as the width allows, required fields are marked, the save button stays in view at the bottom of the screen with a clear label and whether there are unsaved changes, the date picker defaults to a date in the selected year, and when saving fails a summary lists every field to check. Validation messages use Dutch number formatting.
  - The page of a soil analysis shows the values read-only by default, with the groups side by side on wide screens, with the sampling date and laboratory in the title, next to a compact map; "Bewerken" switches to the form. Values of 0 are no longer hidden, and BodemConditieScore assessments no longer open in the soil analysis form.
  - The soil cards of a field use the same groups and order as the form. Maps of soil sampling only zoom with Ctrl (or ⌘) and scroll, so scrolling the page over a map no longer zooms it.
  - On phones and touch screens the soil pages are easier to use: soil cards show two per row on a phone, form fields and buttons are taller with 16px text (so phones do not zoom in on focus), and buttons stack full width. When checking an uploaded PDF on a phone, the page explains that the PDF opens in a separate tab.
  - The soil analysis pages no longer repeat a title block under the field name: the description under the field name says which page you are on (for example the sampling date, laboratory and depth of an analysis). Pages in the field layout can set this description through their route `handle`.

- [#908](https://github.com/nmi-agro/fdm/pull/908) [`999611e`](https://github.com/nmi-agro/fdm/commit/999611e891f0ecf92610f5403b956f50018f91bc) Thanks [@SvenVw](https://github.com/SvenVw)! - Uploading the soil analysis PDFs of many fields at once is clearer and safer, also with 100 or more reports.

  - The PDFs are read in portions of 20, so a large upload does not become one huge request. While they are read, the page counts how many have been read and how many failed, instead of showing a message per file. Reports that cannot be read stay in the list with the reason, in Dutch, and can be read again. Files with the same name are no longer merged.
  - The review shows a summary that doubles as filter, starting with the analyses that need attention, and a search on file or field. Each analysis says in plain words what needs checking: missing values, no field, values outside the usual range, the same field, date and depth twice in the upload, an analysis that already exists (left out unless you include it), or a report name that points to another field. The field is chosen in a searchable list with the area, with fields that existed on the sampling date first; analyses are linked to such fields automatically.
  - "Bekijken" opens a side panel with the PDF next to the values, to check and correct an analysis before saving. A sampling date that is missing in the report stays empty instead of being prefilled, and the date you fill in can be used for the other analyses from the same report that have none.
  - Analyses are saved in small batches with progress. Each analysis is saved on its own: if some fail, the others are kept, the failed ones stay in the list with the reason, and saving again does not store an analysis twice. The page reports when a PDF could not be stored.
  - The file chooser of drop zones can be used with the keyboard and has a Dutch name for screen readers, and a disabled drop zone stays visible.

- [#908](https://github.com/nmi-agro/fdm/pull/908) [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99) Thanks [@SvenVw](https://github.com/SvenVw)! - Soil analyses read from a PDF now keep where the field was sampled: the locations of the subsamples and the zone the analysis represents. The detail page of a soil analysis, also in the atlas, shows a map with the field boundary, the sampled zone and the sample points. When a soil value combines several zones of a large field, the soil cards show "Gemiddelde van N zones" with the value per zone, and show next to the value how much of the field the zones cover when that is too little. The soil page of a field shows a map of all soil analyses, each in its own colour that matches the list, with a legend; the list says for each analysis whether it applies to the whole field or to a zone, and which share of the field. Pointing at or clicking the coverage of a value highlights the zones behind it on that map; elsewhere it opens the soil analysis with its sampling map. The soil analysis atlas can show the sampling zones, coloured by their own value, and the sample points of the selected parameter with the new "Toon bemonstering" toggle; hovering a zone or point shows the analysis it belongs to. The soil analysis atlas now uses the same field style as the fertilization advice atlas: a white dotted outline and semi-transparent fills.

  The calculated NLV is shown as one field-level value instead of a value per zone. Sampling geometries read from a PDF keep only longitude and latitude (also when the report adds a height), and empty or invalid geometries are skipped instead of blocking the upload. The sampling map of a soil analysis clips the zone to the field before deciding whether it covers the whole field.

- [#924](https://github.com/nmi-agro/fdm/pull/924) [`541adac`](https://github.com/nmi-agro/fdm/commit/541adace677701f6e7976b144a19da6b17b27275) Thanks [@SvenVw](https://github.com/SvenVw)! - Add a public user manual at `/manual`, readable without signing in. It has how-to chapters for every part of the app and background pages that explain the agronomy behind the results: the nitrogen and organic matter balances, application standards, nutrient advice, BLN3 soil quality, soil analyses and mineralisation. Buttons and menus appear in the manual as they look in the app. The chapters walk new users through setting up a farm step by step: fetching fields from RVO with eHerkenning, uploading an RVO shapefile or selecting fields on the map, uploading lab reports in bulk with automatic linking to fields, assessing a soil pit or profile visually with the BodemConditieScore, and seeing the effect of a fertilizer application on usage norms, nutrient advice and nitrogen balance while entering it. Gerrit, the AI fertilization assistant, has its own chapter and a background page on how it works: the language model proposes the plan, and the app's own calculations check it and produce every number. A separate chapter explains how to connect your own software through the API, with a link to the API documentation.

  Pages in the app link to the matching chapter with a "?" button, the sidebar has a "Handleiding" item, and the sign-in page, the empty farm list and the farm creation wizard point new users to the manual. Help-link clicks, manual page views, sign-up clicks and missing manual pages are recorded in product analytics.

  The app now serves `/sitemap.xml` and `/robots.txt`, and manual pages carry canonical URLs, social preview tags and structured data. Indexing is controlled by the new `FDM_SEO_INDEXING` environment variable, which is off by default so forks and staging environments are not indexed. **Production deployments must set `FDM_SEO_INDEXING=true` to stay in search results**: without it, `robots.txt` disallows all crawling, including the sign-in page.

### Patch Changes

- [#736](https://github.com/nmi-agro/fdm/pull/736) [`79bac8e`](https://github.com/nmi-agro/fdm/commit/79bac8e7cf053a81b3632c0b6d9c56b24a0f75c8) Thanks [@SvenVw](https://github.com/SvenVw)! - A new farm gets the RVO animal categories enabled, next to the fertilizer, cultivation and measure catalogues, so it can add herds.

- [#916](https://github.com/nmi-agro/fdm/pull/916) [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1) Thanks [@SvenVw](https://github.com/SvenVw)! - The fertilizer plan, the farm nutrient advice, the NLV of the soil data, the field import from RVO and shapefiles, the lab report reading and the organization overviews now use the shared libraries that the REST API uses too, so both give the same results. A failed upload of a fertilizer plan no longer leaves a plan without a file. Generating a fertilizer plan no longer stops the server when a usage norm of a field cannot be calculated; that field is shown with an error in the plan. Saved fertilizer plans are shown as outdated once after this update, because the way their status is checked changed.

- [#935](https://github.com/nmi-agro/fdm/pull/935) [`a38b234`](https://github.com/nmi-agro/fdm/commit/a38b2341ee7115cee843843ea16fec24b1c7fe5f) Thanks [@SvenVw](https://github.com/SvenVw)! - **Behaviour change in all forms:** an action that is refused for lack of permission, or called with a missing or invalid id, now answers with status 403 or 400 instead of 200 (`handleActionError` in `app/lib/error.ts`). The toast is unchanged and still appears, because the root loader reloads after every submission. Other loaders on the page no longer reload after such a refused action, which is fine because nothing was saved.

  For developers, fdm-app now has automated tests, run in CI by the new `app` check (`fdm-app.yml`) on every pull request, including pull requests from forks. It needs no secrets.

  - `react-router build` runs in CI, so server-only imports in client code and invalid route exports fail the build check.
  - Unit tests (`pnpm test:unit`) for pure modules in `app/lib` and the field stores, next to the existing manual tests. They need no database.
  - Loader and action tests (`pnpm test:integration`, in `test/`) call route modules directly against a PostGIS test database, with only the session replaced. They cover access to another user's farm, validation, redirects and the data a loader returns. In fdm-app, `pnpm test` runs both, against the database in `.env.test`; the repository-wide `pnpm test` only runs the app unit tests, so they never share a database with the fdm-core tests.
  - A Playwright smoke suite (`pnpm e2e`) runs the production build against an empty database with a synthetic farm. It visits every GET route of the build and fails on an error page, a 5xx response or an error in the browser, and it runs five critical flows: creating a farm, adding a crop and a fertilizer application, viewing the nitrogen balance and nutrient advice, and sharing a farm and accepting the invitation. External services are off. A route whose params the suite cannot fill in must be listed with a reason.
  - The demo farm seed can create a farm for any synthetic user and returns the ids of the crops, harvests, applications and soil analyses it adds. A new organization seed gives a synthetic advisory firm access to the farm and puts the farm in a farm group, so the crawler also visits the organization pages.

- [#945](https://github.com/nmi-agro/fdm/pull/945) [`7ff6748`](https://github.com/nmi-agro/fdm/commit/7ff67483a033d2b92f4015d8eaa630490cbb885e) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - The nitrogen balance and the organic matter balance now use the most recent soil data per parameter up to the end of the selected period, also from analyses sampled before that period. The background page on soil analyses describes this.

- [#959](https://github.com/nmi-agro/fdm/pull/959) [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018) Thanks [@SvenVw](https://github.com/SvenVw)! - The farm pages for usage norms, indicators, measures, nutrient advice and balances load faster and put less load on the database, especially for farms with many fields: cached calculation results of all fields are looked up at once, and the BLN3 inputs are collected per farm instead of per field.

  For fields with soil analyses for several zones, the BLN3 indicators and measures now use the same soil values as the soil page: the area-weighted mean of the zones.

  The input overview on the indicator page of a field shows the cultivation history exactly as it is sent for the BLN3 score: the main cultivation per year up to and including the selected year.

- [#987](https://github.com/nmi-agro/fdm/pull/987) [`f388fad`](https://github.com/nmi-agro/fdm/commit/f388fad81f3b286b203b7fa446e9650606b7b12d) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixed the add new fertilizer button position on the fertilizer application form.

- [#978](https://github.com/nmi-agro/fdm/pull/978) [`d09989b`](https://github.com/nmi-agro/fdm/commit/d09989bffb6e1a9b20ca159b4d33be625cc23ac6) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixed the width of various dialogs after the Base UI migration.

- [#975](https://github.com/nmi-agro/fdm/pull/975) [`2b531e7`](https://github.com/nmi-agro/fdm/commit/2b531e7314856701cf8b4117da44a3e21d562636) Thanks [@SvenVw](https://github.com/SvenVw)! - Open and save many pages faster on farms with many fields and for users with many farms or organizations, with the same results. These pages now read their data once for the farm (or for all farms or organizations at once) instead of once per field, cultivation, farm or organization:

  - The fields table, the field dashboard and the cultivation page. The fields table checks the write permission once for the farm, reads the soil data and cultivations for the soil condition score (BCS) once for the farm, and runs its reads in parallel. Its cultivation suggestions now load after the table is shown, so the "Percelen" link in the sidebar starts loading the table on hover, like "Bouwplan".
  - The bulk harvest page, when it opens and when it saves or removes harvests. When a selected field lacks the crop, saving now shows which field it is instead of a general error.
  - The fields steps of adding a farm or fields, and the RVO comparison.
  - The soil page, the harvest dialog and the page to change fertilizer applications check the write permission once for the field or farm instead of once per soil analysis, harvest or application.
  - The farm list and the organization list read the user's roles (and the farm groups) of all organizations at once.
  - The farm dashboard reads the cultivation suggestions of all fields without a main cultivation at once and no longer waits for them: the "Teeltassistent" shows that the BRP suggestions are being loaded until they arrive. Accepting the suggestions reads them the same way.
  - The organization overview, the indicators table and map, the nitrogen and organic matter balances and the farms table read the fields of all farms at once. The farms table reads cultivations and fertilizer applications once per farm instead of once per field.
  - The mineralization overview shares one lookup in the calculation cache for the Dyna calculations of all fields, and requests the weather forecast once per location instead of once per field, with at most five requests to the NMI API at the same time. A field that cannot be calculated still shows its own error.

  On the farm measures page, adding, changing or removing a measure on several fields now saves all changes together: if one change fails, none is saved.

  Confirming a suggested cultivation on a field without crops now closes the dialog, instead of opening it again with the same suggestion.

- [#976](https://github.com/nmi-agro/fdm/pull/976) [`d9e06e8`](https://github.com/nmi-agro/fdm/commit/d9e06e82607e4fbfedf5cc64049b728de3bfe736) Thanks [@SvenVw](https://github.com/SvenVw)! - Stop installing git in the Docker base image. No dependency is fetched from a git repository anymore, so git only made the image build larger and slower.

- [#976](https://github.com/nmi-agro/fdm/pull/976) [`850166e`](https://github.com/nmi-agro/fdm/commit/850166ee253d94d16975ec927d3a44d561b138fd) Thanks [@SvenVw](https://github.com/SvenVw)! - Read the Sentry release from `SENTRY_RELEASE` at runtime, so server and browser errors are linked to the release that the deploy uploads source maps to. Without it, the server uses `npm_package_version` and the browser the package version from the build. When the app runs with `node ./server.js`, as in the container, `npm_package_version` is not set, so set `SENTRY_RELEASE` there to give server events a release. `SENTRY_RELEASE` is documented in `.env.example`.

- [#967](https://github.com/nmi-agro/fdm/pull/967) [`fd9d527`](https://github.com/nmi-agro/fdm/commit/fd9d527a438690728dc2331230a45ec181bef400) Thanks [@SvenVw](https://github.com/SvenVw)! - Use the not-found check of fdm-storage for missing files in the profile picture and helpdesk download routes, because `@google-cloud/storage` 9 no longer exports `ApiError`.

- [#736](https://github.com/nmi-agro/fdm/pull/736) [`82e1c86`](https://github.com/nmi-agro/fdm/commit/82e1c860e2fa6b83dd0f87f0c8e4e28ee08f9006) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the chapters "Melkvee" and "Beweiding" and the background page "Beweiding" to the manual, with help links from the livestock and grazing screens. The background page explains how weidedagen, Weidemelk, the beweidingsplatform, the stocking density, the rest period and the strip size are calculated, with their sources and assumptions. The demo farm of the manual screenshots now has herds and grazings, including strips. The chapters describe the shared colours of the grazing screens, the calendar toolbar, keyboard use and tooltip, grazings outside the grazing season, the Beweidingsplanner, and the Vee page with the herds above the animals.

- [#937](https://github.com/nmi-agro/fdm/pull/937) [`53b6009`](https://github.com/nmi-agro/fdm/commit/53b600942fc82597995641a085a2cffc7e970d82) Thanks [@SvenVw](https://github.com/SvenVw)! - A new account page, "AI-assistenten", explains how to connect an AI assistant to the MCP server. It starts with what the user agrees to (the assistant can change and delete data, and whether it asks first depends on the assistant; data goes to the provider of the assistant), then guides through three steps: create an API key, copy the address, and add the connection to the assistant. claude.ai comes first; the settings for Claude Code, Codex, the OpenAI API, local models and other programs are folded away, with the real address filled in and the key placeholder marked. Commands for Claude Code and Codex read the key from the environment variable `FDM_API_KEY` instead of containing it, and programs that only support stdio get a configuration for `mcp-remote` that keeps the key out of the command line. For Claude Team and Enterprise, the page advises against an organization connector with one key. A ready-made request lets Claude Code or Codex add the connection itself, without the key in the conversation, and a first question to try checks the connection and shows what the assistant may do. The manual explains that a request to sign in or a failed "Dynamic Client Registration" means the API key is missing. After the steps it gives example questions, a hint for error 401 and how to stop a connection; on large screens these sit beside the steps. The page "API-sleutels" links to it with the button "AI-assistenten koppelen"; coming from the new page, it opens the dialog for a new key at once and links back after the key is copied. Both appear only when `PUBLIC_FDM_MCP_URL` is a valid address.

  Copy buttons show "Gekopieerd" with a check mark after copying and announce it to screen readers, and long commands wrap instead of scrolling. Copying a new API key now reports when the browser refuses.

  A new manual chapter, "AI-assistenten koppelen (MCP)", explains how to connect Claude, OpenAI Codex and local models to the MCP server, with the risks to keep in mind. The new `{{mcpUrl}}` token (from `PUBLIC_FDM_MCP_URL`) fills in the address of the MCP server, and `{{mcpServerName}}` the connection name without spaces. The manual chapter about the API describes the new usage limits of the API (at most 500 fields per farm and 10 new farms per 24 hours) and the higher limit of 120 changes per minute.

- [#973](https://github.com/nmi-agro/fdm/pull/973) [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Run on Node.js 26: the Docker image now uses `node:26-alpine` and `engines.node` is `>=26.0.0`.

- [#911](https://github.com/nmi-agro/fdm/pull/911) [`a382568`](https://github.com/nmi-agro/fdm/commit/a3825685b37e07e2249c68628e39c59c26782045) Thanks [@SvenVw](https://github.com/SvenVw)! - Show "no cultivation registered" with a link to register one on the nutrient advice page when a field has no cultivation in the selected year, instead of a generic failure message and an error report

- [#974](https://github.com/nmi-agro/fdm/pull/974) [`bef5582`](https://github.com/nmi-agro/fdm/commit/bef5582f21ebb6100b11d7a101dcf90a01c639f5) Thanks [@SvenVw](https://github.com/SvenVw)! - Give every page one `main` landmark. The app shell of the farm, organization, account and support pages renders the `main`; the pages inside it now use a plain container instead of a nested `SidebarInset` or `main`, so screen readers no longer find two or three nested main regions. The sign-in pages and the welcome page, which had no `main`, now have one. The layout does not change.

- [#908](https://github.com/nmi-agro/fdm/pull/908) [`8a602d4`](https://github.com/nmi-agro/fdm/commit/8a602d4a7c0e80d82ca27fe0a808795c0d811f26) Thanks [@SvenVw](https://github.com/SvenVw)! - Downloading or viewing the PDF of a soil analysis or fertilizer plan no longer fails with a server error when the connection to file storage drops briefly. The download is retried once, and if it still fails a regular error page is shown instead of a broken download.

- [#981](https://github.com/nmi-agro/fdm/pull/981) [`449ba2e`](https://github.com/nmi-agro/fdm/commit/449ba2efce5923ca7e1e91c2241a82ee13223e25) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fix React console errors on the phosphate balance page: the chart legend no longer receives Recharts legend props on a DOM element. Now the smoke tests pass too.

- [#967](https://github.com/nmi-agro/fdm/pull/967) [`08fe4a4`](https://github.com/nmi-agro/fdm/commit/08fe4a48a82db4d4c77001412d6380335aa60636) Thanks [@SvenVw](https://github.com/SvenVw)! - Update `posthog-node` to version 6. The server-side PostHog client uses the renamed `beforeSend` option for the event sanitizer. The sanitizer now allows events of up to 1 MB (was 150 KB) and keeps the SDK identity properties (`$lib`, `$lib_version`, `$is_server`, `$geoip_disable`) when it has to strip an event.

- [#914](https://github.com/nmi-agro/fdm/pull/914) [`180368d`](https://github.com/nmi-agro/fdm/commit/180368dfd07893de0ed84770bff3a85d9fb685a2) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - On the field dashboard removed one of the two score verdict badges that are seen on the BCS tile.

- [#900](https://github.com/nmi-agro/fdm/pull/900) [`05aee01`](https://github.com/nmi-agro/fdm/commit/05aee01123e66505cbdde8bca7633173e80a9f12) Thanks [@SvenVw](https://github.com/SvenVw)! - Stop sending invitation tokens and other secrets in URLs to analytics and error tracking. Page paths on error events now show `:token` instead of long opaque identifiers and `:slug` instead of organization slugs. Page views, autocapture, session recordings, error reports, breadcrumbs and traces mask long opaque tokens in URLs and the values of the `code`, `token` and `secret` query parameters.

- [#980](https://github.com/nmi-agro/fdm/pull/980) [`73a5676`](https://github.com/nmi-agro/fdm/commit/73a5676a4c364cdc8cf8e2e25ce771ac2ca53138) Thanks [@SvenVw](https://github.com/SvenVw)! - Pages are no longer served from a cache for minutes after a deploy, which could leave the sign-in page without its sign-in options. The browser now checks every page with the server on each visit, pages behind sign-in (including farm pages) are no longer stored in shared caches, and the manual is cached only by the browser, for at most an hour instead of up to a day.

- [#982](https://github.com/nmi-agro/fdm/pull/982) [`e37c934`](https://github.com/nmi-agro/fdm/commit/e37c934d6c2b16f45850d87bb95d22c5a24020d2) Thanks [@SvenVw](https://github.com/SvenVw)! - Update the bundled `fflate` dependency of the map layers to 0.7.5, which fixes an infinite loop when unzipping malformed ZIP64 archives.

- [#921](https://github.com/nmi-agro/fdm/pull/921) [`c1d104f`](https://github.com/nmi-agro/fdm/commit/c1d104fdb6cff75e73c52b7139edf054a8b9c175) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix a hydration mismatch on every page with the farm sidebar: the Labs items in the sidebar were rendered on the server before the feature flags were known and then removed by the browser, so React threw away the server-rendered page and rendered it again. The Labs items now wait until the page has loaded before showing or hiding based on the feature flags.

  Gerrit is now enabled by default. Only a feature flag that explicitly turns it off for a user hides it. Without PostHog the Gerrit page no longer shows "not enabled" and accepts requests, matching the Gerrit API routes.

- [#908](https://github.com/nmi-agro/fdm/pull/908) [`ebdbb91`](https://github.com/nmi-agro/fdm/commit/ebdbb91c4930e728071298261775706329f1c6d5) Thanks [@SvenVw](https://github.com/SvenVw)! - Deleting a soil analysis on the soil page of a field now asks for confirmation first, names the analysis and says when its PDF is deleted too. The soil cards are easier to read and to use with a keyboard or screen reader: small text is at least 12px, parameter names wrap instead of being cut off, values line up within a row, and the descriptions and zone details open on keyboard focus. The colour for destructive actions is a darker red, so that white text on red buttons and red text meet the WCAG AA contrast ratio.

- [#986](https://github.com/nmi-agro/fdm/pull/986) [`1fd1679`](https://github.com/nmi-agro/fdm/commit/1fd1679f1dffb7c089b5969422a7493e3ebe3c2e) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixed erroneously-added extra bars in the nitrogen balance chart caused by an ID collision.

- [#926](https://github.com/nmi-agro/fdm/pull/926) [`dc80775`](https://github.com/nmi-agro/fdm/commit/dc8077519ee25e7c2589d6b954c2d7acb479f363) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - On the timeline, a fertilizer application can now be dragged out of the cultivation it is drawn on, to another cultivation or to a period without a cultivation. While dragging, the icon stays visible outside the cultivation bar.

- [`fa03cfc`](https://github.com/nmi-agro/fdm/commit/fa03cfc87aaaae337bf9fabd25ce79412e7aaa6e) Thanks [@SvenVw](https://github.com/SvenVw)! - Update the user guide for BLN3: fields without a main cultivation in the selected year get no soil quality score and no measures.

- [#927](https://github.com/nmi-agro/fdm/pull/927) [`2c9cc22`](https://github.com/nmi-agro/fdm/commit/2c9cc22ce8043d60dc8bd8c36d569bef18af52af) Thanks [@SvenVw](https://github.com/SvenVw)! - Update `@hookform/resolvers` to v7 and `postgres` to v4.
- Updated dependencies [[`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`7ff6748`](https://github.com/nmi-agro/fdm/commit/7ff67483a033d2b92f4015d8eaa630490cbb885e), [`7ff6748`](https://github.com/nmi-agro/fdm/commit/7ff67483a033d2b92f4015d8eaa630490cbb885e), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`e33bc95`](https://github.com/nmi-agro/fdm/commit/e33bc95a03a642c9c348289810db6bd22f135732), [`9cad66c`](https://github.com/nmi-agro/fdm/commit/9cad66c633ae4e1a213491a73169ffa28875bfd5), [`55ae6ba`](https://github.com/nmi-agro/fdm/commit/55ae6ba549684808aa83aba0ea0f446c82fad64b), [`2b531e7`](https://github.com/nmi-agro/fdm/commit/2b531e7314856701cf8b4117da44a3e21d562636), [`466047e`](https://github.com/nmi-agro/fdm/commit/466047e621fa28f294124d25b8e8db0549cbbe9a), [`fd9d527`](https://github.com/nmi-agro/fdm/commit/fd9d527a438690728dc2331230a45ec181bef400), [`9a8d4e0`](https://github.com/nmi-agro/fdm/commit/9a8d4e0fa0af4567ecb0fbed6d270ebb178a9941), [`104576e`](https://github.com/nmi-agro/fdm/commit/104576e826ff758b74250b3edb132204b557c6c5), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`865695a`](https://github.com/nmi-agro/fdm/commit/865695a5b240ccd3806ecb91276653cbc75610df), [`e1d8e0c`](https://github.com/nmi-agro/fdm/commit/e1d8e0cda1ce0a21932f68a33dd3a0449d35bff2), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`08fe4a4`](https://github.com/nmi-agro/fdm/commit/08fe4a48a82db4d4c77001412d6380335aa60636), [`06b5af6`](https://github.com/nmi-agro/fdm/commit/06b5af679259944b36df57734bb4a8e18ef0aa5d), [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99), [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99), [`2c9cc22`](https://github.com/nmi-agro/fdm/commit/2c9cc22ce8043d60dc8bd8c36d569bef18af52af)]:
  - @nmi-agro/fdm-calculator@0.21.0
  - @nmi-agro/fdm-core@0.40.0
  - @nmi-agro/fdm-data@0.25.0
  - @nmi-agro/fdm-reports@0.1.0
  - @nmi-agro/fdm-rvo@0.7.0
  - @nmi-agro/fdm-storage@0.1.0
  - @nmi-agro/fdm-agents@0.7.0
  - @nmi-agro/fdm-helpdesk@0.4.0

## 0.39.10

### Patch Changes

- [#964](https://github.com/nmi-agro/fdm/pull/964) [`fe28324`](https://github.com/nmi-agro/fdm/commit/fe28324b3d98a90a3703bb888bfd39e3829eae1a) Thanks [@SvenVw](https://github.com/SvenVw)! - Adding or changing a measure that already runs on the field in an overlapping period now shows a clear warning instead of an unexpected error with an error code. When a measure is added to several fields at once, the fields that already have it are skipped and the message says how many fields got the measure and how many were skipped.

## 0.39.9

### Patch Changes

- [#958](https://github.com/nmi-agro/fdm/pull/958) [`284ba2f`](https://github.com/nmi-agro/fdm/commit/284ba2f56d43646de624f5de08bb8b646900abae) Thanks [@SvenVw](https://github.com/SvenVw)! - Bodemkwaliteit (BLN) and bodemmaatregelen are no longer calculated for a field without a main cultivation in the selected year. The indicator and measure pages explain that the field has no main cultivation in that year, and the indicator maps no longer show such a field as a nature field.
- Updated dependencies [[`284ba2f`](https://github.com/nmi-agro/fdm/commit/284ba2f56d43646de624f5de08bb8b646900abae)]:
  - @nmi-agro/fdm-calculator@0.20.1
  - @nmi-agro/fdm-agents@0.6.1

## 0.39.8

### Patch Changes

- [#949](https://github.com/nmi-agro/fdm/pull/949) [`f0b796e`](https://github.com/nmi-agro/fdm/commit/f0b796e8e7b336f43a9ccd97922332b42c7d4e6f) Thanks [@SvenVw](https://github.com/SvenVw)! - Opening the soil analysis of a field in the atlas for a year in which the field is not part of the farm now shows the "page unavailable" message instead of the unexpected error page.

## 0.39.7

### Patch Changes

- [#933](https://github.com/nmi-agro/fdm/pull/933) [`e87b8c4`](https://github.com/nmi-agro/fdm/commit/e87b8c4a017f8ab07a14b935ead018ba0a7f47ac) Thanks [@SvenVw](https://github.com/SvenVw)! - The fertilizer application form now rejects an amount above 100,000 kg/ha and shows the maximum in the unit of the selected fertilizer, for example "Hoeveelheid mag niet groter zijn dan 95,23 m³/ha". The impact preview of the bulk edit shows the same limit instead of calculating with the amount. When an amount is rejected while saving, for example in the bulk edit, a warning with the maximum in the unit of that fertilizer is shown instead of a general error. Moving a fertilizer application in the timeline keeps its stored amount.
- Updated dependencies [[`e87b8c4`](https://github.com/nmi-agro/fdm/commit/e87b8c4a017f8ab07a14b935ead018ba0a7f47ac)]:
  - @nmi-agro/fdm-core@0.39.2
  - @nmi-agro/fdm-agents@0.6.1

## 0.39.6

### Patch Changes

- [#917](https://github.com/nmi-agro/fdm/pull/917) [`300a018`](https://github.com/nmi-agro/fdm/commit/300a0185e41d5cd2b47932d9a11f203f72e77cfb) Thanks [@SvenVw](https://github.com/SvenVw)! - Update Better Auth to 1.7.16. When a Google or Microsoft sign-in cannot be linked to an existing account because the provider did not confirm the email address, the sign-in page now explains this and offers a sign-in link by email.
- Updated dependencies [[`300a018`](https://github.com/nmi-agro/fdm/commit/300a0185e41d5cd2b47932d9a11f203f72e77cfb)]:
  - @nmi-agro/fdm-core@0.39.1
  - @nmi-agro/fdm-agents@0.6.1

## 0.39.5

### Patch Changes

- [#906](https://github.com/nmi-agro/fdm/pull/906) [`7131ba8`](https://github.com/nmi-agro/fdm/commit/7131ba85bf5bf137767a2227010e97742b2c0915) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - People with the Researcher role on a farm now see the BRP cultivation suggestions, but they won't be able to accept it through the user interface, and instead they will see a message instructing them to ask the farm owner to apply the suggestion. This change applies to the farm dashboard, fields table, and the nutrient advice table (if it shows a suggestion at all).

## 0.39.4

### Patch Changes

- [#905](https://github.com/nmi-agro/fdm/pull/905) [`533d76a`](https://github.com/nmi-agro/fdm/commit/533d76aa36c61fe1e62c51fe30be5a254225922f) Thanks [@SvenVw](https://github.com/SvenVw)! - Opening a link to an organization invitation that can no longer be used now explains why, instead of showing the error page: the invitation has expired, was already accepted, was rejected earlier, or was cancelled by the organization. Invitations that do not exist or are meant for another account show "Uitnodiging niet beschikbaar". The "Terug naar mijn organisaties" button on these messages now works as well.

## 0.39.3

### Patch Changes

- [#903](https://github.com/nmi-agro/fdm/pull/903) [`931a0f0`](https://github.com/nmi-agro/fdm/commit/931a0f014742d4011fe274accb3d11190ddb43ef) Thanks [@SvenVw](https://github.com/SvenVw)! - Pages no longer crash with an error page when the browser translates the app, for example on the KvK lookup and when selecting fields on the map. Choosing a value in a dropdown no longer crashes the page, and the cultivation picker shows the chosen cultivation again. Labels next to icons and spinners now also update correctly in a translated page.

## 0.39.2

### Patch Changes

- [#899](https://github.com/nmi-agro/fdm/pull/899) [`8fc4883`](https://github.com/nmi-agro/fdm/commit/8fc4883b4863acfce072e766c3c51af86e437351) Thanks [@SvenVw](https://github.com/SvenVw)! - Fixed several forms showing the full-page error screen instead of a warning toast when an action fails, for example accepting all BRP main-cultivation suggestions on the farm dashboard, deleting a fertilizer application on the timeline, removing a fertilization plan and saving profile settings. Warning and error toasts from a failed action now also appear right away, instead of only after the next page navigation. Validation errors from these forms are no longer reported twice with a second error code. Deleting a fertilization plan now refreshes the list even when its PDF file could not be removed from storage. Error responses sent to the browser no longer include the underlying error message, only a user-facing message and the error code that support can look up.

## 0.39.1

### Patch Changes

- [#895](https://github.com/nmi-agro/fdm/pull/895) [`8ab6b11`](https://github.com/nmi-agro/fdm/commit/8ab6b11b488043b6fa8b2f7f0d71d59840b9999b) Thanks [@SvenVw](https://github.com/SvenVw)! - Fixed the KvK lookup reporting the same result on every render. When creating a farm, "Wijzigen" after a lookup now returns to the KvK step instead of freezing the page, and on the farm settings page fields filled in from KvK can be edited again.

## 0.39.0

### Minor Changes

- [#865](https://github.com/nmi-agro/fdm/pull/865) [`1815c11`](https://github.com/nmi-agro/fdm/commit/1815c114315972636f58763ba5290119aa82f6ac) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Added the Atlas map layer "Bemestingsadvies". It colours every field of a farm by the nutrient advice for the selected nutrient (in kg/ha): still to apply, percentage of the advice, or the advice itself. Hovering a field shows the advice, the amount already applied and the amount still to apply; clicking a field opens its fertilization advice page. The per-field advice calculation is now shared with the Bemestingsadvies overview. The Bemestingsadvies overview has a "Kaartweergave" button to open the layer, and the layer has a "Tabelweergave" button back to the overview.

  In "Nog te geven" the fields are shaded from light (nothing left to apply, also when more than the advice was applied) to dark (the largest amount still to apply on the farm). In "% van advies" the fields are shaded on a continuous scale of the percentage of the advice applied, from orange (too little) through green (around 100 %) to red (too much), so small differences between fields stay visible. Fields with an advice of 0 and nothing applied are shown as "Geen behoefte" instead of "advice met". The legend shows the number of fields under, on and over the advice, the progress while the advice is calculated and a message when no field has advice. The tooltip also shows the percentage of the advice applied. On phones the controls span the width and the legend starts collapsed; on touch screens the controls are larger.

  The advice now appears per field as soon as it is calculated, on the map and in the Bemestingsadvies overview, with the progress shown ("Advies berekend voor X van N percelen"). The next field starts as soon as any running calculation finishes, instead of waiting for the slowest field of a batch.

  The farm row in the Bemestingsadvies overview now states whether it shows the area-weighted average per hectare ("Bedrijfsgemiddelde") or the total for the farm ("Bedrijfstotaal"), with a tooltip that explains the calculation.

  The map, the overview table, the progress bars and the summary cards now use the same status colours for nutrient advice: orange below 90 % of the advice, green within 90–110 %, red above 110 %. EOC is never flagged as too much, so it is only orange or green. Previously the overview table used a 105 % threshold with red for a deficit and amber for excess, and the summary cards showed a deficit in red and excess in orange.

- [#874](https://github.com/nmi-agro/fdm/pull/874) [`8a4ec5f`](https://github.com/nmi-agro/fdm/commit/8a4ec5f2e76a37f6ed0f1a7dca0a5e9afcf7a990) Thanks [@SvenVw](https://github.com/SvenVw)! - Redesign the page for adding one fertilizer application to several fields, from both the fields table and the rotation table. Before saving, the page now shows the farm's gebruiksruimte and filling, the area-weighted N, P₂O₅ and K₂O advice and the area-weighted nitrogen balance of the selected fields, and a per-field breakdown. All values show the effect of the application while the form is filled in, without saving. The effect is calculated in the browser from data loaded once with the page, so it updates directly while typing. Fields can be left out of the application from the field table. Exceeding a farm norm shows a warning but does not block saving. When buffer strips are selected, a warning offers to exclude them with one click.

  Adding an application from the rotation table now also runs in a single transaction and ignores duplicate fields, like the fields table already did.

  The fertilizer page of a single field now shows the form directly on the page instead of in a dialog, and uses the same impact blocks: the gebruiksruimte of the field (with a switch to the whole farm), the advice and the nitrogen balance of the field, before and after the application. The saved applications are shown at the top of the page in a table with the workable nitrogen, phosphate and potassium each application supplies. Changing an existing application loads it into the same form and previews the effect of the change.

  The applications of a fertilizer, opened from the fields table or the rotation table, are now shown on their own page instead of in a dialog. Several applications can be selected and changed or removed together, with the effect on the farm norms, advice and nitrogen balance shown while the form is filled in. Old links to change applications from the bulk page are redirected to this page.

  Near the save button, the page now gives one verdict on the same level as the norms block: per norm the room that is left or by how much it is exceeded, on a field page also the verdict for the whole farm (which is what counts legally), and neutral notes when the nitrogen balance ends above its target or a field ends above the advice. Saving is never blocked. Other improvements on these pages:

  - The advice on the field page is always based on the main cultivation, shown as a coloured dot; the field table shows cultivations as badges, as in the rotation table.
  - Statuses are named precisely ("Geen advies", "Geen balans") and calculation errors are shown in Dutch, with the option to try again.
  - The field selection has a search field and buttons to select all fields with the crop or none.
  - An application method is filled in when a fertilizer has only one, and all required fields are marked.
  - Removing applications asks for confirmation with the effect on the nutrient supply.
  - In the farm creation wizard, the bulk page keeps the wizard header, and the breadcrumb shows the rotation step.

- [#873](https://github.com/nmi-agro/fdm/pull/873) [`05fcc10`](https://github.com/nmi-agro/fdm/commit/05fcc106e6bf1c5018c436c0d33f296a75f137ba) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Added the option `useEffectiveNitrogen` to the nitrogen balance to calculate the nitrogen supply by fertilizers with effective nitrogen (`p_n_rt * p_n_wc`) and soil mineralization with the MINIP model. Nitrate leaching is based on the surplus of the balance with total nitrogen in both modes. The default remains total nitrogen. In the app, the nitrogen balance pages let you choose between calculating with total nitrogen or with effective nitrogen; the target and status are only shown for the balance with total nitrogen.

- [#832](https://github.com/nmi-agro/fdm/pull/832) [`5bdacae`](https://github.com/nmi-agro/fdm/commit/5bdacaeb5a0d54d277ebaf124e8796aff3b70eed) Thanks [@SvenVw](https://github.com/SvenVw)! - Add farm groups for organizations. Organization farms in the farm overview are shown under collapsible group headers when groups exist. The organization farms table gets a "Groepen" column, a group filter and a bulk action to assign farms to groups. The organization balance pages (nitrogen, organic matter), indicators, measures and the atlas indicators map get a group picker that selects the farms that are part of a group in the selected calendar year. The organization page lists the groups and shows the groups on each farm card for the selected year. Groups are managed on the new `/organization/:slug/:calendar/groups` overview, with a page per group that lists the periods of its farms in the selected year. Throughout the organization, a farm belongs to a group in a year when it is part of the group at some point in that year. For every farm, users set the dates from which and until which it is part of a group with the shared date picker; the start date defaults to 1 January of the selected year and there is no default end date. Periods can be edited afterwards and an end date before the start date is rejected. A period recorded by mistake can be deleted, as if the farm never was part of the group in it. These are the dates of the period itself, not the moment of the change.

- [#836](https://github.com/nmi-agro/fdm/pull/836) [`7834467`](https://github.com/nmi-agro/fdm/commit/783446725425745c6a0f931f86c9d2ca81e30be2) Thanks [@SvenVw](https://github.com/SvenVw)! - Look up a farm's name and address in the KvK Handelsregister by KvK number. When creating a farm, users now start with their KvK number and can skip this step if they have none; the farm address and postal code can also be entered right away. The farm settings page has an "Ophalen uit KvK" action as well. The lookup is enabled with `KVK_API_KEY` (and optionally `KVK_API_BASE_URL`) and is hidden when not configured.

- [#870](https://github.com/nmi-agro/fdm/pull/870) [`fdad56f`](https://github.com/nmi-agro/fdm/commit/fdad56f8f24e47a68322272c0e201780dbd59a57) Thanks [@SvenVw](https://github.com/SvenVw)! - Redesign the Mineralisatie app (Labs) around Dyna v2. The farm overview shows how many fields are calculated, a sortable table with per field the available nitrogen, uptake and leaching, and the fields that need attention: an expected nitrogen shortage, rain around a planned application or harvest, a nitrogen surplus or a failed calculation. Fields without a harvest are grouped per crop and link to the harvest form of the crop rotation, where the harvests or cuts of all those fields can be entered at once; that form now returns to the page that opened it. The field page shows an interactive chart of nitrogen supply, uptake, available nitrogen and nitrate leaching with sowing, fertilization and harvest events, the weather forecast, the workable nitrogen balance, the data used for the calculation, and a what-if scenario to shift or change applications and harvests; for grassland every cut of the year is shown and cuts can be changed, added or removed. Each harvest shows the same fields as the harvest form for its crop (for grassland the yield and crude protein); a new cut starts with the usual values for the crop, and saving stores the harvests with these values. Amounts below 1 can be typed in the scenario. The effect of a scenario is shown next to the chart and on the event lane, and before saving the page lists what will change in the fertilization plan. Planning, growing season and evaluation are pre-selected based on the date and can be switched. The order of the page follows the phase: when planning, the scenario sits right under the chart; in the growing season the nitrogen balance and attention points come first, followed by the weather and the scenario. When the harvest is missing, the page asks for the measured or planned harvest, with the same fields as the harvest form for the crop, filled in with its usual values; they can also be left empty to save only the date. The pages for soil nitrogen supply (MINIP, PMN, Century) are removed. Calculations stream in per field, so the page no longer waits for all fields.

  Return links after saving (for example on the fertilizer application, fertilizer and harvest forms) are now resolved against the app's own address, so a crafted link can no longer send users to another site.

  The weather forecast is shown in the growing season only. Harvests or cuts of one cultivation need at least 10 days between them for the calculation: a harvest closer to the previous one is left out, and the page and farm overview warn which ones were not included. In a scenario, any number of cuts can be added, as long as they are at least 10 days apart.

  A note under the page title says the Mineralisatie pages are experimental in design and model, available to test users only, and links to Ondersteuning for feedback.

- [#841](https://github.com/nmi-agro/fdm/pull/841) [`c4e9c36`](https://github.com/nmi-agro/fdm/commit/c4e9c36c3173ba737477a8372db00e13802a2787) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Adopted React compiler to simplify development, make programming errors visible, and to improve client-side performance. Fixed any errors that the new linting rules have surfaced.

- [#883](https://github.com/nmi-agro/fdm/pull/883) [`9c305d2`](https://github.com/nmi-agro/fdm/commit/9c305d231a849e5ff72d2afd76ee129be17bee1d) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Organization slugs can no longer be changed after an organization is created, so renaming an organization keeps its URL intact. On the create form, the suggested slug now updates as you type the organization name.

- [#863](https://github.com/nmi-agro/fdm/pull/863) [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users can now only select cultivation codes that are available for the relevant year in RVO Basisregistratie Percelen. This removes unnecessary options from cultivation selection combo boxes and makes entering correct data easier. Existing cultivations stay as they are and can be part of calculations, however the user sees a warning that the cultivation code is not allowed by RVO in the given time period, naming the first unavailable year. The warning is shown on the field dashboard, the cultivation details page and when adding or editing a cultivation, and cultivation badges in the field and rotation tables show a warning triangle with a tooltip.

- [#880](https://github.com/nmi-agro/fdm/pull/880) [`b4aec7f`](https://github.com/nmi-agro/fdm/commit/b4aec7f28534e969d950430f79651dda06e933be) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixed all possible redirect issues that would be caused by the manual parsing of request.url. Also, PostHog event captures might improve since the URL pathnames are normalized now.

- [#872](https://github.com/nmi-agro/fdm/pull/872) [`1e504c1`](https://github.com/nmi-agro/fdm/commit/1e504c1d39a8c442071801bc3573581c4e36af79) Thanks [@SvenVw](https://github.com/SvenVw)! - The RVO and shapefile import review table now lets you choose per column whether to use the value from RVO or from the app, or enter your own value, before importing:

  - Every field follows RVO by default. New fields are added, conflicting fields take the RVO values, and fields that RVO no longer reports are closed. The table shows the date on which each field will be closed.
  - The import is blocked when a field has no name, no start date, or an end date that does not lie after its start date. The server checks the same rules.
  - The confirmation dialog names the fields that will be added, updated, closed or removed. It warns that removing a field also removes its cultivations, harvests, fertilizer applications, soil analyses and measures.
  - After applying the changes a confirmation message is shown. Error messages are now in Dutch.
  - Clearer wording in the table. The statuses are now "Alleen bij RVO", "Alleen in" the app and "Niet meer bij RVO", and their explanations say what happens by default. The column explanations now say that choosing an area also chooses the field boundary, and how the buffer strip is estimated for shapefile uploads.
  - Fields without a crop now also get soil estimates when they are imported.
  - A summary above the table shows how many fields there are per status, and which columns differ for the fields with differences. It also states whether the fields will match RVO after saving, or how many will differ because of your choices.
  - The table lists the fields that need a decision first. Fields that match RVO are collapsed and can be shown with one click. Ignored fields are dimmed, and a field with a problem shows that problem in its row.
  - The buttons to save stay visible while you scroll through a long list of fields.
  - Calmer status badges. Statuses that change data by default (Verschil, Alleen bij RVO, Niet meer bij RVO) get a filled badge, and the others stay neutral. Each badge has an icon, so the meaning no longer depends on color, and "Verschil" is no longer shown in red as if it were an error.
  - Better keyboard and screen reader support. Every choice and input names its column and field, for example "Gewas van Huiskavel". The status explanations are all in the header of the status column, so the badges are no longer separate tab stops. The edit buttons are larger, and the crop list only opens by itself when you ask to enter a value.

### Patch Changes

- [#854](https://github.com/nmi-agro/fdm/pull/854) [`b902111`](https://github.com/nmi-agro/fdm/commit/b90211187c7d00ad342e8d41fba1483d21dc2257) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Corrected redirects after the new fertilizer and modify fertilizer bulk actions.

- [#888](https://github.com/nmi-agro/fdm/pull/888) [`7b59617`](https://github.com/nmi-agro/fdm/commit/7b5961790b2a685918f42e7610b26178448f34fa) Thanks [@posthog-eu](https://github.com/apps/posthog-eu)! - Initialize PostHog before hydration, using the stored cookie consent for persistence, so events at the start of a page load are no longer dropped for lacking a `distinct_id`.

- [#854](https://github.com/nmi-agro/fdm/pull/854) [`b902111`](https://github.com/nmi-agro/fdm/commit/b90211187c7d00ad342e8d41fba1483d21dc2257) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixes that fertilizer application metrics nutrient advice section now shows the workable nitrogen, instead of total nitrogen, to align with nutrient advices.

- [#829](https://github.com/nmi-agro/fdm/pull/829) [`2e0ab65`](https://github.com/nmi-agro/fdm/commit/2e0ab65ac95fac055d38d494ee08aac366a11eeb) Thanks [@SvenVw](https://github.com/SvenVw)! - Use the indicator score, aggregation, exclusion and measure-ranking helpers from `fdm-calculator`, so the application and the REST API apply the same rules.

- [#861](https://github.com/nmi-agro/fdm/pull/861) [`3df3762`](https://github.com/nmi-agro/fdm/commit/3df3762b603d1047d725e382f9336c1be629d47a) Thanks [@SvenVw](https://github.com/SvenVw)! - Listed in the norms disclaimer that the generic herb codes use the leaf-crop norm, as separate norms for root and seed herbs are not (yet) applied.

- [#875](https://github.com/nmi-agro/fdm/pull/875) [`d8b1b60`](https://github.com/nmi-agro/fdm/commit/d8b1b602987a3d10448b94dbc3bd66805ef192bd) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Recommended measures now show at most one variant per measure family (for example only the strongest of "Hoger stuwpeil in hoofdwatergang" 20 cm and 35 cm), so the freed slot goes to another measure. This applies to "Aanbevolen maatregelen" on the farm measures overview, "Waar te beginnen" in the Knelpunten panel and the recommended measures per indicator on the field page. A variant is no longer recommended for a field that already has another variant of the same family.

- [#829](https://github.com/nmi-agro/fdm/pull/829) [`6dec3fc`](https://github.com/nmi-agro/fdm/commit/6dec3fc04ad7b2d428657535628e796d27fb3bce) Thanks [@SvenVw](https://github.com/SvenVw)! - Treat a missing or empty `NMI_API_KEY` as not configured. Previously the application sent the text `undefined` as the API key, so NMI API requests failed with an authorization error instead of being skipped.

- [#864](https://github.com/nmi-agro/fdm/pull/864) [`61f4354`](https://github.com/nmi-agro/fdm/commit/61f43545b7865dd7e00b6b6e6f52e6a7f9623e7a) Thanks [@SvenVw](https://github.com/SvenVw)! - List consumption and seed potato grow-out with haulm destruction after 15 August (`Consumptieaardappel, vroeg; Pootaardappelen, uitgroeiteelt (loofvernietiging na 15 augustus)`) under the unsupported situations of the nitrogen usage norms, because the haulm destruction date is not recorded.

- [#864](https://github.com/nmi-agro/fdm/pull/864) [`ea85f3d`](https://github.com/nmi-agro/fdm/commit/ea85f3dde18db37fc837f701008884d63233f06a) Thanks [@SvenVw](https://github.com/SvenVw)! - Fixes to use S_PROD instead of S_PROD_T at Indicators

- [#854](https://github.com/nmi-agro/fdm/pull/854) [`b902111`](https://github.com/nmi-agro/fdm/commit/b90211187c7d00ad342e8d41fba1483d21dc2257) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Made fertilizer bulk actions data loading more efficient and the data changes atomic.

- [#876](https://github.com/nmi-agro/fdm/pull/876) [`b8d12f1`](https://github.com/nmi-agro/fdm/commit/b8d12f19fd2c7cb859ed500dd01115e24a8b5ebc) Thanks [@SvenVw](https://github.com/SvenVw)! - Update `@hookform/resolvers` to v6.

- [#868](https://github.com/nmi-agro/fdm/pull/868) [`4f209c9`](https://github.com/nmi-agro/fdm/commit/4f209c969a41b26a67411a8ffc7ab342f244e196) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Corrected the displayed units and names of several soil parameters to match the NMI parameter definitions: `a_c_of` is now shown in g C/kg and `a_n_rt` in mg N/kg, `a_mg_co` uses the same "mmol+/kg" notation as `a_ca_co` and `a_k_co`, and these three exchangeable cations are now labelled "uitwisselbaar" instead of "totale bodemvoorraad". The input range for `a_ca_co_po` is limited to 1–100 %. Bulk density is documented in g/cm³ throughout the calculator.

- [#849](https://github.com/nmi-agro/fdm/pull/849) [`d168b19`](https://github.com/nmi-agro/fdm/commit/d168b19830443e41431e344153d9aee0680be8d7) Thanks [@SvenVw](https://github.com/SvenVw)! - Update `framer-motion` to v14 and `@remix-run/file-storage` and `@remix-run/form-data-parser` to v1.

- [#887](https://github.com/nmi-agro/fdm/pull/887) [`793908a`](https://github.com/nmi-agro/fdm/commit/793908ab4ffcde9cbd76612d0dabb9eb08a999d2) Thanks [@SvenVw](https://github.com/SvenVw)! - Redesign the "Wat is er nieuw?" page for scanning. Each change now has its own heading, and the text uses the full foreground colour at a readable line length. The latest release is expanded, and so is any release that is new since the user's previous visit. A line at the top counts these new releases and older releases are collapsed. Each release has a link anchor and its date is marked up as `<time>`. The page follows the interior type scale and uses a single column on smaller screens. The release copy has been proofread and uses formal address throughout, and one superseded statement about the 2026 grassland-renewal reductions now points to its correction. Release data moved to `app/lib/changelog.ts`.

  The sidebar notification for a new release is redesigned as a compact, flat notice that sits in the sidebar menu. It shows "Nieuw in" followed by the application name, with the title of the latest release underneath. Closing it now only hides it until the next release, so the "Wat is er nieuw?" page still shows which versions are new since the last visit. New users no longer see the notification for the release that was current when they started. The close button is larger and has an accessible label.

- Updated dependencies [[`2d9da29`](https://github.com/nmi-agro/fdm/commit/2d9da29dcf294ad8817ce8095fe02a178f49ea67), [`05fcc10`](https://github.com/nmi-agro/fdm/commit/05fcc106e6bf1c5018c436c0d33f296a75f137ba), [`cc8a891`](https://github.com/nmi-agro/fdm/commit/cc8a89101cb6a573a3822be02ced6d17224d54fa), [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f), [`cf1fb25`](https://github.com/nmi-agro/fdm/commit/cf1fb25994f3d8485410e826fc4220143acd4050), [`2e0ab65`](https://github.com/nmi-agro/fdm/commit/2e0ab65ac95fac055d38d494ee08aac366a11eeb), [`1970cef`](https://github.com/nmi-agro/fdm/commit/1970cef75abba6dd5c831a7a70b71c27d043689b), [`0faf07a`](https://github.com/nmi-agro/fdm/commit/0faf07a43c60272aa59ee51eabc4ac49c1168102), [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f), [`d8b1b60`](https://github.com/nmi-agro/fdm/commit/d8b1b602987a3d10448b94dbc3bd66805ef192bd), [`fdad56f`](https://github.com/nmi-agro/fdm/commit/fdad56f8f24e47a68322272c0e201780dbd59a57), [`8498cbc`](https://github.com/nmi-agro/fdm/commit/8498cbce7096b00e466225cbd8b9a2c57bb702e9), [`fa57acb`](https://github.com/nmi-agro/fdm/commit/fa57acb13cb01e8e896661d01cbe3099f150552e), [`4f209c9`](https://github.com/nmi-agro/fdm/commit/4f209c969a41b26a67411a8ffc7ab342f244e196), [`0e9b593`](https://github.com/nmi-agro/fdm/commit/0e9b593b0080553b243d23f68bf56d972d651eda), [`b8d12f1`](https://github.com/nmi-agro/fdm/commit/b8d12f19fd2c7cb859ed500dd01115e24a8b5ebc), [`f7c4ff2`](https://github.com/nmi-agro/fdm/commit/f7c4ff2f57048bb0d5e88a90c2e7d85294ab9d7b)]:
  - @nmi-agro/fdm-calculator@0.20.0
  - @nmi-agro/fdm-core@0.39.0
  - @nmi-agro/fdm-data@0.24.0
  - @nmi-agro/fdm-agents@0.6.1
  - @nmi-agro/fdm-rvo@0.6.3

## 0.38.3

### Patch Changes

- [#852](https://github.com/nmi-agro/fdm/pull/852) [`0da61be`](https://github.com/nmi-agro/fdm/commit/0da61be1e8c3ffd33ab4a74ca77cf1b5ec19dfd7) Thanks [@SvenVw](https://github.com/SvenVw)! - Calendar years are now interpreted in Europe/Amsterdam instead of UTC, so a field ended on 31 December or 1 January is no longer shown in, or included in calculations for, the next calendar year.

  When a page of a field (field pages, nitrogen and organic matter balance, norms, nutrient advice, indicators, measures and mineralization) is opened for a calendar year in which the field is not managed, the page now shows a message instead of an empty result. The message names the field and its start or end date, links to the same page in the field's first or last year, and links to the field's settings page to correct the dates. Calculations for that page are skipped. The settings and delete pages of the field remain available.

  The field picker in the header now shows the name of the selected field when it is not managed in the selected calendar year, instead of "Onbekend perceel".

  The RVO import review table shows an RVO end date on 1 January as 31 December of the previous year, consistent with the local end date.

- [#852](https://github.com/nmi-agro/fdm/pull/852) [`f187547`](https://github.com/nmi-agro/fdm/commit/f18754758d0e1b60d89a7ba5289d8a165a968613) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix name of `S_WAT_GWQUAN` instead of `S_WAT_GWQUANT`
- Updated dependencies [[`702c643`](https://github.com/nmi-agro/fdm/commit/702c643678d15caae37cffd7a1497c0ce73954ad), [`f33e384`](https://github.com/nmi-agro/fdm/commit/f33e3847dd0e5b5222bfa9e8767cbf61f7e48fff)]:
  - @nmi-agro/fdm-core@0.38.1
  - @nmi-agro/fdm-rvo@0.6.2
  - @nmi-agro/fdm-agents@0.6.0

## 0.38.2

### Patch Changes

- [#848](https://github.com/nmi-agro/fdm/pull/848) [`79acc99`](https://github.com/nmi-agro/fdm/commit/79acc99385c5e9d6be4064b249fe6eb1cac938f3) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix importing fields from RVO for your own farm:

  - Before connecting to RVO, the user now chooses which eHerkenning they log in with: the eHerkenning of the farm itself, or the eHerkenning of their own organisation with a machtiging for the farm at RVO. The options mention the farm by name. The KvK number is only sent to RVO for a machtiging, so farmers who log in with the eHerkenning of their own farm no longer get "Toegang geweigerd".
  - When RVO denies access, the import page now shows a message for the chosen option with an "Opnieuw verbinden" button that pre-selects the other option, instead of a generic "page not available" page.
  - Updated the design of the "Percelen ophalen bij RVO" card. It now asks the choice first, explains what is read from RVO and that nothing changes before the user reviews the differences, shows the KvK number as plain text with a link to change it, and explains inline when no option is chosen yet.
  - When RVO returns no fields, the message now depends on the chosen option.
  - Farm verifications are only recorded for requests with a machtiging, as a request for the own farm does not prove the farm's KvK number.
  - The farm verification status, badges and explanations are hidden for now. The KvK number of a farm that is already verified stays locked.

- Updated dependencies [[`3ec0953`](https://github.com/nmi-agro/fdm/commit/3ec0953a87fcc2615e58f0c127b109ecacc18f7a)]:
  - @nmi-agro/fdm-rvo@0.6.1

## 0.38.1

### Patch Changes

- [#844](https://github.com/nmi-agro/fdm/pull/844) [`8cc7fb3`](https://github.com/nmi-agro/fdm/commit/8cc7fb3e92dc47d79d3f768de4e148c9f5346c59) Thanks [@SvenVw](https://github.com/SvenVw)! - Switch to the new BLN3 aggregation codes returned by the NMI API (for example `S_WAT_BLN` → `S_WAT`, `S_PROD_BLN` → `S_PROD_T`, `S_GW_QUANT_BLN` → `S_WAT_GWQUANT`). The aggregation tree, atlas map selector, field overview cards and indicators page now match on the new codes. A stored map score that is no longer valid falls back to `S_BLN`. The calculator version bump invalidates cached BLN3 results that still hold the old codes.
- Updated dependencies [[`8cc7fb3`](https://github.com/nmi-agro/fdm/commit/8cc7fb3e92dc47d79d3f768de4e148c9f5346c59)]:
  - @nmi-agro/fdm-calculator@0.19.3
  - @nmi-agro/fdm-agents@0.6.0

## 0.38.0

### Minor Changes

- [#831](https://github.com/nmi-agro/fdm/pull/831) [`0ff6213`](https://github.com/nmi-agro/fdm/commit/0ff6213fff255cc5facca238c8c2b4f999a7446c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Now the fields table also shows the selected rows in green.

- [#823](https://github.com/nmi-agro/fdm/pull/823) [`ddcd887`](https://github.com/nmi-agro/fdm/commit/ddcd887f4f9a25e545f0de354bb7a5d11af45341) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - BodemConditieScore analyses on the timeline now have a distinct icon, say "BodemConditieScore" in their popup, and link to the correct analysis view and edit pages.

### Patch Changes

- [#824](https://github.com/nmi-agro/fdm/pull/824) [`605a77c`](https://github.com/nmi-agro/fdm/commit/605a77c410bd33d921a5a398f94e4a04b013df9c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users can no longer select text (accidentally) on the rotation table by shift-clicking.

- [#822](https://github.com/nmi-agro/fdm/pull/822) [`3911253`](https://github.com/nmi-agro/fdm/commit/3911253dc4657e5ffdc2032ae138168c4d486897) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - BRP cultivation suggestions on the field dashboard and field table are now correctly shown to the user in the next route when the user tries to add them.

- [#823](https://github.com/nmi-agro/fdm/pull/823) [`ddcd887`](https://github.com/nmi-agro/fdm/commit/ddcd887f4f9a25e545f0de354bb7a5d11af45341) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Standalone fertilizer and soil analysis markers on the timeline now have a rounded shape.

## 0.37.2

### Patch Changes

- [#835](https://github.com/nmi-agro/fdm/pull/835) [`175f367`](https://github.com/nmi-agro/fdm/commit/175f36705e0a13aad2ca61d220a580b844b50c46) Thanks [@SvenVw](https://github.com/SvenVw)! - Stop reporting React Router's internal 404 and 405 responses (unmatched routes and unsupported methods, typically from bots and scanners) to Sentry. These are now logged as a single debug line with status, method and path instead of a multi-line error with stack trace.

## 0.37.1

### Patch Changes

- [#821](https://github.com/nmi-agro/fdm/pull/821) [`13aa9d6`](https://github.com/nmi-agro/fdm/commit/13aa9d63dea0ebbffba2613379b372d9b963894d) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the `RVO_LOG_XML` environment variable (`none`, `request`, `response` or `both`; default `none`) to log the SOAP XML exchanged with RVO. The value is validated at startup. Logged XML can contain farm data, so only enable it temporarily for debugging.
- Updated dependencies [[`13aa9d6`](https://github.com/nmi-agro/fdm/commit/13aa9d63dea0ebbffba2613379b372d9b963894d)]:
  - @nmi-agro/fdm-rvo@0.6.0

## 0.37.0

### Minor Changes

- [#808](https://github.com/nmi-agro/fdm/pull/808) [`311df04`](https://github.com/nmi-agro/fdm/commit/311df045e7b70a7bc490db32615f29f9e6b58dc8) Thanks [@SvenVw](https://github.com/SvenVw)! - Existing BodemConditieScore assessments can now be edited: users with write access see a "Bewerken" button on the detail page to change the date, scores, photos and notes. Photos can also be removed. Soil photo thumbnails now adapt to portrait and landscape orientation so vertical photos are no longer cropped to a thin strip.

- [#811](https://github.com/nmi-agro/fdm/pull/811) [`68be8b6`](https://github.com/nmi-agro/fdm/commit/68be8b6dff69543ffa57110c92c61fd71df44e0b) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Organization dashboard now displays the summary information only for the selected calendar year.

- [#811](https://github.com/nmi-agro/fdm/pull/811) [`0a54797`](https://github.com/nmi-agro/fdm/commit/0a54797c52fe288e322c32ebede3ab2d0134f91b) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Farm dashboard preserves an explicit calendar query year while synchronizing the calendar store, then resume redirects for calendar changes.

- [#814](https://github.com/nmi-agro/fdm/pull/814) [`71926bd`](https://github.com/nmi-agro/fdm/commit/71926bd7b58a18b7ca81905b10ddd1260b81269b) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added PostHog events before and after field fetches from the RVO (EDICrop) service. Also made sure a PostHog event is captured when the user confirms the import of the fields.

- [#796](https://github.com/nmi-agro/fdm/pull/796) [`b5526e6`](https://github.com/nmi-agro/fdm/commit/b5526e6076a8493555925a8ae5dca3c28a737453) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Made shift-click range selection work when clicking the selection checkboxes in the fields, rotation, and measures field summary tables.

- [#801](https://github.com/nmi-agro/fdm/pull/801) [`c719b86`](https://github.com/nmi-agro/fdm/commit/c719b86443891c45405acd746b8250be7a95b2b2) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added message attachment functionality in the helpdesk. Users can add attachments while they create a ticket or write a new message. Ticket assignees and senders also see any attachments in the new message email notifications. Accepted attachment types include XML and SVG files, detected via their content rather than their file extension. Agents are exempt from the regular 5-attachment limit.

- [#806](https://github.com/nmi-agro/fdm/pull/806) [`5c3b7f9`](https://github.com/nmi-agro/fdm/commit/5c3b7f9238e97a2d65d281cb6b22d5b58e6c4e83) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added inline editing to the timeline. Left click a cultivation, fertilizer application, harvest or soil analysis, or an empty spot on a field row, to open a context menu with sections for details (with a link to the item's page), adding and managing. On a cultivation you can add a fertilizer application, register a harvest or end the cultivation; on empty space you can add a cultivation, fertilizer application or soil analysis; editing opens a pre-filled form in a side sheet and deleting asks for confirmation (soil analyses can be deleted too, except BodemConditieScore analyses). Hovering a fertilizer/harvest marker and pressing Delete also removes it. On mobile, tapping an event card opens the same menu.

  In the Gantt view, drag a cultivation bar's edges to adjust its start/end date, drag the whole bar to move it, or drag a fertilizer/harvest marker to change its date. The new date is shown while dragging, harvests of single-harvest crops can be dragged past the cultivation end, and each drop is saved immediately. While saving, the timeline is greyed out with an "Opslaan..." indicator, and afterwards an "Ongedaan maken" button next to the toolbar buttons reverts the move. Canceling an edit sheet reloads the chart from the latest data.

- [#789](https://github.com/nmi-agro/fdm/pull/789) [`94bcf36`](https://github.com/nmi-agro/fdm/commit/94bcf369beba8f3e59d4b802f7a29c0589c8a7b0) Thanks [@SvenVw](https://github.com/SvenVw)! - - Upgrade default model for Gerrit to Gemini 3.7 Flash
  - Implement EU AI Act (Art. 50) and GPAI Code of Practice AI transparency disclosures across agent system prompts, UI badges, disclaimers, and documentation
  - Clarify Gerrit as an AI-agronomist and decision-support system with reasoner-verifier safeguards
  - Fix fertilizer catalogue ID resolution and farm context handling in Gerrit planner

### Patch Changes

- [#802](https://github.com/nmi-agro/fdm/pull/802) [`b16f7a6`](https://github.com/nmi-agro/fdm/commit/b16f7a67730a52ede562ba27a575aaa6dfc706a2) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Microsoft sign-in now uses the Better Auth social flow. The redirect URI in the Entra app registration must be changed to `<BETTER_AUTH_URL>/api/auth/callback/microsoft`.

- [#795](https://github.com/nmi-agro/fdm/pull/795) [`df7458f`](https://github.com/nmi-agro/fdm/commit/df7458f852d12191a8e58c59ab30abfa750282c3) Thanks [@posthog-eu](https://github.com/apps/posthog-eu)! - Fix a recurring React hydration error on the bedrijven overview page (`/farm`). The time-based greeting in the page title was computed while rendering, both on the server and again in the browser, so the two renders disagreed whenever their clocks or timezones did. The greeting is now resolved once in the loader and in a fixed timezone (`Europe/Amsterdam`), which also keeps it correct when the server runs in another timezone.

- [#811](https://github.com/nmi-agro/fdm/pull/811) [`4fe6af1`](https://github.com/nmi-agro/fdm/commit/4fe6af156ce8d0bcb85daa7708476d6fe8252062) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixed sidebar atlas tabs not navigating to the atlas for the correct selected calendar year.
- Updated dependencies [[`54fe321`](https://github.com/nmi-agro/fdm/commit/54fe321c5e2299684311d2ae07f1a1da86831c3a), [`c719b86`](https://github.com/nmi-agro/fdm/commit/c719b86443891c45405acd746b8250be7a95b2b2), [`ac78820`](https://github.com/nmi-agro/fdm/commit/ac7882026875aad8147b7a03ad094a36fa02fe52), [`94bcf36`](https://github.com/nmi-agro/fdm/commit/94bcf369beba8f3e59d4b802f7a29c0589c8a7b0), [`4eb2599`](https://github.com/nmi-agro/fdm/commit/4eb25999b4eaab2fed1079eb9c59dee7d2e82b7a)]:
  - @nmi-agro/fdm-rvo@0.5.0
  - @nmi-agro/fdm-helpdesk@0.3.0
  - @nmi-agro/fdm-core@0.38.0
  - @nmi-agro/fdm-agents@0.6.0
  - @nmi-agro/fdm-calculator@0.19.1

## 0.36.3

### Patch Changes

- [#788](https://github.com/nmi-agro/fdm/pull/788) [`ef2afe0`](https://github.com/nmi-agro/fdm/commit/ef2afe0806d8bb0f69000bb0854852f7fbf5e9b1) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - When no farm is selected (so the fieldsSaved layer is missing) gewaspercelen atlas no longer throws errors and the field tooltip/popup works.

## 0.36.2

### Patch Changes

- [#783](https://github.com/nmi-agro/fdm/pull/783) [`6338ac2`](https://github.com/nmi-agro/fdm/commit/6338ac2a769e7ddc9bcfd86049a0abc8427a968a) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixed the info popup on the fields atlas not rendering properly on touch screens sometimes.

- [#783](https://github.com/nmi-agro/fdm/pull/783) [`1ad6b5c`](https://github.com/nmi-agro/fdm/commit/1ad6b5c324123ce5776e2c39396b63b083e25233) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Sort cut weight options (snedezwaarte) from light to heavy in grassland nutrient advice per cut.

## 0.36.1

### Patch Changes

- [#786](https://github.com/nmi-agro/fdm/pull/786) [`ba7151c`](https://github.com/nmi-agro/fdm/commit/ba7151c5297e42b1d1167db06cce9f9f63434079) Thanks [@SvenVw](https://github.com/SvenVw)! - Fixed all POST actions returning `400 Bad Request` in production. `fdm-app` ran behind a TLS-terminating reverse proxy without Express `trust proxy` enabled, so `react-router-serve` always saw requests as plain `http://`. Since `react-router@8.3.1` tightened its single-fetch CSRF check to compare the full request origin (instead of just the host), the mismatch between the browser's `https://` `Origin` header and the server's reconstructed `http://` origin caused every action submission — including logout — to be rejected before the route's `action` ran.

  Replaced `@react-router/serve` with a small custom Express server (`server.js`) that enables `trust proxy`, strips any incoming `X-Forwarded-Host` header (which the proxy does not set) to avoid host-header injection, and otherwise serves the app the same way `react-router-serve` did.

  Also hardened error handling: `getThrownStatus` now recognises better-auth's `APIError` shape (`.statusCode`, not `.status`), and `/logout` now uses better-auth's `signOut` endpoint, which does not throw when the session is already invalid and always clears the session cookie, with a manual cookie-expiry fallback if it ever does throw unexpectedly.

## 0.36.0

### Minor Changes

- [#773](https://github.com/nmi-agro/fdm/pull/773) [`da715c6`](https://github.com/nmi-agro/fdm/commit/da715c6e142a35c8a4b5d0ffe47fc18e2df84cc1) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Now the user is able to view the bemestingsplan PDF before downloading it.

- [#753](https://github.com/nmi-agro/fdm/pull/753) [`9e01eb3`](https://github.com/nmi-agro/fdm/commit/9e01eb34239a08714378f227e527847a83372986) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve gebruiksruimte UI with field-level norm explanations and non-supported edge cases context:

  - Display per-norm calculation descriptions and footnote breakdowns (`normSource`) on the individual field norms page (`NormCard`).
  - Display application amounts with their display unit (`p_app_amount_display` and `p_app_amount_unit`) on the individual field norms page.
  - Move the gebruiksruimte disclaimer and edge-cases explanation component (`NormsDisclaimer`) into `FarmTitle` with a quieter inline design and collapsible details for non-supported Meststoffenwet provisions.

- [#775](https://github.com/nmi-agro/fdm/pull/775) [`17bbcc2`](https://github.com/nmi-agro/fdm/commit/17bbcc25263392d4735795653b6cc9ab578f407c) Thanks [@SvenVw](https://github.com/SvenVw)! - Hide and exclude buffer strips, nature parcels, and non-agricultural BRP codes (`nl_343` and `nl_6801`) from BLN3 indicator and measure UI views, summaries, aggregations, and actions.

- [#740](https://github.com/nmi-agro/fdm/pull/740) [`5965b17`](https://github.com/nmi-agro/fdm/commit/5965b17d8c44b981231a67cfc521d10dde464a0e) Thanks [@SvenVw](https://github.com/SvenVw)! - Add BLN3 measure advice UI: the Maatregelen and Indicatoren apps now show ranked, per-indicator measure recommendations (from the NMI `measure/advice` endpoint, always cross-checked against a fresh `measure/applicability` result) so a weak indicator score comes with a concrete "what to do about it" suggestion instead of just a diagnosis.

  - Field measure picker (`measures/:b_id`): "Aanbevolen voor dit perceel" quick-add cards, a "Sorteer op impact" option, and relative-impact bars/tooltips in the add-measure dialog; opening the dialog from a specific indicator now biases sorting towards that indicator's impact.
  - Field indicator detail (`indicators/:b_id`): each non-green indicator card gets an "Aanbevolen maatregelen" sub-section with a one-click "+ Toevoegen" action; `?indicator=<id>` deep links expand and scroll to that indicator's card.
  - Farm indicators overview (`indicators`): the Knelpunten panel gains a lazily-loaded "Waar te beginnen" section ranking the best measure(s) for the selected indicator across the farm, area-weighted by field.
  - Farm measures overview (`measures`): a lazily-loaded "Aanbevolen maatregelen" card below the measures table groups recommendations by measure and links the affected fields.

  Impact bars use the true 0–1 `measure_impact` scale, so bars are comparable across surfaces; a failed advice fetch hides the recommendations UI entirely instead of showing a false "no measures found" state. The "Wat is BLN3?" help dialog now explains the recommendations and the relative impact scale.
  Also fixes horizontal overflow in the shared `DialogContent` component by constraining its grid columns (`grid-cols-[minmax(0,1fr)]`), which affects all dialogs in the app.

  Layout pass on the field measures page (`measures/:b_id`): the beta badge moved into the title row, the two indicator blocks now form one tight status cluster (`ImpactSummary` lost its heavy card chrome and fixed-height scroll area), the empty state carries its own "Toevoegen" action, long field names truncate, and the map is narrower (`xl:w-80`) so the measures list clearly leads. "Invloed op bodemindicatoren" now attributes each improved indicator to the active measure(s) causing it ("Door: BM…").

- [#755](https://github.com/nmi-agro/fdm/pull/755) [`52453f4`](https://github.com/nmi-agro/fdm/commit/52453f4fe691d7502e5268438c979cdbafc0a776) Thanks [@SvenVw](https://github.com/SvenVw)! - Show per-cut nutrient advice (snedezwaarte) for grassland on the field advice page. A new "Advies per snede" card shows one row per snede: the advisor picks the applicable snedezwaarte per row (the NMI API returns one advice per snede x snedezwaarte scenario), and the advice and nitrogen filling follow that choice. For completed cuts the snedezwaarte is derived from the recorded dry matter yield, and the Oogst column shows the harvest date and kg DS/ha. Nitrogen filling per snede is shown for every year with recorded harvests; in the current year the next upcoming snede is highlighted.

  Also on the field advice page: nutrient cards now show the difference with the advice in kilograms ("-25 kg" / "+35 kg") instead of a percentage, keep two decimals for sub-kg trace elements, show the surplus when the advice is zero, and offer a "Toevoegen" shortcut when a nutrient has no applications yet. The KPI cards reuse the same 90%/110% advice-status thresholds as the per-nutrient progress bars, drop the side-stripe accents, and state explicitly when no nutrient is under or over advice. A failed advice calculation now renders an inline, actionable message instead of a full-screen error page, and the unit labels in the overview table are more legible.

- [#730](https://github.com/nmi-agro/fdm/pull/730) [`b5138de`](https://github.com/nmi-agro/fdm/commit/b5138de998000f280cdc78bbfa684b6d76c22b56) Thanks [@SvenVw](https://github.com/SvenVw)! - When a user retrieves fields from RVO via eHerkenning, the verified relationship is stored and the farm receives a verified state.

- [#730](https://github.com/nmi-agro/fdm/pull/730) [`b5138de`](https://github.com/nmi-agro/fdm/commit/b5138de998000f280cdc78bbfa684b6d76c22b56) Thanks [@SvenVw](https://github.com/SvenVw)! - Show the farm's verification status and, on the 'Toegang' page, which users have a verified relationship with the farm.

- [#773](https://github.com/nmi-agro/fdm/pull/773) [`da715c6`](https://github.com/nmi-agro/fdm/commit/da715c6e142a35c8a4b5d0ffe47fc18e2df84cc1) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Generated bemestingsplan PDFs are now saved in Google Cloud Storage and their up-to-dateness is checked by comparing the current data hash with the PDFs stored data hash.

### Patch Changes

- [#759](https://github.com/nmi-agro/fdm/pull/759) [`b25320c`](https://github.com/nmi-agro/fdm/commit/b25320cf780323c1beb00cd3d166d7a8b00747e4) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - In the rotation table for a farm and during farm creation, the cultivation variety options are now sorted alphabetically, in case there are options.

- [#765](https://github.com/nmi-agro/fdm/pull/765) [`2b0d0af`](https://github.com/nmi-agro/fdm/commit/2b0d0af57e0aa57ec39e06a106dfdd53378fba13) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - The number of fields, total area, and cultivation advice on the farm dashboard is now shown for the current selected year instead of the actual current year.

- [#752](https://github.com/nmi-agro/fdm/pull/752) [`373a57d`](https://github.com/nmi-agro/fdm/commit/373a57d6ccfd959358a7d87cc86ad67f44b4794a) Thanks [@SvenVw](https://github.com/SvenVw)! - For cultivations with `b_lu_croprotation: "grass"` and `b_lu_harvestable: "once"`, use "oogst" instead of "snede".

- [#756](https://github.com/nmi-agro/fdm/pull/756) [`d09a916`](https://github.com/nmi-agro/fdm/commit/d09a91608d37109123bf71ec19413fddd3425262) Thanks [@copilot-swe-agent](https://github.com/apps/copilot-swe-agent)! - Upgrade major dependencies: maplibre-gl 5→6 (ESM-only, namespace import migration), framer-motion 12→13, fuzzysort 3→4, @lucide/lab 0.1→0.2
- Updated dependencies [[`d51f9e5`](https://github.com/nmi-agro/fdm/commit/d51f9e515ee0015696edfc9ae39aa5c63c5f79c6), [`25d0271`](https://github.com/nmi-agro/fdm/commit/25d0271a0e932c17ff29831df53f06ce36e1e593), [`800258c`](https://github.com/nmi-agro/fdm/commit/800258c90a2bebf54f6bdb2404570138541b9707), [`e9da046`](https://github.com/nmi-agro/fdm/commit/e9da046dac5e807e04374cb9f9f2c757eff1ea5f), [`3e3230c`](https://github.com/nmi-agro/fdm/commit/3e3230cc91e57e2abc3e3df7081700391f58038b), [`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf), [`85457b3`](https://github.com/nmi-agro/fdm/commit/85457b3c39d1d4e729c89d8f7838854e4edc64d2), [`42beda5`](https://github.com/nmi-agro/fdm/commit/42beda51e13e28b4294c30a001646e17873e73be), [`8c09b32`](https://github.com/nmi-agro/fdm/commit/8c09b325c439e23556fec2194a1ff8be617e717b), [`0b481fb`](https://github.com/nmi-agro/fdm/commit/0b481fb25ff5a66bfeed2461dc1a2620287a5ff9), [`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf), [`34f19e1`](https://github.com/nmi-agro/fdm/commit/34f19e1e5c46e9b6e3a726cac2472be609391a08), [`da715c6`](https://github.com/nmi-agro/fdm/commit/da715c6e142a35c8a4b5d0ffe47fc18e2df84cc1), [`b1e8cfd`](https://github.com/nmi-agro/fdm/commit/b1e8cfda34f1f36c75460982ee4b977bc01ec5b0)]:
  - @nmi-agro/fdm-rvo@0.4.0
  - @nmi-agro/fdm-agents@0.5.2
  - @nmi-agro/fdm-data@0.23.1
  - @nmi-agro/fdm-calculator@0.19.0
  - @nmi-agro/fdm-core@0.37.0

## 0.35.3

### Patch Changes

- [#770](https://github.com/nmi-agro/fdm/pull/770) [`288e0b1`](https://github.com/nmi-agro/fdm/commit/288e0b1c1ad9144f7aa5bf2a0ba54f2bad1bfa92) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix the farm overview linking to the latest available calendar year (which can be in the future) instead of the current year when opening Atlas, elevation or soil map, which could show new users an empty year with no fields yet.

## 0.35.2

### Patch Changes

- [#742](https://github.com/nmi-agro/fdm/pull/742) [`4deb343`](https://github.com/nmi-agro/fdm/commit/4deb3437f44037fba8081ae3d08c59b6b62ff001) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix BodemConditieScore (BCS) showing an inconsistent, lower score on the BCS overview page by including the missing lab-based pH and organic matter sub-scores.

- [#742](https://github.com/nmi-agro/fdm/pull/742) [`b6d44e2`](https://github.com/nmi-agro/fdm/commit/b6d44e247b0e5badfc10d5c27f16ef838be9a061) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix missing AI observability events for Gerrit in PostHog in production

- [#742](https://github.com/nmi-agro/fdm/pull/742) [`2148993`](https://github.com/nmi-agro/fdm/commit/21489938699a9fe7795dac0132a3a32a04425c02) Thanks [@SvenVw](https://github.com/SvenVw)! - Show a minus sign for negative-direction BCS indicator scores (Plasvorming, Scheuren, Spoorvorming) on the BCS detail page, the field indicators dialog, and the new-measurement wizard, to make clear these indicators subtract from the total BodemConditieScore.

- Updated dependencies [[`b6d44e2`](https://github.com/nmi-agro/fdm/commit/b6d44e247b0e5badfc10d5c27f16ef838be9a061)]:
  - @nmi-agro/fdm-agents@0.5.1

## 0.35.1

### Patch Changes

- [#738](https://github.com/nmi-agro/fdm/pull/738) [`4e30cdb`](https://github.com/nmi-agro/fdm/commit/4e30cdbab27e8c49cbdae2ad15030ff9d4d1874d) Thanks [@SvenVw](https://github.com/SvenVw)! - Restore the card that lets new users create a farm on the initial signed-in screen.

## 0.35.0

### Minor Changes

- [#722](https://github.com/nmi-agro/fdm/pull/722) [`e68b083`](https://github.com/nmi-agro/fdm/commit/e68b083aa23040fa9253011b7ccdafed6e70d160) Thanks [@SvenVw](https://github.com/SvenVw)! - Support helpdesk tickets from email senders without an account, and let administrators block unwanted senders.

  - `requester_email` has been added to the `tickets` table and `messages.sender_id` is now nullable, so an inbound email from an unknown sender can become a ticket. The interface shows the email address instead of a blank requester name.
  - `moveInboundEmailTicketsToPrincipalUnchecked` links earlier email tickets and their messages to a principal when that sender later creates an account, so their support history appears in the in-app helpdesk on first sign-in.
  - A new `blocked_emails` table and the `getEmailBlock`, `getMatchingEmailBlock`, `getEmailBlocks`, `addEmailBlock` and `removeEmailBlock` functions allow blocking senders, with case-insensitive matching and a guard against excessively long email addresses. Blocked senders can be managed from the support settings.

- [#678](https://github.com/nmi-agro/fdm/pull/678) [`d3bf80a`](https://github.com/nmi-agro/fdm/commit/d3bf80a9d3935d03776ba7dbe5408044fb7c5587) Thanks [@SvenVw](https://github.com/SvenVw)! - Add a farm/field picker dialog for inactive sidebar links when no farm is selected

  - Clicking a farm-scoped sidebar item (Kalender, Percelen, Bouwplan, Maatregelen, Meststoffen, Apps links) while no farm is selected now opens a dialog to pick one of your farms, or create a new one if you don't have any yet
  - "Kies een perceel" additionally asks which field of the chosen farm to open, and navigates straight to that field's page instead of the fields overview

- [#702](https://github.com/nmi-agro/fdm/pull/702) [`24b26ad`](https://github.com/nmi-agro/fdm/commit/24b26adcf17fc22109943e3c45de670bb99ba4e8) Thanks [@SvenVw](https://github.com/SvenVw)! - Add responsive mobile view for the Timeline page. On viewports narrower than 768px, and on landscape viewports up to 1024px wide, the Gantt chart is replaced by a date-grouped event feed with sticky headers, a sticky active-cultivations bar, month/year filtering, a Datum/Veld toggle, collapsible field-grouped view, infinite scroll, and empty states.

- [#708](https://github.com/nmi-agro/fdm/pull/708) [`0ccf41d`](https://github.com/nmi-agro/fdm/commit/0ccf41d4d61047001c4ece0b8163b94b1d18339b) Thanks [@SvenVw](https://github.com/SvenVw)! - Add to the landing page a section about the Indicators and Measures features

- [#712](https://github.com/nmi-agro/fdm/pull/712) [`43ba345`](https://github.com/nmi-agro/fdm/commit/43ba345bb838ed671b8eefb5b3aa6b35b169cd2c) Thanks [@SvenVw](https://github.com/SvenVw)! - Gerrit is now Renure-aware. Added an `includeRenure` fertilizer plan strategy (RVO mestcodes 130-134) with a new "RENURE" prompt section explaining the 80 kg N/ha norm (on top of the 170 kg dierlijke-mest norm). `searchFertilizers` now exposes `p_type_rvo` and, together with `simulateFarmPlan`'s new compliance check, only filters/flags Renure products when `includeRenure` is false **and** the plan's calendar year is 2026 or later — Renure has no legal meaning before 2026, so the toggle never affects earlier years.

- [#704](https://github.com/nmi-agro/fdm/pull/704) [`83bbd53`](https://github.com/nmi-agro/fdm/commit/83bbd53875b98518811fc28d9833a2cb73c0c2ff) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users can now upload their profile picture and organizations can now upload their logo, which will be stored in the GCS and displayed using the existing user.image and organization.logo database record fields. The profile pictures and logos, including those retrieved previously from social login, can also be deleted.

- [#718](https://github.com/nmi-agro/fdm/pull/718) [`51edad7`](https://github.com/nmi-agro/fdm/commit/51edad7f9d198adcd43cbfdae76e64d2e4ee6c16) Thanks [@SvenVw](https://github.com/SvenVw)! - Added calculation for Nitrogen Supplying Capacity (NLV / `d_n_supply_base`) across soil cards, the field overview dashboard, fields table, and the soil analysis atlas map layer.

- [#709](https://github.com/nmi-agro/fdm/pull/709) [`cafdfab`](https://github.com/nmi-agro/fdm/commit/cafdfab2df7ce784ed3044d9b5feee9078e4ebee) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Modernized the Gerrit status view using the new shadcn marker components. Now each tool call and each reasoning step is displayed individually, and the user can see how many times each tool is called too, and in what order.

- [#678](https://github.com/nmi-agro/fdm/pull/678) [`b493b62`](https://github.com/nmi-agro/fdm/commit/b493b6217a0dc873275f51287af017480c1a8593) Thanks [@SvenVw](https://github.com/SvenVw)! - Added Teeltassistent on the farm dashboard for fields missing a main cultivation, with 1-step BRP suggestion acceptance and a review modal.

- [#695](https://github.com/nmi-agro/fdm/pull/695) [`9baf550`](https://github.com/nmi-agro/fdm/commit/9baf550068f302482a20887273a52e74bcab48e3) Thanks [@SvenVw](https://github.com/SvenVw)! - Added a farm-level "Tijdlijn" page with a Gantt chart overview of cultivations, fertilizer applications, harvests, and soil samplings across all fields, with zoom levels, filters, and a mobile placeholder.

- [#721](https://github.com/nmi-agro/fdm/pull/721) [`35991ad`](https://github.com/nmi-agro/fdm/commit/35991ad45f0b40e64535cf52db1ea5415a07114a) Thanks [@SvenVw](https://github.com/SvenVw)! - At the list of measures make measures that are not applicable or not yet applicable inactive and thus unable to select. Also an explanation is shown to explain why the measure is not applicable for the field. At farm level show for how many fields the measure is applicable if not all and set the fields to inactive for selection when not applicable

- [#722](https://github.com/nmi-agro/fdm/pull/722) [`e68b083`](https://github.com/nmi-agro/fdm/commit/e68b083aa23040fa9253011b7ccdafed6e70d160) Thanks [@SvenVw](https://github.com/SvenVw)! - Add agent scheduling, availability and automatic ticket routing to the helpdesk.

  - Administrators can add and edit agents, change their role and set them active or inactive from an agent management screen.
  - Agents have an `assignment_tier` (1 = first line, 2 = second line, 3 = escalation only), a set of `work_days` (default Monday through Friday) and an optional `max_tickets` limit on concurrent assignments (default 20).
  - Absences can be scheduled per agent through the new `agent_absences` table, with a start and end date, a reason (holiday, day off, sick or other) and an optional note, covered by `scheduleAbsence`, `updateAbsence`, `cancelAbsence`, `getAbsence`, `getAbsencesForAgent`, `getAbsencesForAgentsOnDate` and `getAllAbsences`.
  - The stored `agents.availability_status` column has been dropped. Availability is now derived: an agent is available when scheduled to work today and not covered by an absence. `getAgentAvailabilityStatuses` and `isAgentScheduledOn` are the canonical helpers for display code and apply the same rules that `getAvailableAgents` applies server-side, so the interface and the assignment logic cannot drift apart.
  - `autoAssignTicket` assigns a ticket to the least-loaded available agent. `getAvailableAgents` selects agents that are active, scheduled on that weekday, not absent and below their ticket ceiling, ordered by assignment tier, then number of active primary assignments, then a priority-weighted workload (low 1, normal 2, high 4, urgent 8), then display name.
  - `reassignAgentTickets` redistributes the active tickets of a departing or unavailable agent, promoting an existing co-assignee to primary where one exists and otherwise assigning to the least-loaded available agent. Reassignment is optional, and affected agents are notified by email about newly assigned tickets, capped at three emails per agent.
  - Inactive agents are no longer offered as assignment candidates.

- [#677](https://github.com/nmi-agro/fdm/pull/677) [`f03fdb6`](https://github.com/nmi-agro/fdm/commit/f03fdb6ac1ba37577e55376a1fd0b8dadbbbfd57) Thanks [@SvenVw](https://github.com/SvenVw)! - Added comprehensive PostHog product analytics instrumentation by capturing various events across the application and group them by farm, organization and year.

- [#683](https://github.com/nmi-agro/fdm/pull/683) [`62985b3`](https://github.com/nmi-agro/fdm/commit/62985b389a29920b125c89109acdd4578616f91a) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Replaced the tabs at the field soil page with 2 column layout that shows both latests values for soil parameters and a list of soil analyses

- [#678](https://github.com/nmi-agro/fdm/pull/678) [`80bb3b6`](https://github.com/nmi-agro/fdm/commit/80bb3b6c3306ad7df3d9289a2c6c32a57ae6c2a7) Thanks [@SvenVw](https://github.com/SvenVw)! - Replaced the nutrient advice overview at farm-level with a sortable, searchable datatable showing all fields and nutrients at a glance, with a per ha/totaal switch, farm-level totals, and clearer handling of fields where advice could not be calculated.

- [#670](https://github.com/nmi-agro/fdm/pull/670) [`9cbcd5a`](https://github.com/nmi-agro/fdm/commit/9cbcd5aab5fc3d5e953bc22ab9eea6e185c121a1) Thanks [@SvenVw](https://github.com/SvenVw)! - Added a context-aware Perceel collapsible group at the bottom of the Bedrijf section in the sidebar to make it easier to navigate to the field-specific pages.

- [#706](https://github.com/nmi-agro/fdm/pull/706) [`7ff7074`](https://github.com/nmi-agro/fdm/commit/7ff7074c083fd67d1d2177ceb18ac51d97d11d9c) Thanks [@SvenVw](https://github.com/SvenVw)! - In case of a client error (400, 403 and 404) show a visually distinct page than for an error (500) to make it more clear to the user.

- [#687](https://github.com/nmi-agro/fdm/pull/687) [`a88e193`](https://github.com/nmi-agro/fdm/commit/a88e193a74dbf3e7ab9e542d8f84324ef2e30331) Thanks [@SvenVw](https://github.com/SvenVw)! - Fields with no registered main cultivation ("hoofdteelt") for the active calendar year now get an NMI-estimate-based crop suggestion (sourced from the BRP). The suggestion appears on the farm dashboard's missing-cultivation banner, the field list, the field detail page, and the nutrient advice overview, and can be accepted to pre-fill the "add cultivation" form. The suggestion is silently omitted (never blocks the page) when no NMI API key is configured, no estimate is available for the year, or the NMI API call fails.

  Updated all internal call sites to use `@nmi-agro/fdm-calculator`'s new cached `getSoilParameterEstimates(fdm, ...)` signature.

- [#683](https://github.com/nmi-agro/fdm/pull/683) [`c2cdeb0`](https://github.com/nmi-agro/fdm/commit/c2cdeb02703a94409106fa0c54c97e26471aa46f) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Uploaded soil analysis PDFs are now stored in the GCS bucket, and the a_file_path in a soil analysis is set. With this, the user is able to later download the PDF. If the user deletes the soil analysis later, its saved PDF is deleted from the GCS bucket alongside it.

- [#680](https://github.com/nmi-agro/fdm/pull/680) [`95b56aa`](https://github.com/nmi-agro/fdm/commit/95b56aae746b286e8c941e45f3ec2b9d836884be) Thanks [@SvenVw](https://github.com/SvenVw)! - Add a field dashboard overview page

  - Replace the field `_index` redirect with a new field dashboard: a structured overview combining a switchable field map, current cultivation and merged fdm/BRP cultivation history, fertilizer applications and bemestingsadvies, gebruiksruimte, stikstof- and organische stofbalans, soil parameters/analyses/BodemConditieScore, BLN indicators, and maatregelen, each linking through to its detail page

- [#682](https://github.com/nmi-agro/fdm/pull/682) [`7551f6a`](https://github.com/nmi-agro/fdm/commit/7551f6a67b05b122cffad6f8463d3d0f19eac582) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - The server can now be configured to receive inbound emails from Postmarks, and in turn it can make these emails into tickets. It can also detect email replies and post these as messages under the corresponding ticket instead of making a new ticket.

- [#712](https://github.com/nmi-agro/fdm/pull/712) [`f2312b1`](https://github.com/nmi-agro/fdm/commit/f2312b1a69923d900cbe8fdd4b2c8ebd053a4ce0) Thanks [@SvenVw](https://github.com/SvenVw)! - Show the Renure norm at Gebruiksruimte for 2026 and later

### Patch Changes

- [#697](https://github.com/nmi-agro/fdm/pull/697) [`cf299dc`](https://github.com/nmi-agro/fdm/commit/cf299dc442947fd41725f0ef930a93d337f1012e) Thanks [@SvenVw](https://github.com/SvenVw)! - Unified main-cultivation ("hoofdteelt") determination with `fdm-calculator`'s correct May 15–July 15 duration rule, replacing the app's diverging "active on May 15th" logic.

- [#716](https://github.com/nmi-agro/fdm/pull/716) [`8cf22f3`](https://github.com/nmi-agro/fdm/commit/8cf22f3776811bf3682071bac7aa32a1d446ad7d) Thanks [@SvenVw](https://github.com/SvenVw)! - Replace Gemini 3.5 Flash with Gemini 3.6 Flash

- [#693](https://github.com/nmi-agro/fdm/pull/693) [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate to TypeScript V7

- [#685](https://github.com/nmi-agro/fdm/pull/685) [`500838f`](https://github.com/nmi-agro/fdm/commit/500838f40555b89c60f982032ae82b4ea27814ed) Thanks [@posthog-eu](https://github.com/apps/posthog-eu)! - Fixes a dead click at the indicator tree when clicking on the highest level score would not result into opening or closing the indicators below it.

- [#690](https://github.com/nmi-agro/fdm/pull/690) [`771489e`](https://github.com/nmi-agro/fdm/commit/771489e3e7f8767f931012ec535fbcce0e46d2a9) Thanks [@SvenVw](https://github.com/SvenVw)! - Improved the sign-in verification flow (`signin/check-your-email`, `signin/verify`, `welcome`):

  - Added a resend-code action with masked destination email and a cooldown, so the "request a new code" error copy has an actual button behind it.
  - Fixed the OTP field's accessibility: `aria-invalid` now reaches the rendered input, the error region no longer renders when empty, and focus moves back to the code field on a failed verification.
  - Auto-submit after a completed code no longer fires if the user edits the code during the reveal delay, and a manual submit click cancels the pending auto-submit.
  - Refactored `welcome.tsx` to reuse the shared `AuthLayout`/`AuthCard` components instead of duplicating the auth shell, and replaced its deprecated `Form`/`FormField` usage with the `Field` component pattern already used elsewhere (e.g. `Controller` + `Field`/`FieldLabel`/`FieldError`).
  - Gave the welcome screen a more concrete "what's next" description instead of a generic profile-completion message.

- [#678](https://github.com/nmi-agro/fdm/pull/678) [`b493b62`](https://github.com/nmi-agro/fdm/commit/b493b6217a0dc873275f51287af017480c1a8593) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve page design for farms and farm page by improving the visual hierarchy

- [#716](https://github.com/nmi-agro/fdm/pull/716) [`e8a325a`](https://github.com/nmi-agro/fdm/commit/e8a325ac5ac54ab074da53344be1309739be2b4b) Thanks [@SvenVw](https://github.com/SvenVw)! - Replace Gemini 3.1 Flash Lite with Gemini 3.5 Flash Lite

- [#716](https://github.com/nmi-agro/fdm/pull/716) [`5e81c21`](https://github.com/nmi-agro/fdm/commit/5e81c212be42a77a65df338a9261da9a3bcad4f7) Thanks [@SvenVw](https://github.com/SvenVw)! - Add PostHog event payload truncation to prevent HTTP 413 drops on large LLM generation events while preserving token usage and cost metric

- [#671](https://github.com/nmi-agro/fdm/pull/671) [`d7041c7`](https://github.com/nmi-agro/fdm/commit/d7041c70b1129fc14d07dc64883b4ff9f1437ab9) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve sign-in page accessibility, copy, and visual quality

  - Add visible label, `type="email"`, and `autoComplete` to email field (WCAG AA)
  - Fix Dutch typos and mixed formal/informal address (`je` → `u/uw`)
  - Add trust line under sign-in card with links to NMI and GitHub
  - Replace identical centered feature cards with horizontal staggered layout
  - Align shadows to flat-by-default design principle
  - Fix 4-column grid overflow on 14" laptops
  - Respect `prefers-reduced-motion` on all scroll and enter animations

- [#690](https://github.com/nmi-agro/fdm/pull/690) [`def7e8f`](https://github.com/nmi-agro/fdm/commit/def7e8f6b378cf7b9dfd89ac15e630116cd113be) Thanks [@SvenVw](https://github.com/SvenVw)! - Switch the magic-link sign-in code to a 6-digit numeric code (previously an 8-character alphanumeric code). This ensures mobile devices consistently show a numeric keypad for entry and makes the code faster to type, while remaining safe from brute-forcing thanks to the existing 5-attempts-per-15-minutes rate limit on code verification.

- [#680](https://github.com/nmi-agro/fdm/pull/680) [`95b56aa`](https://github.com/nmi-agro/fdm/commit/95b56aae746b286e8c941e45f3ec2b9d836884be) Thanks [@SvenVw](https://github.com/SvenVw)! - Introduce shared `NormProgressBar` and `AdviceProgressBar` components so gebruiksnormen bars (green within limit, red over limit, including zero-limit-with-usage) and bemestingsadvies bars (orange under 90%, green 90–110%, red over 110%, with an exemption for EOC) are colored consistently everywhere they appear

- [#680](https://github.com/nmi-agro/fdm/pull/680) [`95b56aa`](https://github.com/nmi-agro/fdm/commit/95b56aae746b286e8c941e45f3ec2b9d836884be) Thanks [@SvenVw](https://github.com/SvenVw)! - Rename the field settings page from `/overview` to `/settings` (still labeled "Gegevens")

- [#702](https://github.com/nmi-agro/fdm/pull/702) [`8c32959`](https://github.com/nmi-agro/fdm/commit/8c329590b164750676086f3e039224d14972a88b) Thanks [@SvenVw](https://github.com/SvenVw)! - Use shared component for fertilizer icons

- [#660](https://github.com/nmi-agro/fdm/pull/660) [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate for linting and formatting from Biome to oxlint and oxfmt

- Updated dependencies [[`a73a977`](https://github.com/nmi-agro/fdm/commit/a73a97733453191cd486f3261f5bb613a7f8b512), [`e68b083`](https://github.com/nmi-agro/fdm/commit/e68b083aa23040fa9253011b7ccdafed6e70d160), [`f8ca5b6`](https://github.com/nmi-agro/fdm/commit/f8ca5b6fa0ef4ee109d919e4865e27e797299160), [`af8cf53`](https://github.com/nmi-agro/fdm/commit/af8cf53a82a2c3525c56977f2746c742d04cfdb7), [`8cf22f3`](https://github.com/nmi-agro/fdm/commit/8cf22f3776811bf3682071bac7aa32a1d446ad7d), [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6), [`43ba345`](https://github.com/nmi-agro/fdm/commit/43ba345bb838ed671b8eefb5b3aa6b35b169cd2c), [`f09806b`](https://github.com/nmi-agro/fdm/commit/f09806b1df03d193740dcdbe578be42ffc611b48), [`9688dd1`](https://github.com/nmi-agro/fdm/commit/9688dd18bd247283d87f8b7d12a049291d5ffd9f), [`e68b083`](https://github.com/nmi-agro/fdm/commit/e68b083aa23040fa9253011b7ccdafed6e70d160), [`e8a325a`](https://github.com/nmi-agro/fdm/commit/e8a325ac5ac54ab074da53344be1309739be2b4b), [`bb689c9`](https://github.com/nmi-agro/fdm/commit/bb689c922ed81bd90f8b26dfb18313f655a69cad), [`5bdd718`](https://github.com/nmi-agro/fdm/commit/5bdd718665ff0e549d12aeefc8e99ad6e7add5d8), [`def7e8f`](https://github.com/nmi-agro/fdm/commit/def7e8f6b378cf7b9dfd89ac15e630116cd113be), [`5aa2d57`](https://github.com/nmi-agro/fdm/commit/5aa2d57759cbae2e44b56f88f961f58cb8146a3a), [`130a468`](https://github.com/nmi-agro/fdm/commit/130a468f037f46466f116f1106a70399f3101fcb), [`94e073f`](https://github.com/nmi-agro/fdm/commit/94e073f935c05413f12cf37cadacdfec63ac8a6d), [`c2cdeb0`](https://github.com/nmi-agro/fdm/commit/c2cdeb02703a94409106fa0c54c97e26471aa46f), [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad), [`7551f6a`](https://github.com/nmi-agro/fdm/commit/7551f6a67b05b122cffad6f8463d3d0f19eac582), [`7a774d6`](https://github.com/nmi-agro/fdm/commit/7a774d604ed390c682672bf3afc6cf6d3f411027)]:
  - @nmi-agro/fdm-data@0.23.0
  - @nmi-agro/fdm-helpdesk@0.2.0
  - @nmi-agro/fdm-calculator@0.18.0
  - @nmi-agro/fdm-core@0.36.0
  - @nmi-agro/fdm-agents@0.5.0
  - @nmi-agro/fdm-rvo@0.3.2

## 0.34.0

### Minor Changes

- [#711](https://github.com/nmi-agro/fdm/pull/711) [`845197e`](https://github.com/nmi-agro/fdm/commit/845197e28776b331f6d44e0eb64dc144e786f8f3) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Now users are able to see farm invitations for their organization even if they are just a member. This is handled through the new `include_readonly` flag that can be passed to the fdm-core `listPendingInvitationsForUser` and `listPendingInvitationsForPrincipal` methods. In fdm-app the users see no accept and decline buttons, and a message that says their admin can accept or decline the invitation, if they can't accept or decline the invitation themselves.

### Patch Changes

- Updated dependencies [[`845197e`](https://github.com/nmi-agro/fdm/commit/845197e28776b331f6d44e0eb64dc144e786f8f3)]:
  - @nmi-agro/fdm-core@0.35.0
  - @nmi-agro/fdm-agents@0.4.2
  - @nmi-agro/fdm-calculator@0.17.1
  - @nmi-agro/fdm-rvo@0.3.1

## 0.33.2

### Patch Changes

- [#701](https://github.com/nmi-agro/fdm/pull/701) [`be15738`](https://github.com/nmi-agro/fdm/commit/be1573826986a3fb735ac735f64765783cd33253) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Now users see an error message inline in the form also when trying to create a cultivation, whose end date is before the start date. This used to only work for updating a cultivation.

## 0.33.1

### Patch Changes

- [#699](https://github.com/nmi-agro/fdm/pull/699) [`b90c742`](https://github.com/nmi-agro/fdm/commit/b90c742e014944112e66e057131011d1a14ae147) Thanks [@SvenVw](https://github.com/SvenVw)! - Use at BLN3 the updated name for `CR_CSEQ` instead of `C_SEQ`

- [#699](https://github.com/nmi-agro/fdm/pull/699) [`e1ae81a`](https://github.com/nmi-agro/fdm/commit/e1ae81aafdb5308b53cf7574eb7df4b7661c3684) Thanks [@SvenVw](https://github.com/SvenVw)! - Use at BLN3 the updated name for `GW_WHC` instead of `P_WRET`

## 0.33.0

### Minor Changes

- [#674](https://github.com/nmi-agro/fdm/pull/674) [`66409d1`](https://github.com/nmi-agro/fdm/commit/66409d1a77092eaee56326fb020a4d1f001e1ec8) Thanks [@SvenVw](https://github.com/SvenVw)! - At Atlas enable the draft fields for 2026 and change for 2025 from draft to definitive fields

### Patch Changes

- [#674](https://github.com/nmi-agro/fdm/pull/674) [`3e96753`](https://github.com/nmi-agro/fdm/commit/3e96753dc5dcdeec008ec2b548bbf4a2009ed707) Thanks [@SvenVw](https://github.com/SvenVw)! - Request at Atlas field details the data for 2026 instead of 2025

- Updated dependencies [[`d4e5c73`](https://github.com/nmi-agro/fdm/commit/d4e5c73fad558934c30a1534972cd6118ff2886a), [`af91940`](https://github.com/nmi-agro/fdm/commit/af91940e7b683741787b6c37ed53580a815bfd2c), [`2a169b4`](https://github.com/nmi-agro/fdm/commit/2a169b467d8bd3900fae8f85bf19ff807312f1ce)]:
  - @nmi-agro/fdm-calculator@0.17.0
  - @nmi-agro/fdm-data@0.22.0
  - @nmi-agro/fdm-agents@0.4.1
  - @nmi-agro/fdm-core@0.34.1

## 0.32.0

### Minor Changes

- [#632](https://github.com/nmi-agro/fdm/pull/632) [`f02f477`](https://github.com/nmi-agro/fdm/commit/f02f477e4787811f0e9c77d8a398108b6ba810f2) Thanks [@SvenVw](https://github.com/SvenVw)! - Add BodemConditieScore (BCS) feature to the field page.
  - New BCS overview page (`bcs._index.tsx`) showing total BCS score and per-indicator breakdown with image gallery
  - New BCS detail page (`bcs.$a_id.tsx`) with score card, annotated image gallery and computed lab-derived pH/OM scores
  - New BCS wizard (`bcs.new.tsx`) for step-by-step field assessment:
    - Step 0: sampling date picker and optional photo upload
    - Steps 1–9: per-indicator scoring with criteria-as-buttons (direction-aware colors for negative indicators: Plasvorming, Scheuren, Spoorvorming)
    - Review step: server-side BCS preview score, prominent save button
  - Image gallery with pin, text and area annotation support; annotation number shown on image; hover highlights annotation in list
  - Mobile-friendly photo upload: single button with Camera / Galerij dropdown on mobile, regular file picker on desktop (`capture="environment"` for direct camera access)
  - Server-side BCS preview via `api.bcs-preview` route (consistent with `calculateBcs` in fdm-calculator)
  - `api.bcs-image` route for image upload with `file-type` validation
  - `bcs-derived.server.ts`: derives `BcsLabContext` from soil analyses and cultivation history using `deriveCropPlanFractions` from fdm-calculator
  - `bcs.ts`: client-safe indicator metadata, type definitions and BCS visual key constants
  - Sidebar entry "BodemConditieScore" added between Bodem and Kaart on the field page

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`5311d98`](https://github.com/nmi-agro/fdm/commit/5311d981119367a36100c3a7621359582a14f7d9) Thanks [@SvenVw](https://github.com/SvenVw)! - At the result of Gerrit show the nitrate leaching and ammmonia emmissions for the proposed fertilizer plan

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`9a8b5fa`](https://github.com/nmi-agro/fdm/commit/9a8b5fa1b0c8e34cb7c9bc9e874f77c410665350) Thanks [@SvenVw](https://github.com/SvenVw)! - Enable the user to select fertilizers for the strategy at Gerrit to ignore certain fertilizers

- [#644](https://github.com/nmi-agro/fdm/pull/644) [`cb71c41`](https://github.com/nmi-agro/fdm/commit/cb71c41565f1963e2d847ee40046660d27cd41b5) Thanks [@SvenVw](https://github.com/SvenVw)! - When uploading a shapefile with a starting date greater than the selected year, throw an error with message to explain the user has probably selected the wrong year and provide a button to switch to the most plausible year.

- [#633](https://github.com/nmi-agro/fdm/pull/633) [`bc35534`](https://github.com/nmi-agro/fdm/commit/bc355342a52c2c8369b0a8506ca23ddf7882c05d) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users can now add multiple harvests for grass at the same time, using a batch entry mode of the harvest form. This works on the field detail page's cultivations tab and the rotation table's add harvest route.

- [#641](https://github.com/nmi-agro/fdm/pull/641) [`76e4916`](https://github.com/nmi-agro/fdm/commit/76e49164ee08a277add29ce122fb480d89d9309c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Organizations can now see an overview of the BLN3 measures and indicators for the farms they have access to. They can view average indicators for each farm together on a heatmap atlas, and quickly navigate to a farm's own atlas by clicking on one of its fields. On the new organization indicators page they can see the hierarchy of indicator scores and see the top 5 offending farms, just like how they are able to see top 5 offending fields in the corresponding farm page. On the new organization measures page they can see all farm measures, and quickly navigate to the measures overview page of a farm that has a measure in one of its fields.

- [#636](https://github.com/nmi-agro/fdm/pull/636) [`98e0127`](https://github.com/nmi-agro/fdm/commit/98e0127bd3f02e193ad57a1cfef18fc10df40c67) Thanks [@SvenVw](https://github.com/SvenVw)! - Switch to use certificates for sign-in with Microsoft instead of using a client secret to improve security

- [#638](https://github.com/nmi-agro/fdm/pull/638) [`c07e18c`](https://github.com/nmi-agro/fdm/commit/c07e18c7bc178a7c052fcdde0db30a56d508587a) Thanks [@SvenVw](https://github.com/SvenVw)! - Redesign how soil quality aggregations and relations are displayed under the BLN3 bodemkwaliteit framework.
  - **Official API Aggregations**: Replaces the old, self-computed placeholder averages with aggregation scores calculated directly by the NMI API.
  - **Drill-Down Summary Tree (`AggregationTree`)**: Introduces an interactive nested tree widget. Users can view high-level root scores (`S_BLN`), expand them into branches and subcategories, and drill all the way down to the individual contributing soil indicators.
  - **BBWP Sibling Tree support**: Fully integrates the `S_BBWP` (BedrijfsBodemWaterPlan) as a sibling root card with its specific water-policy indicators whenever a field is evaluated for water and soil measures.
  - **Area-Weighted Farm Rollup**: Rolls up per-field scores to farm-level using a mathematically-correct, area-weighted average (excluding fields with missing area or scores) for accurate high-level summaries.
  - **Actionable "Knelpunten Analyse" (Pain Points Widget)**: Helps users manage large farms (e.g. 100 fields x 28 indicators) by instantly highlighting the weakest aspects of the farm and ranking the specific percelen causing those deficits, complete with links to field detail pages.
  - **Enhanced Map Colouring**: Enables coloring the interactive satellite field maps by any main aggregation (Water, Nutriëntenkringloop, Klimaat, Productie, BBWP) or sub-aggregation in the hierarchy.
  - **Collapsible Heatmap Details**: Simplifies the farm indicators page by placing the massive indicators-per-field table under a collapsible details button to reduce cognitive clutter.

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`7f501b5`](https://github.com/nmi-agro/fdm/commit/7f501b528f0df2ac9f6112e54023079cc4eca8a2) Thanks [@SvenVw](https://github.com/SvenVw)! - Add generating claryfing questions at beginning of Gerrit to get additional user input for that farm specific

- [#654](https://github.com/nmi-agro/fdm/pull/654) [`7b01678`](https://github.com/nmi-agro/fdm/commit/7b016785d4d5f98cfaa1fb4ecd52a09beef8dcdd) Thanks [@SvenVw](https://github.com/SvenVw)! - Provide button in the header to go back to the page one level up (eg. from field to farm) to improve navigation in nested pages

- [#628](https://github.com/nmi-agro/fdm/pull/628) [`f889ae6`](https://github.com/nmi-agro/fdm/commit/f889ae6f1bb0fe05c95f347fd9923295c59d3591) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added a helpdesk under the support tab, which will complement sending emails for issues encountered in fdm-app. It features ticket management and search. It lets support agents organize themselves by letting them keep track of who deals with each ticket and how much priority each ticket has. It also lets them assign tags to the tickets and categorize them. It also lets both users and agents search for the tickets they have access to and sort them, by priority, ticket creation date, tags, assignees, requesting user, or just via full-text search.

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`d333599`](https://github.com/nmi-agro/fdm/commit/d333599c83859b3f77915a1df0d651aa022dc5c0) Thanks [@SvenVw](https://github.com/SvenVw)! - Use streaming for Gerrit and show progress while awaiting the response of Gerrit

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`814c8fc`](https://github.com/nmi-agro/fdm/commit/814c8fccdbd8db794dfde6ab5f946a4e03f4377c) Thanks [@SvenVw](https://github.com/SvenVw)! - Switch default model for Gerrit to Gemini 3.5 Flash

- [#633](https://github.com/nmi-agro/fdm/pull/633) [`bc35534`](https://github.com/nmi-agro/fdm/commit/bc355342a52c2c8369b0a8506ca23ddf7882c05d) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users now see server-side error messages inline on the form, when they submit a harvest addition form and form validation fails server-side.

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`19c80d5`](https://github.com/nmi-agro/fdm/commit/19c80d54e873d28640a2e3158a874345b8c89c01) Thanks [@SvenVw](https://github.com/SvenVw)! - Add daily rate limit for Gerrit and make clear it is a research preview

- [#633](https://github.com/nmi-agro/fdm/pull/633) [`b5aba63`](https://github.com/nmi-agro/fdm/commit/b5aba638a1edfe6a771f9122bc71fa0c131e14a8) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - For harvests related to grassland use the more appropriate terms "snede" and "maaien" instead of "oogst"

### Patch Changes

- [#654](https://github.com/nmi-agro/fdm/pull/654) [`1a4c811`](https://github.com/nmi-agro/fdm/commit/1a4c811cca808368434d709203c741571b33f26a) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix 404 errors when switching farms on deep nested pages

- [#634](https://github.com/nmi-agro/fdm/pull/634) [`afdd78f`](https://github.com/nmi-agro/fdm/commit/afdd78f16fad2aef17e03e4eace48628ef7a2d51) Thanks [@SvenVw](https://github.com/SvenVw)! - Resolve all TypeScript errors in `fdm-app`, making it fully type-safe. Includes `MultiPolygon` support in `fdm-core` schema types and geometry fixes in `fdm-rvo`.

- [#640](https://github.com/nmi-agro/fdm/pull/640) [`8d52064`](https://github.com/nmi-agro/fdm/commit/8d52064330b7f4d0f82cfc772c1658723daf8ad8) Thanks [@SvenVw](https://github.com/SvenVw)! - Opt in to stable React Router v8 future flags to suppress startup warnings: `v8_splitRouteModules`, `v8_viteEnvironmentApi`, `v8_passThroughRequests`, and `v8_trailingSlashAwareDataRequests`

- [#651](https://github.com/nmi-agro/fdm/pull/651) [`656bb51`](https://github.com/nmi-agro/fdm/commit/656bb5162968e312d73c913c3e06d333f9acee75) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate to react-router v8

- [#654](https://github.com/nmi-agro/fdm/pull/654) [`9ba9eb4`](https://github.com/nmi-agro/fdm/commit/9ba9eb4bd47fd3a3fd5fb178b730f1ce237b1a61) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve coloring of the theme badges at indicators

- [#644](https://github.com/nmi-agro/fdm/pull/644) [`82befb8`](https://github.com/nmi-agro/fdm/commit/82befb81531fe233d38930cc5ed7ae0144483bba) Thanks [@SvenVw](https://github.com/SvenVw)! - Deactivate the labs pages in the sidebar during farm create wizard

- Updated dependencies [[`3d0099f`](https://github.com/nmi-agro/fdm/commit/3d0099f023fcd5e4f7746049be6cb575d6f3eedf), [`9a8b5fa`](https://github.com/nmi-agro/fdm/commit/9a8b5fa1b0c8e34cb7c9bc9e874f77c410665350), [`1e74b1a`](https://github.com/nmi-agro/fdm/commit/1e74b1ac76a0eec217020459a473c2449bb29da3), [`98e0127`](https://github.com/nmi-agro/fdm/commit/98e0127bd3f02e193ad57a1cfef18fc10df40c67), [`afdd78f`](https://github.com/nmi-agro/fdm/commit/afdd78f16fad2aef17e03e4eace48628ef7a2d51), [`7f501b5`](https://github.com/nmi-agro/fdm/commit/7f501b528f0df2ac9f6112e54023079cc4eca8a2), [`f889ae6`](https://github.com/nmi-agro/fdm/commit/f889ae6f1bb0fe05c95f347fd9923295c59d3591), [`d333599`](https://github.com/nmi-agro/fdm/commit/d333599c83859b3f77915a1df0d651aa022dc5c0), [`814c8fc`](https://github.com/nmi-agro/fdm/commit/814c8fccdbd8db794dfde6ab5f946a4e03f4377c), [`c07e18c`](https://github.com/nmi-agro/fdm/commit/c07e18c7bc178a7c052fcdde0db30a56d508587a), [`f889ae6`](https://github.com/nmi-agro/fdm/commit/f889ae6f1bb0fe05c95f347fd9923295c59d3591), [`98edeca`](https://github.com/nmi-agro/fdm/commit/98edecaebdd50ae8f0e26980cc2fc9c642e3cad9), [`98edeca`](https://github.com/nmi-agro/fdm/commit/98edecaebdd50ae8f0e26980cc2fc9c642e3cad9)]:
  - @nmi-agro/fdm-agents@0.4.0
  - @nmi-agro/fdm-rvo@0.3.0
  - @nmi-agro/fdm-core@0.34.0
  - @nmi-agro/fdm-helpdesk@0.1.0
  - @nmi-agro/fdm-calculator@0.16.0

## 0.31.0

### Minor Changes

- [#615](https://github.com/nmi-agro/fdm/pull/615) [`da09a07`](https://github.com/nmi-agro/fdm/commit/da09a073514260f098b4952b5957f58aba5dae8d) Thanks [@SvenVw](https://github.com/SvenVw)! - Add BLN3 indicators overview for farms.
  - **Tabel** (`/farm/:b_id_farm/:calendar/indicators`) – heatmap table with all 27 BLN3 indicators grouped by ecosysteemdienst (Gewasproductie, Koolstofvastlegging, Waterkwaliteit, Nutriëntenkringloop). Aggregation cards per ecosysteemdienst show farm-level averages (computed as the mean of contributing indicator scores).
  - **Kaart** (`/farm/:b_id_farm/:calendar/atlas/indicators`) – full-height MapLibre map coloured by a selected indicator score, accessible from the Atlas section. An individual indicator or ecosysteemdienst can be chosen via a floating dropdown grouped by ecosysteemdienst. Hovering a field shows its name and score.

  The "Indicatoren" sidebar entry is a direct link (not collapsible). The map layer is available as a sub-item under Atlas in the sidebar and in the Atlas layer dropdown.

- [#618](https://github.com/nmi-agro/fdm/pull/618) [`142a682`](https://github.com/nmi-agro/fdm/commit/142a6825b92d97413e9838326db922e4db680e4c) Thanks [@SvenVw](https://github.com/SvenVw)! - Add Gemini 3.5 Flash as new model for Gerrit

- [#621](https://github.com/nmi-agro/fdm/pull/621) [`c70ed2a`](https://github.com/nmi-agro/fdm/commit/c70ed2a0f4af645e2dcc59c56c041548acadbde2) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the measures pages to view, select, update and delete the adoptions of measures on farm and field level

- [#607](https://github.com/nmi-agro/fdm/pull/607) [`ab7ba85`](https://github.com/nmi-agro/fdm/commit/ab7ba85137202ba0c03d8dfd490d9366594ed8ce) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added the soil analysis atlas. Users can select different soil parameters which will show each field on the atlas coloured according the parameter's value in its soil analyses.

- [#620](https://github.com/nmi-agro/fdm/pull/620) [`419b19c`](https://github.com/nmi-agro/fdm/commit/419b19c2e1f8ee814c4f4696687a5c3f1bd3089b) Thanks [@SvenVw](https://github.com/SvenVw)! - ---
  "`@nmi-agro/fdm-app`": minor

  ***

  Farm balance pages now display the main cultivation for each field as a badge in the field list. Clicking the badge opens a dialog showing cultivation details alongside any additional cultivations for that field.

- [#607](https://github.com/nmi-agro/fdm/pull/607) [`ab7ba85`](https://github.com/nmi-agro/fdm/commit/ab7ba85137202ba0c03d8dfd490d9366594ed8ce) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users with only read access do not see the edit button for soil parameters, but an external link button to make it more clear that they only can view the value instead of editing it.

- [#619](https://github.com/nmi-agro/fdm/pull/619) [`397aea8`](https://github.com/nmi-agro/fdm/commit/397aea8a7c07537ee08bbe35b4114d5cea86d74a) Thanks [@SvenVw](https://github.com/SvenVw)! - Add field page for indicators to get an overview of the scores for the indicators and a map to quickly switch fields

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`83bf116`](https://github.com/nmi-agro/fdm/commit/83bf116c3c9d2f800731d3fd6ae575520aa44a5d) Thanks [@SvenVw](https://github.com/SvenVw)! - Add Developer Settings with API key management

  A new Developer Settings section is available at account. From there personal API keys can be created for programmatic access to FDM, be renamed, and revoked at any time. The secret key is shown only once — immediately after creation — so it can be copied to a safe place.

### Patch Changes

- [#606](https://github.com/nmi-agro/fdm/pull/606) [`6ff2c0b`](https://github.com/nmi-agro/fdm/commit/6ff2c0b5b4c354466527e2465256479c02e8012b) Thanks [@SvenVw](https://github.com/SvenVw)! - Enable `bln` catalogue for measures when creating a new farm

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`c30057e`](https://github.com/nmi-agro/fdm/commit/c30057ea07f4646bd588d93a1eba894733076dae) Thanks [@SvenVw](https://github.com/SvenVw)! - Store the credential_id in the audit table, thus session_id (when using the application) or key_id (when using the api).

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`f243894`](https://github.com/nmi-agro/fdm/commit/f243894ee8f0fe9e64d313d64a0008a7703c1f49) Thanks [@SvenVw](https://github.com/SvenVw)! - When the norms can not be determined (not a calculation error) return a distinct error message and show it as warning instead of an error to the user

- Updated dependencies [[`1454660`](https://github.com/nmi-agro/fdm/commit/145466048fb0e5e52ec2e0d4e19708722cb2c0be), [`8e454a3`](https://github.com/nmi-agro/fdm/commit/8e454a3d9af12a66b7f13ae0dd7d5e72c2d0a857), [`df22bcb`](https://github.com/nmi-agro/fdm/commit/df22bcb2516cfb04cfe97ab6f490e9a003a67ff5), [`c09b5bf`](https://github.com/nmi-agro/fdm/commit/c09b5bf87af13c2b9cb6f1200c7e293492a12a8c), [`be2f3ae`](https://github.com/nmi-agro/fdm/commit/be2f3aebd1816b832d9915bf1b7f961b16f18585), [`c30057e`](https://github.com/nmi-agro/fdm/commit/c30057ea07f4646bd588d93a1eba894733076dae), [`3319d6a`](https://github.com/nmi-agro/fdm/commit/3319d6a3b4c51dabe8e1813570350e9a851f0dd6), [`f243894`](https://github.com/nmi-agro/fdm/commit/f243894ee8f0fe9e64d313d64a0008a7703c1f49), [`e12afe4`](https://github.com/nmi-agro/fdm/commit/e12afe49ad898412dfe12f487b6a4ca46c57c66f)]:
  - @nmi-agro/fdm-agents@0.3.1
  - @nmi-agro/fdm-core@0.33.0
  - @nmi-agro/fdm-calculator@0.15.0
  - @nmi-agro/fdm-data@0.21.0

## 0.30.1

### Patch Changes

- [#610](https://github.com/nmi-agro/fdm/pull/610) [`4e7f079`](https://github.com/nmi-agro/fdm/commit/4e7f079a96314421ab860bbba367fa0628f268b0) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix shapefile upload failing with EACCES permission denied in production.The Docker runner stage now creates the `uploads/shapefiles` directory with correct ownership before switching to the non-root user, so `@remix-run/file-storage` can write temporary upload files.

## 0.30.0

### Minor Changes

- [#566](https://github.com/nmi-agro/fdm/pull/566) [`909e572`](https://github.com/nmi-agro/fdm/commit/909e572a833cfa6c6b5425fce1fc4cca467e86e2) Thanks [@SvenVw](https://github.com/SvenVw)! - Add advanced cultivation history view to atlas field details

  Introduces a spatial cultivation history flow diagram that visualises how a field's parcel boundaries changed over time (splits, merges, expansions, shrinkage). Users can toggle between the existing simple timeline ("Eenvoudig") and the new advanced view ("Uitgebreid") via a tab control. The selected tab is persisted in session storage via a Zustand store.

- [#553](https://github.com/nmi-agro/fdm/pull/553) [`16692f1`](https://github.com/nmi-agro/fdm/commit/16692f1c368e4ff24497ae1a3cbb61f4a0d1a04e) Thanks [@SvenVw](https://github.com/SvenVw)! - Add Mineralisatie app to Labs (now behind posthog feature flag) to learn more about mineralization at farm and field level with MINIP and DYNA

- [#586](https://github.com/nmi-agro/fdm/pull/586) [`3e392d1`](https://github.com/nmi-agro/fdm/commit/3e392d1f343f2212f67ca5280a4807864ff20204) Thanks [@SvenVw](https://github.com/SvenVw)! - Importing fields from RVO with eHerkenning sign-in is now available to all users

- [#565](https://github.com/nmi-agro/fdm/pull/565) [`3ce3f81`](https://github.com/nmi-agro/fdm/commit/3ce3f81256b84d1311b1ffda2eeabd9785f48964) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fertilizer application amounts are now shown in units relevant to the fertilizer type used, possibly saving the user from converting application amounts to kg/ha all the time.

- [#592](https://github.com/nmi-agro/fdm/pull/592) [`f76facd`](https://github.com/nmi-agro/fdm/commit/f76facdd86c062d3a2e5cf718e1061f9c58b0a7c) Thanks [@SvenVw](https://github.com/SvenVw)! - Add a short field-level explanation for the fertilizer plan generated by Gerrit to gain more insights in the provided plan

### Patch Changes

- [#559](https://github.com/nmi-agro/fdm/pull/559) [`580efc8`](https://github.com/nmi-agro/fdm/commit/580efc8496f5bad1be03f891ad4840f7c86f2fdb) Thanks [@SvenVw](https://github.com/SvenVw)! - Pre-bundle heavy transitive deps that workspace packages pull in, so they are processed once rather than on every cold dev start

- [#557](https://github.com/nmi-agro/fdm/pull/557) [`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b) Thanks [@SvenVw](https://github.com/SvenVw)! - Bump to TypeScript V6

- [#591](https://github.com/nmi-agro/fdm/pull/591) [`e396027`](https://github.com/nmi-agro/fdm/commit/e396027e4422b0dbb402ed7d965d155c7c79424c) Thanks [@SvenVw](https://github.com/SvenVw)! - In case Microsoft does not provide an email address at sign-in, ask users to use the magic link instead

- [#559](https://github.com/nmi-agro/fdm/pull/559) [`9bf5e02`](https://github.com/nmi-agro/fdm/commit/9bf5e0223fbfe69c21eef59491393aa63307f18b) Thanks [@SvenVw](https://github.com/SvenVw)! - Optimize the use of `turf` by only loading modules that are used

- [#571](https://github.com/nmi-agro/fdm/pull/571) [`9ff980b`](https://github.com/nmi-agro/fdm/commit/9ff980bd54d7aa37a0f4d1d5d48faffb45abd7b4) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - The cultivation and field count list seen on field selection atlas pages now becomes scrollable when there are too many different cultivations to display, ensuring that the "Sla geselecteerde percelen op" button is always reachable.

- [#590](https://github.com/nmi-agro/fdm/pull/590) [`aec6106`](https://github.com/nmi-agro/fdm/commit/aec6106e99dc6fa2529472637e33c133a5dd0e15) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - The show-productive-only button on rotation tables works again. The search terms and the show-productive-only selection are now shared between field and rotation tables, and this is shown to the user properly.

- [#559](https://github.com/nmi-agro/fdm/pull/559) [`f034ed9`](https://github.com/nmi-agro/fdm/commit/f034ed978adb9796973d781ab25a6e4bbf650d78) Thanks [@SvenVw](https://github.com/SvenVw)! - In the docker build install only production dependencies

- Updated dependencies [[`16692f1`](https://github.com/nmi-agro/fdm/commit/16692f1c368e4ff24497ae1a3cbb61f4a0d1a04e), [`367d4d3`](https://github.com/nmi-agro/fdm/commit/367d4d307df9df1ba54de4ad764e40998671d065), [`a922790`](https://github.com/nmi-agro/fdm/commit/a922790e92121bf5c1371885e17533fab3c27bf8), [`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b), [`9b8c9b1`](https://github.com/nmi-agro/fdm/commit/9b8c9b1ac31e33cde360561aeffb04a5766afa8d), [`e396027`](https://github.com/nmi-agro/fdm/commit/e396027e4422b0dbb402ed7d965d155c7c79424c), [`3ce3f81`](https://github.com/nmi-agro/fdm/commit/3ce3f81256b84d1311b1ffda2eeabd9785f48964), [`b278794`](https://github.com/nmi-agro/fdm/commit/b278794c06af35ce5996965f6bfa020332e6270f), [`7d01bfc`](https://github.com/nmi-agro/fdm/commit/7d01bfcebb3e17dfa16217d462012976dff034d9), [`f76facd`](https://github.com/nmi-agro/fdm/commit/f76facdd86c062d3a2e5cf718e1061f9c58b0a7c), [`1d8bbf1`](https://github.com/nmi-agro/fdm/commit/1d8bbf18f00b237dfd99272b9a0662d352d27d53)]:
  - @nmi-agro/fdm-calculator@0.14.0
  - @nmi-agro/fdm-agents@0.3.0
  - @nmi-agro/fdm-data@0.20.0
  - @nmi-agro/fdm-core@0.32.0

## 0.29.6

### Patch Changes

- [#584](https://github.com/nmi-agro/fdm/pull/584) [`5330bea`](https://github.com/nmi-agro/fdm/commit/5330bea6de0afe02d811ceaeb0af022554ce76cb) Thanks [@SvenVw](https://github.com/SvenVw)! - Increase SSR stream timeout from 90s to 150s to prevent React stream aborts for farms with many fields

- Updated dependencies [[`4da1980`](https://github.com/nmi-agro/fdm/commit/4da19808a0dc21f2be07c9d490a54f0ef61c027a)]:
  - @nmi-agro/fdm-calculator@0.13.3
  - @nmi-agro/fdm-agents@0.2.1

## 0.29.5

### Patch Changes

- [#569](https://github.com/nmi-agro/fdm/pull/569) [`6fd2c63`](https://github.com/nmi-agro/fdm/commit/6fd2c6312c08ef4ae3934761d6f5242b16c779a7) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix the "Gewasresten achterlaten" input visibility to depend on crop rotation category (`b_lu_croprotation === 'cereal'`) and ensure its default value is `undefined` when hidden.

- Updated dependencies [[`8d7bf3f`](https://github.com/nmi-agro/fdm/commit/8d7bf3f26700d764a8d253087e1b966dc47d035e)]:
  - @nmi-agro/fdm-calculator@0.13.2
  - @nmi-agro/fdm-agents@0.2.1

## 0.29.4

### Patch Changes

- [#564](https://github.com/nmi-agro/fdm/pull/564) [`585a38a`](https://github.com/nmi-agro/fdm/commit/585a38a9df86ba0e2b8b6a20ac1e3acaff077efd) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix RVO OAuth callback redirect: users were landing on the app root after eHerkenning login instead of the originating RVO page.

- [#564](https://github.com/nmi-agro/fdm/pull/564) [`721b4c0`](https://github.com/nmi-agro/fdm/commit/721b4c0d39975aabc5e4ec7433d3b88069091b29) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix persistent "Not a FlatGeobuf file" error caused by browser HTTP cache poisoning. Retries the FGB fetch with `nocache=true` to self-heal without user action.

- Updated dependencies [[`585a38a`](https://github.com/nmi-agro/fdm/commit/585a38a9df86ba0e2b8b6a20ac1e3acaff077efd)]:
  - @nmi-agro/fdm-rvo@0.2.1

## 0.29.3

### Patch Changes

- [#561](https://github.com/nmi-agro/fdm/pull/561) [`f5fd4b5`](https://github.com/nmi-agro/fdm/commit/f5fd4b5f4d3aa40716c1b556c484647f72ce9ad8) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - When viewing the cultivation history for a field on the atlas, history items are now correctly sorted by descending year.

## 0.29.2

### Patch Changes

- [#555](https://github.com/nmi-agro/fdm/pull/555) [`c718131`](https://github.com/nmi-agro/fdm/commit/c71813150b69bfca07ebc6c59d9201bdfa382ea1) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixed the rotation table harvest date display sorting issues.

## 0.29.1

### Patch Changes

- [#552](https://github.com/nmi-agro/fdm/pull/552) [`24a2010`](https://github.com/nmi-agro/fdm/commit/24a2010f22eaa1b024e0f44344c62e6a9ac8c39f) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - In the rotation and field table fertilizer application details table, if a field has equivalent fertilizer applications, each of those will now be displayed on separate rows.

- [#552](https://github.com/nmi-agro/fdm/pull/552) [`eb3ebcb`](https://github.com/nmi-agro/fdm/commit/eb3ebcb2b18230de84ce1ce3c3d2b5a9fa6a5804) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Update react-router and vite config for vite v8

- Updated dependencies [[`45718ae`](https://github.com/nmi-agro/fdm/commit/45718ae5288f59797612d8a382f042598ecec163), [`9dfd545`](https://github.com/nmi-agro/fdm/commit/9dfd545b834f90492d3599a0e82fe66978e56889), [`bc66091`](https://github.com/nmi-agro/fdm/commit/bc660919b72abf951d7cbc42f3cd5c527d03fac5)]:
  - @nmi-agro/fdm-calculator@0.13.1
  - @nmi-agro/fdm-core@0.31.1
  - @nmi-agro/fdm-agents@0.2.1
  - @nmi-agro/fdm-rvo@0.2.0

## 0.29.0

### Minor Changes

- [#506](https://github.com/nmi-agro/fdm/pull/506) [`63fd7b8`](https://github.com/nmi-agro/fdm/commit/63fd7b863458a3b1b92c82c4a62ed7161d8ae167) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users get an option to focus the atlas onto their farm fields. Newly selected fields are also included in the focus area if the user is currently creating new fields.

- [#374](https://github.com/nmi-agro/fdm/pull/374) [`fd0a675`](https://github.com/nmi-agro/fdm/commit/fd0a675dc39300c23c3eabbae86d79ecbbb7b47c) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the option to import fields from RVO in farm create wizard and also at the fields page of the farm

- [#507](https://github.com/nmi-agro/fdm/pull/507) [`00723fb`](https://github.com/nmi-agro/fdm/commit/00723fb37a4296162d0db04fec5a1d02edf21700) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added header breadcrumbs for soil analysis upload and also made sure there is a back button on those pages.

- [#534](https://github.com/nmi-agro/fdm/pull/534) [`2c9d6e9`](https://github.com/nmi-agro/fdm/commit/2c9d6e9fea5a2eabab44ca4bf67951825a3b6aa5) Thanks [@SvenVw](https://github.com/SvenVw)! - Add **Gerrit** as a Labs feature — an AI-powered fertilizer application planning assistant backed by the `fdm-agents` package.
  - New farm sidebar entry and dedicated route (`/farm/:b_id_farm/:calendar/gerrit`).
  - **Strategy form:** Users configure planning strategies (organic, derogation, fill manure space, NH₃ reduction, nitrogen balance target, rotation-level / bouwplan).
  - **Plan table:** Displays the generated fertilizer plan per field with fertilizer type icons, application method, and amounts.
  - **Summary cards & norm progress bars:** Live overview of farm-level N, P, and manure norm consumption.
  - **Feedback button:** Lets users rate and comment on Gerrit's output.
  - **Feature flag:** Gerrit can be enabled/disabled via the `GERRIT_ENABLED` environment variable.
  - **PostHog logging:** Tool usage, strategies, and additional context are logged for product analytics.

- [#515](https://github.com/nmi-agro/fdm/pull/515) [`ae7d3c9`](https://github.com/nmi-agro/fdm/commit/ae7d3c98be19fb2cd3abf8b5de37f0e5312fd557) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added organization-level nitrogen and organic matter balance plots with option to exclude certain farms from the calculation.

- [#532](https://github.com/nmi-agro/fdm/pull/532) [`1d6e079`](https://github.com/nmi-agro/fdm/commit/1d6e0792fe29cd5bff623789bb872a5d2491652b) Thanks [@SvenVw](https://github.com/SvenVw)! - Add at the fields table a column with a checkbox to indicate and update the bufferstrip status of a field

- [#519](https://github.com/nmi-agro/fdm/pull/519) [`69122ba`](https://github.com/nmi-agro/fdm/commit/69122ba66cdb6eb791e0fb51acd0f042d8ac7a71) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - The option to add crop residue to a cultivation is no longer available if the crop has no effective organic matter residue.

- [#504](https://github.com/nmi-agro/fdm/pull/504) [`d9ab3cd`](https://github.com/nmi-agro/fdm/commit/d9ab3cda82f3af44b644a188ee8272f1fdec2e40) Thanks [@SvenVw](https://github.com/SvenVw)! - Improved the UI/UX and code quality of the fertilizers pages with the following:
  - **Fertilizer Table:** Added all nutrient columns (DS, OS, MgO, CaO, Na₂O, SO₃, trace elements, and N-efficiency). Columns are hidden by default and manageable via a new "Kolommen" dropdown.
  - **Searchable Catalogue:** Replaced the card grid with a searchable catalogue picker. It distinguishes between standard and custom fertilizers with subtle tagging and uses color-coded RVO category badges. The search index now includes RVO category names.
  - **Modernized Form:** Migrated the fertilizer form to the latest `Field` component system. Implemented a 3-column grid for numeric fields and optimized the application method section.
  - **Improved Sidebar ("Samenvatting"):** Added a professional summary sidebar that calculates "Werkzame N" live and displays key analytics in a clean monochromatic format.
  - **Mobile Optimizations:** Added a smart floating action bar on mobile that hides when the main save button is visible. Reduced excessive padding across all fertilizer pages.
  - **Better Navigation:** Entire table rows are now clickable. Fixed the "Make a copy" feature (now "Gebruik als sjabloon") with reliable pathing and friendly guidance.
  - **Refactoring:** Extracted shared logic for defaults and payload building into `utils.ts`.
  - **Component Consolidation:** Merged duplicate form pages into a single reusable `FarmNewFertilizerBlock`.
  - **Server/Client Safety:** Correctly separated server-side action logic from client-side utility helpers to prevent build errors.
  - **Consistency:** Aligned typography, card styling, and badge usage with the rest of the application.

### Patch Changes

- [#542](https://github.com/nmi-agro/fdm/pull/542) [`ca10985`](https://github.com/nmi-agro/fdm/commit/ca1098523fb15454f215f49715012585a1f65e31) Thanks [@SvenVw](https://github.com/SvenVw)! - Add feature flag to manage access to RVO import of fields

- [#535](https://github.com/nmi-agro/fdm/pull/535) [`6b00be9`](https://github.com/nmi-agro/fdm/commit/6b00be9c0999b3510a3af86b64d2002ee66ecc1b) Thanks [@SvenVw](https://github.com/SvenVw)! - Set minimum node.js version to v24

- [#545](https://github.com/nmi-agro/fdm/pull/545) [`9b0312a`](https://github.com/nmi-agro/fdm/commit/9b0312aeb160c1c6fa5ea6a1825b00db5a57b6fe) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added server-side authorization for Gerrit.

- [#499](https://github.com/nmi-agro/fdm/pull/499) [`21ef50a`](https://github.com/nmi-agro/fdm/commit/21ef50aa3c9e2b59366b1d27183cf9306c8dbe33) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Updated better-auth to 1.5.

- [#541](https://github.com/nmi-agro/fdm/pull/541) [`c0d31b1`](https://github.com/nmi-agro/fdm/commit/c0d31b108de88a5ae02f9644d0e1604ace6c97dc) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix that `a_nmin_cc` is stored when filled in for soil analysis

- Updated dependencies [[`c570b8a`](https://github.com/nmi-agro/fdm/commit/c570b8a51bb22e513b4c07b0e9efdd072807dd5c), [`ae7d3c9`](https://github.com/nmi-agro/fdm/commit/ae7d3c98be19fb2cd3abf8b5de37f0e5312fd557), [`69122ba`](https://github.com/nmi-agro/fdm/commit/69122ba66cdb6eb791e0fb51acd0f042d8ac7a71), [`0f359ad`](https://github.com/nmi-agro/fdm/commit/0f359adc81efdac957fadab687ac1d61c8ddfc05), [`0f359ad`](https://github.com/nmi-agro/fdm/commit/0f359adc81efdac957fadab687ac1d61c8ddfc05), [`6e1dcea`](https://github.com/nmi-agro/fdm/commit/6e1dceacdbbe2adf3daea171924bba8e26c3dcde), [`6b00be9`](https://github.com/nmi-agro/fdm/commit/6b00be9c0999b3510a3af86b64d2002ee66ecc1b), [`21ef50a`](https://github.com/nmi-agro/fdm/commit/21ef50aa3c9e2b59366b1d27183cf9306c8dbe33), [`2fb53de`](https://github.com/nmi-agro/fdm/commit/2fb53dee72bee18b6db11de2939699e2d567f336), [`2c9d6e9`](https://github.com/nmi-agro/fdm/commit/2c9d6e9fea5a2eabab44ca4bf67951825a3b6aa5), [`7e07507`](https://github.com/nmi-agro/fdm/commit/7e07507a30fa3876a969346e6cef8d310d318bdc), [`2c9d6e9`](https://github.com/nmi-agro/fdm/commit/2c9d6e9fea5a2eabab44ca4bf67951825a3b6aa5), [`4463c5b`](https://github.com/nmi-agro/fdm/commit/4463c5b49b6c297ceb1ce9222aafa231dcdb01de), [`71dcf8a`](https://github.com/nmi-agro/fdm/commit/71dcf8a15801d4faf476c18bbc4f2eb6b488c823), [`b57842f`](https://github.com/nmi-agro/fdm/commit/b57842f9c8217867057a76c8c10766048bf1e6a2), [`ae7d3c9`](https://github.com/nmi-agro/fdm/commit/ae7d3c98be19fb2cd3abf8b5de37f0e5312fd557)]:
  - @nmi-agro/fdm-calculator@0.13.0
  - @nmi-agro/fdm-core@0.31.0
  - @nmi-agro/fdm-data@0.19.3
  - @nmi-agro/fdm-agents@0.2.0
  - @nmi-agro/fdm-rvo@0.2.0

## 0.28.7

### Patch Changes

- [#528](https://github.com/nmi-agro/fdm/pull/528) [`3442ae3`](https://github.com/nmi-agro/fdm/commit/3442ae3c92d8200b81b020ee7516bca4580c4056) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix to show the error page instead of blank page

- [#528](https://github.com/nmi-agro/fdm/pull/528) [`7202197`](https://github.com/nmi-agro/fdm/commit/72021973454613231e9fbc5096684e138579a31f) Thanks [@SvenVw](https://github.com/SvenVw)! - Ignore expected 405 Method Not Allowed errors caused by bots/crawlers making OPTIONS requests

- [#528](https://github.com/nmi-agro/fdm/pull/528) [`6cf0fc4`](https://github.com/nmi-agro/fdm/commit/6cf0fc41b61755d14aa8dedb345fadb7b01bf2e9) Thanks [@SvenVw](https://github.com/SvenVw)! - Add Sentry metric for how often the error page is shown

- Updated dependencies [[`534836a`](https://github.com/nmi-agro/fdm/commit/534836a7493201c77b5c7766c86290d7168e6f76), [`e9a3cd4`](https://github.com/nmi-agro/fdm/commit/e9a3cd4de585c2e05fc215ff0c5e758005c48f73)]:
  - @nmi-agro/fdm-calculator@0.12.2
  - @nmi-agro/fdm-core@0.30.1

## 0.28.6

### Patch Changes

- [#525](https://github.com/nmi-agro/fdm/pull/525) [`6876a82`](https://github.com/nmi-agro/fdm/commit/6876a82611b6ad1cbc67174e9e1f2c40b74e0eeb) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix to include instrument.server.mjs in docker image

## 0.28.5

### Patch Changes

- [#524](https://github.com/nmi-agro/fdm/pull/524) [`6bbe778`](https://github.com/nmi-agro/fdm/commit/6bbe77862a8945dcad114bbe34dc81d0dd1159d9) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix server-side errors not captured in Sentry and fix error page copy button

  Server-side exceptions were silently dropped from Sentry because `instrument.server.mjs` was never loaded at runtime — the `start` script was missing `NODE_OPTIONS='--import ./instrument.server.mjs'`. As a result, `Sentry.getClient()` always returned `null` server-side, making every `captureException()` call a no-op.
  - `package.json`: Add `NODE_OPTIONS='--import ./instrument.server.mjs'` to `start` and `start-dev` scripts
  - `entry.server.tsx`: Add fallback `import "../instrument.server.mjs"` at the top for environments where `NODE_OPTIONS` is not set
  - `instrument.server.mjs`: Add startup log confirming Sentry initialized (or warning when DSN is missing)
  - `root.tsx`: Remove redundant `Sentry.captureException()` for `RouteErrorResponse` in `ErrorBoundary` — server already captures these via `reportError()`; keep capture only for client-side `Error` instances
  - `entry.client.tsx`: Remove `/sentry-tunnel` route and `tunnel` config; remove `/Unexpected Server Error/` from `ignoreErrors`
  - `sentry-tunnel.tsx`: Delete the tunnel route (simplification — one less failure point)
  - `error.tsx`: Fix `copyStackTrace` to properly `await` the clipboard write; on failure, auto-select the error text and show a clear message that the browser blocked clipboard access

## 0.28.4

### Patch Changes

- [#522](https://github.com/nmi-agro/fdm/pull/522) [`931b2a6`](https://github.com/nmi-agro/fdm/commit/931b2a6c2067a9b8d8c1a502db32fe672ca1a0ea) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix error logging so server errors are actually captured in Sentry

  Server errors were silently dropped from Sentry in several scenarios, leaving only an uninformative client-side "Unexpected Server Error" event with no stack trace or error code
  - `reportError()` now always calls `Sentry.captureException()` when the SDK is initialized (guarded via `Sentry.getClient()`), removing the dependency on `clientConfig` which could silently evaluate to `null` server-side
  - `errorId` is now stored in Sentry **tags** (`error_id`) in addition to `extra`, making it searchable — users can report their error code and you can find the exact event with `error_id:XXXX-XXXX`
  - `console.error` is now always called in `reportError()`, regardless of whether Sentry is configured
  - `"Unexpected Server Error"` is added to `ignoreErrors` on the client — this React Router shadow event is always a duplicate of the real server-side error
  - `handleError` in `entry.server.tsx` now uses `reportError()` instead of raw `Sentry.captureException()`, so unhandled errors also get a trackable `errorId`
  - Streaming `onError` callbacks now call `reportError()` instead of `console.error()` only
  - `VITE_SENTRY_DSN`, `VITE_SENTRY_TRACE_SAMPLE_RATE`, and `VITE_SENTRY_PROFILE_SAMPLE_RATE` renamed to `PUBLIC_SENTRY_*` for consistency with the rest of the app
  - Sentry server-side initialization is now conditional on `PUBLIC_SENTRY_DSN` being set; the app starts normally without Sentry configured

## 0.28.3

### Patch Changes

- [#517](https://github.com/nmi-agro/fdm/pull/517) [`5eadcd9`](https://github.com/nmi-agro/fdm/commit/5eadcd98fa121021479ce3f8dca078c9bd4ae962) Thanks [@SvenVw](https://github.com/SvenVw)! - Increase `streamTimeout` from 30s to 90s to reduce timeout errors for large calculations

## 0.28.2

### Patch Changes

- [#511](https://github.com/nmi-agro/fdm/pull/511) [`604f161`](https://github.com/nmi-agro/fdm/commit/604f16166ac430a967cf5a5b8f7a74377d21b5ac) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix RVO shapefile upload failing when NAAM attribute is null; accept null NAAM and assign fallback name 'Naamloos perceel N'

- [#513](https://github.com/nmi-agro/fdm/pull/513) [`08719fb`](https://github.com/nmi-agro/fdm/commit/08719fbc145b69e313ac2264a3231fcba1a7d0a5) Thanks [@SvenVw](https://github.com/SvenVw)! - Add reverse proxy for Sentry

- [#512](https://github.com/nmi-agro/fdm/pull/512) [`38ddf3a`](https://github.com/nmi-agro/fdm/commit/38ddf3a6f9b82f1c6e991be4529292c28578d30a) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix: remove the `signal.aborted` check from inside the `for await` loop so FlatGeobuf always completes its HTTP exchange cleanly. The abort guard before `setData()` is kept, so stale data is still never rendered after a map pan.

  Additionally, append `?v={APP_VERSION}` to the FlatGeobuf file URL so that users who already have a corrupted browser cache get a fresh cache key on the next deploy.

## 0.28.1

### Patch Changes

- [#495](https://github.com/nmi-agro/fdm/pull/495) [`9d5050a`](https://github.com/nmi-agro/fdm/commit/9d5050aef5f70636be638d2f1a4027ccd22f4189) Thanks [@SvenVw](https://github.com/SvenVw)! - Do not show the NavigationProgress for pages with their own loaders, like uploading files

- [#495](https://github.com/nmi-agro/fdm/pull/495) [`9d5050a`](https://github.com/nmi-agro/fdm/commit/9d5050aef5f70636be638d2f1a4027ccd22f4189) Thanks [@SvenVw](https://github.com/SvenVw)! - Increase navigation progress time from 300 to 500ms

- [#495](https://github.com/nmi-agro/fdm/pull/495) [`9d5050a`](https://github.com/nmi-agro/fdm/commit/9d5050aef5f70636be638d2f1a4027ccd22f4189) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve DatePickers and Forms to use contextual default dates based on the selected calendar year. Forms now default to domain-specific dates (e.g., March 1st for fertilizer and cultivation-specific harvest defaults in non-current years), and DatePickers now resolve partial text entries (like "15 april") to the active calendar year instead of the current real-world year.

- [#495](https://github.com/nmi-agro/fdm/pull/495) [`9d5050a`](https://github.com/nmi-agro/fdm/commit/9d5050aef5f70636be638d2f1a4027ccd22f4189) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix that link for going back for fertilizer application modification goes back to rotation

- [#495](https://github.com/nmi-agro/fdm/pull/495) [`9d5050a`](https://github.com/nmi-agro/fdm/commit/9d5050aef5f70636be638d2f1a4027ccd22f4189) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix that going to Fertilizers page does not reset the selected calendar year to current year

- [#495](https://github.com/nmi-agro/fdm/pull/495) [`9d5050a`](https://github.com/nmi-agro/fdm/commit/9d5050aef5f70636be638d2f1a4027ccd22f4189) Thanks [@SvenVw](https://github.com/SvenVw)! - At the Sentry metric for NavigationProgress include a tag for the page

- Updated dependencies [[`9d5050a`](https://github.com/nmi-agro/fdm/commit/9d5050aef5f70636be638d2f1a4027ccd22f4189)]:
  - @nmi-agro/fdm-calculator@0.12.1

## 0.28.0

### Minor Changes

- [#426](https://github.com/nmi-agro/fdm/pull/426) [`4b120a4`](https://github.com/nmi-agro/fdm/commit/4b120a454bf5af0acddc8491ab5892458aa2a1ea) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users can now edit the details of their organizations and add members in dedicated, easy-to-find pages.

- [#449](https://github.com/nmi-agro/fdm/pull/449) [`e77460f`](https://github.com/nmi-agro/fdm/commit/e77460f3dfaa4c789d4a08912772d14584f64fae) Thanks [@SvenVw](https://github.com/SvenVw)! - Add grouping and improve ordering of soil parameters for a field

- [#470](https://github.com/nmi-agro/fdm/pull/470) [`ecd4d21`](https://github.com/nmi-agro/fdm/commit/ecd4d2184de555cbace8d031d0b63d121de9971f) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the possibility for users to accept or reject an invitation to a farm, instead of having it automatically. This makes it also possible to invite non-registered users to get access to a farm after signing up.
  - Overview page shows pending farm invitations with accept/decline actions
  - Invitation email sent when a user is invited to a farm
  - Farm access settings page handles accept/decline invitation intents

- [#456](https://github.com/nmi-agro/fdm/pull/456) [`ec81834`](https://github.com/nmi-agro/fdm/commit/ec8183409633b7b0b6eb6c0225b89ac0baa7f2a5) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users can edit the harvest date and parameters directly from the cell in the rotation table.

- [#449](https://github.com/nmi-agro/fdm/pull/449) [`d1b44c4`](https://github.com/nmi-agro/fdm/commit/d1b44c49500f9dcad1e9b94141837d5bdafa9738) Thanks [@SvenVw](https://github.com/SvenVw)! - In the list of soil analyses show also analyses from before the selected year

- [#450](https://github.com/nmi-agro/fdm/pull/450) [`cf58f14`](https://github.com/nmi-agro/fdm/commit/cf58f148871a107084f101c0e8cb270c0cd3aede) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve farm create form by only showing derogation question before 2026, adding KvK number, grazing intention and organic certification

- [#449](https://github.com/nmi-agro/fdm/pull/449) [`ffc6279`](https://github.com/nmi-agro/fdm/commit/ffc6279ff4ab00e29bb6ec22ea7510428e3568bd) Thanks [@SvenVw](https://github.com/SvenVw)! - Make it at the new fields page more clear that soil parameters are estimates and multiple pdf's can be uploaded

- [#449](https://github.com/nmi-agro/fdm/pull/449) [`0ccf8f0`](https://github.com/nmi-agro/fdm/commit/0ccf8f05c7e55f38bec3355987cb84e5adf5be1b) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the ability to upload multiple soil analyses as pdf, review them in a table and connect to a field

- [#475](https://github.com/nmi-agro/fdm/pull/475) [`b6f7cd5`](https://github.com/nmi-agro/fdm/commit/b6f7cd52502ed5fa1e5fd4241011f1e4066f0006) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users can click the fertilizer badges on the rotation table to see a table of applications of this fertilizer onto the clicked cultivation or field. They can edit the applications directly from this table.

- [#465](https://github.com/nmi-agro/fdm/pull/465) [`4cf7ec0`](https://github.com/nmi-agro/fdm/commit/4cf7ec09278cee2e718ad330e6d6aabc53ce409e) Thanks [@SvenVw](https://github.com/SvenVw)! - Add a card to field details at Atlas with more information about carbon sequestration, including current state, potential maximal state and relatable figures of how much carbon can be stored

- [#488](https://github.com/nmi-agro/fdm/pull/488) [`fbbc0a3`](https://github.com/nmi-agro/fdm/commit/fbbc0a31f31bcbabb6c311a163e18100df67fd33) Thanks [@SvenVw](https://github.com/SvenVw)! - If a page load takes longer than 300 ms, show a loading spinner and blur the page to prevent double-clicking the navigation action.

- [#465](https://github.com/nmi-agro/fdm/pull/465) [`4041e97`](https://github.com/nmi-agro/fdm/commit/4041e97ec65bbfda79e6c6cc329797a8a320d134) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve design of field details page in Atlas, to better show the information and make it more responsive on various screen sizes

- [#426](https://github.com/nmi-agro/fdm/pull/426) [`4b120a4`](https://github.com/nmi-agro/fdm/commit/4b120a454bf5af0acddc8491ab5892458aa2a1ea) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users can now view the farms that their organization has access to in a searchable table

- [#466](https://github.com/nmi-agro/fdm/pull/466) [`f88fd50`](https://github.com/nmi-agro/fdm/commit/f88fd5051ddc29f902b4465476dfa2c9b3ce962b) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - While logging in or sending an organization invitation, if an email can't be sent due to an inactive recipient error from the Postmark API, the user will see a toast with a message that is specific to this error.

- [#477](https://github.com/nmi-agro/fdm/pull/477) [`4fe42b1`](https://github.com/nmi-agro/fdm/commit/4fe42b1b0345c20ccb4b6697174259dd3ccbef6b) Thanks [@SvenVw](https://github.com/SvenVw)! - In the access list of farms make it clear that if a user is invited they can enable managing invitations

- [#465](https://github.com/nmi-agro/fdm/pull/465) [`4041e97`](https://github.com/nmi-agro/fdm/commit/4041e97ec65bbfda79e6c6cc329797a8a320d134) Thanks [@SvenVw](https://github.com/SvenVw)! - Add floating button at field details page to go back easier to the map

- [#450](https://github.com/nmi-agro/fdm/pull/450) [`af6fabb`](https://github.com/nmi-agro/fdm/commit/af6fabb669654e3c9081b3a2b822b0070ef19a36) Thanks [@SvenVw](https://github.com/SvenVw)! - Add information box at first of farm create wizard to explain the steps in the farm create wizard

### Patch Changes

- [#457](https://github.com/nmi-agro/fdm/pull/457) [`f155e75`](https://github.com/nmi-agro/fdm/commit/f155e752f406efe48980d664a2a3471dc7b681b2) Thanks [@SvenVw](https://github.com/SvenVw)! - Enhanced the farm selection screen with a modernized UI, clearer feature breakdowns for new users, and a dedicated Atlas section for existing farms. Improved sidebar navigation by adding "muted" states for unavailable features and clarifying the distinction between the farm list and farm overview.

- [#482](https://github.com/nmi-agro/fdm/pull/482) [`ba7cf33`](https://github.com/nmi-agro/fdm/commit/ba7cf33f7577173cf2a8e348929332f8565b48cb) Thanks [@SvenVw](https://github.com/SvenVw)! - Show a toast with explanation when the user tries to update the role of the last owner of a farm instead of throwing an exception

- [#485](https://github.com/nmi-agro/fdm/pull/485) [`bf4448c`](https://github.com/nmi-agro/fdm/commit/bf4448c38a2b53e2b6d0bff93bb742f9972dccc3) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix AggregateError and improve Atlas stability by implementing AbortController for network requests and reducing elevation API calls from O(viewport pixels) to 9 requests per pan/zoom by sampling a 3×3 grid of points across the visible area

- [#473](https://github.com/nmi-agro/fdm/pull/473) [`86e3298`](https://github.com/nmi-agro/fdm/commit/86e3298f83fd2c22c2849c5d98342f6d395f1a0b) Thanks [@SvenVw](https://github.com/SvenVw)! - Standardize email templates with a shared layout, improved styling, and footers

- [#486](https://github.com/nmi-agro/fdm/pull/486) [`e1abff7`](https://github.com/nmi-agro/fdm/commit/e1abff76488227609de8c2efb4ac09111bc5c499) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix systemic double-click bug in actions by ensuring buttons and forms remain disabled during both the "submitting" and "loading" (revalidation) phases by checking for `state !== "idle"`.

- [#483](https://github.com/nmi-agro/fdm/pull/483) [`f9c6674`](https://github.com/nmi-agro/fdm/commit/f9c6674ad8c1b47499bcd0ff44ce807e5bfdde81) Thanks [@SvenVw](https://github.com/SvenVw)! - Fixes that version is passed to Sentry

- [#474](https://github.com/nmi-agro/fdm/pull/474) [`5579ab3`](https://github.com/nmi-agro/fdm/commit/5579ab3674d963e194aa8295b706266f591cbb45) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate organization from `SvenVw` to `nmi-agro`

- [#488](https://github.com/nmi-agro/fdm/pull/488) [`fbbc0a3`](https://github.com/nmi-agro/fdm/commit/fbbc0a31f31bcbabb6c311a163e18100df67fd33) Thanks [@SvenVw](https://github.com/SvenVw)! - If a page load takes longer than 300 ms, log the total duration to Sentry to identify potentially slow pages.

- [#486](https://github.com/nmi-agro/fdm/pull/486) [`e1abff7`](https://github.com/nmi-agro/fdm/commit/e1abff76488227609de8c2efb4ac09111bc5c499) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve error handling robustness in `handleActionError` to correctly identify permission denied errors even when wrapped, preventing unnecessary 500 error pages

- [#452](https://github.com/nmi-agro/fdm/pull/452) [`bc0e278`](https://github.com/nmi-agro/fdm/commit/bc0e2783b95ca411be43c263a169d4efd70f9897) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate the shadcn/ui components to use the unified radix-ui package instead of the individual ones

- [#450](https://github.com/nmi-agro/fdm/pull/450) [`d0cc5e3`](https://github.com/nmi-agro/fdm/commit/d0cc5e39798f058781f3bafc424f71c8eaafe0c9) Thanks [@SvenVw](https://github.com/SvenVw)! - On overview page of farms always show the KvK number and make the text format consistent

- [#484](https://github.com/nmi-agro/fdm/pull/484) [`2e0b3d0`](https://github.com/nmi-agro/fdm/commit/2e0b3d0e87084c877600760199cbe7245243ec58) Thanks [@SvenVw](https://github.com/SvenVw)! - Increased PostHog proxy timeout to 60 seconds and improved reliability for large payloads by correctly handling content-length headers during streaming

- [#488](https://github.com/nmi-agro/fdm/pull/488) [`a1a30e7`](https://github.com/nmi-agro/fdm/commit/a1a30e75632c56d5e3b5e33f7ed361e23b2f6664) Thanks [@SvenVw](https://github.com/SvenVw)! - Suppress logging `BodyStreamBuffer was aborted` to Sentry, as this is caused by users navigating to another page while the current page is still loading.

- Updated dependencies [[`ecd4d21`](https://github.com/nmi-agro/fdm/commit/ecd4d2184de555cbace8d031d0b63d121de9971f), [`5579ab3`](https://github.com/nmi-agro/fdm/commit/5579ab3674d963e194aa8295b706266f591cbb45), [`4fe42b1`](https://github.com/nmi-agro/fdm/commit/4fe42b1b0345c20ccb4b6697174259dd3ccbef6b), [`1ac14fe`](https://github.com/nmi-agro/fdm/commit/1ac14fed4dca7a830f5d51c498976c0d17e53868), [`8dcc0ae`](https://github.com/nmi-agro/fdm/commit/8dcc0aeb951a12941737f1416961cea36c24c318), [`1df6896`](https://github.com/nmi-agro/fdm/commit/1df6896be4082d79ff817799beffa2dc6121b563)]:
  - @nmi-agro/fdm-core@0.30.0
  - @nmi-agro/fdm-calculator@0.12.0
  - @nmi-agro/fdm-data@0.19.2

## 0.27.4

### Patch Changes

- [#469](https://github.com/nmi-agro/fdm/pull/469) [`b9f30b6`](https://github.com/nmi-agro/fdm/commit/b9f30b65b9e3b9375e0e6f17c9ad3f1bbaaab7da) Thanks [@SvenVw](https://github.com/SvenVw)! - Make privacy policy available under '/privacy' instead of redirecting to external domain

## 0.27.3

### Patch Changes

- [#445](https://github.com/nmi-agro/fdm/pull/445) [`f30565a`](https://github.com/nmi-agro/fdm/commit/f30565ada2349775c159fa23ba58545159e9c15a) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix calculator version placeholder in `fdm-app` build. This ensures the calculation cache key correctly reflects the calculator version in production, where `fdm-app` consumes source files directly.

## 0.27.2

### Patch Changes

- [#448](https://github.com/nmi-agro/fdm/pull/448) [`5e5ebf4`](https://github.com/nmi-agro/fdm/commit/5e5ebf4bf169516d1c2fce9ef14c9a4a77bc3e12) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix FormDataParseError when uploading files by converting LazyFile to File in uploadHandlers.

## 0.27.1

### Patch Changes

- [#442](https://github.com/nmi-agro/fdm/pull/442) [`cc2f9c6`](https://github.com/nmi-agro/fdm/commit/cc2f9c6af3b08980c064ad70b0b03abbb545afa0) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix forwarding headers to reverse proxy for posthog

## 0.27.0

### Minor Changes

- [#427](https://github.com/nmi-agro/fdm/pull/427) [`5566687`](https://github.com/nmi-agro/fdm/commit/556668727b17377ad77ddc090c50fdccdfe67c65) Thanks [@SvenVw](https://github.com/SvenVw)! - Integrated the BRO "Bodemkaart" (Soil Map) into the Atlas

- [#410](https://github.com/nmi-agro/fdm/pull/410) [`44ec6d8`](https://github.com/nmi-agro/fdm/commit/44ec6d8bd3afc5b7874c5111fab16033e756a9a1) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Users can now add multiple fields at once on the atlas also through the fields table.

- [#425](https://github.com/nmi-agro/fdm/pull/425) [`94fc2c5`](https://github.com/nmi-agro/fdm/commit/94fc2c562fa456b803e475c304b62ed5c9fd92cf) Thanks [@SvenVw](https://github.com/SvenVw)! - Adds that the user can download a pdf, "Bemestingsplan", for a farm that gives on farm-level an overview of norms, advices, used fertilizers and on field-level,the norms, advices, soil status and planned fertilizer applications.

- [#377](https://github.com/nmi-agro/fdm/pull/377) [`6bee78e`](https://github.com/nmi-agro/fdm/commit/6bee78e79d936d796c35d4d70a499bcdc6965af3) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added expandable rows to the crop rotation table. When a cultivation row is expanded, fields with the cultivation appear on their own rows below, only showing data that is relevant to the cultivation type. Users can select fields and cultivation types in a mixed manner. The field selection will be passed to the harvest or fertilizer addition wizard, so the user no longer needs to deselect fields that they don't want if they have selected the correct fields on the table already.

- [#422](https://github.com/nmi-agro/fdm/pull/422) [`6839005`](https://github.com/nmi-agro/fdm/commit/683900597cebf1b7fb330caf0188bef597032486) Thanks [@SvenVw](https://github.com/SvenVw)! - Users can now indicate if a field is a buffer strip. Fields marked as buffer strips are excluded from nitrogen and organic matter balances at the farm level, and their nutrient advice and norms are automatically adjusted to zero. The UI now displays informative messages when calculations are skipped for these fields.

- [#430](https://github.com/nmi-agro/fdm/pull/430) [`661f3e2`](https://github.com/nmi-agro/fdm/commit/661f3e2d4a6bf242cc3574538de816912bca9b2f) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Improve the user experience when they come back to the field and rotation tables, by storing their filters in the session storage.

### Patch Changes

- [#418](https://github.com/nmi-agro/fdm/pull/418) [`5f3eec2`](https://github.com/nmi-agro/fdm/commit/5f3eec2ce1efc080717ee7dc69136938cadf9fff) Thanks [@SvenVw](https://github.com/SvenVw)! - Add "Copy to Clipboard" button to Cultivation History card to allow users to export data to Excel as TSV.

- [#405](https://github.com/nmi-agro/fdm/pull/405) [`cd223e2`](https://github.com/nmi-agro/fdm/commit/cd223e22d18996578bb4813da0e3695630d6d9c7) Thanks [@SvenVw](https://github.com/SvenVw)! - Added accessibility improvements to Cookie Banner and error pages. Replaced all instances of LoadingSpinner with the standardized shadcn Spinner component.

- [#414](https://github.com/nmi-agro/fdm/pull/414) [`316d3c7`](https://github.com/nmi-agro/fdm/commit/316d3c7c497fbe5fe31099b796b4e6efebe78e6b) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - While adding a harvest on the crop rotation table, the harvest date is now validated against the latest sowing date and the earliest cultivation ending date before submitting the form.

- [#433](https://github.com/nmi-agro/fdm/pull/433) [`e775778`](https://github.com/nmi-agro/fdm/commit/e775778c065b12658600492c86e070c40f94b6a4) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate to zod v4

- [#431](https://github.com/nmi-agro/fdm/pull/431) [`aa13654`](https://github.com/nmi-agro/fdm/commit/aa13654cb3919581fb9a6b4001310a323d4f4f6d) Thanks [@SvenVw](https://github.com/SvenVw)! - Significant UI/UX and mobile responsiveness improvements across the application:
  - Field Overview: Refactored to use a responsive Card layout and simplified labels for better mobile fit.
  - Header: Optimized for small screens with flexible height, truncated labels, and streamlined breadcrumbs.
  - Sidebar: Reduced width and internal spacing on medium screens to reclaim horizontal space for content.
  - Fertilizer Dashboard: Redesigned with a stacked layout for better readability on laptops and added robust text truncation.
  - Layout: Improved global padding and adjusted breakpoints (xl/2xl) to ensure a polished look across mobile, tablet, and desktop.

- [#403](https://github.com/nmi-agro/fdm/pull/403) [`36643d3`](https://github.com/nmi-agro/fdm/commit/36643d321c303d2b71b20aa51535167a49a9269e) Thanks [@SvenVw](https://github.com/SvenVw)! - Use Better-Auth functions for organizations instead of fdm-core functions

- Updated dependencies [[`4687738`](https://github.com/nmi-agro/fdm/commit/4687738e3b8ef35d071ae16b218d567a3cfbf3be), [`ae0468c`](https://github.com/nmi-agro/fdm/commit/ae0468c9b37f1326634bff24bd667ec5003d4bed), [`c316515`](https://github.com/nmi-agro/fdm/commit/c3165156c249931f56a97fa4a0b82493a5e25c9b), [`da3e50a`](https://github.com/nmi-agro/fdm/commit/da3e50a571483c576dd88abecd3e70ca0b9f22ba), [`bcd3a32`](https://github.com/nmi-agro/fdm/commit/bcd3a3289c9a13ffc36ea108e502661496164bf7), [`01d7174`](https://github.com/nmi-agro/fdm/commit/01d7174bef42f2fc8e71b4bb25eee045687e8c56), [`6f7f271`](https://github.com/nmi-agro/fdm/commit/6f7f27183f66bcc329720af5dcc17f250d74cbcf), [`4687738`](https://github.com/nmi-agro/fdm/commit/4687738e3b8ef35d071ae16b218d567a3cfbf3be), [`75553c4`](https://github.com/nmi-agro/fdm/commit/75553c41830c8519788a68560d9403192790d051), [`4687738`](https://github.com/nmi-agro/fdm/commit/4687738e3b8ef35d071ae16b218d567a3cfbf3be), [`6f7f271`](https://github.com/nmi-agro/fdm/commit/6f7f27183f66bcc329720af5dcc17f250d74cbcf)]:
  - @nmi-agro/fdm-calculator@0.11.0
  - @nmi-agro/fdm-core@0.29.0

## 0.26.7

### Patch Changes

- e5f322f: Fix incorrect norms in fertilizer dashboard by using the selected calendar year.

## 0.26.6

### Patch Changes

- e7a369b: Fix a crash in the fertilizer metrics dashboard when no active cultivation is present for a field. Added an empty state with a call to action to add a cultivation.
- 4a32710: Improve design of empty state at cultivations page of field
- Updated dependencies [bc23b79]
- Updated dependencies [3053340]
- Updated dependencies [005de6d]
  - @nmi-agro/fdm-calculator@0.10.1

## 0.26.5

### Patch Changes

- 5c2b843: Patch for CVE-2026-21884, CVE-2026-22029 and CVE-2026-22030

## 0.26.4

### Patch Changes

- e367ca6: Update dependencies of fdm-app to patch for CVE-2025-15284

## 0.26.3

### Patch Changes

- 7f69925: Synchronize DatePicker components with available calendar years by deriving boundaries from central calendar configuration, ensuring "next year" selection is supported.

## 0.26.2

### Patch Changes

- 2a30b7b: Fixed mobile elevation map stability by correcting the cache endpoint path, implementing robust `localStorage` error handling, and adding a "fallback-to-stale" strategy for offline resilience.

## 0.26.1

### Patch Changes

- 36b1b99: Fix TypeError when `updatePanel` attempts to access `map.getLayer(layer)` before the map is fully initialized
- 1274a32: Optimize Elevation Atlas stability and performance: implement chunked sampling concurrency, server-side AHN index caching, geometry simplification and WMS layer zoom constraints
- 067c0de: Fix AggregateError in Elevation Atlas by implementing chunked concurrency for sampling requests to avoid exceeding HTTP/1.1 connection limits

## 0.26.0

### Minor Changes

- 22f53dd: Update and expand the landing page. Add a "read more" section explaining what fdm-app can do and how it can be used. Also improve the mobile responsiveness
- b27b097: Enable to select the cultivation for the Nutrient Advice view at the Fertilizer Application Metrics
- c8a6e65: At Gebruiksruimte make 2026 also available
- d9f6711: Add implementation of the AHN4 via the elevation layer in Atlas
- 1885f8a: Implement OTP verification flow including a new verification page with typing animations, updated email templates, and improved accessibility for sign-in.
- bc6bf16: Add farm overview page at Nutrient Advice to easily select the field and cultivation
- b4ff19a: Enable to create a farm for next year
- 4796549: Make next year also available
- 61966db: Extended the nitrogen balance chart with breakdown into fixation, deposition, mineralization. Split removal into removal from harvests and crop residues. Added emission and supply breakdown for different fertilizer types.
- bc6bf16: Enable at Nutrient Advice to select the cultivation for which the nutrient advice is calculated and displayed

### Patch Changes

- 022a347: Cultivation ending date can now be cleared. If the cultivation can only be harvested once, any harvestings are deleted along with the cultivation ending date.
- 6095e65: Replace mapbox with maplibre
- a3cc042: Now, only first-time social provider logins redirect to the onboarding (/welcome) page. Other social provider logins redirect directly to the redirectTo search param value, or /farm by default.
- 99999e0: Add improvements and optimizations to the docker build process
- 06d5ff7: Setup a reverse proxy for posthog
- Updated dependencies [022a347]
- Updated dependencies [61966db]
- Updated dependencies [1885f8a]
- Updated dependencies [ba2c7dc]
- Updated dependencies [99a8797]
- Updated dependencies [2c5de99]
- Updated dependencies [6d28fd7]
- Updated dependencies [67612d7]
  - @nmi-agro/fdm-core@0.28.0
  - @nmi-agro/fdm-calculator@0.10.0
  - @nmi-agro/fdm-data@0.19.1

## 0.25.4

### Patch Changes

- ff45398: Fix rendering issue of button in magic link email for some versions of Outlook and include a fallback link

## 0.25.3

### Patch Changes

- 598a3b6: At RVO MijnPercelen shapefile upload store SECTORID as b_id_source for the field

## 0.25.2

### Patch Changes

- f443234: Fixes that saved fields of the farm are visible again with a colored outline

## 0.25.1

### Patch Changes

- c9a37ab: Patch for CVE-2025-55182

## 0.25.0

### Minor Changes

- e16b86d: Show sidebar item to be active when visiting the page of that item
- b572a3e: Adds new parameters to the `harvestableAnalyses` table to provide a more detailed analysis of harvested crops:
  - **`b_lu_yield_fresh`**: Mass of fresh harvested products (kg/ha). This parameter measures the total fresh weight of the harvested crop per hectare, providing a baseline for yield assessment.
  - **`b_lu_yield_bruto`**: Mass of fresh harvested products, including tare (kg/ha). This represents the gross weight of the harvest before cleaning, accounting for soil and other debris.
  - **`b_lu_tarra`**: Tare percentage of the fresh harvested product mass (%). This is the percentage of non-product material (e.g., soil, stones) in the gross harvest weight.
  - **`b_lu_dm`**: Dry matter content of the harvested products (g/kg).
  - **`b_lu_moist`**: Moisture content of the harvested products (%).
  - **`b_lu_uww`**: Underwater weight of the fresh harvested products (g/5kg). This measurement is often used to estimate the starch content and dry matter content of potatoes and other root crops.
  - **`b_lu_cp`**: Crude protein content (g CP/kg).
- a50bb0f: Show fertilizer icon in the fields table for fertilizers
- 43096b4: Add toggle to map controls to hide or show the field layers
- 67b08bf: At the field nitrogen balance show the nitrate emission
- ada7a6a: Add a rotation page that shows per cultivation the details in a table
- d8dcd23: Various UI elements are now hidden or grayed out if the current logged-in user doesn't have permission to perform the actions that they represent.
- 6f51ad5: In the sidebar, when a farm is selected, show the farm name and role that the user has.
- 63756c2: Add the organic matter balance as a new app
- 573930b: At the nitrogen balance show emissions with ammonia and nitrate separately in the chart and cards
- 88ebf8a: Use a new form design for harvests, that requests the specific yield parameters, which can be use to calculate dry matter yield and nitrogen content of harvestable products
- 391f85f: Improve design of the overview of harvests for a cultivation. Show now also the relevant harvest parameters for that cultivation
- f9811eb: In case a cultivation cannot be harvested, hide the 'Oogst toevoegen' button instead of disabling it

### Patch Changes

- 887ead3: Upgrade to Node.js v24
- 6e72706: Removed clutter from form-upload components by moving the drag-and-drop handlers into a new Dropzone component.
- 43096b4: Fixes the geocoder bar being collapsed on mobile
- 1feffff: The code for fertilizer management is made more maintainable by using only one route for all fertilizer application routes.
- a4e4e15: Fixes date parsing in "old-style" date-picker
- 9f8977c: Optimize Vite build configuration:
  - Removed inefficient manual chunk splitting.
  - Simplified Sentry plugin activation logic.
  - Removed unnecessary `global` polyfill.
  - Fixed `sentryReactRouter` argument passing.

- Updated dependencies [d8dcd23]
- Updated dependencies [7a8f5a9]
- Updated dependencies [ca76b7d]
- Updated dependencies [43d35b2]
- Updated dependencies [cd8a771]
- Updated dependencies [6f51ad5]
- Updated dependencies [0268ecd]
- Updated dependencies [dd3a6f1]
- Updated dependencies [b24d2d1]
- Updated dependencies [9283c86]
- Updated dependencies [21a4cf9]
- Updated dependencies [f51b412]
- Updated dependencies [3b5cd55]
- Updated dependencies [f51b412]
- Updated dependencies [b24d2d1]
- Updated dependencies [92fdf21]
  - @nmi-agro/fdm-core@0.27.0
  - @nmi-agro/fdm-calculator@0.9.0
  - @nmi-agro/fdm-data@0.19.0

## 0.24.2

### Patch Changes

- Updated dependencies [ed53b86]
  - @nmi-agro/fdm-data@0.18.1
  - @nmi-agro/fdm-core@0.26.1
  - @nmi-agro/fdm-calculator@0.8.0

## 0.24.1

### Patch Changes

- f50e3aa: Server-side upload limit is increased to 5MB for shapefiles and soil analyses, in order to match the value used for form validation.

## 0.24.0

### Minor Changes

- 9dfde4c: Replace Meststoftype with Mestcode (RVO) at fertilizer forms
- 5e711d7: Improve the design of the list of fertilizer applications by adding an icon for the type of fertilizer and better usage of spacing and aligning
- bf8b0ff: In the fertilizer table show the RVO mestcode (p_type_rvo) colored by p_type instead of only p_type
- 2c9aafa: Add new page at farm details to add whether the farm has an organic certification
- 06314a5: Fixes that user can drop files as well for Mijn Percelen shapefile upload and Soil Analysis pdf upload.
- b71bf41: Users can now edit previously created fertilizer applications, both for individual fields or a given cultivation type.
- 77c309d: In case a field has an error at the nitrogen balance calculation, the balance at farm level and other fields are still shown, but an error message for the specific field is shown
- c1ebe6d: Add new page at farm details to state whether the farmer has done grazing or intends it for a year
- d756cf4: The users can now drop files onto the entire shapefile upload area during farm creation, not just on top of the text and icons.
- d279d08: For cultivations default dates based on the cultivation catalogue date are used for b_lu_start and b_lu_end if available when adding a field with a cultivation
- 276f35a: Show to the farm norms page the filling of the norms as well
- 3eb4ec2: At the fertilizer applications page for a field show the metrics for norms, nitrogen balance and nutrient advice as well
- 73be0f3: Add page to show on field level the norm values and fillings. It shows also the contribution of each fertilizer application to the various norms

### Patch Changes

- 1a89d67: Submit "other" errors for loaders and actions to Sentry
- 8f8cc9f: At Nutrient Advice show progress bar for nutrients that have advice of 0
- beef80c: Submit calculation errors at nitrogen balance calculation to Sentry
- 8b854af: Move `getNutrientAdvice` to fdm-calculator and use the cached version of the function
- 8f8cc9f: At Nutrient Advice show doses with precision of 2 if dose is between 0 and 1 kg / ha instead of showing 0
- a2f8419: Fix parsing of `b_date` in the response for th soil analysis extraction
- da64906: Fix link in header of fertilizers
- 91d4103: Switch to use the cached version of the calculator functions for `norms` and `balance`
- Updated dependencies [97083dd]
- Updated dependencies [a74a6e8]
- Updated dependencies [a226f7e]
- Updated dependencies [77c309d]
- Updated dependencies [a00a331]
- Updated dependencies [726ae00]
- Updated dependencies [8f9d4ff]
- Updated dependencies [2f7b281]
- Updated dependencies [c939de9]
- Updated dependencies [b58cd07]
- Updated dependencies [77c309d]
- Updated dependencies [d6b8900]
- Updated dependencies [b58cd07]
- Updated dependencies [ac5d94f]
- Updated dependencies [91d4103]
- Updated dependencies [8b2bf8c]
- Updated dependencies [6bcb528]
- Updated dependencies [91d4103]
  - @nmi-agro/fdm-data@0.18.0
  - @nmi-agro/fdm-calculator@0.8.0
  - @nmi-agro/fdm-core@0.26.0

## 0.23.2

### Patch Changes

- 2ba569e: The atlas no longer redirects the users to an invalid route when they don't have any farms.

## 0.23.1

### Patch Changes

- Updated dependencies [ba3d4d3]
- Updated dependencies [dcf0577]
- Updated dependencies [e715493]
- Updated dependencies [e4ce36a]
- Updated dependencies [12565b2]
  - @nmi-agro/fdm-calculator@0.7.1
  - @nmi-agro/fdm-data@0.17.1
  - @nmi-agro/fdm-core@0.25.1

## 0.23.0

### Minor Changes

- 57b4fe8: Add a toggle to show all or only productive fields at various pages that show a list of fields
- c3e5388: In the farm create wizard, show the cultivations in the bouwplan sorted by descending total area (instead of a random order)
- 638ac47: Organization invitation emails now come with accept and reject buttons which will make accepting or rejecting the invitation easier for the invitee.
- 92e7b30: Adds a new farm dashboard page with an overview of the farm and links to apps, data pages, and quick actions.
- 47acfac: Add a new page to apply a fertilizer application to multiple fields at once.
- 4174369: While at the fertilizer application form users can navigate to the page to add a new custom fertilizer. After successful submission the user is directed back to the fertilizer application form.
- 26d4f93: The timestamp in the magic link email now shows the user's own timezone when it is able to be determined.
- f72e93b: Add feature to delete a farm at the farm settings
- 47acfac: Add a new page showing an advanced table for the fields of the farm, including searching on field name, cultivations, and fertilizers. It also includes multi‑selection of fields to add a new fertilizer application.

### Patch Changes

- 77eb67f: In norms, when a field has an error during calculation, show an error message on that field’s card; also show a general error for the whole page; still render the fields that were calculated successfully.
- 86470a9: While reviewing newly created fields or viewing individual fields on the map, the map now centers on the field when a new field is selected.
- Updated dependencies [7cfc412]
- Updated dependencies [85b964d]
- Updated dependencies [af57dd1]
- Updated dependencies [82bb999]
- Updated dependencies [29b0937]
- Updated dependencies [8333884]
- Updated dependencies [16270d6]
- Updated dependencies [e844f9d]
- Updated dependencies [aa7a1b1]
- Updated dependencies [fa5aab5]
- Updated dependencies [d25b70e]
- Updated dependencies [14c8a06]
- Updated dependencies [be7d733]
- Updated dependencies [a1ef995]
- Updated dependencies [8cc6e4a]
- Updated dependencies [5cf76d4]
- Updated dependencies [86e16c2]
  - @nmi-agro/fdm-calculator@0.7.0
  - @nmi-agro/fdm-core@0.25.0
  - @nmi-agro/fdm-data@0.17.0

## 0.22.4

### Patch Changes

- 5848723: Remove uploaded shapefile after uploading
- 65d2a3d: Fixes to keep files in the upload box when selecting another (new) shapefile to upload
- cd4cc8a: Fields are sorted by descending area instead of alphabetical name.
- Updated dependencies [787fa53]
- Updated dependencies [cd4cc8a]
  - @nmi-agro/fdm-core@0.24.2
  - @nmi-agro/fdm-calculator@0.6.1

## 0.22.3

### Patch Changes

- 8cb3c92: Ensure the selected field’s cultivation is preselected when adding a new field on the New Fields page
- bedd5a4: Increase streamTimeout from 10 seconds to 30 seconds to enable longer running calculations
- Updated dependencies [e964a18]
- Updated dependencies [0c29661]
  - @nmi-agro/fdm-core@0.24.1
  - @nmi-agro/fdm-calculator@0.6.0

## 0.22.2

### Patch Changes

- faa29b3: Fix issue with loading the variable for the colors of the field in production

## 0.22.1

### Patch Changes

- Fix deployment issue

## 0.22.0

### Minor Changes

- 8eef979: Replace environment variable FDM_PUBLIC_DATA with PUBLIC_FDM_DATASETS_URL
- f76e542: Redesign fields at Atlas to show all fields and redirect to details page when clicked
- d0b583e: Show available fields in different colors based on cultivation type.
- fbbf8b0: Add `CultivationDetailsCard` to enable the user, when applicable for this cultivation, to select a variety.
- e3be520: Redesigned the page for "whats-new" by introducing a new changelog component
- f62e218: Add a button at the fields page on the farm create wizard to go back to the atlas page to select more fields
- f62e218: On the farm create wizard atlas page show the already stored fields as well, next to the available fields and selected fields
- af9b222: Add at Atlas Fields that when a field is clicked, details about that field, like cultivation history and soil texture are shown on fields details page
- cb2b139: Atlas is now also available without selecting a farm first
- 714bb03: Add `b_lu_rest_oravib` as parameter to cultivationCatalogue. This boolean parameter specifies if the cultivation is classified as 'rustgewas'.
- d5edaf0: Atlas: show the available-fields dataset for the selected calendar year
- 5c51ccb: Redesign the landing page after signin with cards that show new farm and atlas. When first logged in show 2 detailed cards with the background information about the farm and atlas tool
- f62e218: Color of selected fields is changed from red to yellow
- d242f3a: Make nutrient balance, nutrient advice, and norms pages load quickly before any expensive calculations so they properly show their spinners.
- 6b21590: Add notification to sidebar in case a new entry is available at the "whats-new" page
- d0b583e: Selected fields now have an outline instead of a different fill color in the farm creation wizard atlas.
- f62e218: When additional fields are created through the wizard they are named with numbers starting from the number of previously created fields

### Patch Changes

- fb59ff3: Dismissing the add field dialog in the add field atlas screen no longer produces an error.
- c0cb40c: Switch the 2024 available fields layer from "draft" to "definitive".
- c246926: Migrate Sentry to `@sentry/react-router` (RRv7 integration with improved routing-aware tracing and profiling)
- 4faf86c: When using the header on a field’s cultivations page to switch fields, also update the information shown in the cultivation details card.
- a88f105: Fixes that map for adding a new field was not interactive when the farm did not have a field yet
- Updated dependencies [344e75c]
- Updated dependencies [34ce6df]
- Updated dependencies [140e957]
- Updated dependencies [5790000]
- Updated dependencies [34b6e57]
- Updated dependencies [12dbc4c]
- Updated dependencies [34ce6df]
  - @nmi-agro/fdm-core@0.24.0
  - @nmi-agro/fdm-data@0.16.0
  - @nmi-agro/fdm-calculator@0.6.0

## 0.21.0

### Minor Changes

- db525fc: Enable uploading a Mijn Percelen shapefile instead of selecting fields on the atlas page.
- 99aec54: At farm create wizard for Bouwplan improve list of cultivations and provide more information as number of fields and total area
- c3f1454: Replace the options for `b_acquiring_method` with the new options following RVO specification
- ce5fcdb: At field properties add a section to delete a field
- fcfc84e: Improved design of fertilizer application pages by combining various components into a single card
- b7d95e0: Add for pages with calculations (.e.g., nutrient advice, norms and balance) placeholders with skeletons so that user sees the page already and is notified that the content will arrive shortly
- 99aec54: At farm create wizard for Bouwplan split Gewassen en Bemesting in 2 seperate pages instead of tabs
- 5708973: Add new app `Gebruiksnormen` to show legal norms at farm and field level
- d5fb186: Allow selecting a non-current year in the farm-creation wizard
- 65fb0ed: Add an option in the farm-creation wizard to specify the start year of a farm’s derogation
- e6a9d4e: Add page to manage derogation for a farm
- 99aec54: Overhaul the pages with cultivation and harvests to enable users to quickly select a cultivation, get the details and list of harvest and enable to open dialogs to add new cultivations and harvests
- 0c367ea: Add delete field button at fields page in Farm Create Wizard

### Patch Changes

- db5e7fe: Update dependencies
- 94250d9: Fixes incorrect unit description of `b_lu_n_harvestable`
- ec3c5c8: Fix metadata of "New field" page
- Updated dependencies [52e0959]
- Updated dependencies
- Updated dependencies [0f8e4eb]
- Updated dependencies [db5e7fe]
- Updated dependencies [6821ee9]
- Updated dependencies
- Updated dependencies [b502367]
- Updated dependencies [b40cffa]
- Updated dependencies [cbf5340]
- Updated dependencies [51722cc]
- Updated dependencies [f19238b]
- Updated dependencies [2ac1471]
  - @nmi-agro/fdm-core@0.23.0
  - @nmi-agro/fdm-calculator@0.5.0
  - @nmi-agro/fdm-data@0.15.0

## 0.20.4

### Patch Changes

- f589317: Fix storing additional soil parameters when adding a new field (not in the farm create wizard)

## 0.20.3

### Patch Changes

- 4f25214: Fixes exception when adding a harvest in farm create wizard

## 0.20.2

### Patch Changes

- e8aceb2: Fix missing "continue" button on Bouwplan page in Farm Create Wizard

## 0.20.1

### Patch Changes

- 4e8c707: Fix showing emission values at nitrogen balance chart
- f942466: Fix saving form when parameter is of type Date, not filled in and optional
- Updated dependencies [ffd1b3e]
- Updated dependencies [7c36ecc]
- Updated dependencies [3e73281]
  - @nmi-agro/fdm-data@0.14.1
  - @nmi-agro/fdm-calculator@0.4.1
  - @nmi-agro/fdm-core@0.22.1

## 0.20.0

### Minor Changes

- b1301fa: Add nutrient advice as new application
- f548dea: Add the ability to upload a pdf with a soil analysis, extract the values and save it
- 3f79b0e: Display the application method for each fertilizer application in the list
- 32aefb9: Add to interactive maps a search bar as control to lookup addresses and navigate them to
- be6469f: Combine datepickers into a single component and include new features as dropdown selection of year and month and text input
- 36803f1: Add a feature to select an existing fertilizer as a template for new fertilizers
- 2fb2db3: Improve the design of the fertilizer form page by making it more intuitive and clear.
- 5f9e9e0: Add an application-method field to the fertilizer-application form
- c865f44: In the nitrogen balance, show the total amount of ammonia emitted and provide field-level details.
- 6a42aa0: For new farms use the `baat` catalogue for fertilizers instead of `srm`

### Patch Changes

- c962751: Replace the `p_type_*` boolean flags with the unified `p_type` field across all fertilizer functions
- 691af1d: Update and migrate to next version of radix-ui
- 14e57e6: Update to tailwind v4
- 14e57e6: Update to react 19
- Updated dependencies [ce5ffa8]
- Updated dependencies [b6721b4]
- Updated dependencies [955f854]
- Updated dependencies [093784b]
- Updated dependencies [e37b6f0]
- Updated dependencies [780e8c4]
- Updated dependencies [ac05d8b]
- Updated dependencies [7f95233]
- Updated dependencies [5d0a80b]
- Updated dependencies [a58b367]
- Updated dependencies [afe2a32]
- Updated dependencies [fbbdc57]
- Updated dependencies [e6c0fa3]
- Updated dependencies [2c6251c]
- Updated dependencies [75693e4]
- Updated dependencies [a898e30]
  - @nmi-agro/fdm-core@0.22.0
  - @nmi-agro/fdm-calculator@0.4.0
  - @nmi-agro/fdm-data@0.14.0

## 0.19.6

### Patch Changes

- f2b1fc6: Fixes redirects at harvest details page
- Updated dependencies [94a82f6]
  - @nmi-agro/fdm-calculator@0.3.3

## 0.19.5

### Patch Changes

- a3ede17: Redirect all subdomains, except .dev, to original hostname

## 0.19.4

### Patch Changes

- 59723e9: Make content parameters optional when adding a custom fertilizer
- 3bd7ca5: Fix exception in fertilizer application form when no fertilizer is selected
- 4c34442: Fix disabling of the update field form in the create farm wizard during submission
- e199f76: Fix visibility of custom fertilizers in the fertilizer list
- 3009a33: Fix exception in the update field form in the farm creation wizard

## 0.19.3

### Patch Changes

- db2f2cb: Make the ChevronDown icon in header less prominent
- e4f70cf: Make more clear that buttons in the sidebar with no action are not clickable
- 885588e: Show absolute values at balance chart
- efa12f6: Do not show dropdown menu if no options are provided
- 046fdd2: Fix dead link for `Bedrijf` at '/farm' page
- 40cf4b6: At nitrogen balance details for field show harvest date and link to harvest page instead of harvest id
- 7711209: Fix redirect after successful harvest form submission

## 0.19.2

### Patch Changes

- 284f17a: Fix hydration error

## 0.19.1

### Patch Changes

- a452ac8: Fix various validation issues at soil analysis form
- bc2b796: Remove the incorrect nitrogen limit value from fertilizer application cards
- 3f5fd9a: Clear value for p_app_amount on fertilizer application form after successful submission
- ad75270: Fix exception when clicking on a field to add a new field
- Updated dependencies [8cb4399]
  - @nmi-agro/fdm-core@0.21.1
  - @nmi-agro/fdm-calculator@0.3.2

## 0.19.0

### Minor Changes

- a963506: Redirect users with incomplete profiles to the welcome page
- 004c58d: Add option to sign in with magic-link
- 4db6f37: Redirect new users to welcome page (if no redirect is provided) to complete their profile

### Patch Changes

- aba0f81: Add tags to emails
- 050f170: Fix showing avatar image at dropdown menu
- c1ad4b7: Fix loading public environment variables on the server side by using the correct prefix
- Updated dependencies [004c58d]
- Updated dependencies [7b447f6]
- Updated dependencies [7b447f6]
- Updated dependencies [842aac4]
  - @nmi-agro/fdm-core@0.21.0
  - @nmi-agro/fdm-calculator@0.3.1

## 0.18.2

### Patch Changes

- 2d163bf: Public environmentals that are used client-side are now set at runtime instead of buildtime
- 7bde06a: Rename prefix of public environmentals from `VITE_` to `PUBLIC_`

## 0.18.1

### Patch Changes

- 8d36091: Fix button to update cultivation will not redirect to 404 page but update the values
- 497343c: Fix that max for `b_lu_yield` is 100000 instead of 100
- 03de714: Fix that values in cultivation form update when selecting a different cultivation at cultivation plan

## 0.18.0

### Minor Changes

- a07adde: Show a comparison of the nitrogen balance with the target level on both farm and field pages
- ceb72eb: Implement core organization management features, including creation, listing, user invitations, and invitation management.
- e870059: Add block to enable sharing of farm to other users and organizations
- 58c2a56: Add `a_nmin_cc` to nmin soil analysis
- 8303ad7: For the source of the soil analysis, users can now choose from a list of sources instead of a text field
- f1cb0bc: Rename Kaart to Atlas and move to apps
- ca0d61b: Add a platform sidebar that helps the user to navigate all the platform related things, like account management, settings, organizations etc.
- 2771859: Add new soil parameters to soil analysis: `a_n_rt`, `a_c_of`, `a_cn_fr` and `a_density_sa`
- b9ecbe6: Expand integration with NMI to include more soil parameters: `a_al_ox`, `a_ca_co`, `a_ca_co_po`, `a_caco3_if`, `a_cec_co`, `a_cn_fr`, `a_com_fr`, `a_cu_cc`, `a_fe_ox`, `a_k_cc`, `a_k_co`, `a_k_co_po`, `a_mg_cc`, `a_mg_co`, `a_mg_co_po`, `a_n_pmn`,`a_p_ox`, `a_p_rt`, `a_p_sg`, `a_p_wa`, `a_ph_cc`, `a_s_rt`, `a_sand_mi`, `a_silt_mi`, `a_zn_cc`
- ff08686: Add the ability to select a type of soil analyses so that a subset of parameters can be shown at the form
- ed226af: Redesign the page on which the farm can be selected by providing a card with some details for every farm
- 6b21513: Show a bar chart on the nitrogen balance pages for farms and fields to compare supply, removal, and emission

### Patch Changes

- 971e813: Use configurable link to open a new page with the privacy policy
- 92a1098: When another field of farm is selected in the page header, it does not redirect you anymore to the start page of farm or field, but reloads tthe current page with the new selected field or farm
- 63a4cea: Move what's new page to about section
- 13210e6: Limit that each harvest can have only 1 harvestable and not multiple
- 6dfba80: Redirect unauthenticated users to their originally requested page after sign-in.
- Updated dependencies [e260795]
- Updated dependencies [0dc93fd]
- Updated dependencies [5a3bf78]
- Updated dependencies [c44812f]
- Updated dependencies [cf399ca]
- Updated dependencies [249138c]
- Updated dependencies [119c328]
- Updated dependencies [f05e1cb]
- Updated dependencies [9a5be3b]
- Updated dependencies [6292cf3]
- Updated dependencies [f05e1cb]
- Updated dependencies [286abb9]
- Updated dependencies [bdf0cb0]
- Updated dependencies [343c580]
- Updated dependencies [ef8a2c6]
- Updated dependencies [119c328]
- Updated dependencies [e260795]
- Updated dependencies [ba3801c]
- Updated dependencies [13210e6]
- Updated dependencies [c122c66]
- Updated dependencies [18f195b]
- Updated dependencies [a550805]
- Updated dependencies [7e881c1]
- Updated dependencies [d4a7e02]
- Updated dependencies [e0a779c]
- Updated dependencies [c44812f]
- Updated dependencies [dd7bb7b]
- Updated dependencies [ec0494c]
- Updated dependencies [0a546d4]
- Updated dependencies [ec0494c]
- Updated dependencies [6676992]
- Updated dependencies [4027c9a]
  - @nmi-agro/fdm-core@0.20.0
  - @nmi-agro/fdm-calculator@0.3.0

## 0.17.2

### Patch Changes

- e569e34: Fix loading of `farm/create/$b_id_farm/$calendar/fields` page
- b2ae7ad: Change behavior so that hitting the enter button at `farm/create` submits the form instead of navigating back

## 0.17.1

### Patch Changes

- 516784b: Fixes client side configuration by providing at build stage
- Updated dependencies [eed1780]
  - @nmi-agro/fdm-core@0.19.0
  - @nmi-agro/fdm-calculator@0.2.6

## 0.17.0

### Minor Changes

- 05bc116: Add titles and descriptions to pages
- 694fff5: Replace placeholder with FDM logo
- 694fff5: Use FDM logo for favicon
- 901be37: Redesigned the soil component on the field page of the Create Farm Wizard
- b5afe8b: Add page to show the list of fertilizers available on the farm
- 800feaa: Add `Kalender` to sidebar. This enables users to filter assets and actions based on the selected year or to show all of them.
- 199cba4: Add a message at signin page that the app is still in development
- b5afe8b: Add page to show details of a fertilizer, and if applicable, to update the values
- 542f55b: When farm is created enable fertilizer catalogue with custom fertilizers for that specific farm
- 34113b1: Add page to add a field to a farm
- cc66860: Add ability to perform a new soil analysis in the Create Farm Wizard
- dedef47: After registration send the user a welcome email
- b5afe8b: Add page to add new fertilizer for a farm
- 8e17182: Make fdm-app configurable for various settings, including the name
- 901be37: Improve layout of the fields page in the Create Farm Wizard
- 33434c6: Add analytics by integrating posthog

### Patch Changes

- 5f81d42: Allow display of Microsoft profile picture
- b06b809: Do not build sourcemaps at production
- 7b86f47: Fix rendering harvest list page and harvest detail page at create farm wizard
- 7d8527c: Allow display of Google profile picture
- 0318a4c: Users are now automatically redirected to the sign-in page when encountering a 401 error.
- 4d049ce: Fixes unit of `b_lu_yield` to be same as in `fdm-core`, i.e. kg DS / ha
- 917b36b: Improve bundle by manually chunking
- d380f66: Refactored farm context into using a zustand store
- be9bf5b: Disable sidebar links during create farm wizard
- dedef47: Add email integration with Postmark, including:
  - New environment variables for Postmark configuration
  - Integration with Postmark API for sending transactional emails
  - Support for HTML email templates
- Updated dependencies [c240486]
- Updated dependencies [e9926cb]
- Updated dependencies [82f4767]
- Updated dependencies [a52796a]
- Updated dependencies [9ea6795]
- Updated dependencies [a259ff6]
- Updated dependencies [01081b3]
- Updated dependencies [d693cdb]
- Updated dependencies [0944ef1]
- Updated dependencies [175ea6a]
- Updated dependencies [9f4d818]
  - @nmi-agro/fdm-core@0.18.0
  - @nmi-agro/fdm-calculator@0.2.5

## 0.16.0

### Minor Changes

- 7ec422b: Improve the links in the sidebar. Activate them when the farm is selected
- df5b29d: Add mailto link at `Ondersteuning` in sidebar
- e093565: Deactivate the button to add a new field
- 9877b9c: Add "what's new" page
- bd84340: Deactivate links in sidebar to `Nutrientenbalans`, `OS Balans` and `BAAT`
- e36c466: Remove links in the sidebar to `Meststoffen`, `Gewassen` and `Stal & Dieren`
- d062979: Add page with account details

### Patch Changes

- 932c410: Fixes at the fields page in the create farm wizard the values in the form change when another field is selected
- d20d1db: Improve and standardize the handling of avatar initials
- a13b971: Fix CSP setting for requesting field geometries from Google Cloud Storage
- Updated dependencies [9bfd0a8]
  - @nmi-agro/fdm-core@0.17.0
  - @nmi-agro/fdm-calculator@0.2.4

## 0.15.0

### Minor Changes

- c399b8b: Add `docker-compose.yml` for instructions to run `fdm-app` together with a database
- c399b8b: Add docker file to build image for `fdm-app`
- a5f5c3b: Add cache control settings and setting security headers

### Patch Changes

- Updated dependencies [e134cfc]
  - @nmi-agro/fdm-core@0.16.0
  - @nmi-agro/fdm-calculator@0.2.3

## 0.14.0

### Minor Changes

- 89ce485: Show only cultivation and fertilizers from catalogues that are enabled

### Patch Changes

- 121edf9: Add that the `srm` and `brp` catalogues are enabled
- 2fd9dc8: Use the `syncCatalogues` function to replace `extendFertilizersCatalogue` and `extendCultivationsCatalogue` functions
- d7bbdf9: Remove dependency on `fdm-data`
- Updated dependencies [b601b5f]
- Updated dependencies [9b1f522]
- Updated dependencies [f056396]
- Updated dependencies [cdb1d02]
- Updated dependencies [9a6e329]
  - @nmi-agro/fdm-core@0.15.0
  - @nmi-agro/fdm-calculator@0.2.2

## 0.13.1

### Patch Changes

- 98e20ac: List other `fdm` packages as `dependencies` instead `peerDependencies` to prevent not needed major version bumps
- Updated dependencies [98e20ac]
  - @nmi-agro/fdm-calculator@0.2.1
  - @nmi-agro/fdm-data@0.10.3

## 0.13.0

### Minor Changes

- c5c3dd9: Do not show example values for advice and limit at fertilizer application cards
- 3759d58: Add a card at fertilizer applications with workable nitrogen

### Patch Changes

- 46b9f71: Rename `b_harvesting_date` to `b_lu_harvest_date`
- d9d2b6f: Fix displaying unit of `p_app_amount`
- 649d93b: Rename `b_terminating_date` to `b_lu_end`
- e67cf12: Rename `b_acquiring_date` to `b_start`
- e82a0eb: Improve layout of the fields page at the create farm wizard to show the map better
- 054da12: Fix saving fields details at create farm wizard by using correct format for b_area
- 877a7f1: Remame `b_discarding_date` to `b_end`
- 3e77a90: Fix exception at adding fertilizer applications in create farm wizard
- def1d0b: Rename `b_sowing_date` to `b_lu_start`
- Updated dependencies [4d1dbd9]
- Updated dependencies [4d1dbd9]
- Updated dependencies [0224544]
- Updated dependencies [0b28bd5]
- Updated dependencies [45eda20]
- Updated dependencies [1a295b0]
- Updated dependencies [6a01698]
- Updated dependencies [e312060]
- Updated dependencies [972bac8]
- Updated dependencies [7387530]
  - @nmi-agro/fdm-core@0.14.0
  - @nmi-agro/fdm-calculator@1.0.0
  - @nmi-agro/fdm-data@1.0.0

## 0.12.0

### Minor Changes

- 315125e: Implement the authorization functionalities of fdm-core

### Patch Changes

- 7f4835c: Switch to using auth from fdm-core instead of a separate implementation
- 8306249: Standardize error handling in actions
- 82238cc: Standardize handling errors at loaders
- Updated dependencies [9830186]
- Updated dependencies [06619e7]
- Updated dependencies [da00990]
  - @nmi-agro/fdm-core@0.13.0
  - @nmi-agro/fdm-calculator@1.0.0
  - @nmi-agro/fdm-data@1.0.0

## 0.11.2

### Patch Changes

- Patches for GHSA-vp58-j275-797x and GHSA-hjpm-7mrm-26w8

## 0.11.1

### Patch Changes

- 286adf6: Fix error handling at sign-in page

## 0.11.0

### Minor Changes

- e1fef45: Add Microsoft OAuth2 sign-in method alongside existing Google authentication
- 33b8b59: Show at fertilizer application form the nutrient doses
- e1fef45: At the sign-in page, use a card to present sign-in methods including Microsoft and Google.
- 0bbf9c2: Add redirect to first field at fields page in create farm wizard
- d61a487: Redirect to first cultivation at the transition from fields to cultivationplan at the create farm wizard
- 1eef110: Add a feedback form
- 1ebb30c: Add ErrorBoundary to catch errors and redirect user to error page
- 1eef110: Add telemetry to Sentry
- 1ebb30c: Add styled error pages to provide users an informative message about what happened

### Patch Changes

- 920f166: Drop use of `wkx`
- ac07a8b: Improve layout of fieds page with cards at create farm wizard
- Updated dependencies [475986f]
- Updated dependencies [5d2871e]
- Updated dependencies [644a159]
- Updated dependencies [2508042]
- Updated dependencies [e518d78]
- Updated dependencies [9e05058]
- Updated dependencies [d2a2ab7]
- Updated dependencies [1b435a3]
- Updated dependencies [488f898]
- Updated dependencies [ed82ff6]
- Updated dependencies [d2a2ab7]
- Updated dependencies [aede4a7]
- Updated dependencies [9e6f2d7]
- Updated dependencies [644a159]
  - @nmi-agro/fdm-calculator@1.0.0
  - @nmi-agro/fdm-core@0.12.0
  - @nmi-agro/fdm-data@1.0.0

## 0.10.1

### Patch Changes

- Patch for GHSA-9x4v-xfq5-m8x5

## 0.10.0

### Minor Changes

- 93dd8e7: Add `Atlas` for farm page to show maps at the farm level (currently only fields is supported)

### Patch Changes

- 93dd8e7: Refactored the Atlas components to make them more flexible and readable

## 0.9.1

### Patch Changes

- 638b34e: Fix adding a new cultivation to a field
- 15a52e1: Fix clicking in log out button
- Updated dependencies [bc52f62]
- Updated dependencies [9b53632]
  - @nmi-agro/fdm-core@0.11.3
  - @nmi-agro/fdm-data@0.9.0

## 0.9.0

### Minor Changes

- Add fields overview page of farm
- Add page with details of a field

### Patch Changes

- 72af577: Fixes build of `fdm-app` by targetting ES2022
- Updated dependencies [341b0a3]
- Updated dependencies [0d97679]
- Updated dependencies [f7d7a50]
- Updated dependencies [899b99c]
- Updated dependencies [f7d7a50]
- Updated dependencies [c584d5a]
- Updated dependencies [f7d7a50]
- Updated dependencies [073b92e]
  - @nmi-agro/fdm-core@0.11.0
  - @nmi-agro/fdm-data@1.0.0

## 0.8.2

### Patch Changes

- Replace ESLint with Biome and format the code accordingly
- Updated dependencies
  - @nmi-agro/fdm-core@0.10.2
  - @nmi-agro/fdm-data@0.8.2

## 0.8.1

### Patch Changes

- Use the same version for `vite`, `typescript` and `dotenvx` across packages and update those to the latest version
- Updated dependencies
  - @nmi-agro/fdm-core@0.10.1
  - @nmi-agro/fdm-data@0.8.1

## 0.8.0

### Minor Changes

- fe29385: Rename path `app` to `farm` and `app/addfarm` to `farm/create`
- fe29385: Add a page `farm` to select from list of farms

  Changes include:
  - Restructured routing: renamed paths from `app/addfarm` to `farm/create`
  - Updated farms table schema:
    - Added: business ID, address, and postal code fields
    - Removed: sector field
  - Added new `getFarms` function for farm management

- fe29385: Add farm settings page and restructure routes
  - Add new farm settings page for managing farm configurations
  - Restructure routes: rename 'app' to 'farm' and 'app/addfarm' to 'farm/create'
  - Add new farm fields: business ID, address, and postal code
  - Improve farm selection interface with time-based greetings

### Patch Changes

- Updated dependencies [520a074]
- Updated dependencies [2171b68]
- Updated dependencies [2171b68]
  - @nmi-agro/fdm-core@0.10.0
  - @nmi-agro/fdm-data@1.0.0

## 0.7.0

### Minor Changes

- a2a7fea: Add panels to the atlas-fields component with information about the fields selected and hovered
- a2a7fea: Refactor map page to atlas to improve extensibility
- a2a7fea: Load fields from external flatgeobuffer source instead of an API to improve performance

## 0.6.0

### Minor Changes

- Refactor design `fields` page in `addfarm` and enable to see soil status and update the properties of the field

### Patch Changes

- Updated dependencies [441decd]
- Updated dependencies [71cbba3]
- Updated dependencies [5d0e1f7]
- Updated dependencies [315710b]
  - @nmi-agro/fdm-core@0.9.0
  - @nmi-agro/fdm-data@1.0.0

## 0.5.0

### Minor Changes

- 47e2651: Switch to sign in method for authentication including social log in

### Patch Changes

- 83c589b: Upgrade `drizzle-orm` to v0.38.2 and `drizzle-kit` to v0.30.1
- Updated dependencies [83c589b]
- Updated dependencies [6a3e6db]
  - @nmi-agro/fdm-core@0.8.0
  - @nmi-agro/fdm-data@0.6.0

## 0.4.0

### Minor Changes

- bee0e62: Add `FertilizerApplicationsForm` to list, add and delete fertilizer applications
- 4112897: Remove selection of fertilizers for acquiring but select all fertilizers

### Patch Changes

- Updated dependencies [7af3fda]
- Updated dependencies [bc4e75f]
- Updated dependencies [a948c61]
- Updated dependencies [efa423d]
- Updated dependencies [b0c001e]
- Updated dependencies [6ef3d44]
- Updated dependencies [61da12f]
- Updated dependencies [5be0abc]
- Updated dependencies [4189f5d]
  - @nmi-agro/fdm-core@0.7.0
  - @nmi-agro/fdm-data@1.0.0

## 0.3.1

### Patch Changes

- 9a410b1: Migrated from Remix v2 to React Router v7

## 0.3.0

### Minor Changes

- Implement client-side form validation using Zod for the signup, add farm, and add fields forms.
- Add visual indicators when fields are loading on the map to enhance user experience.

## 0.2.0

### Minor Changes

- e1aa0ee: Rename an app to `Nutriëntenbalans`

### Patch Changes

- bfa7927: Increase width of sidebar on desktop to `18rem`
- 35c55e1: Add example configuration file as `.env.example`
- Updated dependencies [d39b097]
- Updated dependencies [35c55e1]
- Updated dependencies [6694029]
- Updated dependencies [c316d5c]
- Updated dependencies [b1dea77]
- Updated dependencies [d39b097]
- Updated dependencies [49aa60c]
  - @nmi-agro/fdm-data@1.0.0
  - @nmi-agro/fdm-core@0.6.0

## 0.1.0

A first prototype of an application for fdm with minimal functions
