---
"@nmi-agro/fdm-app": minor
---

Add the season planning wizard "Plan volgend seizoen", which prepares the plan of a farm for a year from the years before:

- It opens from the sidebar, under Kalender, and from a card on the farm dashboard, in the current year while that plan is incomplete and else the next year, for years with (provisional) norms. It continues at the first step that is not done.
- Seven steps, each saved on its own: Start, Percelen, Gewassen, Vanggewas/groenbemester, Maatregelen, Bemesting, and Oogst & overzicht.
- Fields can be marked as no longer available, which ends them and their ongoing measures on 31 December of the year before; "Toch behouden" reopens the field, and the measures can be renewed in the Maatregelen step.
- The main crop of each field is proposed from its crop sequence or the previous year. Catch crops can be added after the main crop, with the expected catch crop reduction of the next year's nitrogen norm on sand and loess.
- Fertilizer applications are copied from an earlier year with the dates moved, or a plan is made with Gerrit, which then returns to the wizard. The filling of the norms and the nitrogen balance are streamed to the page.
- Missing harvests are added from the year before or from the catalogue, and the overview lists the points that need attention and leads to the farm's reports to make the fertilizer plan. Replacing a recorded crop, which deletes its harvests, asks for confirmation first, and so does leaving the crop or fertilizer step with choices that are not yet saved.
- New fields drawn on the map are numbered after the highest "Perceel N" of the farm in any year.
- A year planned ahead that is not yet in the cultivation catalogue uses the newest catalogue year.
- The user manual has a new chapter "Plan volgend seizoen", and each step links to its section.
