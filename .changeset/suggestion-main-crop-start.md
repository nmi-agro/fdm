---
"@nmi-agro/fdm-calculator": patch
---

A cultivation suggestion is meant as the main cultivation of the year, which is the crop present longest from 15 May to 15 July. For a crop whose default start comes after 15 July, such as fodder radish (1 October), the suggestion now starts on the same date of the year before, so the crop is the main cultivation of the year; its end date stays. When the catalogue code is not available in the year before, the suggestion starts on 1 January of the year. The new `getMainCultivationStart` gives this start date.
