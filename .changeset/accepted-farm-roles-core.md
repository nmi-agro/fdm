---
"@nmi-agro/fdm-core": minor
---

Add accepted farm roles to organizations. The new `acceptedFarmRoles` column of the organization table lists the farm roles an organization accepts; without a value it accepts all roles. `createInvitation`, `grantRole` and `updateRole` reject a farm role the target organization does not accept, so a pending invitation for such a role can no longer be accepted. `getPrincipals` and `lookupPrincipal` return `acceptedFarmRoles` for every principal, the new `listFarmsWithUnacceptedRole` lists the farms on which an organization still holds a role it no longer accepts, and the new `revokeOrganizationFromFarm` lets an owner or admin of an organization give up the organization's role on a farm. `listPrincipalsForFarm` now reads principal details through `getPrincipals`, so a user without a username is listed with the email address instead of `unknown`.
