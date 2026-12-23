# fdm-calculator

## 0.23.0

### Minor Changes

- [#1082](https://github.com/nmi-agro/fdm/pull/1082) [`a538305`](https://github.com/nmi-agro/fdm/commit/a538305a1991b89a301e4f9c95eaa0255c177859) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Extend the farm indicator scores for reports such as the BedrijfsBodemWaterPlan (BBWP):

  - The farm scores of `aggregateFarmScores` also give the area-weighted `index` per indicator: the score without the adopted measures, next to the score with them. Both cover the same fields; when a field that counts for the score has no index, the farm has no `index` for that indicator.
  - `getFarmIndicators` also returns the fields that are left out (`excluded`, with their reason), and per scored field whether its soil data is measured or only estimated (`soil_status`) and whether a BodemConditieScore was used (`has_bcs`).
  - New `getFarmIndicatorsFromInput` scores input collected earlier with `collectInputForBln3ScoreForFarm`, so the input can be hashed before the scores are requested.
  - New `summarizeFarmMeasures` summarizes the measures of a farm from fields, measures and cultivations read earlier, as `getFarmMeasureSummary` does after reading them. Both count a field once per measure, also when it holds that measure in more than one period, and give the total area of those fields per measure (`b_area`, in ha).
  - New `calculateBbwpIndex` gives the BBWP score of a field without the adopted measures, from the `index` of its indicators.
  - `getSoilStatus` (measured, estimated or missing) and `NMI_ESTIMATE_SOURCE` are now exported, also from the browser entry point.

  Existing scores do not change.

- [#1065](https://github.com/nmi-agro/fdm/pull/1065) [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a) Thanks [@SvenVw](https://github.com/SvenVw)! - The input of the BLN3 score and of the soil quality measures now includes `b_drain` from the drainage recorded for the field in `b_year`: `true` when the field is drained at some time in the year, `false` when only "no drainage" is recorded, and left out when nothing is recorded. Measures that require drainage are then offered for drained fields, and the score calculation receives whether the field is drained. A cached score of a field is calculated again once a drainage is recorded for its year, because the input changes; fields without a recorded drainage send the same input as before. `getYearTimeframe` moved to the BLN3 input module and is still exported.

- [#1008](https://github.com/nmi-agro/fdm/pull/1008) [`9b17d28`](https://github.com/nmi-agro/fdm/commit/9b17d287b051abc89e8c86bd0a713e3c7c3a57d0) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `classifyYieldClass`, which classifies the cut weight (yield class) of a grassland cut from its dry matter yield, and `selectCutAdviceForYield`, which picks the per-cut nutrient advice for the cuts with a known yield. Both are also exported from `@nmi-agro/fdm-calculator/browser`.

- [#1019](https://github.com/nmi-agro/fdm/pull/1019) [`475592f`](https://github.com/nmi-agro/fdm/commit/475592f9549d7d7e9fa295764c9191b69a15d11d) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Include grazing in the nitrogen balance. The input collection adds the grazings of each field with their herds and number of animals per day, and the balance gets the N excreted by grazing animals on the field (`supply.grazing`), the N removed with the grass they ate (`removal.grazing`), and the NH₃ and N₂O emission from urine and dung on pasture (`emission.ammonia.grazing`, which is no longer `undefined`, and `emission.nitrous_oxide.grazing`, also in the CO₂-equivalent). Each term is calculated from the grazing activity of the field, as the other terms are from their source, and has a breakdown per grazing, with one decimal so that a short grazing does not show as 0; the farm balance has the area-weighted averages. With total nitrogen, the supply by grazing is all N excreted; with effective nitrogen, it uses the agronomic working coefficient of pasture manure, 0.15 for all animal categories, as applied manure uses its own; the nitrate leaching keeps using the total nitrogen. The grass eaten has the N content of fresh grass of the KringloopWijzer 2026, 34.08 g N per kg DM (`b_lu_n_grazed` of the grazing defaults). A field with grazing also reports skipped grazings, grass-check warnings and the defaults used (`grazing`). The types `NitrogenGrazingTermNumeric` and `NitrogenGrazingInfo` are exported, with the shared `GrazingBalanceTerm`, `GrazingBalanceTermNumeric` and `GrazingBalanceInfo`.

  Peaty soil (`moerige_klei`) now counts as peat in the nitrogen balance: the N₂O emission of fertilizers and grazing uses the peat emission factors, as the emission from mineralisation already did, and the nitrate leaching uses the peat fractions (0.06 on grassland and 0.17 on cropland, instead of 0.11 and 0.33 for clay).

- [#1027](https://github.com/nmi-agro/fdm/pull/1027) [`601871d`](https://github.com/nmi-agro/fdm/commit/601871ddea744f17120a07088f32773a8d3a698b) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Include grazing in the phosphate and organic matter balances. The input collection adds the grazings of each field with their herds and number of animals per day; for the phosphate balance also for the earlier years of the long-term average. The phosphate balance gets the P₂O₅ excreted by grazing animals on the field (`supply.grazing`) and the P₂O₅ removed with the grass they ate (`removal.grazing`), with the farm averages in `terms`; in an earlier year where grassland gets the default removal, that default already includes the grass eaten, so only the excreta are added, and an earlier year whose only registered data is a grazing that gets terms counts in the long-term average (a grazing of an animal category without defaults, without hours or on an arable crop does not). The organic matter balance gets the effective organic matter of their urine and dung (`supply.grazing`), as the KringloopWijzer counts pasture manure: the N excreted on the field × 17.8 kg organic matter per kg N × a humification coefficient of 0.70. In both balances grazing counts only on the days the field exists within the timeframe, as in the nitrogen balance. The grazings of the whole first and last day of the timeframe in the Netherlands count, as the grazing calculation counts whole days, and the grazing removal also counts on a day with a cut. The P₂O₅ content of the grass is that of fresh grass of the KringloopWijzer 2026, 10.08 g P₂O₅ per kg DM (`b_lu_p_grazed` of the grazing defaults); the N and P₂O₅ removal by grazing share `sumGrassRemoval`. The organic matter balance keeps one decimal in the contribution per grazing, so a short grazing does not show as 0. The phosphate balance now decides whether a field is grassland in a year as the phosphate application standards do: its hoofdteelt (the cultivation present longest between 15 May and 15 July) has a grassland code; this sets the sampling depth and the mineralisation factor. Each term is calculated from the grazing activity of the field by its own function, as the other terms of these balances are, and has a breakdown per grazing; a field with grazing reports skipped grazings, grass-check warnings and the defaults used (`grazing`). The grass intake and the hours on pasture count as in the nitrogen balance: dairy cows eat grass as the KringloopWijzer counts it (1 kg DM per hour in the first 2 hours on pasture and 0.75 kg DM per further hour, at most 15.5 kg DM a day), and the excreta of dairy cows count at most 20 hours a day, as in the KringloopWijzer. `selectGrazingInputForField` takes an optional timeframe and then selects the grazings and herd assignments that a collection for that timeframe would give. A page that calculates more than one balance can read the grazing data once with `collectGrazingInputForBalances` and pass it as `options.grazing` to `collectInputForNitrogenBalance`, `collectInputForOrganicMatterBalance` and `collectInputForPhosphateBalance`. The types `FarmGrazingInput` and `GrazingInputOptions` are exported.

- [#1014](https://github.com/nmi-agro/fdm/pull/1014) [`2d4c2db`](https://github.com/nmi-agro/fdm/commit/2d4c2db928fdce2004de8d7527d7debff8311265) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Add `calculateGrazingActivity`, which calculates what grazing animals ate and excreted on a field, per grazing and per hectare: grass eaten, N and P₂O₅ excreted on pasture, and total ammoniacal nitrogen (TAN). The nitrogen, phosphate and organic matter balances turn this activity into their grazing terms with their own factors, as they do for applied fertilizers. The defaults are per RVO animal category and follow the calculation rules of the KringloopWijzer 2026 (Van Dijk et al. 2026, Wageningen Research report WPR-1591). For the other grazing animals than dairy cattle (bulls, suckler and beef cattle, rosé calves, water buffalo, sheep, lambs, goats, horses, ponies and donkeys) they are the fixed values of the KringloopWijzer per animal per year: gross N excretion and TAN share of pasture manure (table 3.1), P₂O₅ excretion (table 2.6) and feed intake (table 2.3). As in the KringloopWijzer a grazing day is a whole day on pasture with all feed from grass, so the excretion per hour is the yearly excretion over 8,760 hours and the grass eaten on a full grazing day is the feed intake over 365 days, at 943 VEM2022 per kg DM of fresh grass (`KLW_FRESH_GRASS_VEM2022_PER_KG_DM`). The KringloopWijzer calculates the excretion of dairy cows and their young stock per farm from feed and milk data; for these categories the excretion on pasture comes from the national WUM factors (CBS 2025). White veal calves and deer have no values and get no terms (`hasGrazingDefaults`). For dairy cows at most 20 hours a day count for the excretion (`l_grazing_hours_max` of the yearly figures), the longest unlimited grazing in the KringloopWijzer and the same hours as their grass intake; the other categories count up to 24 hours. The yearly figures also hold the N and P₂O₅ content of fresh grass of the KringloopWijzer, 34.08 g N and 10.08 g P₂O₅ per kg DM (`b_lu_n_grazed`, `b_lu_p_grazed`). Urine and dung on pasture are a manure type of their own, with the same coefficients for all categories (`PASTURE_MANURE_COEFFICIENTS`): an agronomic N working coefficient of 0.15, the working on the N yield of grassland (Van Dijk et al. 2004, PPO report 337), and 17.8 kg organic matter per kg N with a humification coefficient of 0.70, as the KringloopWijzer counts pasture manure. The yearly defaults are built from `GRAZING_FIGURES_BY_YEAR`, where a new year lists only the values that changed (`resolveGrazingDefaults`). Days are calendar days in the Netherlands. Grazings that cannot be calculated are reported, and a grass check warns when the grass eaten exceeds the estimated grass on offer. Dairy cows eat grass as the KringloopWijzer counts: 1 kg DM per hour in the first 2 hours on pasture and 0.75 kg DM per further hour, for at most 20 hours, so at most 15.5 kg DM a day (WPR-1591, sections 2.2.12 and 2.2.15); young stock gets the grass intake per grazing day of the national feed figures. `grassIntakePerDay` gives the grass eaten per day from the factors of a category (`l_grazing_intake_hours_first`, `l_grazing_intake_dm_first`, `l_grazing_intake_dm`, `l_grazing_intake_dm_max`). The grazing planner now uses the same grass intake as the balances (`grassIntakeForGrazingHours`, with `GRASS_INTAKE_FIRST_HOURS`, `GRASS_INTAKE_KG_DM_PER_FIRST_HOUR`, `GRASS_INTAKE_KG_DM_PER_HOUR` and `GRASS_INTAKE_MAX_KG_DM_PER_DAY`) instead of 1 kg DM per hour, and `grazingHoursForGrassIntake` gives the grazing hours for a grass intake; `GRAZING_HOURS_PER_KG_DM_MIN` is removed, and `estimateGrassIntake` returns the grazing hours for its grass intake.

- [#1007](https://github.com/nmi-agro/fdm/pull/1007) [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4) Thanks [@SvenVw](https://github.com/SvenVw)! - Add livestock-unit (GVE) calculations: `getLivestockUnitFactor` gives the livestock units of an animal on a day, and `calculateAverageLivestockUnits` averages them over a period, per herd and in total. The Dutch method `nl-rvo` follows RVO's "Omrekentabel grootvee-eenheid": cattle and water buffalo count 0.4 under 6 months, 0.6 up to their 2nd birthday and 1.0 from then on; animals without a birth date get a time-weighted value for their category. Deer follow the Subsidieregeling extensivering melkveehouderij. Other methods can be added later. Both functions are also in the browser entry.

  `calculateGrazingMetrics` now takes the animals' herd assignments (`assignments`) instead of `count` and `l_lsu` per herd, and reports GVE and GVE/ha as an average over the year, up to today for the current year.

- [#1070](https://github.com/nmi-agro/fdm/pull/1070) [`2f02e84`](https://github.com/nmi-agro/fdm/commit/2f02e84e9e9be78fe9b1748d0dee97784bece81f) Thanks [@SvenVw](https://github.com/SvenVw)! - `calculateGrazingMetrics` now returns `weidemelk.todayQualifies`: whether today already counts as a Weidemelk day, with the same grazings and rule as `qualifyingDays`.

### Patch Changes

- [#1012](https://github.com/nmi-agro/fdm/pull/1012) [`387d4fc`](https://github.com/nmi-agro/fdm/commit/387d4fc4082db155dbc2e80e7247bd19527d6772) Thanks [@SvenVw](https://github.com/SvenVw)! - Collect the input of a single field's nitrogen and phosphate balance with fewer database queries: the harvests of all its cultivations are read in one query instead of one per cultivation (plus one per harvest), and the phosphate balance reads the field and its soil analyses once for the current year and its history instead of twice.

- [#1089](https://github.com/nmi-agro/fdm/pull/1089) [`37cb7bb`](https://github.com/nmi-agro/fdm/commit/37cb7bb1fc338eef3a5e939d53655f084e738870) Thanks [@SvenVw](https://github.com/SvenVw)! - The organic matter and pH scores of the BodemConditieScore (BCS) now use the main cultivation (hoofdteelt) of each of the last five years, up to and including the BCS year, instead of only the years in which a cultivation starts. Grassland that was sown in an earlier year and is still on the field was scored as arable land. Years without a main cultivation no longer lower the crop plan fractions (`d_cp_*`), and `b_lu_is_clover` also recognizes clover sown in an earlier year.

  The organic matter score, the pH score and the total of existing assessments can change. For example, grassland sown on 15 October 2025 on marine clay (28% clay, 5.9% organic matter, pH-CaCl₂ 5.6) and assessed in 2026 goes from 2 to 0 for organic matter and from 0 to 2 for pH.

- [#1072](https://github.com/nmi-agro/fdm/pull/1072) [`d4890cd`](https://github.com/nmi-agro/fdm/commit/d4890cd06bc5f4000464994bbccf70fb4ebf5e11) Thanks [@SvenVw](https://github.com/SvenVw)! - Update the README to describe what the package calculates today: nitrogen, phosphate and organic matter balances, application norms, nutrient advice and doses, livestock units and grazing, and the results from the NMI API.

- [#1017](https://github.com/nmi-agro/fdm/pull/1017) [`5005de1`](https://github.com/nmi-agro/fdm/commit/5005de1df2d4c8f16761175435bf77642ca7a8e0) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - The package metadata now names the `nmi-agro/fdm` repository, so GitHub Packages links the package to it.

- [#1028](https://github.com/nmi-agro/fdm/pull/1028) [`0d23637`](https://github.com/nmi-agro/fdm/commit/0d236372ad905b6d87949a03b787f2f2520d4938) Thanks [@SvenVw](https://github.com/SvenVw)! - Building the package with a prerelease version, such as a development snapshot, no longer fails because the calculator version does not fit its placeholder.

- [#1075](https://github.com/nmi-agro/fdm/pull/1075) [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad) Thanks [@SvenVw](https://github.com/SvenVw)! - The input of the BLN3 score leaves out recorded measures that are not available in `b_year`, and `getFieldMeasureOptions` offers only the catalogue measures available in the year.

- [#1066](https://github.com/nmi-agro/fdm/pull/1066) [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a) Thanks [@SvenVw](https://github.com/SvenVw)! - Stop the nitrogen, organic matter and phosphate balances of many farms (such as an organization's) from timing out. `collectInputForNitrogenBalanceForFarms`, `collectInputForOrganicMatterBalanceForFarms` and `collectInputForPhosphateBalanceForFarms` no longer run all farms one after another in a single transaction; they read each kind of record once for all farms together, in parallel on separate connections. For 25 farms this takes the nitrogen balance from about 1,000 database statements to 34, with the same input. When the batch fails, each farm is collected on its own, so a farm whose input cannot be collected is still logged and left out without stopping the others. A farm the principal cannot read fails the whole collection, as the catalogue check already did.

- [#1049](https://github.com/nmi-agro/fdm/pull/1049) [`c403437`](https://github.com/nmi-agro/fdm/commit/c40343769a25986a31e0e5b3061c028c5269990b) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - A cultivation suggestion is meant as the main cultivation of the year, which is the crop present longest from 15 May to 15 July. For a crop whose default start comes after 15 July, such as fodder radish (1 October), the suggestion now starts on the same date of the year before, so the crop is the main cultivation of the year; its end date stays. When the catalogue code is not available in the year before, the suggestion starts on 1 January of the year. The new `getMainCultivationStart` gives this start date.
- Updated dependencies [[`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47), [`6178520`](https://github.com/nmi-agro/fdm/commit/61785201468a701627911a1b0dd0dcef573b7102), [`435e62e`](https://github.com/nmi-agro/fdm/commit/435e62e410c6d391d695f91d2e0cab6515dac324), [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558), [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a), [`af1b4b1`](https://github.com/nmi-agro/fdm/commit/af1b4b1984138d0fc7d7afd47bd012f43d09cd05), [`ad0c7e7`](https://github.com/nmi-agro/fdm/commit/ad0c7e73d769f8cfb0233bb8c2aa8bb590869de6), [`465977d`](https://github.com/nmi-agro/fdm/commit/465977d08e4c75ea40c952ed00370ef127ba6510), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`419ab7c`](https://github.com/nmi-agro/fdm/commit/419ab7ca7d25c745d1c7ae74871b726f5e225112), [`585e5e2`](https://github.com/nmi-agro/fdm/commit/585e5e2967368ed2f1029b5f91c253d278d1e2ff), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e4494f4`](https://github.com/nmi-agro/fdm/commit/e4494f4345a445df07652ffd9c3d36e00ff30a68), [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a), [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`dd804a7`](https://github.com/nmi-agro/fdm/commit/dd804a76f6744c936ce00f539f774ac148c2b71d), [`53532db`](https://github.com/nmi-agro/fdm/commit/53532db7898566cb12b5f2805d3f91f6ad30c25d), [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec), [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`786e8ef`](https://github.com/nmi-agro/fdm/commit/786e8ef9bf60212059833ebcdc539a46862fdb3b), [`de57bd0`](https://github.com/nmi-agro/fdm/commit/de57bd0c90137b8ab979f91f7bbe4420a3496261)]:
  - @nmi-agro/fdm-core@0.42.0
  - @nmi-agro/fdm-data@0.27.0

## 0.22.1

### Patch Changes

- Updated dependencies [[`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb), [`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb)]:
  - @nmi-agro/fdm-core@0.41.0
  - @nmi-agro/fdm-data@0.26.0

## 0.22.0

### Minor Changes

- [#988](https://github.com/nmi-agro/fdm/pull/988) [`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the Dutch legal application norms (gebruiksnormen) for 2027. `createFunctionsForNorms`, `createFunctionsForFertilizerApplicationFilling`, `createUncachedFunctionsForFertilizerApplicationFilling` and `calculateFertilizerApplicationFillingsWithRegion` accept `"2027"`. The 2027 norms are provisional: they use the 2026 rules, including Renure, until the official 2027 RVO tables are published.

  2027 runs the 2026 functions instead of a copy of them. A later year uses the functions of the earliest year with the same rules, until a regulation or RVO table changes something. For that, the 2026 functions read the norm year from their input: the input of the norm functions now has a `year` field, set by `collectInputForNorms` and `collectInputForNormsForFarm`, and the main crop period, the previous-year checks and the reduction windows follow that year.

  The supported years are exported as `NORMS_YEARS`, with the `NormsYear` type and the `isNormsYear` type guard (also from `@nmi-agro/fdm-calculator/browser`). The function shapes per year are now keyed by year, so a year without its own entry no longer silently gets the 2025 shape.

  Fixes in the 2026 norms (and so in 2027):

  - The nitrogen norm of "Aardappel, bestrijdingsmaatregel": Tabel 2 matched it to the BRP code `nl_2026` (fallow land with forest) instead of `nl_2025` (potato control measure).
  - Red fescue (roodzwenkgras) on the "Roodzwenkgras, volgteelt" row no longer stops the nitrogen norm calculation with an error; it gets the "1e jaars" or "overjarig" norm of that row (also for 2025).
  - The grass seed and green manure codes now follow the RVO crop code list for the nitrogen norm (also for 2025): `nl_6784` (roodzwenkgras, graszaad) and `nl_6782` (rietzwenkgras, graszaad) only match their main row, `nl_6785` and `nl_6783` (groenbemesting, vanggewas) only the "volgteelt" row, and `nl_6788` and `nl_6789` (veldbeemdgras) only the "Veldbeemdgras" row. Before, each code matched both rows and the choice depended on whether the crop was the main crop.
  - A nature area (`nl_335`) no longer counts as grass in the grassland rules: after temporary grassland it no longer replaces the grass stand (so the grassland keeps its nitrogen norm), and it no longer triggers the grassland renewal or destruction reduction. The new `graslandCodes` list holds the grass codes these rules use.
  - The phosphate filling of organic-rich fertilizers now says "% meegeteld" (the share that counts towards the norm) instead of "% korting", also for 2025.
  - A nature area (`nl_335`) earlier in the year no longer uses up the grassland allowance of grass sown later that year.
  - Only an earlier grass stand that earned a norm uses up the grassland allowance of the year. A stand that got no norm, for example because it did not meet its minimum period ("tot minstens 15 april"), no longer leaves a grass stand sown later that year with 0 kg N/ha. Two stands that both earn a norm still share one allowance.
  - The potato control measure (`nl_2025`) no longer triggers the 65 kg N/ha grassland destruction reduction, which applies to maize and to consumption and starch potatoes only (also for 2025).
  - The norm input includes cultivations and soil analyses dated during 31 December, not only those at midnight.
  - Peony (`nl_1025`, `nl_1026`) only matches "Buitenbloemen, hoog", as in the RVO crop code list, instead of first matching "Bloembollengewassen, overig" (also for 2025). Aardperen (`nl_1949`) only matches "Akkerbouwgewassen, Luzerne", as in the RVO crop code list, and no longer also "Stengel/knol/wortelgewassen, overig" (also for 2025).
  - Cattle filtrate after manure separation (RVO code 11) counts as thin fraction with a working coefficient of 80%, as in Tabel 9, instead of as solid manure (30% or 40%) (also for 2025). Cattle cake after manure separation (code 13) counts as solid manure of grazing animals, like cattle solid manure (code 10), instead of solid manure of other animal species: on the own farm 45% with grazing and 60% without (also for 2025). Slurry of chickens, mink, ducks and rabbits (codes 30, 76, 81, 91, 92) is only listed as slurry, and the unknown code 24 is removed; the results do not change.
  - The animal manure and Renure fillings treat a nitrogen content of 0 as unknown and use the Table 11 value, as the nitrogen filling already did (also for 2025).
  - The Renure nitrogen above 80 kg N/ha now counts towards the animal manure norm at the later applications of the year, also when the applications are passed newest first. The year total does not change.

## 0.21.0

### Minor Changes

- [#916](https://github.com/nmi-agro/fdm/pull/916) [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1) Thanks [@SvenVw](https://github.com/SvenVw)! - Add functions that the web app and the REST API now share: `enrichCurrentSoilDataWithNlv` (the nitrogen supplying capacity calculated from organic matter, clay and C/N when no analysis has it), `startFarmNutrientAdviceRows` and `getFarmNutrientAdviceRows` (advice, dose and remaining advice per field of a farm, with error codes per field), `findMainCultivation`, `getCultivationSuggestion`, `getNitrogenBalanceForFarms` and `getOrganicMatterBalanceForFarms` (combined and per farm), `computeMinimumScores`, `getFarmMeasureSummary` and `combineFarmMeasureSummaries`, `extractSoilAnalysesFromPdfs` and `parseSoilReaderField` (reading lab reports with the NMI SoilReader), `matchSoilAnalysisToField` (the field of an analysis from a lab report, also in the browser entry), `getSoilParameterEstimatesForGeometry` and `addSoilParameterEstimatesToField`, `isBcsAnalysis` and `BCS_VISUAL_KEYS` (whether a soil analysis is a soil condition score assessment, also in the browser entry), and `getYearTimeframe`.

- [#945](https://github.com/nmi-agro/fdm/pull/945) [`7ff6748`](https://github.com/nmi-agro/fdm/commit/7ff67483a033d2b92f4015d8eaa630490cbb885e) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - The nitrogen balance and the organic matter balance now use the most recent soil data per parameter up to the end of the selected period, in the same way as the application standards and the nutrient advice. Soil analyses sampled before the period now count; analyses sampled after the period still don't.

  Breaking: the field input of both balances takes `currentSoilData` (the current soil data from `getCurrentSoilData` or `getCurrentSoilDataForFarm` in fdm-core) instead of `soilAnalyses`. `collectInputForNitrogenBalance` and `collectInputForOrganicMatterBalance` fill it for you; only code that builds the balance input itself needs to change.

- [#959](https://github.com/nmi-agro/fdm/pull/959) [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018) Thanks [@SvenVw](https://github.com/SvenVw)! - Calculate farm-level results with fewer database queries. The nitrogen and organic matter balance of a farm, the farm nutrient advice (`startFarmNutrientAdviceRows`) and the farm indicators (`getFarmIndicators`) look up the cached results of all fields with one query instead of one per field.

  The farm nutrient advice now applies its `concurrency` to the advice requests and the cultivation suggestions together.

  The BLN3 inputs take the lab values, soil type and groundwater class from the current soil data (`getCurrentSoilData`), as other calculations do. For fields without sampling zones the values stay the same. For fields with analyses for several zones, the zones are now combined: numeric values are the area-weighted mean, and the soil type and groundwater class the value with the largest area. The BodemConditieScore is still taken from the most recent soil analysis that has it.

  The cultivation history in the BLN3 inputs now runs up to and including `b_year`, the year of the request; main cultivations of later years are no longer sent.

  New functions:

  - `calculateNormsForFields` and `calculateNormFillingsForFields` calculate the legal application norms and their fillings of several fields, with one cache lookup per norm.
  - `collectInputForBln3ScoreForFarm` and `collectInputForBln3MeasureApplicabilityForFarm` collect the BLN3 inputs of all fields of a farm with farm-level queries and one permission check. They give the same inputs per field as their single-field versions. `collectInputForBln3ScoreForFarm` also returns the fields of the farm, so callers need not read them again.
  - `getBln3Scores` returns the cached BLN3 scores of several fields at once.

- [#736](https://github.com/nmi-agro/fdm/pull/736) [`e33bc95`](https://github.com/nmi-agro/fdm/commit/e33bc95a03a642c9c348289810db6bd22f135732) Thanks [@SvenVw](https://github.com/SvenVw)! - Add grazing derivation engine with constants from the _Handboek Melkveehouderij_, computing distinct weidedagen, weide-uren, pooled Weidemelk 120x6 compliance, beweidingsplatform, stocking densities and rest periods. The beweidingsplatform uses the grazed area per field (`b_area_grazed`), so successive grazing strips on a field add up. Rest periods are counted per part of a field (`calculateRestBeforeUses`), so successive strips each get their own rest. The rest is reported as information without a guideline or alert: whether enough grass has grown depends on growth and grazing, which are not modelled. The rest is in growth days, from the day after a use up to the day before the next (Handboek §3.9.2: end 4 May, start 26 May: 21 days), whatever time of day the end was stored with. Every grazing input has an end (`l_grazing_end` is required); its days up to today are realised and the later days planned. Uses of the same part that overlap or meet on one day, and grazings on successive days (omweiden recorded day by day), count as one grazing period, also in a chain such as 1–5, 3–8 and 6–10 May; the rest counts from the start of the period. The period of a use is built only from uses of its own part, so a grazing of the whole field does not link two strips that do not overlap each other.

  Weide-uren add up the hours of all grazings of a herd on one day (8 hours on one field or zone and 7 on another make 15), up to 24 hours; a Weidemelk day needs one dairy herd with at least 6 hours that day. The farm's weide-uren of a day are those of the herd that grazed longest, and the farm average divides them by the distinct days with recorded hours. `RestPeriodDetail.lastUseDate` is documented as the calendar day on which the previous use ended.

  Add grazing allocation rules: `calculateGrazingAllocationArea` (area to allocate to a herd for a strip or plot, with the grass on offer at in-grazing plus the regrowth during grazing), `estimateGrassIntake` (grass intake and supplementation from the grass growth on the platform, following Nieuw Nederlands Weiden) and `calculatePlatformArea`, with reference values for grass growth, regrowth during grazing, sward heights and grazing hours. The grazing systems include Nieuw Nederlands Weiden: a new plot of equal size every day, with `NNW_PLOT_AREA_HA_PER_COW` (2,5 ha per 120 cows) and `NNW_DAY_AND_NIGHT_HOURS` (a new plot in the morning and evening above 12 grazing hours). Values that are not stated in the cited sources are documented as assumptions.

- [#975](https://github.com/nmi-agro/fdm/pull/975) [`55ae6ba`](https://github.com/nmi-agro/fdm/commit/55ae6ba549684808aa83aba0ea0f446c82fad64b) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `getCultivationSuggestionResultsForFarm`, which suggests a main cultivation for several fields of a farm with the same result per field as `getCultivationSuggestionResult`. It reads the fields, the cached estimates and the default dates of the suggested crops once for the farm, and requests the estimates that are not cached yet from the NMI API with a concurrency limit (default 4).

- [#951](https://github.com/nmi-agro/fdm/pull/951) [`e1d8e0c`](https://github.com/nmi-agro/fdm/commit/e1d8e0cda1ce0a21932f68a33dd3a0449d35bff2) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Add the direct nitrous oxide (N₂O) emission to the nitrogen balance, following the Dutch National Emission Model for Agriculture (NEMA). The field and farm results have a new `emission.nitrous_oxide` with the emission from fertilizers, crop residues left on the field and organic soils (`veen` and `moerige_klei`), and the total, in kg N/ha (negative), plus `co2eq` in kg CO₂-eq/ha (positive, GWP 265). These values have three decimals in the field results and one decimal in the farm results. The indirect N₂O emission is not calculated.

  Like the ammonia emission, the N₂O emission is subtracted in the balance, so the balance (surplus) of fields and farms becomes lower. The nitrate leaching is calculated from this lower surplus, so it becomes slightly lower too. The N₂O emission is also included in `emission.total`.

  Also:

  - A harvest analysis with a yield of `null` now falls back to the catalogue yield for the crop residues, as the residue removal already did. This can change the ammonia emission from crop residues for such harvests.
  - `convertDecimalToNumberRecursive` accepts an optional number of decimals (default 0).
  - `FertilizerDetail` accepts an optional `p_type_rvo`, used to recognise sewage sludge.
  - The types `NitrogenEmissionNitrousOxideNumeric` and `NitrogenEmissionNitrousOxideFarmNumeric` are exported.
  - The nitrogen in crop residues is calculated by one shared function for the removal, the ammonia emission and the N₂O emission, and the crop rotation group (grassland, cropland or bare soil) by one shared function for the nitrate leaching and the emissions. The results do not change.
  - The calculator version in the key of cached calculations now includes a hash of the calculator source (`fdm-calculator:<version>+<hash>`), so a cached result of older code is not reused, also between releases and during local development.

- [#973](https://github.com/nmi-agro/fdm/pull/973) [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Require Node.js 26 or higher (`engines.node` is now `>=26.0.0`) and build for the `node26` target.

- [#878](https://github.com/nmi-agro/fdm/pull/878) [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Add an experimental (`@alpha`) phosphate balance, structured like the nitrogen and organic matter balances. All values are in kg P₂O₅ / ha and the parameters are provisional.

  - `calculatePhosphateBalance`, `calculatePhosphateBalanceForFarms`, `calculatePhosphateBalanceField`, `calculatePhosphateBalancesFieldToFarm` and the cached `getPhosphateBalanceField`. The farm balance is the area-weighted average of its fields; the cache of all fields is read at once. A failing field is reported in `fields[].errorMessage` instead of failing the farm. Buffer strips, nature and landscape elements are not calculated: their result has `exclusion` (see `getPhosphateFieldExclusion`).
  - `getPhosphateBalanceForFarms` returns the balance of several farms together and per farm, like `getNitrogenBalanceForFarms`.
  - `collectInputForPhosphateBalance` and `collectInputForPhosphateBalanceForFarms` collect the selected year and up to four earlier years (`historyYears`). With the option `nmiApiKey`, they add the NMI soil estimates of each field: the BRP crop history, and for fields without measured oxalate data the estimated P-ox, Fe-ox, Al-ox, P-CaCl₂ and PSD. The requests run with a concurrency limit.
  - Supply: fertilizers (`p_p_rt` at full value, no working coefficients), mineralisation of soil organic matter (on mineral soils from the organic matter degradation, on peat from peat oxidation by groundwater class) and deposition. Removal: harvests and removed crop residues, with the catalogue values when a harvest has no phosphate content. Leaching is estimated from a surplus only and is not part of the balance.
  - The long-term average balance (`long_term`) covers the crop rotation of the last five years with registered fertilisation or harvests, and drives the projection of P-AL and the phosphorus saturation degree (PSD) against a field-specific environmental threshold.
  - `assessPhosphateStatus` (also in `@nmi-agro/fdm-calculator/browser`) judges a field against its target zone (P-AL at least 35, PSD at most the threshold): the aim (opbouwen, onderhouden or afbouwen), the direction, a verdict (`good`, `attention`, `adjust` or `unknown`), the years as a range and the long-term balance needed. The rules are in `PHOSPHATE_STATUS_RULES`.
  - A field counts as grassland, with a sampling depth of 0–10 cm, only when its main cultivation of the year is grass.

- [#908](https://github.com/nmi-agro/fdm/pull/908) [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99) Thanks [@SvenVw](https://github.com/SvenVw)! - Support the new shape of the current soil data, which lists the contributing soil analyses per parameter in `sources`. `MineralizationSoilItem` now takes `sources` instead of `a_source` and `b_sampling_date`; the mineralization input reports the newest source. The nutrient advice keeps Nmin per layer: for each layer (to 30 cm and to 60 cm) it takes the area-weighted mean of the sources sampled to that depth, so zones sampled at different depths are not mixed. Norms use the field value, which for fields sampled per zone is the area-weighted mean of the phosphate values.

### Patch Changes

- Updated dependencies [[`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`2b531e7`](https://github.com/nmi-agro/fdm/commit/2b531e7314856701cf8b4117da44a3e21d562636), [`466047e`](https://github.com/nmi-agro/fdm/commit/466047e621fa28f294124d25b8e8db0549cbbe9a), [`9a8d4e0`](https://github.com/nmi-agro/fdm/commit/9a8d4e0fa0af4567ecb0fbed6d270ebb178a9941), [`104576e`](https://github.com/nmi-agro/fdm/commit/104576e826ff758b74250b3edb132204b557c6c5), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`865695a`](https://github.com/nmi-agro/fdm/commit/865695a5b240ccd3806ecb91276653cbc75610df), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`06b5af6`](https://github.com/nmi-agro/fdm/commit/06b5af679259944b36df57734bb4a8e18ef0aa5d), [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99), [`2c9cc22`](https://github.com/nmi-agro/fdm/commit/2c9cc22ce8043d60dc8bd8c36d569bef18af52af)]:
  - @nmi-agro/fdm-core@0.40.0
  - @nmi-agro/fdm-data@0.25.0

## 0.20.1

### Patch Changes

- [#958](https://github.com/nmi-agro/fdm/pull/958) [`284ba2f`](https://github.com/nmi-agro/fdm/commit/284ba2f56d43646de624f5de08bb8b646900abae) Thanks [@SvenVw](https://github.com/SvenVw)! - BLN3 now always sends `b_year` to the NMI API, also for the score, and skips years without a main cultivation. `Bln3ScoreCollectedInputs` has a required `b_year`, which `collectInputForBln3Score` fills with the year of a single-year timeframe; for a multi-year timeframe or none, it uses the latest year with a main cultivation. When the field has no main cultivation in that year, both input collectors mark it as excluded, so no score, measure applicability or measure advice is requested. The new `getBln3ExclusionReason` and the `exclusionReason` of the collected inputs tell why a field is excluded (`bufferstrip`, `nature` or `no_main_cultivation`); `getFieldIndicators` and `getFieldMeasureOptions` return it as `exclusion_reason`.

## 0.20.0

### Minor Changes

- [#869](https://github.com/nmi-agro/fdm/pull/869) [`2d9da29`](https://github.com/nmi-agro/fdm/commit/2d9da29dcf294ad8817ce8095fe02a178f49ea67) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - For BLN3 indicator score calculations and measure applicability estimations all soil analyses up to the ending year are considered, not only those in the requested timeframe. This ensures that more real lab data (in contrast to NMI BodemSchat) is available to consider for each relevant soil parameter.

- [#873](https://github.com/nmi-agro/fdm/pull/873) [`05fcc10`](https://github.com/nmi-agro/fdm/commit/05fcc106e6bf1c5018c436c0d33f296a75f137ba) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Added the option `useEffectiveNitrogen` to the nitrogen balance to calculate the nitrogen supply by fertilizers with effective nitrogen (`p_n_rt * p_n_wc`) and soil mineralization with the MINIP model. Nitrate leaching is based on the surplus of the balance with total nitrogen in both modes. The default remains total nitrogen. In the app, the nitrogen balance pages let you choose between calculating with total nitrogen or with effective nitrogen; the target and status are only shown for the balance with total nitrogen.

- [#829](https://github.com/nmi-agro/fdm/pull/829) [`2e0ab65`](https://github.com/nmi-agro/fdm/commit/2e0ab65ac95fac055d38d494ee08aac366a11eeb) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `getFieldIndicators`, `getFarmIndicators` and `getFieldMeasureOptions` for indicator scores and field measure options, together with the pure post-processing helpers `aggregateFarmScores`, `buildMeasureOptions`, `buildPredictedImpacts`, `getTopOpportunitiesForField`, `computeAreaWeightedAggregation`, `getFieldAggregationScore`, `getScoreTier`, `scoreToDisplay`, `isExcludedFromBln3` and the `IndicatorsUnavailableError` error class. The pure helpers are also available from the browser-safe subpath `@nmi-agro/fdm-calculator/browser`, which does not depend on `fdm-core`, so client-side code can use them.

- [#875](https://github.com/nmi-agro/fdm/pull/875) [`d8b1b60`](https://github.com/nmi-agro/fdm/commit/d8b1b602987a3d10448b94dbc3bd66805ef192bd) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Add `getMeasureFamilyId`, `getBestVariantIds`, `getFieldOpportunityCandidates` and `getFarmBestVariantIds` to group BLN3 measure variants (IDs that differ only in a trailing lowercase letter) into families. `getTopOpportunitiesForField` now keeps only the best variant per family and skips variants of a family that is already active on the field; field measure recommendations in the API follow the same rule. `getTopOpportunitiesForField` accepts optional `selectableMeasureIds`, so a variant that cannot be adopted does not hide a selectable sibling; `buildMeasureOptions` passes the selectable options.

- [#870](https://github.com/nmi-agro/fdm/pull/870) [`fdad56f`](https://github.com/nmi-agro/fdm/commit/fdad56f8f24e47a68322272c0e201780dbd59a57) Thanks [@SvenVw](https://github.com/SvenVw)! - Switch the nitrogen mineralization module to the NMI Dyna v2 endpoint and add the building blocks for the redesigned Mineralisatie app: `prepareMineralizationInput` builds the Dyna v2 request for one field and year (only the main cultivation and the green manure or catch crops after it, the selected year's harvests and fertilizer applications), `getDynaV2` runs the cached calculation, `getWeatherForecast` returns the weather forecast for a location, `deriveMineralizationInsights` derives the season phase, key figures, signals and improvement points, and `applyScenarioToRequest`, `diffScenario` and `getMineralizationScenarioSchema` support what-if scenarios. Also adds `getFieldExclusionReason`, which leaves out buffer strips, nature and landscape elements. The used input of a calculation lists each cultivation with its crop rotation group (`b_lu_croprotation`), so apps can show it in the usual crop colors.

  **Breaking:** the N-supply integration (`getNSupply`, `requestNSupply`, `buildNSupplyRequest`, `assessDataCompleteness`, `methodRequirements`) and Dyna v1 (`getDyna`, `requestDyna`, `buildDynaRequest`, `dynaResponseDataSchema`) are removed, together with their types.

  Harvests of one cultivation need to be at least 10 days apart for Dyna: `prepareMineralizationInput` leaves out a harvest that falls within 10 days after the previous one and lists it in `usedInput.omittedHarvests`, and the scenario schema rejects harvests that are closer together; the minimum is exported as `DYNA_V2_MIN_DAYS_BETWEEN_HARVESTS`.

  A scenario holds all harvests of the main cultivation in the year (`harvests`, each with its `b_id_harvesting`), so the cuts of grassland can be changed, added or removed; `diffScenario` returns the harvests to add, update and remove. Each harvest carries the parameters of its harvest class as entered (`parameters`, e.g. yield and crude protein for grassland); `applyScenarioToRequest` converts them to dry matter yield and nitrogen content with the new `mainHarvestcat` argument and keeps the stored values when a parameter is missing. `usedInput.harvests` now includes `b_id_harvesting` and `parameters`, and `MineralizationCultivation` includes `b_lu_harvestcat`. Adds `HARVEST_PARAMETER_KEYS`, `HarvestParameterValues` and `isSameHarvestParameters`.

- [#874](https://github.com/nmi-agro/fdm/pull/874) [`fa57acb`](https://github.com/nmi-agro/fdm/commit/fa57acb13cb01e8e896661d01cbe3099f150552e) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `aggregateNutrientAdviceToFarmLevel` to aggregate the nutrient dose and advice of several fields to an area-weighted average per hectare or a total. Add the browser-safe entry point `@nmi-agro/fdm-calculator/browser`, which exports the pure aggregation functions (`aggregateNutrientAdviceToFarmLevel`, `calculateNitrogenBalancesFieldToFarm` and `aggregateNormFillingsToFarmLevel`) without server-only dependencies.

  The browser entry point also exports `calculateDose`, `calculateNitrogenBalanceField` and the new `calculateFertilizerApplicationFillingsWithRegion`, which calculates the fillings of all gebruiksnormen of a field for 2025 or 2026 with a known soil region, so the effect of an unsaved fertilizer application can be calculated in the browser. The nitrogen filling functions now have a `…WithRegion` variant that takes the soil region instead of looking it up.

  Raster values (for example the soil region and atmospheric deposition) are now cached in memory per location, so repeated calculations for the same fields do not read the raster again.

### Patch Changes

- [#861](https://github.com/nmi-agro/fdm/pull/861) [`1970cef`](https://github.com/nmi-agro/fdm/commit/1970cef75abba6dd5c831a7a70b71c27d043689b) Thanks [@SvenVw](https://github.com/SvenVw)! - Fixed the 2025 and 2026 nitrogen usage norm (stikstofgebruiksnorm) for `Bladgewassen overig` (`nl_2791`, `nl_2792`) and `Kruiden` (`nl_2743`, `nl_2744`), which previously threw an error. The norm input now includes the harvests of each cultivation in the norm year: with more than one harvest the _meermalige oogst_ norm applies, otherwise the _eenmalige oogst_ norm.

- [#873](https://github.com/nmi-agro/fdm/pull/873) [`8498cbc`](https://github.com/nmi-agro/fdm/commit/8498cbce7096b00e466225cbd8b9a2c57bb702e9) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - The MINIP calculation of soil nitrogen mineralization for the nitrogen balance and for the nitrogen supplying capacity (NLV) now uses one shared implementation. Each keeps its own model parameters, so calculated values are unchanged.

- [#868](https://github.com/nmi-agro/fdm/pull/868) [`4f209c9`](https://github.com/nmi-agro/fdm/commit/4f209c969a41b26a67411a8ffc7ab342f244e196) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Corrected the displayed units and names of several soil parameters to match the NMI parameter definitions: `a_c_of` is now shown in g C/kg and `a_n_rt` in mg N/kg, `a_mg_co` uses the same "mmol+/kg" notation as `a_ca_co` and `a_k_co`, and these three exchangeable cations are now labelled "uitwisselbaar" instead of "totale bodemvoorraad". The input range for `a_ca_co_po` is limited to 1–100 %. Bulk density is documented in g/cm³ throughout the calculator.

- [#864](https://github.com/nmi-agro/fdm/pull/864) [`f7c4ff2`](https://github.com/nmi-agro/fdm/commit/f7c4ff2f57048bb0d5e88a90c2e7d85294ab9d7b) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix the selection of the period-based nitrogen usage norm for temporary grassland (`Tijdelijk grasland`) in 2025 and 2026, following RVO Tabel 2:

  - Grass sown on or after 15 April now gets the latest "vanaf …" sowing window that has started, instead of always "vanaf 15 april". For example, grass sown on 15 October now gets 0 kg N/ha instead of the "vanaf 15 april tot minstens 15 oktober" norm.
  - Temporary grassland that continues into the next year now gets the norm for the full norm year, instead of "tot minstens 15 april".
  - Grass sown between 1 January and 15 April uses the "van 1 januari tot minstens …" rows.
  - Temporary grassland sown in a previous year that is followed by another main crop (e.g. grass destroyed in spring before maize) is now counted with its "van 1 januari tot minstens …" norm when it lasts until at least 15 April. Previously it was left out because it was not the main crop (hoofdteelt). When it is renewed by grass that is sown before 15 October and remains until at least 15 October, the re-sown grass carries the norm instead and is marked as heringezaaid. This also applies when the old stand is the main crop.
  - Grass that does not meet the minimum period of any row (destroyed before 15 April, or sown in a "vanaf" window and destroyed before 15 October) now receives 0 kg N/ha, with the note "geen ruimte: minimale periode niet gehaald".

  Gras voor industriële verwerking now also takes the sowing date into account: grass sown before 15 May in its first year receives the "inzaai voor 15 mei en volgende jaren" norm instead of the "inzaai in september en eerste jaar" norm.

  The norm description (`normSource`) of temporary grassland now includes the selected period, e.g. "Tijdelijk grasland (vanaf 15 oktober) (0 kg N/ha)".

  The period selection is available as `selectSubTypeByPeriod` and is shared by the 2025 and 2026 calculators.

  In 2026 the grassland renewal reduction (50 kg N/ha) and the grassland destruction reduction (65 kg N/ha) now apply only on sand and loess, following footnotes 14, 15 and 16 of Tabel 2. Previously they were also applied on clay and peat.

- Updated dependencies [[`cc8a891`](https://github.com/nmi-agro/fdm/commit/cc8a89101cb6a573a3822be02ced6d17224d54fa), [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f), [`cf1fb25`](https://github.com/nmi-agro/fdm/commit/cf1fb25994f3d8485410e826fc4220143acd4050), [`4f209c9`](https://github.com/nmi-agro/fdm/commit/4f209c969a41b26a67411a8ffc7ab342f244e196), [`0e9b593`](https://github.com/nmi-agro/fdm/commit/0e9b593b0080553b243d23f68bf56d972d651eda), [`b8d12f1`](https://github.com/nmi-agro/fdm/commit/b8d12f19fd2c7cb859ed500dd01115e24a8b5ebc)]:
  - @nmi-agro/fdm-core@0.39.0

## 0.19.3

### Patch Changes

- [#844](https://github.com/nmi-agro/fdm/pull/844) [`8cc7fb3`](https://github.com/nmi-agro/fdm/commit/8cc7fb3e92dc47d79d3f768de4e148c9f5346c59) Thanks [@SvenVw](https://github.com/SvenVw)! - Switch to the new BLN3 aggregation codes returned by the NMI API (for example `S_WAT_BLN` → `S_WAT`, `S_PROD_BLN` → `S_PROD_T`, `S_GW_QUANT_BLN` → `S_WAT_GWQUANT`). The aggregation tree, atlas map selector, field overview cards and indicators page now match on the new codes. A stored map score that is no longer valid falls back to `S_BLN`. The calculator version bump invalidates cached BLN3 results that still hold the old codes.

## 0.19.2

### Patch Changes

- [#828](https://github.com/nmi-agro/fdm/pull/828) [`7608c10`](https://github.com/nmi-agro/fdm/commit/7608c10a111481871140399a35f5e7f39bd4ecdf) Thanks [@SvenVw](https://github.com/SvenVw)! - Send only the documented request parameters to the NMI BLN3 endpoints (`score/field`, `measure/applicability` and `measure/advice`). Internal fields such as `b_bufferstrip`, `b_lu_croprotation`, `b_lu_catalogue` and `isExcluded` are still used for the exclusion check but are no longer part of the request body, which fixes HTTP 400 responses caused by FDM crop rotation values (e.g. `maize`).

## 0.19.1

### Patch Changes

- Updated dependencies [[`ac78820`](https://github.com/nmi-agro/fdm/commit/ac7882026875aad8147b7a03ad094a36fa02fe52), [`4eb2599`](https://github.com/nmi-agro/fdm/commit/4eb25999b4eaab2fed1079eb9c59dee7d2e82b7a)]:
  - @nmi-agro/fdm-core@0.38.0

## 0.19.0

### Minor Changes

- [#753](https://github.com/nmi-agro/fdm/pull/753) [`e9da046`](https://github.com/nmi-agro/fdm/commit/e9da046dac5e807e04374cb9f9f2c757eff1ea5f) Thanks [@SvenVw](https://github.com/SvenVw)! - Various improvements and fixes regarding the korting on the stikstofgebruiksnorm on zand/löss areas:

  - Refactor Dutch Meststoffenwet Article 28d catch crop (vanggewas) and winter crop (winterteelt) classification to exact crop-code level lists (`b_lu_catalogue`). Correct false positive winter crop flags (e.g. silage maize `nl_259`), false positive catch crop flags (e.g. triticale `nl_314`), and false negative catch crop flags (`nl_3521` stubble turnips).
  - Anchor Dutch Meststoffenwet Article 28d catch crop (vanggewas) and winter crop (winterteelt) reduction evaluation to the main crop of year N-1 (`hoofdteelt(N-1)`). Remove the fixed 15 July lower bound filter, fix winter crop exemption categories (Table 6 ∩ 7 with Art. 4a conditions, Table 7 only late-harvested and autumn-sown), and base the grassland winter crop route on `hoofdteelt(N-1)`.
  - Cumulate Dutch Meststoffenwet Article 28d catch crop (vanggewas) reductions with grassland renewal (50 kg N/ha) and grassland destruction (65 kg N/ha) reductions. Restore grassland renewal and destruction applicability on clay and peat soils in norm year 2026.
  - Implement conditional winter crop (winterteelt) evaluation in Dutch Meststoffenwet Article 28d. Sugar and fodder beet only qualify as a winter crop when harvested on or after November 1 (`b_lu_end >= Nov 1`). Grain, corncob, energy, and sugar maize variants only qualify as a winter crop when undersown with a catch crop ("met onderzaai").

- [#755](https://github.com/nmi-agro/fdm/pull/755) [`3e3230c`](https://github.com/nmi-agro/fdm/commit/3e3230cc91e57e2abc3e3df7081700391f58038b) Thanks [@SvenVw](https://github.com/SvenVw)! - Expose per-cut nutrient advice for grassland fields.

- [#753](https://github.com/nmi-agro/fdm/pull/753) [`85457b3`](https://github.com/nmi-agro/fdm/commit/85457b3c39d1d4e729c89d8f7838854e4edc64d2) Thanks [@SvenVw](https://github.com/SvenVw)! - Implement per-teelt nitrogen usage norm (`stikstofgebruiksnorm`) accumulation for norm years 2025 and 2026:

  - Per-teelt accumulation: Iterate over all crops grown in a calendar year and sum their nitrogen usage norms per RVO Tabel 2, instead of calculating exclusively for the hoofdteelt.
  - Volgteelt differentiation: Select volgteelt sub-types and standard rows for successor crops (e.g. spinach, lettuce varieties, endive, and grass seed volgteelt rows).
  - Green manure conditions (footnote 7a): Enforce statutory sowing (strictly before 1 September) and standing duration (until at least 1 February of the following year), and valid preceding crops (granen, koolzaad, graszaad for 100% norm; 50% on sand/loess after temporary grassland).
  - Exclusion after maize (footnotes 2 & 6): Automatically suppress norms (0 kg N/ha) for green manures, temporary grassland, and catch crops immediately following maize.
  - Grassland renewal korting (footnote 14): Align renewal window to 1 June – 31 August (on clay/peat in 2025: only for derogation permit holders; on all soil types in 2026).
  - Grassland destruction korting (footnotes 15 & 16): Gate 2025 destruction korting on clay/peat to derogation permit holders, backport catch-crop-grass exclusion to 2025, and withhold korting instead of throwing errors when destruction occurs outside allowed statutory windows.
  - Data corrections: Correct Veldbeemdgras standard norms on sand (100 kg N/ha on zand_nwc, 80 kg N/ha on zand_zuid), fix typos, and map nature/non-agricultural codes (`nl_332`, `nl_335`) to `Geen plaatsingsruimte` (0 kg N/ha).
  - Detailed norm source: Output informative `normSource` string detailing per-teelt breakdowns and explicit reasons when footnote conditions or exemptions apply.

- [#740](https://github.com/nmi-agro/fdm/pull/740) [`42beda5`](https://github.com/nmi-agro/fdm/commit/42beda51e13e28b4294c30a001646e17873e73be) Thanks [@SvenVw](https://github.com/SvenVw)! - Add BLN3 measure advice integration: `requestBln3MeasureAdvice` / `getBln3MeasureAdvice` call the NMI `POST /maatwerk/bln3/measure/advice` endpoint to rank candidate measures by predicted impact per indicator, reusing the existing `measure/applicability` input collector and calculation cache.

- [#775](https://github.com/nmi-agro/fdm/pull/775) [`b1e8cfd`](https://github.com/nmi-agro/fdm/commit/b1e8cfda34f1f36c75460982ee4b977bc01ec5b0) Thanks [@SvenVw](https://github.com/SvenVw)! - Exclude buffer strips, nature parcels, and non-agricultural BRP codes (`nl_343` and `nl_6801`) from BLN3 indicator calculations, measure applicability checks, and measure advice requests.

### Patch Changes

- Updated dependencies [[`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf), [`0b481fb`](https://github.com/nmi-agro/fdm/commit/0b481fb25ff5a66bfeed2461dc1a2620287a5ff9), [`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf), [`da715c6`](https://github.com/nmi-agro/fdm/commit/da715c6e142a35c8a4b5d0ffe47fc18e2df84cc1)]:
  - @nmi-agro/fdm-core@0.37.0

## 0.18.0

### Minor Changes

- [#721](https://github.com/nmi-agro/fdm/pull/721) [`f8ca5b6`](https://github.com/nmi-agro/fdm/commit/f8ca5b6fa0ef4ee109d919e4865e27e797299160) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `getBln3MeasureApplicability` to determine the applicability of measures depending on the field properties

- [#712](https://github.com/nmi-agro/fdm/pull/712) [`9688dd1`](https://github.com/nmi-agro/fdm/commit/9688dd18bd247283d87f8b7d12a049291d5ffd9f) Thanks [@SvenVw](https://github.com/SvenVw)! - Add support for Renure at norms calculation. For 2026 add Renure as 4th norm and provide value and filling functions. For 2025 do not return Renure norm and count as manure for filling.

- [#697](https://github.com/nmi-agro/fdm/pull/697) [`130a468`](https://github.com/nmi-agro/fdm/commit/130a468f037f46466f116f1106a70399f3101fcb) Thanks [@SvenVw](https://github.com/SvenVw)! - Added an optional `returnNull` parameter to `findHoofdteelt`, letting callers get `null` instead of the regulatory fallback `GROENE_BRAAK` (`"nl_6794"`) when no cultivation overlaps the May 15–July 15 window. Defaults to `false`, preserving existing behaviour.

- [#718](https://github.com/nmi-agro/fdm/pull/718) [`94e073f`](https://github.com/nmi-agro/fdm/commit/94e073f935c05413f12cf37cadacdfec63ac8a6d) Thanks [@SvenVw](https://github.com/SvenVw)! - Add function `calculateNlv` to calculate the nitrogen mineralization from soil organic matter. Rename `calculateNlvSupplyBySom` to `calculateNlvSupplyIncreaseBySomPotential`

- [#687](https://github.com/nmi-agro/fdm/pull/687) [`7a774d6`](https://github.com/nmi-agro/fdm/commit/7a774d604ed390c682672bf3afc6cf6d3f411027) Thanks [@SvenVw](https://github.com/SvenVw)! - Added a new `estimates` module exporting `getSoilParameterEstimates` (DB-cached via `withCalculationCache`, moved here from `@nmi-agro/fdm-app`'s internal `nmi.server.ts`), its uncached counterpart `requestSoilParameterEstimates`, and `collectInputForSoilParameterEstimates(fdm, principal_id, b_id, nmiApiKey)`, which resolves a persisted field's centroid via `getField`, mirroring `collectInputForBln3Score`.

  This is a **breaking change**: `getSoilParameterEstimates` now takes `(fdm, { a_lat, a_lon, nmiApiKey })` instead of `(field, nmiApiKey)`.

### Patch Changes

- [#693](https://github.com/nmi-agro/fdm/pull/693) [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate to TypeScript V7

- [#660](https://github.com/nmi-agro/fdm/pull/660) [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate for linting and formatting from Biome to oxlint and oxfmt

- Updated dependencies [[`af8cf53`](https://github.com/nmi-agro/fdm/commit/af8cf53a82a2c3525c56977f2746c742d04cfdb7), [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6), [`bb689c9`](https://github.com/nmi-agro/fdm/commit/bb689c922ed81bd90f8b26dfb18313f655a69cad), [`5bdd718`](https://github.com/nmi-agro/fdm/commit/5bdd718665ff0e549d12aeefc8e99ad6e7add5d8), [`def7e8f`](https://github.com/nmi-agro/fdm/commit/def7e8f6b378cf7b9dfd89ac15e630116cd113be), [`5aa2d57`](https://github.com/nmi-agro/fdm/commit/5aa2d57759cbae2e44b56f88f961f58cb8146a3a), [`c2cdeb0`](https://github.com/nmi-agro/fdm/commit/c2cdeb02703a94409106fa0c54c97e26471aa46f), [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad)]:
  - @nmi-agro/fdm-core@0.36.0

## 0.17.1

### Patch Changes

- Updated dependencies [[`845197e`](https://github.com/nmi-agro/fdm/commit/845197e28776b331f6d44e0eb64dc144e786f8f3)]:
  - @nmi-agro/fdm-core@0.35.0

## 0.17.0

### Minor Changes

- [#674](https://github.com/nmi-agro/fdm/pull/674) [`d4e5c73`](https://github.com/nmi-agro/fdm/commit/d4e5c73fad558934c30a1534972cd6118ff2886a) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the stikstofgebruiksnorms for the new 2026 cultivations

### Patch Changes

- Updated dependencies []:
  - @nmi-agro/fdm-core@0.34.1

## 0.16.0

### Minor Changes

- [#638](https://github.com/nmi-agro/fdm/pull/638) [`c07e18c`](https://github.com/nmi-agro/fdm/commit/c07e18c7bc178a7c052fcdde0db30a56d508587a) Thanks [@SvenVw](https://github.com/SvenVw)! - Document and expose official BLN3 aggregation results in calculation types.
  - **Expose Aggregations**: Explicitly documents and types `Bln3AggregationResult` and the `Bln3Score.aggregations` field as fully implemented and returned by the NMI API.
  - **Reduces Overhead**: Developers consuming this package can now pull pre-computed official hierarchical aggregations (such as OBI subcategories and the S_BLN root score) directly from the API response payload without needing to write or maintain approximate client-side formulas.

- [#632](https://github.com/nmi-agro/fdm/pull/632) [`98edeca`](https://github.com/nmi-agro/fdm/commit/98edecaebdd50ae8f0e26980cc2fc9c642e3cad9) Thanks [@SvenVw](https://github.com/SvenVw)! - Add BCS (BodemConditieScore) calculation functions.
  - `calculateBcs(scores, labContext?)` — computes D_BCS (weighted total) and I_BCS (normalized 0–1 indicator) using exact Decimal.js arithmetic. Supports all 9 visual field indicators; when the optional `labContext` is provided, also derives and includes lab-based `a_ph_bcs` and `a_som_bcs` scores
  - `getBcsScoreColor(d_bcs)` — maps a D_BCS value to a colour band: `"red"` (< 10), `"orange"` (< 20), `"yellow"` (< 30), `"green"` (< 40), or `"emerald"` (≥ 40)
  - `getBcsScoreLabel(d_bcs)` — returns a Dutch label for a D_BCS value (Slecht / Onvoldoende / Matig / Goed / Zeer goed)
  - `derivePhBcs(d_ph_delta)` — derives a BCS pH score (0–2) from D_PH_DELTA using the OBIC logistic function
  - `deriveOmBcs(a_som_loi, crop_category, soiltype_n)` — derives a BCS organic matter score (0–2) from an a_som_loi lab measurement using OBIC crop × soil type quantile thresholds
  - `BCS_INDICATORS` — expanded to 11 entries (9 field + 2 lab-derived) with `source: "field" | "lab"` property, in paper-form order
  - `calcPhDelta(params)` — ports the OBIC `calc_ph_delta` function using embedded Handboek Bodem en Bemesting lookup tables (5.1, 5.2, 5.3, mh, mh_kl). Accepts soil type, clay%, OM%, crop plan fractions, and measured pH-CaCl₂. Returns D_PH_DELTA = max(0, pH_optimum − pH_measured)
  - `SoiltypeAgr` and `CalcPhDeltaParams` — exported types for calcPhDelta

### Patch Changes

- Updated dependencies [[`98e0127`](https://github.com/nmi-agro/fdm/commit/98e0127bd3f02e193ad57a1cfef18fc10df40c67), [`afdd78f`](https://github.com/nmi-agro/fdm/commit/afdd78f16fad2aef17e03e4eace48628ef7a2d51), [`98edeca`](https://github.com/nmi-agro/fdm/commit/98edecaebdd50ae8f0e26980cc2fc9c642e3cad9)]:
  - @nmi-agro/fdm-core@0.34.0

## 0.15.0

### Minor Changes

- [#608](https://github.com/nmi-agro/fdm/pull/608) [`c09b5bf`](https://github.com/nmi-agro/fdm/commit/c09b5bf87af13c2b9cb6f1200c7e293492a12a8c) Thanks [@SvenVw](https://github.com/SvenVw)! - Add BLN3 score calculation module. Exports `requestBln3Score` (raw NMI API call to `POST /maatwerk/bln3/score/field`), `getBln3Score` (cached wrapper via `withCalculationCache`), and `collectInputForBln3Score` (assembles field inputs from fdm-core: lat/lon from field centroid, soil analysis parameters, cultivations mapped from BRP catalogue codes, and adopted BLN measures). Types exported: `Bln3Score`, `Bln3ScoreInputs`, `Bln3ScoreCollectedInputs`, `Bln3IndicatorResult`, `Bln3AggregationResult`.

### Patch Changes

- [#618](https://github.com/nmi-agro/fdm/pull/618) [`be2f3ae`](https://github.com/nmi-agro/fdm/commit/be2f3aebd1816b832d9915bf1b7f961b16f18585) Thanks [@SvenVw](https://github.com/SvenVw)! - Remove norm values received from NMI API for nutrient advice as those are not used and can confuse the thinking process of Gerrit

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`f243894`](https://github.com/nmi-agro/fdm/commit/f243894ee8f0fe9e64d313d64a0008a7703c1f49) Thanks [@SvenVw](https://github.com/SvenVw)! - When the norms can not be determined (not a calculation error) return a distinct error message and show it as warning instead of an error to the user

- Updated dependencies [[`8e454a3`](https://github.com/nmi-agro/fdm/commit/8e454a3d9af12a66b7f13ae0dd7d5e72c2d0a857), [`df22bcb`](https://github.com/nmi-agro/fdm/commit/df22bcb2516cfb04cfe97ab6f490e9a003a67ff5), [`c30057e`](https://github.com/nmi-agro/fdm/commit/c30057ea07f4646bd588d93a1eba894733076dae), [`e12afe4`](https://github.com/nmi-agro/fdm/commit/e12afe49ad898412dfe12f487b6a4ca46c57c66f)]:
  - @nmi-agro/fdm-core@0.33.0

## 0.14.0

### Minor Changes

- [#553](https://github.com/nmi-agro/fdm/pull/553) [`16692f1`](https://github.com/nmi-agro/fdm/commit/16692f1c368e4ff24497ae1a3cbb61f4a0d1a04e) Thanks [@SvenVw](https://github.com/SvenVw)! - Add Mineralization module to request the nsupply and dyna endpoint at NMI API

### Patch Changes

- [#557](https://github.com/nmi-agro/fdm/pull/557) [`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b) Thanks [@SvenVw](https://github.com/SvenVw)! - Bump to TypeScript V6

- [#559](https://github.com/nmi-agro/fdm/pull/559) [`1d8bbf1`](https://github.com/nmi-agro/fdm/commit/1d8bbf18f00b237dfd99272b9a0662d352d27d53) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate from rollup to tsdown

- Updated dependencies [[`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b), [`e396027`](https://github.com/nmi-agro/fdm/commit/e396027e4422b0dbb402ed7d965d155c7c79424c), [`3ce3f81`](https://github.com/nmi-agro/fdm/commit/3ce3f81256b84d1311b1ffda2eeabd9785f48964), [`b278794`](https://github.com/nmi-agro/fdm/commit/b278794c06af35ce5996965f6bfa020332e6270f), [`7d01bfc`](https://github.com/nmi-agro/fdm/commit/7d01bfcebb3e17dfa16217d462012976dff034d9), [`1d8bbf1`](https://github.com/nmi-agro/fdm/commit/1d8bbf18f00b237dfd99272b9a0662d352d27d53)]:
  - @nmi-agro/fdm-core@0.32.0

## 0.13.3

### Patch Changes

- [#584](https://github.com/nmi-agro/fdm/pull/584) [`4da1980`](https://github.com/nmi-agro/fdm/commit/4da19808a0dc21f2be07c9d490a54f0ef61c027a) Thanks [@SvenVw](https://github.com/SvenVw)! - Move GeoTIFF deposition fetch outside DB transaction in nitrogen balance data collection, freeing the database connection during HTTP/raster operations and reducing connection pool pressure under concurrent load

## 0.13.2

### Patch Changes

- [#569](https://github.com/nmi-agro/fdm/pull/569) [`8d7bf3f`](https://github.com/nmi-agro/fdm/commit/8d7bf3f26700d764a8d253087e1b966dc47d035e) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix a bug in organic matter supply calculation where `undefined` crop residues yielded zero supply; it now correctly calculates supply for residues that are not explicitly removed.

## 0.13.1

### Patch Changes

- [#552](https://github.com/nmi-agro/fdm/pull/552) [`45718ae`](https://github.com/nmi-agro/fdm/commit/45718ae5288f59797612d8a382f042598ecec163) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fix type error in tests where errors are expected to be catched

- Updated dependencies [[`9dfd545`](https://github.com/nmi-agro/fdm/commit/9dfd545b834f90492d3599a0e82fe66978e56889)]:
  - @nmi-agro/fdm-core@0.31.1

## 0.13.0

### Minor Changes

- [#547](https://github.com/nmi-agro/fdm/pull/547) [`0f359ad`](https://github.com/nmi-agro/fdm/commit/0f359adc81efdac957fadab687ac1d61c8ddfc05) Thanks [@SvenVw](https://github.com/SvenVw)! - Replace per-field query loops with farm-level batch queries in all input collectors for balances and norms, eliminating N+1 database round-trips for large farms.

- [#534](https://github.com/nmi-agro/fdm/pull/534) [`2c9d6e9`](https://github.com/nmi-agro/fdm/commit/2c9d6e9fea5a2eabab44ca4bf67951825a3b6aa5) Thanks [@SvenVw](https://github.com/SvenVw)! - Add new public API exports for uncached norm-filling calculations and nitrogen balance aggregation:
  - **`createUncachedFunctionsForFertilizerApplicationFilling`:** Creates calculation functions that bypass the fdm database cache layer. Intended for evaluating proposed (not yet persisted) fertilizer plans where caching provides no benefit and direct calculation is preferred.
  - **`calculateNitrogenBalancesFieldToFarm`:** Aggregates field-level nitrogen balances up to the farm level.

- [#515](https://github.com/nmi-agro/fdm/pull/515) [`ae7d3c9`](https://github.com/nmi-agro/fdm/commit/ae7d3c98be19fb2cd3abf8b5de37f0e5312fd557) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added `collectInputForNitrogenBalanceForFarms` and `collectInputForOrganicMatterBalanceForFarms` to collect balance inputs for multiple farms, reducing database lookups by deduplicating catalogue queries across farms. The functions use a composable pattern: first fetch enabled catalogues for all farms in one query, then fetch catalogue items once per unique catalogue, then process each farm individually.

### Patch Changes

- [#548](https://github.com/nmi-agro/fdm/pull/548) [`c570b8a`](https://github.com/nmi-agro/fdm/commit/c570b8a51bb22e513b4c07b0e9efdd072807dd5c) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix nitrogen removal for crop residues: residues left on the field are no longer counted as removed, while residues removed from the field are.

- [#535](https://github.com/nmi-agro/fdm/pull/535) [`6b00be9`](https://github.com/nmi-agro/fdm/commit/6b00be9c0999b3510a3af86b64d2002ee66ecc1b) Thanks [@SvenVw](https://github.com/SvenVw)! - Set minimum node.js version to v24

- [#503](https://github.com/nmi-agro/fdm/pull/503) [`71dcf8a`](https://github.com/nmi-agro/fdm/commit/71dcf8a15801d4faf476c18bbc4f2eb6b488c823) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix falsy checks to correctly preserve `0` and `false` values in calculations, ensuring accurate results when valid zero or false inputs are provided.

- Updated dependencies [[`ae7d3c9`](https://github.com/nmi-agro/fdm/commit/ae7d3c98be19fb2cd3abf8b5de37f0e5312fd557), [`69122ba`](https://github.com/nmi-agro/fdm/commit/69122ba66cdb6eb791e0fb51acd0f042d8ac7a71), [`0f359ad`](https://github.com/nmi-agro/fdm/commit/0f359adc81efdac957fadab687ac1d61c8ddfc05), [`6b00be9`](https://github.com/nmi-agro/fdm/commit/6b00be9c0999b3510a3af86b64d2002ee66ecc1b), [`21ef50a`](https://github.com/nmi-agro/fdm/commit/21ef50aa3c9e2b59366b1d27183cf9306c8dbe33), [`2fb53de`](https://github.com/nmi-agro/fdm/commit/2fb53dee72bee18b6db11de2939699e2d567f336)]:
  - @nmi-agro/fdm-core@0.31.0

## 0.12.2

### Patch Changes

- [#528](https://github.com/nmi-agro/fdm/pull/528) [`534836a`](https://github.com/nmi-agro/fdm/commit/534836a7493201c77b5c7766c86290d7168e6f76) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix intermittent `fetch failed` errors during GeoTIFF processing by implementing a multi-layered defense strategy:
  - **Hybrid Loading**: Small files (<= 2MB) are now buffered in RAM to eliminate excessive HTTP Range requests.
  - **Concurrency Throttling**: Added a semaphore to limit concurrent raster reads, protecting the socket pool.
  - **Robustness**: Integrated 10s timeouts, `AbortSignal` support for request cancellation, and automatic retries with exponential backoff for transient network failures.
- Updated dependencies [[`e9a3cd4`](https://github.com/nmi-agro/fdm/commit/e9a3cd4de585c2e05fc215ff0c5e758005c48f73)]:
  - @nmi-agro/fdm-core@0.30.1

## 0.12.1

### Patch Changes

- [#495](https://github.com/nmi-agro/fdm/pull/495) [`9d5050a`](https://github.com/nmi-agro/fdm/commit/9d5050aef5f70636be638d2f1a4027ccd22f4189) Thanks [@SvenVw](https://github.com/SvenVw)! - Fixes for farm nitrogen balance to exclude nitrate leaching

## 0.12.0

### Minor Changes

- [#465](https://github.com/nmi-agro/fdm/pull/465) [`8dcc0ae`](https://github.com/nmi-agro/fdm/commit/8dcc0aeb951a12941737f1416961cea36c24c318) Thanks [@SvenVw](https://github.com/SvenVw)! - Add calculateNlvSupplyBySom to calculate the change in NLV by a change in SOM

- [#465](https://github.com/nmi-agro/fdm/pull/465) [`1df6896`](https://github.com/nmi-agro/fdm/commit/1df6896be4082d79ff817799beffa2dc6121b563) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the function calculateWaterSupplyBySom to calculate the change in water holding capacity for a topsoil based on change in SOM

### Patch Changes

- [#474](https://github.com/nmi-agro/fdm/pull/474) [`5579ab3`](https://github.com/nmi-agro/fdm/commit/5579ab3674d963e194aa8295b706266f591cbb45) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate organization from `SvenVw` to `nmi-agro`

- Updated dependencies [[`ecd4d21`](https://github.com/nmi-agro/fdm/commit/ecd4d2184de555cbace8d031d0b63d121de9971f), [`5579ab3`](https://github.com/nmi-agro/fdm/commit/5579ab3674d963e194aa8295b706266f591cbb45), [`4fe42b1`](https://github.com/nmi-agro/fdm/commit/4fe42b1b0345c20ccb4b6697174259dd3ccbef6b), [`1ac14fe`](https://github.com/nmi-agro/fdm/commit/1ac14fed4dca7a830f5d51c498976c0d17e53868)]:
  - @nmi-agro/fdm-core@0.30.0

## 0.11.1

### Patch Changes

- [#472](https://github.com/nmi-agro/fdm/pull/472) [`d82c60b`](https://github.com/nmi-agro/fdm/commit/d82c60b1162ebe982a337d9ea1bde96650446b17) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix: isFieldInGWGBGebied, isFieldInNatura2000Gebied, and isFieldInDerogatieVrijeZone now return false instead of throwing an error when a centroid coordinate lies outside the GeoTIFF bounding box (null value)

## 0.11.0

### Minor Changes

- [#422](https://github.com/nmi-agro/fdm/pull/422) [`4687738`](https://github.com/nmi-agro/fdm/commit/4687738e3b8ef35d071ae16b218d567a3cfbf3be) Thanks [@SvenVw](https://github.com/SvenVw)! - Exclude buffer strips from calculating farm balances and set field values to 0

- [#415](https://github.com/nmi-agro/fdm/pull/415) [`01d7174`](https://github.com/nmi-agro/fdm/commit/01d7174bef42f2fc8e71b4bb25eee045687e8c56) Thanks [@SvenVw](https://github.com/SvenVw)! - Implement Dutch nitrogen reduction (korting) logic for grassland renewal and destruction for 2025 and 2026. Includes localized Dutch error messages for invalid operation dates.

- [#407](https://github.com/nmi-agro/fdm/pull/407) [`6f7f271`](https://github.com/nmi-agro/fdm/commit/6f7f27183f66bcc329720af5dcc17f250d74cbcf) Thanks [@SvenVw](https://github.com/SvenVw)! - For balance calculation cache per field instead of per farm and thus replace getNitrogenBalance with getNitrogenBalanceField and getOrganicMatterBalance with getOrganicMatterBalanceField

- [#422](https://github.com/nmi-agro/fdm/pull/422) [`4687738`](https://github.com/nmi-agro/fdm/commit/4687738e3b8ef35d071ae16b218d567a3cfbf3be) Thanks [@SvenVw](https://github.com/SvenVw)! - Do not provide nutrient advice for buffer strips by setting the output to 0

- [#422](https://github.com/nmi-agro/fdm/pull/422) [`4687738`](https://github.com/nmi-agro/fdm/commit/4687738e3b8ef35d071ae16b218d567a3cfbf3be) Thanks [@SvenVw](https://github.com/SvenVw)! - For buffer strips set the norm values to 0 as they have no 'plaatsingsruimte'

### Patch Changes

- [#407](https://github.com/nmi-agro/fdm/pull/407) [`6f7f271`](https://github.com/nmi-agro/fdm/commit/6f7f27183f66bcc329720af5dcc17f250d74cbcf) Thanks [@SvenVw](https://github.com/SvenVw)! - Refactor Nitrogen and Organic Matter balance calculations to use a bottom-up (Field -> Farm) approach

- Updated dependencies [[`ae0468c`](https://github.com/nmi-agro/fdm/commit/ae0468c9b37f1326634bff24bd667ec5003d4bed), [`c316515`](https://github.com/nmi-agro/fdm/commit/c3165156c249931f56a97fa4a0b82493a5e25c9b), [`da3e50a`](https://github.com/nmi-agro/fdm/commit/da3e50a571483c576dd88abecd3e70ca0b9f22ba), [`bcd3a32`](https://github.com/nmi-agro/fdm/commit/bcd3a3289c9a13ffc36ea108e502661496164bf7), [`75553c4`](https://github.com/nmi-agro/fdm/commit/75553c41830c8519788a68560d9403192790d051)]:
  - @nmi-agro/fdm-core@0.29.0

## 0.10.2

### Patch Changes

- 3f16a89: Fixes that `determineMineralAmmoniaEmissionFactor` returned a percentage instead of a factor

## 0.10.1

### Patch Changes

- bc23b79: Fix calculating stikstofgebruiksnorm for snijmais in 2026
- 3053340: Fix nitrogen usage norms calculation for temporary grasslands in 2025 and 2026 by improving time-based period matching and handling timezone edge cases.
- 005de6d: Fix that the nitrogen discount (korting) for catch crops is not applied to grasslands

## 0.10.0

### Minor Changes

- 61966db: Unified the data shape between farm and field nitrogen balance results. Added further breakdown on farm balance result, based on the type of fertilizer, or the contribution of fixation, harvests, and residues.
- 99a8797: Add calculation support of Dutch norms for fertilizer applications for 2026
- 6d28fd7: Include at NL Stikstofgebruiksnormen that nl_335 (Natuurterreinen (incl. heide)) is set to be not bouwland

### Patch Changes

- ba2c7dc: Fix calculating korting at stikstofgebruiksnorm when vangewas is sown on October 15th
- 2c5de99: Make fdm-data, fdm-calculator and fdm-data fully type-safe, including inferring dependencies in the monorepo
- 67612d7: Fixes target value for nitrogen balance at arable, clay and dry soil to be 115 kg N / ha instead of 125 kg N / ha
- Updated dependencies [022a347]
- Updated dependencies [1885f8a]
- Updated dependencies [2c5de99]
  - @nmi-agro/fdm-core@0.28.0

## 0.9.0

### Minor Changes

- ca76b7d: The output of nitrogen balance now includes for emission a distinction between ammonia and nitrate
- 21a4cf9: Add `calculateOrganicMatterBalance` and `getOrganicMatterBalance` to calculate organic matter balances of a farm
- 3b5cd55: Add calculation of nitrate emission in the nitrogen balance

### Patch Changes

- 0268ecd: Optimize build configuration:
  - Fix issue where dependencies could be accidentally bundled into the output.
  - Improve development build performance by skipping minification.
  - Standardize source map generation.

- Updated dependencies [d8dcd23]
- Updated dependencies [7a8f5a9]
- Updated dependencies [6f51ad5]
- Updated dependencies [0268ecd]
- Updated dependencies [dd3a6f1]
- Updated dependencies [f51b412]
- Updated dependencies [f51b412]
- Updated dependencies [92fdf21]
  - @nmi-agro/fdm-core@0.27.0

## 0.8.0

### Minor Changes

- a74a6e8: Add `getNutrientAdvice` and `requestNutrientAdvice` to fetch nutrient advices from the NMI API
- 77c309d: The nitrogen balance can now be calculated per field instead of only per farm.
- 77c309d: The nitrogen balance calculation now gracefully handles errors for individual fields. Instead of failing the entire farm calculation, it will now return partial results for successfully calculated fields and provide specific error messages for fields that encountered issues.
- 91d4103: Add cached versions of main calculator functions for `balance` and `norms` to enable caching
- 8b2bf8c: Add functions to calculate the norm filling by fertilizer application for NL 2025

### Patch Changes

- 726ae00: Fixes to differentiate stikstofgebruiksnorm for grassland based on "beweiden" or "volledig maaien"
- Updated dependencies [a226f7e]
- Updated dependencies [a00a331]
- Updated dependencies [8f9d4ff]
- Updated dependencies [2f7b281]
- Updated dependencies [c939de9]
- Updated dependencies [b58cd07]
- Updated dependencies [b58cd07]
- Updated dependencies [ac5d94f]
- Updated dependencies [6bcb528]
- Updated dependencies [91d4103]
  - @nmi-agro/fdm-core@0.26.0

## 0.7.2

### Patch Changes

- 9b9dc68: Fixes ammonia emission factor for residues to be converted from percentage to factor

## 0.7.1

### Patch Changes

- ba3d4d3: Fixes to include missing `injection` value for `p_app_method`
- dcf0577: Add check for bare soil crop codes at `determineManureAmmoniaEmissionFactor`
- e715493: Fix determining cropland at `determineManureAmmoniaEmissionFactor`
- 12565b2: Improved `determineManureAmmoniaEmissionFactor` so that it in all cases will return a value
  - @nmi-agro/fdm-core@0.25.1

## 0.7.0

### Minor Changes

- fa5aab5: Adds support for derogatievrije zones at dierlijke mest gebruiksnorm calculation
- be7d733: Add support for cultivations with different stikstofgebruiksnormen for first and subsequent years.

### Patch Changes

- 7cfc412: Prevent overwhelming the nitrogen balance calculation with many fields by organizing calculations into batches.
- 85b964d: Fix exception when calculating stikstofgebruiksnorm for cultivations with sub_types.
- 82bb999: In norms, replace vector lookups of remote datasets with raster queries to improve performance and reliability.
- 8333884: Fixes exception at calculating stikstofgebruiksnorm when potato crop has no variety provided
- d25b70e: Improve nitrogen balance calculation performance for fertilizer supply by iterating over each fertilizer application only once.
- 14c8a06: Improve nitrogen balance performance by retrieving deposition values more efficiently from the remote GeoTIFF (batched requests + caching)
- a1ef995: Improve nitrogen balance calculation performance for ammonia emissions from fertilizer applications by iterating over each application only once.
- Updated dependencies [af57dd1]
- Updated dependencies [29b0937]
- Updated dependencies [aa7a1b1]
- Updated dependencies [8cc6e4a]
- Updated dependencies [5cf76d4]
- Updated dependencies [86e16c2]
  - @nmi-agro/fdm-core@0.25.0

## 0.6.1

### Patch Changes

- a9acf19: Fix divide-by-zero in nitrogen balance when b_lu_hi is undefined or 0

## 0.6.0

### Minor Changes

- 140e957: Refactor nitrogen balance: replace "volatilization" with "emission" to enable inclusion of nitrate leaching.
- 34b6e57: Use default values for mineralization instead of calculating it using MINIP.
- 12dbc4c: Export the function getRegion, isFieldInNVGebied, isFieldInGWGBGebie and isFieldInNatura2000Gebied

### Patch Changes

- Updated dependencies [344e75c]
  - @nmi-agro/fdm-core@0.24.0

## 0.5.3

### Patch Changes

- 9b71a8f: Give Natura 2000 and GWBG derogation norms priority over NV-gebied
- 74dbb41: Add Natura 2000 proximity check to derogation norm calculation
- 03f2d99: Fix derogation norm for GWBG-gebieden: 170 kg N/ha

## 0.5.2

### Patch Changes

- 11136b2: Fix issues with tests that used outdated gwl classes
- Updated dependencies [828ad89]
  - @nmi-agro/fdm-core@0.23.2

## 0.5.1

### Patch Changes

- 48b94c3: Support the updated classed for `b_gwl_class` at `calculateTargetForNitrogenBalance`
- Updated dependencies [d331cca]
  - @nmi-agro/fdm-core@0.23.1

## 0.5.0

### Minor Changes

- Implement detailed calculations for `norms` in The Netherlands for 2025, including stikstofgebruiksnorm, fosfaatgebruiksnorm and dierlijke mest norm
- Add setup for `norms` to provide functions for regions and years to calculate the amount of fertilizer that can be applied according to local legislation

### Patch Changes

- db5e7fe: Update dependencies
- f19238b: Fix calculation of crop residue biomass at nitrogen balance calculation
- Updated dependencies [52e0959]
- Updated dependencies [0f8e4eb]
- Updated dependencies [db5e7fe]
- Updated dependencies [b502367]
- Updated dependencies [b40cffa]
- Updated dependencies [cbf5340]
- Updated dependencies [51722cc]
- Updated dependencies [2ac1471]
  - @nmi-agro/fdm-core@0.23.0

## 0.4.1

### Patch Changes

- 7c36ecc: Fix calculation of ammonia emission by other fertilizers by excluding manure, mineral and compost
- 3e73281: Switch to return 0 for unsupported application methods for organic fertilizers at NH3 emission
  - @nmi-agro/fdm-core@0.22.1

## 0.4.0

### Minor Changes

- 5d0a80b: Expand number of nutrients in output of `calculateDose`
- fbbdc57: Add doses of individual applications to the output of `calculateDose`
- 2c6251c: Add calculation of ammonia emissions to nitrogen balance calculation.

### Patch Changes

- 955f854: Fix unit conversion at calculation of N supply by other fertilizers
- Updated dependencies [ce5ffa8]
- Updated dependencies [b6721b4]
- Updated dependencies [780e8c4]
- Updated dependencies [ac05d8b]
- Updated dependencies [a58b367]
- Updated dependencies [afe2a32]
- Updated dependencies [e6c0fa3]
- Updated dependencies [75693e4]
  - @nmi-agro/fdm-core@0.22.0

## 0.3.3

### Patch Changes

- 94a82f6: Fix at balance calculation to convert null values to 0 and prevent exception due to Decimal

## 0.3.2

### Patch Changes

- Updated dependencies [8cb4399]
  - @nmi-agro/fdm-core@0.21.1

## 0.3.1

### Patch Changes

- Updated dependencies [004c58d]
- Updated dependencies [7b447f6]
- Updated dependencies [7b447f6]
- Updated dependencies [842aac4]
  - @nmi-agro/fdm-core@0.21.0

## 0.3.0

### Minor Changes

- 119c328: Add the function `calculateNitrogenBalance` to calculate on farm level the nitrogen balance
- 119c328: Add the function `collectInputForNitrogenBalance` to collect input data from a fdm instance for the `calculateNitrogenBalance` function
- ba3801c: Add function `collectInputForNitrogenBalance` to collect the input data from a fdm instance to calculate the nitrogen balance
- c122c66: Add function to calculate target for nitrogen balance

### Patch Changes

- Updated dependencies [e260795]
- Updated dependencies [0dc93fd]
- Updated dependencies [5a3bf78]
- Updated dependencies [c44812f]
- Updated dependencies [cf399ca]
- Updated dependencies [249138c]
- Updated dependencies [f05e1cb]
- Updated dependencies [9a5be3b]
- Updated dependencies [6292cf3]
- Updated dependencies [f05e1cb]
- Updated dependencies [286abb9]
- Updated dependencies [bdf0cb0]
- Updated dependencies [343c580]
- Updated dependencies [ef8a2c6]
- Updated dependencies [e260795]
- Updated dependencies [13210e6]
- Updated dependencies [18f195b]
- Updated dependencies [a550805]
- Updated dependencies [7e881c1]
- Updated dependencies [d4a7e02]
- Updated dependencies [e0a779c]
- Updated dependencies [c44812f]
- Updated dependencies [dd7bb7b]
- Updated dependencies [ec0494c]
- Updated dependencies [0a546d4]
- Updated dependencies [ec0494c]
- Updated dependencies [6676992]
- Updated dependencies [4027c9a]
  - @nmi-agro/fdm-core@0.20.0

## 0.2.6

### Patch Changes

- Updated dependencies [eed1780]
  - @nmi-agro/fdm-core@0.19.0

## 0.2.5

### Patch Changes

- 175ea6a: Minify the code during rollup with terser
- Updated dependencies [c240486]
- Updated dependencies [e9926cb]
- Updated dependencies [82f4767]
- Updated dependencies [a52796a]
- Updated dependencies [9ea6795]
- Updated dependencies [a259ff6]
- Updated dependencies [01081b3]
- Updated dependencies [d693cdb]
- Updated dependencies [0944ef1]
- Updated dependencies [175ea6a]
- Updated dependencies [9f4d818]
  - @nmi-agro/fdm-core@0.18.0

## 0.2.4

### Patch Changes

- Updated dependencies [9bfd0a8]
  - @nmi-agro/fdm-core@0.17.0

## 0.2.3

### Patch Changes

- Updated dependencies [e134cfc]
  - @nmi-agro/fdm-core@0.16.0

## 0.2.2

### Patch Changes

- Updated dependencies [b601b5f]
- Updated dependencies [9b1f522]
- Updated dependencies [f056396]
- Updated dependencies [cdb1d02]
- Updated dependencies [9a6e329]
  - @nmi-agro/fdm-core@0.15.0

## 0.2.1

### Patch Changes

- 98e20ac: List other `fdm` packages as `dependencies` instead `peerDependencies` to prevent not needed major version bumps

## 0.2.0

### Minor Changes

- 45eda20: Add `p_dose_nw` to output at `calculateDose`

### Patch Changes

- e312060: Fix at `calculateDose` the unit of the output
- Updated dependencies [4d1dbd9]
- Updated dependencies [4d1dbd9]
- Updated dependencies [0224544]
- Updated dependencies [0b28bd5]
- Updated dependencies [1a295b0]
- Updated dependencies [6a01698]
- Updated dependencies [972bac8]
- Updated dependencies [7387530]
  - @nmi-agro/fdm-core@0.14.0

## 0.1.1

### Patch Changes

- da00990: Fix using incorrect unit for nutrient content of fertilizer
- Updated dependencies [9830186]
- Updated dependencies [06619e7]
  - @nmi-agro/fdm-core@0.13.0

## 0.1.0

### Minor Changes

- 475986f: Add `calculateDose` and `getDoseForField` to retrieve the nutrient doses

### Patch Changes

- Updated dependencies [5d2871e]
- Updated dependencies [644a159]
- Updated dependencies [e518d78]
- Updated dependencies [9e05058]
- Updated dependencies [d2a2ab7]
- Updated dependencies [1b435a3]
- Updated dependencies [488f898]
- Updated dependencies [ed82ff6]
- Updated dependencies [d2a2ab7]
- Updated dependencies [aede4a7]
- Updated dependencies [9e6f2d7]
- Updated dependencies [644a159]
  - @nmi-agro/fdm-core@0.12.0

## 0.0.2

### Patch Changes

- Upgrade to use ES2022

## 0.0.1

### Patch Changes

- Updated dependencies [6f6b1c4]
- Updated dependencies [1750661]
  - fdm-core@0.3.1
