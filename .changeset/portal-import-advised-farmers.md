---
"@nmi-agro/fdm-portal-import": minor
---

Added `lookupAdvisedFarmersOfUser` and `requestFarmerInvitationOfUser`, so an advisor from the legacy portal can invite the farmers they advised to import their farm. The lookup lists each farmer with their name, farm name, status (`not_invited`, `invited` or `imported`) and a lookup reference, without legacy identifiers or email addresses. A request records the invitation at the service and returns the address to send it to; an expired lookup reference throws `lookup_reference_expired`, and a farm that was imported in the meantime throws `farmer_already_imported`.
