---
"@nmi-agro/fdm-calculator": minor
---

Add `calculateGrazingTerms`, which calculates the grazing terms for the nitrogen, phosphate and organic matter balances per field: grass eaten, N and P₂O₅ excreted on pasture, TAN, NH₃ and N₂O emissions, effective organic matter from dung, and N and P₂O₅ removal with the grass eaten. Rates per hour on pasture come from the national WUM factors per animal group (CBS 2025), with optional farm data per herd. The NH₃ emission factor follows NEMA (national factor or equation 10.9 with the N content of the ration), corrected for the CEC of the field. Grazings that cannot be calculated are reported, and a grass check warns when the grass eaten exceeds the estimated grass on offer.