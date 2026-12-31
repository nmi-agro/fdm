---
"@nmi-agro/fdm-data": minor
---

Add the crop protection catalogue with the products that Ctgb authorises for professional use in the open field, their active substances and their legal uses (`getCropProtectionCatalogue`, `getCropProtectionCatalogueDate`), the link between the BRP cultivations and the crops on the labels (`getCropProtectionCropLinks`), and the national rules in the zones around drinking water wells (`getCropProtectionAreaRules`). Where the label of a product differs from the data of Ctgb, the catalogue has the value of the label. The catalogue also has products that could last be used in the 18 months before the download, so check the end dates; changes after the download date are not in it
