---
"@nmi-agro/fdm-app": minor
---

Advisors from NMI Portal can invite the farmers they advised to switch, from the new block "Telers uit NMI Portal" on Mijn bedrijven. It shows below the farms, above the Atlas, and directly below the welcome text for an advisor without farms. A tab per status shows who was not invited yet, who was invited and who switched. A farmer who switched shows the name of the new farm, which opens it, or "Nog geen toegang" when the farmer gave the advisor no access. The advisor invites everyone at once, a selection or one farmer; each farmer gets an email with a link to import their farm. The email goes to the farmer's address from NMI Portal, which the advisor doesn't see and can't change. A notice on Mijn bedrijven and on the page for a new farm points advisors to the block. The block only shows for users who advised farmers in NMI Portal.

The invitation limits come from the migration service: a farmer can be invited once per 7 days and 3 times in total, counted over all advisors, and an advisor can send at most 100 invitations per day. The list shows which limit applies and from when the farmer can be invited again; after the third invitation, "Extra uitnodiging vragen" opens a prefilled helpdesk ticket. An invitation that could not be sent is released, so it doesn't count. When no address is known, or the address can't receive email, a prefilled helpdesk ticket asks for the correct one.

PostHog events, with counts only: `portal_advisor_lookup` (farmers per status), `portal_advisor_requests` (outcomes, and whether one farmer, a selection or everyone was invited), `portal_advisor_support_requested`, `portal_advisor_notice_clicked` and `portal_advisor_notice_dismissed`.

The last two steps of the import, the overview and the advisors, are now also not found when `LEGACY_SERVICE_BASE_URL` is not set, like the rest of the import.
