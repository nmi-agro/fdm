---
"@nmi-agro/fdm-core": minor
---

Record drainage per field. A field has at most one drainage at any date: its type (`none`, `conventional`, `controlled`, `controlled_subirrigation`, `submerged`, `mole` or `other`) and, when known, depth, spacing, envelope, layout, diameter, slope and KOMO mark. New tables `drainages`, `drainage_installing`, `drainage_removing`, `drainage_level_setting` and `drainage_flushing` hold the drainage with the level settings of controlled drainage and the flushings, and `field_subpolder_setting` holds whether a field lies in an area with onderbemaling, as statuses over time.

New functions:

- `addDrainage`, `getDrainage`, `getDrainages`, `getDrainagesForFarm`, `updateDrainage`, `replaceDrainage` and `removeDrainage`;
- `addDrainageLevel`, `getDrainageLevel`, `updateDrainageLevel` and `removeDrainageLevel`;
- `addDrainageFlushing`, `getDrainageFlushing`, `updateDrainageFlushing` and `removeDrainageFlushing`;
- `addSubpolderStatus`, `getSubpolderStatus`, `getSubpolderStatuses`, `updateSubpolderStatus` and `removeSubpolderStatus`;
- the helpers `isDrained`, `hasLevelControl` and `isSubpolder`.

A change that breaks a rule of the data model is refused with a `DrainageRuleError`, and a missing record with a `DrainageNotFoundError`, both as the `cause` of the returned error. `removeField` also removes the drainage and onderbemaling records of the field.
