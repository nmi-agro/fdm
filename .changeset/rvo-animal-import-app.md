---
"@nmi-agro/fdm-app": minor
---

"Dieren ophalen bij RVO": fetch the cattle, sheep, goats and horses of a farm from I&R, compare them with the animals on the farm, link counted animals to their life numbers, and save the choices at once. A progress bar counts the animals while their details are requested. The screen is behind the feature flag `rvo-animal-import`, which is off by default. Maintenance of I&R pauses fetching animals: the `rvo_maintenance` flag takes the service `ienr` (or `I&R`) in a window's `services`, and the page then shows the maintenance instead of fetching, as the fields import does for `edicrop`. The animal page shows the life number of the mother, and the arrival and departure methods follow I&R ("Aangevoerd" and "Afgevoerd" replace "Aangekocht" and "Verkocht").
