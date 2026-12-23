# fdm-data

## 0.27.0

### Minor Changes

- [#1007](https://github.com/nmi-agro/fdm/pull/1007) [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4) Thanks [@SvenVw](https://github.com/SvenVw)! - Remove `l_lsu` from the animal-category catalogue. Livestock units depend on the animal's age and the counting period, so `@nmi-agro/fdm-calculator` now computes them.

- [#1077](https://github.com/nmi-agro/fdm/pull/1077) [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `getDefaultHerdName`, which gives a short Dutch name for a herd of an animal category, such as "Melkkoeien" for `rvo_100` or "Jongvee < 1 jaar" for `rvo_101`. Categories without a short name get their label without the leading RVO code.

- [#1075](https://github.com/nmi-agro/fdm/pull/1075) [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad) Thanks [@SvenVw](https://github.com/SvenVw)! - Measures from the BLN catalogue now carry the period in which they are available: `m_available_start` (first day) and `m_available_end` (last day, inclusive), as calendar dates (`YYYY-MM-DD`). A missing or invalid date becomes `null`, which means no limit on that side.

### Patch Changes

- [#1079](https://github.com/nmi-agro/fdm/pull/1079) [`ad0c7e7`](https://github.com/nmi-agro/fdm/commit/ad0c7e73d769f8cfb0233bb8c2aa8bb590869de6) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Update the BRP cultivation catalogue:

  - Restore a single harvest (`b_lu_harvestable: "once"`) for the 21 grass seed cultivations, which a regeneration of the catalogue had set back to `"multiple"`.
  - Update the yield (`b_lu_yield`), dry matter content (`b_lu_dm`), nitrogen and phosphate contents of the harvested product and the crop residue (`b_lu_n_harvestable`, `b_lu_n_residue`, `b_lu_p_harvestable`, `b_lu_p_residue`) and nitrogen fixation (`b_n_fixation`) with values from literature.
  - Set the harvest index (`b_lu_hi`) of "erwten, groene, droog te oogsten" (`nl_239`) to 0.62.
  - Set `b_lu_harvestable` to `"once"` for "kruiden, zaden en opkweekmateriaal" (`nl_2744`) and "overige niet genoemde bladgewassen, zaden en opkweekmateriaal" (`nl_2792`).

## 0.26.1

### Patch Changes

- [#1030](https://github.com/nmi-agro/fdm/pull/1030) [`6a442ff`](https://github.com/nmi-agro/fdm/commit/6a442fffd0fa5a104a46b7566f5bd53908ddd659) Thanks [@SvenVw](https://github.com/SvenVw)! - The phosphate contents of the BRP cultivations (`b_lu_p_harvestable`, `b_lu_p_residue`, g P₂O₅ / kg DM) are now part of the static BRP catalogue, next to the nitrogen contents. `getCultivationCatalogue("brp")` returns them without an API key or network access, so the catalogue is the same for every install of a package version. "Raapzaad, zomer" (`nl_7123`) gets the phosphate contents of "raapzaad, winter" (`nl_7124`), as no separate values are available.

  The `nmiApiKey` option of `getCultivationCatalogue` and `getCatalogueBrp` is removed.

## 0.26.0

### Minor Changes

- [#993](https://github.com/nmi-agro/fdm/pull/993) [`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the moves an animal can make between animal categories. Every animal-category catalogue provides its moves next to its list of categories (the RVO catalogue in `catalogues/rvo/`), returned by `getAnimalCategoryTransitionsCatalogue`. `getAnimalCategoryTransitions` combines the moves of all catalogues and lists, per category, the next life stages of the same species and the sexes that can reach them, and `getAnimalCategoryTransitionSexes` returns the sexes for which a move from one category to another is possible. New types: `AnimalCategoryTransition` and `CatalogueAnimalCategoryTransitions`. A move to the same category is always possible; a move back to a younger age group or to another species is not. The exception is a category that includes the young of its animals (such as 600 with newborn kids, 971 with red deer calves or 401 with piglets): those young can move on to their own category, also when its age group is younger than that of the mothers.

  Categories 401 (Fokzeugen incl. biggen tot ca. 25 kg) and 751 (Fokteven, nertsen) now allow both sexes, because they include the piglets of the sows and the males and young of the mink.

## 0.25.0

### Minor Changes

- [#916](https://github.com/nmi-agro/fdm/pull/916) [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1) Thanks [@SvenVw](https://github.com/SvenVw)! - Export `fertilizerCatalogueNames`, the names of the standard fertilizer catalogues. A fertilizer with another `p_source` is a custom fertilizer of a farm.

- [#736](https://github.com/nmi-agro/fdm/pull/736) [`466047e`](https://github.com/nmi-agro/fdm/commit/466047e621fa28f294124d25b8e8db0549cbbe9a) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the animal category catalogue `getAnimalCategoriesCatalogue`, with the Dutch RVO animal categories as its first dataset (`rvo`), and the feed catalogue `getFeedCatalogue`, with a first dataset (`nmi`) of example feeds derived from the RVO feed types plus some additions. Each feed has a fixed catalogue ID. RVO categories that include animals of both sexes (122, 600, 971 and 981) allow both.

  Add `parseCattleEartag`, which checks a cattle life number (levensnummer) and returns its normalized form and its work number (werknummer). A Dutch life number has 9 digits or 12 digits in the 120… or 130…–133… series, with the work number in the 4 digits before the check digit. The check digit is verified for the 9-digit and the electronic 130…–133… series. Life numbers from other countries are returned as entered.

- [#923](https://github.com/nmi-agro/fdm/pull/923) [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - The BLN measures catalogue now includes the cost indication (`m_effect_costs`), the effect type (`m_effect_type`), the affected score variables (`m_impacts_score`), the applicability conditions (`m_applicability`), the effect sizes (`m_effect_size`) and the IDs of the measure in related schemes (`m_external_ids`, from the `m_id_*` fields). New types `CatalogueMeasureCondition`, `CatalogueMeasureEffectSize` and `CatalogueMeasureImpact` describe the nested fields. Changes in these fields change the hash of a measure, so they are picked up by the next sync.

- [#973](https://github.com/nmi-agro/fdm/pull/973) [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Require Node.js 26 or higher (`engines.node` is now `>=26.0.0`) and build for the `node26` target.

- [#878](https://github.com/nmi-agro/fdm/pull/878) [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Add `b_lu_p_harvestable` and `b_lu_p_residue` (g P₂O₅ / kg DM) to the cultivation catalogue items. `getCultivationCatalogue("brp", { nmiApiKey })` retrieves these phosphate contents from the NMI API cultivations lookup; without a key they are `null`. Blank values from the NMI API are read as `null`, not as 0, and BRP codes and numeric strings are accepted. The hashes of the catalogue items change because of the new fields.

## 0.24.0

### Minor Changes

- [#863](https://github.com/nmi-agro/fdm/pull/863) [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Each catalogue cultivation has gotten a new field `b_lu_ya` which is the array of years the catalogue code is available in the RVO Basisregistratie Percelen. It encompasses 2009 through 2026, and a catalogue cultivation has b_lu_ya set to null if it is available in all of these years.

### Patch Changes

- [#861](https://github.com/nmi-agro/fdm/pull/861) [`0faf07a`](https://github.com/nmi-agro/fdm/commit/0faf07a43c60272aa59ee51eabc4ac49c1168102) Thanks [@SvenVw](https://github.com/SvenVw)! - Allowed multiple harvests for `Bladgewassen overig` (`nl_2791`, `nl_2792`) and `Kruiden` (`nl_2743`, `nl_2744`) by setting `b_lu_harvestable` to `multiple`.

## 0.23.1

### Patch Changes

- [#752](https://github.com/nmi-agro/fdm/pull/752) [`800258c`](https://github.com/nmi-agro/fdm/commit/800258c90a2bebf54f6bdb2404570138541b9707) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix b_lu_harvestable for grass seeds to be "once" instead of "multiple"

## 0.23.0

### Minor Changes

- [#721](https://github.com/nmi-agro/fdm/pull/721) [`a73a977`](https://github.com/nmi-agro/fdm/commit/a73a97733453191cd486f3261f5bb613a7f8b512) Thanks [@SvenVw](https://github.com/SvenVw)! - Include for measures catalogue `bln` the property `m_stage_applicability` to know it the measure is on `farm` or `field` level applicable

- [#712](https://github.com/nmi-agro/fdm/pull/712) [`f09806b`](https://github.com/nmi-agro/fdm/commit/f09806b1df03d193740dcdbe578be42ffc611b48) Thanks [@SvenVw](https://github.com/SvenVw)! - Add four default Renure products (RVO mestcodes 130-133) to the BAAT fertilizer catalogue: Ammoniumsulfaatoplossing, Ammoniumnitraatoplossing, Mineralenconcentraat and Ammoniumstruviet. Also two non-Renure variants of Ammoniumstruviet and Kaliumstruviet are added. For mestcode 134 no default product has been added to the catalogue as it is a generic "other" category.

### Patch Changes

- [#693](https://github.com/nmi-agro/fdm/pull/693) [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate to TypeScript V7

- [#660](https://github.com/nmi-agro/fdm/pull/660) [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate for linting and formatting from Biome to oxlint and oxfmt

## 0.22.0

### Minor Changes

- [#674](https://github.com/nmi-agro/fdm/pull/674) [`af91940`](https://github.com/nmi-agro/fdm/commit/af91940e7b683741787b6c37ed53580a815bfd2c) Thanks [@SvenVw](https://github.com/SvenVw)! - Adds the new 2026 cultivations to brp catalogue

### Patch Changes

- [#674](https://github.com/nmi-agro/fdm/pull/674) [`2a169b4`](https://github.com/nmi-agro/fdm/commit/2a169b467d8bd3900fae8f85bf19ff807312f1ce) Thanks [@SvenVw](https://github.com/SvenVw)! - Fixes the value for b_lu_rest_oravib for some cultivations

## 0.21.0

### Minor Changes

- [#606](https://github.com/nmi-agro/fdm/pull/606) [`3319d6a`](https://github.com/nmi-agro/fdm/commit/3319d6a3b4c51dabe8e1813570350e9a851f0dd6) Thanks [@SvenVw](https://github.com/SvenVw)! - Add measures catalogue module for BLN3 integration. Exports `getMeasuresCatalogue(catalogueName, nmiApiKey)` as a dispatcher (mirroring `getFertilizersCatalogue`), with BLN3 implemented in `measures/catalogues/bln.ts`. Adding future catalogues (e.g. ANLb) only requires a new file and extending the `CatalogueMeasureName` union. Also exports `hashMeasure` and the `CatalogueMeasure`, `CatalogueMeasureItem`, `CatalogueMeasureName` types using pandex naming conventions (`m_id`, `m_source`, `m_name`, etc.).

## 0.20.0

### Minor Changes

- [#565](https://github.com/nmi-agro/fdm/pull/565) [`a922790`](https://github.com/nmi-agro/fdm/commit/a922790e92121bf5c1371885e17533fab3c27bf8) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Add default values for p_app_amount_unit to baat catalogue

### Patch Changes

- [#557](https://github.com/nmi-agro/fdm/pull/557) [`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b) Thanks [@SvenVw](https://github.com/SvenVw)! - Bump to TypeScript V6

- [#559](https://github.com/nmi-agro/fdm/pull/559) [`1d8bbf1`](https://github.com/nmi-agro/fdm/commit/1d8bbf18f00b237dfd99272b9a0662d352d27d53) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate from rollup to tsdown

## 0.19.3

### Patch Changes

- [#529](https://github.com/nmi-agro/fdm/pull/529) [`6e1dcea`](https://github.com/nmi-agro/fdm/commit/6e1dceacdbbe2adf3daea171924bba8e26c3dcde) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix `p_ca_rt` for Kalksalpeter (BAAT027)

- [#535](https://github.com/nmi-agro/fdm/pull/535) [`6b00be9`](https://github.com/nmi-agro/fdm/commit/6b00be9c0999b3510a3af86b64d2002ee66ecc1b) Thanks [@SvenVw](https://github.com/SvenVw)! - Set minimum node.js version to v24

- [#529](https://github.com/nmi-agro/fdm/pull/529) [`7e07507`](https://github.com/nmi-agro/fdm/commit/7e07507a30fa3876a969346e6cef8d310d318bdc) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the option `broadcasting` to `p_app_method_options` for 'vaste mesten' and 'compost'

- [#529](https://github.com/nmi-agro/fdm/pull/529) [`4463c5b`](https://github.com/nmi-agro/fdm/commit/4463c5b49b6c297ceb1ce9222aafa231dcdb01de) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix incorrect `p_dm`, `p_density`, `p_ef_nh3`, `p_om`, and `p_c_of` values for liquid mineral fertilizers in the BAAT catalogue.

  Five liquid fertilizers had physically incorrect values. Four had `p_dm: 5`, while BAAT004 was still marked as a solid with `p_dm: 999`; all five had `p_density: 1`. Additionally, BAAT003 had unpopulated emission and organic matter fields inconsistent with BAAT057 (same product), and BAAT059 had an incorrect N-split and concentration.
  - **BAAT003** Ammoniumnitraatureanoplossing (UAN): `p_dm` 5→750 g/kg, `p_density` 1→1.3 kg/L, `p_ef_nh3` null→0.0375, `p_om` 0→32.1429, `p_c_of` 0→16.0714 — aligned with BAAT057 (same product)
  - **BAAT004** Ammoniumpolyfosfaat APP 10-34-0: `p_dm` 999→560 g/kg, `p_density` 1→1.39 kg/L, application methods corrected to `spoke wheel||spraying`
  - **BAAT044** NTS 27: `p_dm` 5→345 g/kg, `p_density` 1→1.32 kg/L
  - **BAAT057** Urean (vloeibaar, UAN): `p_dm` 5→750 g/kg, `p_density` 1→1.3 kg/L
  - **BAAT059** Ureum 20% (vloeibaar): corrected from solid urea values to a 20% pure urea solution — name updated, `p_dm` 5→429 g/kg, `p_density` 1→1.09 kg/L, `p_n_rt`/`p_n_of` 460→200 g/kg, `p_no3_rt`/`p_nh4_rt`/`p_n_if` set to 0 (all-organic N), `p_om` and `p_c_of` recalculated proportionally, `p_ef_nh3` retained at 0.075

## 0.19.2

### Patch Changes

- [#474](https://github.com/nmi-agro/fdm/pull/474) [`5579ab3`](https://github.com/nmi-agro/fdm/commit/5579ab3674d963e194aa8295b706266f591cbb45) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate organization from `SvenVw` to `nmi-agro`

## 0.19.1

### Patch Changes

- 2c5de99: Make fdm-data, fdm-calculator and fdm-data fully type-safe, including inferring dependencies in the monorepo

## 0.19.0

### Minor Changes

- cd8a771: Add `b_lu_eom` and `b_lu_eom_residue` to brp catalogue with default values
- 9283c86: Add `b_lu_dm` to brp catalogue as the default value for the dry matter content in the harvested product of the cultivation in g DM / kg fresh
- b24d2d1: Add `b_lu_harvestcat` field to BRP catalogue entries, providing default harvest class assignment for cultivations

### Patch Changes

- 43d35b2: Fixes that nl_6794 (groene braak) has b_lu_harvestable set to 'none' and thus is not harvestable
- 0268ecd: Optimize build configuration:
  - Fix issue where dependencies could be accidentally bundled into the output.
  - Improve development build performance by skipping minification.
  - Standardize source map generation.

- b24d2d1: Improve default yield values for some categories, especially nature, in brp catalogue

## 0.18.1

### Patch Changes

- ed53b86: Add `p_type_rvo` to SRM catalogue

## 0.18.0

### Minor Changes

- 97083dd: Adds `b_lu_start_default` and `b_date_harvest_default` to brp catalogue
- d6b8900: Add `p_type_rvo` to `baat` catalogue

## 0.17.1

### Patch Changes

- e4ce36a: Replace unknown values for `b_lu_yield`, `b_lu_hi`, `b_lu_n_harvestable` and `b_lu_n_residue` with median value for `b_lu_croprotation` instead of 0

## 0.17.0

### Minor Changes

- 16270d6: Add `p_ef_nh3` to synced values for `baat` catalogue

### Patch Changes

- e844f9d: Fixes unit of `p_ef_nh3` to be a fraction instead of percentage

## 0.16.0

### Minor Changes

- 34ce6df: Add the new BRP 2025 crops to the brp cultivation dataset
- 5790000: Add `b_lu_variety_options` to cultivation catalogue items to list the possible varieties for a cultivation.
- 34ce6df: Add the `b_lu_rest_oravib` property to the BRP cultivation dataset

## 0.15.0

### Minor Changes

- 6821ee9: Correct the values for `b_lu_yield` at `brp` cultivation catalogue

### Patch Changes

- db5e7fe: Update dependencies

## 0.14.1

### Patch Changes

- ffd1b3e: Added test for new parameters at cultivation

## 0.14.0

### Minor Changes

- 093784b: Add `p_no3_rt` and `p_nh4_rt` to SRM catalogue.
- e37b6f0: Add `p_app_method_options` as parameter of Fertilizer Catalogue
- 7f95233: Expose the `ApplicationMethods` union type in the `@nmi-agro/fdm-data` package
- a898e30: Add `baat` as new catalogue for fertilizers

## 0.13.1

### Patch Changes

- 5eb6ef2: Fix typo in parameter name `p_cl_rt` in the type CatalogueFertilizerItem

## 0.13.0

### Minor Changes

- af2c6a2: Add the new cultivation catalogue parameters to brp: `b_lu_croprotation`, `b_lu_yield`, `b_lu_hi`, `b_lu_n_harvestable`, `b_lu_n_residue`, `b_n_fixation`

## 0.12.0

### Minor Changes

- 7e66231: Add function `hashFertilizer` to create hash for fertilizer
- 1218ab7: Add `hashCultivation` to get the hash of a cultivation item

### Patch Changes

- e9926cb: Rename `p_cl_cr` to `p_cl_rt` as the previous name was a typo
- 175ea6a: Minify the code during rollup with terser

## 0.11.0

### Minor Changes

- c93c076: Add function `getFertilizerCatalogue` to replace `extendFertilizersCatalogue`
- 5a93b69: Add function `getCultivationCatalogue` to replace `extendCultivationsCatalogue`

### Patch Changes

- 7499eae: Remove dependency on `drizzle-orm` and `fdm-core`
- ae3447f: Add CI tests

## 0.10.3

### Patch Changes

- 98e20ac: List other `fdm` packages as `dependencies` instead `peerDependencies` to prevent not needed major version bumps

## 0.10.2

### Patch Changes

- Updated dependencies [4d1dbd9]
- Updated dependencies [4d1dbd9]
- Updated dependencies [0224544]
- Updated dependencies [0b28bd5]
- Updated dependencies [1a295b0]
- Updated dependencies [6a01698]
- Updated dependencies [972bac8]
- Updated dependencies [7387530]
  - @nmi-agro/fdm-core@0.14.0

## 0.10.1

### Patch Changes

- Updated dependencies [9830186]
- Updated dependencies [06619e7]
  - @nmi-agro/fdm-core@0.13.0

## 0.10.0

### Minor Changes

- 2508042: Add `b_lu_harvestable` as property to catalogue of `brp`

### Patch Changes

- ed82ff6: Fix that typescript declarations are included in the build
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

## 0.9.0

### Minor Changes

- c584d5a: Switch from Vite to Rollup to fix building errors (and Rollup is better suited for server-only modules)

### Patch Changes

- Updated dependencies [341b0a3]
- Updated dependencies [0d97679]
- Updated dependencies [f7d7a50]
- Updated dependencies [899b99c]
- Updated dependencies [f7d7a50]
- Updated dependencies [c584d5a]
- Updated dependencies [f7d7a50]
- Updated dependencies [073b92e]
  - @nmi-agro/fdm-core@0.11.0

## 0.8.2

### Patch Changes

- Replace ESLint with Biome and format the code accordingly
- Updated dependencies
  - @nmi-agro/fdm-core@0.10.2

## 0.8.1

### Patch Changes

- Use the same version for `vite`, `typescript` and `dotenvx` across packages and update those to the latest version
- Updated dependencies
  - @nmi-agro/fdm-core@0.10.1

## 0.8.0

### Patch Changes

- Updated dependencies [520a074]
- Updated dependencies [2171b68]
- Updated dependencies [2171b68]
  - @nmi-agro/fdm-core@0.10.0

## 0.7.0

### Patch Changes

- Updated dependencies [441decd]
- Updated dependencies [71cbba3]
- Updated dependencies [5d0e1f7]
- Updated dependencies [315710b]
  - @nmi-agro/fdm-core@0.9.0

## 0.6.0

### Patch Changes

- Updated dependencies [83c589b]
- Updated dependencies [6a3e6db]
  - @nmi-agro/fdm-core@0.8.0

## 0.5.0

### Patch Changes

- Upgrade to use ES2022
- Updated dependencies [7af3fda]
- Updated dependencies [bc4e75f]
- Updated dependencies [a948c61]
- Updated dependencies [efa423d]
- Updated dependencies [b0c001e]
- Updated dependencies [6ef3d44]
- Updated dependencies [61da12f]
- Updated dependencies [5be0abc]
- Updated dependencies [4189f5d]
  - @nmi-agro/fdm-core@0.7.0

## 0.4.0

### Minor Changes

- d39b097: Add `extendCultivationsCatalogue` to extend the `cultivations_catalogue` table
- d39b097: Add `brp` as catalogue for cultivations

### Patch Changes

- 35c55e1: Add example configuration file as `.env.example`
- 6694029: Upgrade `pnpm` to 9.14.2
- Updated dependencies [35c55e1]
- Updated dependencies [6694029]
- Updated dependencies [c316d5c]
- Updated dependencies [b1dea77]
- Updated dependencies [49aa60c]
  - @nmi-agro/fdm-core@0.6.0

## 0.3.0

### Patch Changes

- Updated dependencies [5fa0cdc]
- Updated dependencies [f9050b0]
- Updated dependencies
- Updated dependencies [7aff5c6]
  - @nmi-agro/fdm-core@0.5.0

## 0.2.0

### Minor Changes

- e62c51d: Add `srm` as option for `datasetName` at `extendFertilizersCatalogue`

### Patch Changes

- 08ac0ed: Add workflow for prereleases
- Updated dependencies
- Updated dependencies [a2ee857]
  - @nmi-agro/fdm-core@0.4.0

## 0.1.1

### Patch Changes

- Updated dependencies [6f6b1c4]
- Updated dependencies [1750661]
  - fdm-core@0.3.1

## 0.1.0

### Minor Changes

- b8f1615: Initialize fdm-data package

### Patch Changes

- Updated dependencies [6fb7d11]
- Updated dependencies [73bdd1c]
- Updated dependencies [3160e82]
  - fdm-core@0.3.0
