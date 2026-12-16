---
"@nmi-agro/fdm-api": minor
---

Add the Drainage endpoints: list, create, get, update, replace and delete the drainage of a field (`/fields/{b_id}/drainages`, `/drainages/{b_id_drainage}`, `/drainages/{b_id_drainage}/replace`), list the drainages of a farm (`/farms/{b_id_farm}/drainages`), and list, create, update and delete level settings (`/drainages/{b_id_drainage}/levels`, `/drainage-levels/{b_id_drainage_level}`), flushings (`/drainages/{b_id_drainage}/flushings`, `/drainage-flushings/{b_id_drainage_flushing}`) and onderbemaling statuses (`/fields/{b_id}/subpolder-statuses`, `/subpolder-statuses/{b_id_subpolder}`). A change that breaks a rule of the data model returns `422 Unprocessable Entity`.

The `Location` header of a new measure now includes the base path the API runs under, as it already did for fertilizers.
