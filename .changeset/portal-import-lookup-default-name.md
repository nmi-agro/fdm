---
"@nmi-agro/fdm-portal-import": patch
---

The lookup returns no farm name (`null`) for a farm with the portal's default name "Farm 1", instead of "Mijn Bedrijf", so an app doesn't present a placeholder as the name of the user's farm. The import steps still name such a farm "Mijn Bedrijf".
