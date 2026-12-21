---
"@nmi-agro/fdm-data": patch
---

Update the BRP cultivation catalogue:

- Restore a single harvest (`b_lu_harvestable: "once"`) for the 21 grass seed cultivations, which a regeneration of the catalogue had set back to `"multiple"`.
- Update the yield (`b_lu_yield`), dry matter content (`b_lu_dm`), nitrogen and phosphate contents of the harvested product and the crop residue (`b_lu_n_harvestable`, `b_lu_n_residue`, `b_lu_p_harvestable`, `b_lu_p_residue`) and nitrogen fixation (`b_n_fixation`) with values from literature.
- Set the harvest index (`b_lu_hi`) of "erwten, groene, droog te oogsten" (`nl_239`) to 0.62.
- Set `b_lu_harvestable` to `"once"` for "kruiden, zaden en opkweekmateriaal" (`nl_2744`) and "overige niet genoemde bladgewassen, zaden en opkweekmateriaal" (`nl_2792`).
