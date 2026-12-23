# @nmi-agro/fdm-agents

## 0.8.0

### Minor Changes

- [#1008](https://github.com/nmi-agro/fdm/pull/1008) [`4c5cb4d`](https://github.com/nmi-agro/fdm/commit/4c5cb4dfad7df337a2e1768f944d574756409bc3) Thanks [@SvenVw](https://github.com/SvenVw)! - Run Gerrit and the clarify agent on Gemini 4 Hydrogen with thinking level medium by default, and make a Gerrit run faster and cheaper.

  - The agents use `ChatGoogle` from `@langchain/google` instead of `ChatGoogleGenerativeAI` from `@langchain/google-genai`, which has no Gemini 4 support. `createDefaultModel` takes an optional third parameter `thinkingLevel` (`null` sends no thinking configuration); ticket triage stays on `gemini-3.5-flash-lite` with the model's own default level. `DEFAULT_MODEL` and `DEFAULT_THINKING_LEVEL` are exported.
  - The runners recognise the model's thoughts as text parts marked `thought: true`: the streaming runner forwards them as thinking steps, and both runners leave them out of the final text.
  - `simulateFarmPlan` takes `fieldGroups` (fields with identical applications share one group) instead of `fields`, and looks up the crop of each field itself. Its result is compact: norms and fillings as numbers, the nitrogen balance totals, and no nutrient advice per field (shortfalls are still reported in `agronomicWarnings`).
  - **Breaking:** `FertilizerPlanSchema` now holds only the `summary` and `fieldSummaries` per group of fields. The applications come from the last simulation: pass `onPlanSimulated` to `createFertilizerPlannerAgent` (it receives `null` when a simulation starts and the plan when it completes) and combine both with the new `assembleFertilizerPlan`. `generateFarmFertilizerPlan` returns the assembled plan.
  - **Breaking:** pass the NMI API key with the new `options` parameter of `createFertilizerPlannerAgent` and `createClarifyAgent` (`nmiApiKey`).
  - `buildFieldsBlock` builds the field list for both agents, now with the start date of the main cultivation (`b_lu_start` in `FarmFieldSummary`), so the agents no longer need `getFarmFields`.
  - The PostHog tracking of the runners takes an optional `sessionId` and `properties`, and uses the run ID as trace ID. `runStreamAgent` takes an optional `runName`.
  - New `prefetchFarmData` fetches the crop guide, nutrient advice, legal norms and fertilizers before the run; with the block in the prompt (`buildFertilizerPlanPrompt` takes it as `prefetchedData`), the agents skip their first tool round. `getProductiveFields` returns the fields the agents plan for.
  - `getFarmNutrientAdvice` returns the yearly advice without requirements of 0. For grassland, the per-cut advice is only included for harvested or planned cuts with a known dry matter yield, for the matching cut weight; otherwise Gerrit plans against the yearly advice, as for every other crop.
  - Fix: from 2026, `searchFertilizers` now leaves out Renure products when the strategy "Renure-producten overwegen" is off. It read `includeRenure` from the top level of the run context, while callers pass it in `strategies`, so the products were never filtered out.
  - `searchFertilizers` leaves out the internal `p_id` and empty values, and `simulateFarmPlan` leaves out zero doses and reports nutrient shortfalls and negative organic matter balances in one warning for all fields.

### Patch Changes

- [#1017](https://github.com/nmi-agro/fdm/pull/1017) [`5005de1`](https://github.com/nmi-agro/fdm/commit/5005de1df2d4c8f16761175435bf77642ca7a8e0) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - The package metadata now names the `nmi-agro/fdm` repository, so GitHub Packages links the package to it.
- Updated dependencies [[`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47), [`387d4fc`](https://github.com/nmi-agro/fdm/commit/387d4fc4082db155dbc2e80e7247bd19527d6772), [`a538305`](https://github.com/nmi-agro/fdm/commit/a538305a1991b89a301e4f9c95eaa0255c177859), [`37cb7bb`](https://github.com/nmi-agro/fdm/commit/37cb7bb1fc338eef3a5e939d53655f084e738870), [`d4890cd`](https://github.com/nmi-agro/fdm/commit/d4890cd06bc5f4000464994bbccf70fb4ebf5e11), [`5005de1`](https://github.com/nmi-agro/fdm/commit/5005de1df2d4c8f16761175435bf77642ca7a8e0), [`0d23637`](https://github.com/nmi-agro/fdm/commit/0d236372ad905b6d87949a03b787f2f2520d4938), [`6178520`](https://github.com/nmi-agro/fdm/commit/61785201468a701627911a1b0dd0dcef573b7102), [`435e62e`](https://github.com/nmi-agro/fdm/commit/435e62e410c6d391d695f91d2e0cab6515dac324), [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558), [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a), [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a), [`af1b4b1`](https://github.com/nmi-agro/fdm/commit/af1b4b1984138d0fc7d7afd47bd012f43d09cd05), [`ad0c7e7`](https://github.com/nmi-agro/fdm/commit/ad0c7e73d769f8cfb0233bb8c2aa8bb590869de6), [`9b17d28`](https://github.com/nmi-agro/fdm/commit/9b17d287b051abc89e8c86bd0a713e3c7c3a57d0), [`465977d`](https://github.com/nmi-agro/fdm/commit/465977d08e4c75ea40c952ed00370ef127ba6510), [`475592f`](https://github.com/nmi-agro/fdm/commit/475592f9549d7d7e9fa295764c9191b69a15d11d), [`601871d`](https://github.com/nmi-agro/fdm/commit/601871ddea744f17120a07088f32773a8d3a698b), [`2d4c2db`](https://github.com/nmi-agro/fdm/commit/2d4c2db928fdce2004de8d7527d7debff8311265), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`419ab7c`](https://github.com/nmi-agro/fdm/commit/419ab7ca7d25c745d1c7ae74871b726f5e225112), [`585e5e2`](https://github.com/nmi-agro/fdm/commit/585e5e2967368ed2f1029b5f91c253d278d1e2ff), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e4494f4`](https://github.com/nmi-agro/fdm/commit/e4494f4345a445df07652ffd9c3d36e00ff30a68), [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a), [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a), [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`dd804a7`](https://github.com/nmi-agro/fdm/commit/dd804a76f6744c936ce00f539f774ac148c2b71d), [`53532db`](https://github.com/nmi-agro/fdm/commit/53532db7898566cb12b5f2805d3f91f6ad30c25d), [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec), [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`786e8ef`](https://github.com/nmi-agro/fdm/commit/786e8ef9bf60212059833ebcdc539a46862fdb3b), [`c403437`](https://github.com/nmi-agro/fdm/commit/c40343769a25986a31e0e5b3061c028c5269990b), [`de57bd0`](https://github.com/nmi-agro/fdm/commit/de57bd0c90137b8ab979f91f7bbe4420a3496261), [`2f02e84`](https://github.com/nmi-agro/fdm/commit/2f02e84e9e9be78fe9b1748d0dee97784bece81f)]:
  - @nmi-agro/fdm-core@0.42.0
  - @nmi-agro/fdm-calculator@0.23.0
  - @nmi-agro/fdm-data@0.27.0

## 0.7.3

### Patch Changes

- [#1023](https://github.com/nmi-agro/fdm/pull/1023) [`95f1871`](https://github.com/nmi-agro/fdm/commit/95f1871a72bfb43b8b0d904065706207327a1f8c) Thanks [@SvenVw](https://github.com/SvenVw)! - The package now publishes to GitHub Packages, like the other FDM packages. It had no registry configured, so a release tried to publish it to the public npm registry and failed.

## 0.7.2

### Patch Changes

- Updated dependencies [[`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb), [`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb)]:
  - @nmi-agro/fdm-core@0.41.0
  - @nmi-agro/fdm-data@0.26.0
  - @nmi-agro/fdm-calculator@0.22.1

## 0.7.1

### Patch Changes

- [#988](https://github.com/nmi-agro/fdm/pull/988) [`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072) Thanks [@SvenVw](https://github.com/SvenVw)! - The fertilizer planner tools support calendar year 2027 and fail with a clear error for a year without legal application norms, instead of passing an unchecked year to the calculator. The 2027 norms are provisional: a copy of the 2026 norms until the official 2027 tables are published.
- Updated dependencies [[`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072)]:
  - @nmi-agro/fdm-calculator@0.22.0

## 0.7.0

### Minor Changes

- [#973](https://github.com/nmi-agro/fdm/pull/973) [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Require Node.js 26 or higher (`engines.node` is now `>=26.0.0`) and build for the `node26` target.

### Patch Changes

- [#975](https://github.com/nmi-agro/fdm/pull/975) [`9cad66c`](https://github.com/nmi-agro/fdm/commit/9cad66c633ae4e1a213491a73169ffa28875bfd5) Thanks [@SvenVw](https://github.com/SvenVw)! - Read the data of the fertilizer planner tools once for the whole farm instead of once per field. `getFarmFields` reads the cultivations and current soil data for the farm. `getFarmNutrientAdvice` and `simulateFarmPlan` read the fields, cultivations and soil data for the farm, and look up the nutrient advice of all fields with batched cache lookups, with at most four requests to the NMI API at the same time per tool call. `getFarmLegalNorms` and `simulateFarmPlan` collect the norm input for the farm and calculate the norms of all fields together; `simulateFarmPlan` also collects the norm filling input for the farm. A field outside the farm, or every field when the farm cannot be read, is still read on its own, so the tool output does not change.

- [#967](https://github.com/nmi-agro/fdm/pull/967) [`08fe4a4`](https://github.com/nmi-agro/fdm/commit/08fe4a48a82db4d4c77001412d6380335aa60636) Thanks [@SvenVw](https://github.com/SvenVw)! - Update `posthog-node` to version 6.
- Updated dependencies [[`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`7ff6748`](https://github.com/nmi-agro/fdm/commit/7ff67483a033d2b92f4015d8eaa630490cbb885e), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`e33bc95`](https://github.com/nmi-agro/fdm/commit/e33bc95a03a642c9c348289810db6bd22f135732), [`55ae6ba`](https://github.com/nmi-agro/fdm/commit/55ae6ba549684808aa83aba0ea0f446c82fad64b), [`2b531e7`](https://github.com/nmi-agro/fdm/commit/2b531e7314856701cf8b4117da44a3e21d562636), [`466047e`](https://github.com/nmi-agro/fdm/commit/466047e621fa28f294124d25b8e8db0549cbbe9a), [`9a8d4e0`](https://github.com/nmi-agro/fdm/commit/9a8d4e0fa0af4567ecb0fbed6d270ebb178a9941), [`104576e`](https://github.com/nmi-agro/fdm/commit/104576e826ff758b74250b3edb132204b557c6c5), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`865695a`](https://github.com/nmi-agro/fdm/commit/865695a5b240ccd3806ecb91276653cbc75610df), [`e1d8e0c`](https://github.com/nmi-agro/fdm/commit/e1d8e0cda1ce0a21932f68a33dd3a0449d35bff2), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`06b5af6`](https://github.com/nmi-agro/fdm/commit/06b5af679259944b36df57734bb4a8e18ef0aa5d), [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99), [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99), [`2c9cc22`](https://github.com/nmi-agro/fdm/commit/2c9cc22ce8043d60dc8bd8c36d569bef18af52af)]:
  - @nmi-agro/fdm-calculator@0.21.0
  - @nmi-agro/fdm-core@0.40.0
  - @nmi-agro/fdm-data@0.25.0

## 0.6.1

### Patch Changes

- Updated dependencies [[`2d9da29`](https://github.com/nmi-agro/fdm/commit/2d9da29dcf294ad8817ce8095fe02a178f49ea67), [`05fcc10`](https://github.com/nmi-agro/fdm/commit/05fcc106e6bf1c5018c436c0d33f296a75f137ba), [`cc8a891`](https://github.com/nmi-agro/fdm/commit/cc8a89101cb6a573a3822be02ced6d17224d54fa), [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f), [`cf1fb25`](https://github.com/nmi-agro/fdm/commit/cf1fb25994f3d8485410e826fc4220143acd4050), [`2e0ab65`](https://github.com/nmi-agro/fdm/commit/2e0ab65ac95fac055d38d494ee08aac366a11eeb), [`1970cef`](https://github.com/nmi-agro/fdm/commit/1970cef75abba6dd5c831a7a70b71c27d043689b), [`0faf07a`](https://github.com/nmi-agro/fdm/commit/0faf07a43c60272aa59ee51eabc4ac49c1168102), [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f), [`d8b1b60`](https://github.com/nmi-agro/fdm/commit/d8b1b602987a3d10448b94dbc3bd66805ef192bd), [`fdad56f`](https://github.com/nmi-agro/fdm/commit/fdad56f8f24e47a68322272c0e201780dbd59a57), [`8498cbc`](https://github.com/nmi-agro/fdm/commit/8498cbce7096b00e466225cbd8b9a2c57bb702e9), [`fa57acb`](https://github.com/nmi-agro/fdm/commit/fa57acb13cb01e8e896661d01cbe3099f150552e), [`4f209c9`](https://github.com/nmi-agro/fdm/commit/4f209c969a41b26a67411a8ffc7ab342f244e196), [`0e9b593`](https://github.com/nmi-agro/fdm/commit/0e9b593b0080553b243d23f68bf56d972d651eda), [`b8d12f1`](https://github.com/nmi-agro/fdm/commit/b8d12f19fd2c7cb859ed500dd01115e24a8b5ebc), [`f7c4ff2`](https://github.com/nmi-agro/fdm/commit/f7c4ff2f57048bb0d5e88a90c2e7d85294ab9d7b)]:
  - @nmi-agro/fdm-calculator@0.20.0
  - @nmi-agro/fdm-core@0.39.0
  - @nmi-agro/fdm-data@0.24.0

## 0.6.0

### Minor Changes

- [#789](https://github.com/nmi-agro/fdm/pull/789) [`94bcf36`](https://github.com/nmi-agro/fdm/commit/94bcf369beba8f3e59d4b802f7a29c0589c8a7b0) Thanks [@SvenVw](https://github.com/SvenVw)! - - Upgrade default model for Gerrit to Gemini 3.7 Flash
  - Implement EU AI Act (Art. 50) and GPAI Code of Practice AI transparency disclosures across agent system prompts, UI badges, disclaimers, and documentation
  - Clarify Gerrit as an AI-agronomist and decision-support system with reasoner-verifier safeguards
  - Fix fertilizer catalogue ID resolution and farm context handling in Gerrit planner

### Patch Changes

- Updated dependencies [[`ac78820`](https://github.com/nmi-agro/fdm/commit/ac7882026875aad8147b7a03ad094a36fa02fe52), [`4eb2599`](https://github.com/nmi-agro/fdm/commit/4eb25999b4eaab2fed1079eb9c59dee7d2e82b7a)]:
  - @nmi-agro/fdm-core@0.38.0
  - @nmi-agro/fdm-calculator@0.19.1

## 0.5.2

### Patch Changes

- [#755](https://github.com/nmi-agro/fdm/pull/755) [`25d0271`](https://github.com/nmi-agro/fdm/commit/25d0271a0e932c17ff29831df53f06ce36e1e593) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve Gerrit's fertilizer planning so cultivations receive enough N, P and K according to the agronomic advice. The `simulateFarmPlan` tool now flags fields whose proposed nitrogen, phosphate or potassium dose falls meaningfully short of the nutrient advice via a new `agronomicWarnings` entry, and Gerrit's prompt instructs the agent to always check for and close such shortfalls — topping up with a suitable mineral or organic fertilizer where legal farm-level room remains for nitrogen/phosphate (or without restriction for potassium, which has no legal norm). This NPK-advice check is independent of the (opt-in) manure-space-filling strategy, which remains a separate, financially-driven strategy for maximizing (often negatively priced) manure use.

- [#755](https://github.com/nmi-agro/fdm/pull/755) [`8c09b32`](https://github.com/nmi-agro/fdm/commit/8c09b325c439e23556fec2194a1ff8be617e717b) Thanks [@SvenVw](https://github.com/SvenVw)! - Improve the quality of Gerrit's generated Dutch text: the plan summary no longer leaks internal identifiers (like the farm ID), field summaries no longer needlessly open with the cultivation/crop type name, and the prompt now guards against stray non-Latin script characters appearing in the output. `buildFertilizerPlanPrompt` and `generateFarmFertilizerPlan` also accept an optional `b_name_farm` so the prompt can reference the farm by name instead of by its internal ID

- [#755](https://github.com/nmi-agro/fdm/pull/755) [`34f19e1`](https://github.com/nmi-agro/fdm/commit/34f19e1e5c46e9b6e3a726cac2472be609391a08) Thanks [@SvenVw](https://github.com/SvenVw)! - Pass per-cut grassland nutrient advice through Gerrit's fertilizer-planner tools and document the snedezwaarte interpretation.
- Updated dependencies [[`800258c`](https://github.com/nmi-agro/fdm/commit/800258c90a2bebf54f6bdb2404570138541b9707), [`e9da046`](https://github.com/nmi-agro/fdm/commit/e9da046dac5e807e04374cb9f9f2c757eff1ea5f), [`3e3230c`](https://github.com/nmi-agro/fdm/commit/3e3230cc91e57e2abc3e3df7081700391f58038b), [`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf), [`85457b3`](https://github.com/nmi-agro/fdm/commit/85457b3c39d1d4e729c89d8f7838854e4edc64d2), [`42beda5`](https://github.com/nmi-agro/fdm/commit/42beda51e13e28b4294c30a001646e17873e73be), [`0b481fb`](https://github.com/nmi-agro/fdm/commit/0b481fb25ff5a66bfeed2461dc1a2620287a5ff9), [`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf), [`da715c6`](https://github.com/nmi-agro/fdm/commit/da715c6e142a35c8a4b5d0ffe47fc18e2df84cc1), [`b1e8cfd`](https://github.com/nmi-agro/fdm/commit/b1e8cfda34f1f36c75460982ee4b977bc01ec5b0)]:
  - @nmi-agro/fdm-data@0.23.1
  - @nmi-agro/fdm-calculator@0.19.0
  - @nmi-agro/fdm-core@0.37.0

## 0.5.1

### Patch Changes

- [#742](https://github.com/nmi-agro/fdm/pull/742) [`b6d44e2`](https://github.com/nmi-agro/fdm/commit/b6d44e247b0e5badfc10d5c27f16ef838be9a061) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix missing AI observability events for Gerrit in PostHog in production

## 0.5.0

### Minor Changes

- [#712](https://github.com/nmi-agro/fdm/pull/712) [`43ba345`](https://github.com/nmi-agro/fdm/commit/43ba345bb838ed671b8eefb5b3aa6b35b169cd2c) Thanks [@SvenVw](https://github.com/SvenVw)! - Gerrit is now Renure-aware. Added an `includeRenure` fertilizer plan strategy (RVO mestcodes 130-134) with a new "RENURE" prompt section explaining the 80 kg N/ha norm (on top of the 170 kg dierlijke-mest norm). `searchFertilizers` now exposes `p_type_rvo` and, together with `simulateFarmPlan`'s new compliance check, only filters/flags Renure products when `includeRenure` is false **and** the plan's calendar year is 2026 or later — Renure has no legal meaning before 2026, so the toggle never affects earlier years.

### Patch Changes

- [#716](https://github.com/nmi-agro/fdm/pull/716) [`8cf22f3`](https://github.com/nmi-agro/fdm/commit/8cf22f3776811bf3682071bac7aa32a1d446ad7d) Thanks [@SvenVw](https://github.com/SvenVw)! - Replace Gemini 3.5 Flash with Gemini 3.6 Flash

- [#693](https://github.com/nmi-agro/fdm/pull/693) [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate to TypeScript V7

- [#716](https://github.com/nmi-agro/fdm/pull/716) [`e8a325a`](https://github.com/nmi-agro/fdm/commit/e8a325ac5ac54ab074da53344be1309739be2b4b) Thanks [@SvenVw](https://github.com/SvenVw)! - Replace Gemini 3.1 Flash Lite with Gemini 3.5 Flash Lite

- [#660](https://github.com/nmi-agro/fdm/pull/660) [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate for linting and formatting from Biome to oxlint and oxfmt

- Updated dependencies [[`a73a977`](https://github.com/nmi-agro/fdm/commit/a73a97733453191cd486f3261f5bb613a7f8b512), [`f8ca5b6`](https://github.com/nmi-agro/fdm/commit/f8ca5b6fa0ef4ee109d919e4865e27e797299160), [`af8cf53`](https://github.com/nmi-agro/fdm/commit/af8cf53a82a2c3525c56977f2746c742d04cfdb7), [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6), [`f09806b`](https://github.com/nmi-agro/fdm/commit/f09806b1df03d193740dcdbe578be42ffc611b48), [`9688dd1`](https://github.com/nmi-agro/fdm/commit/9688dd18bd247283d87f8b7d12a049291d5ffd9f), [`bb689c9`](https://github.com/nmi-agro/fdm/commit/bb689c922ed81bd90f8b26dfb18313f655a69cad), [`5bdd718`](https://github.com/nmi-agro/fdm/commit/5bdd718665ff0e549d12aeefc8e99ad6e7add5d8), [`def7e8f`](https://github.com/nmi-agro/fdm/commit/def7e8f6b378cf7b9dfd89ac15e630116cd113be), [`5aa2d57`](https://github.com/nmi-agro/fdm/commit/5aa2d57759cbae2e44b56f88f961f58cb8146a3a), [`130a468`](https://github.com/nmi-agro/fdm/commit/130a468f037f46466f116f1106a70399f3101fcb), [`94e073f`](https://github.com/nmi-agro/fdm/commit/94e073f935c05413f12cf37cadacdfec63ac8a6d), [`c2cdeb0`](https://github.com/nmi-agro/fdm/commit/c2cdeb02703a94409106fa0c54c97e26471aa46f), [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad), [`7a774d6`](https://github.com/nmi-agro/fdm/commit/7a774d604ed390c682672bf3afc6cf6d3f411027)]:
  - @nmi-agro/fdm-data@0.23.0
  - @nmi-agro/fdm-calculator@0.18.0
  - @nmi-agro/fdm-core@0.36.0

## 0.4.2

### Patch Changes

- Updated dependencies [[`845197e`](https://github.com/nmi-agro/fdm/commit/845197e28776b331f6d44e0eb64dc144e786f8f3)]:
  - @nmi-agro/fdm-core@0.35.0
  - @nmi-agro/fdm-calculator@0.17.1

## 0.4.1

### Patch Changes

- Updated dependencies [[`d4e5c73`](https://github.com/nmi-agro/fdm/commit/d4e5c73fad558934c30a1534972cd6118ff2886a), [`af91940`](https://github.com/nmi-agro/fdm/commit/af91940e7b683741787b6c37ed53580a815bfd2c), [`2a169b4`](https://github.com/nmi-agro/fdm/commit/2a169b467d8bd3900fae8f85bf19ff807312f1ce)]:
  - @nmi-agro/fdm-calculator@0.17.0
  - @nmi-agro/fdm-data@0.22.0
  - @nmi-agro/fdm-core@0.34.1

## 0.4.0

### Minor Changes

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`9a8b5fa`](https://github.com/nmi-agro/fdm/commit/9a8b5fa1b0c8e34cb7c9bc9e874f77c410665350) Thanks [@SvenVw](https://github.com/SvenVw)! - Enable the user to select fertilizers for the strategy at Gerrit to ignore certain fertilizers

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`7f501b5`](https://github.com/nmi-agro/fdm/commit/7f501b528f0df2ac9f6112e54023079cc4eca8a2) Thanks [@SvenVw](https://github.com/SvenVw)! - Add generating claryfing questions at beginning of Gerrit to get additional user input for that farm specific

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`d333599`](https://github.com/nmi-agro/fdm/commit/d333599c83859b3f77915a1df0d651aa022dc5c0) Thanks [@SvenVw](https://github.com/SvenVw)! - Use streaming for Gerrit and show progress while awaiting the response of Gerrit

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`814c8fc`](https://github.com/nmi-agro/fdm/commit/814c8fccdbd8db794dfde6ab5f946a4e03f4377c) Thanks [@SvenVw](https://github.com/SvenVw)! - Switch default model for Gerrit to Gemini 3.5 Flash

- [#628](https://github.com/nmi-agro/fdm/pull/628) [`f889ae6`](https://github.com/nmi-agro/fdm/commit/f889ae6f1bb0fe05c95f347fd9923295c59d3591) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added the helpdesk triage agent. This agent can take the ticket body text, and generate a subject line and assign a priority for it. It is independent of the fdm-helpdesk package and works as a feature of fdm-app.

### Patch Changes

- [#646](https://github.com/nmi-agro/fdm/pull/646) [`3d0099f`](https://github.com/nmi-agro/fdm/commit/3d0099f023fcd5e4f7746049be6cb575d6f3eedf) Thanks [@SvenVw](https://github.com/SvenVw)! - Rewrite prompt and tools to Dutch to improve the Dutch wording in the response

- Updated dependencies [[`98e0127`](https://github.com/nmi-agro/fdm/commit/98e0127bd3f02e193ad57a1cfef18fc10df40c67), [`afdd78f`](https://github.com/nmi-agro/fdm/commit/afdd78f16fad2aef17e03e4eace48628ef7a2d51), [`c07e18c`](https://github.com/nmi-agro/fdm/commit/c07e18c7bc178a7c052fcdde0db30a56d508587a), [`98edeca`](https://github.com/nmi-agro/fdm/commit/98edecaebdd50ae8f0e26980cc2fc9c642e3cad9), [`98edeca`](https://github.com/nmi-agro/fdm/commit/98edecaebdd50ae8f0e26980cc2fc9c642e3cad9)]:
  - @nmi-agro/fdm-core@0.34.0
  - @nmi-agro/fdm-calculator@0.16.0

## 0.3.1

### Patch Changes

- [#618](https://github.com/nmi-agro/fdm/pull/618) [`1454660`](https://github.com/nmi-agro/fdm/commit/145466048fb0e5e52ec2e0d4e19708722cb2c0be) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate from @google/adk to LangChain

- Updated dependencies [[`8e454a3`](https://github.com/nmi-agro/fdm/commit/8e454a3d9af12a66b7f13ae0dd7d5e72c2d0a857), [`df22bcb`](https://github.com/nmi-agro/fdm/commit/df22bcb2516cfb04cfe97ab6f490e9a003a67ff5), [`c09b5bf`](https://github.com/nmi-agro/fdm/commit/c09b5bf87af13c2b9cb6f1200c7e293492a12a8c), [`be2f3ae`](https://github.com/nmi-agro/fdm/commit/be2f3aebd1816b832d9915bf1b7f961b16f18585), [`c30057e`](https://github.com/nmi-agro/fdm/commit/c30057ea07f4646bd588d93a1eba894733076dae), [`3319d6a`](https://github.com/nmi-agro/fdm/commit/3319d6a3b4c51dabe8e1813570350e9a851f0dd6), [`f243894`](https://github.com/nmi-agro/fdm/commit/f243894ee8f0fe9e64d313d64a0008a7703c1f49), [`e12afe4`](https://github.com/nmi-agro/fdm/commit/e12afe49ad898412dfe12f487b6a4ca46c57c66f)]:
  - @nmi-agro/fdm-core@0.33.0
  - @nmi-agro/fdm-calculator@0.15.0
  - @nmi-agro/fdm-data@0.21.0

## 0.3.0

### Minor Changes

- [#592](https://github.com/nmi-agro/fdm/pull/592) [`9b8c9b1`](https://github.com/nmi-agro/fdm/commit/9b8c9b1ac31e33cde360561aeffb04a5766afa8d) Thanks [@SvenVw](https://github.com/SvenVw)! - Add skill for crop-specific fertilizer preferences

- [#592](https://github.com/nmi-agro/fdm/pull/592) [`f76facd`](https://github.com/nmi-agro/fdm/commit/f76facdd86c062d3a2e5cf718e1061f9c58b0a7c) Thanks [@SvenVw](https://github.com/SvenVw)! - Add a short field-level explanation for the fertilizer plan generated by Gerrit to gain more insights in the provided plan

### Patch Changes

- [#592](https://github.com/nmi-agro/fdm/pull/592) [`367d4d3`](https://github.com/nmi-agro/fdm/commit/367d4d307df9df1ba54de4ad764e40998671d065) Thanks [@SvenVw](https://github.com/SvenVw)! - For Gerrit prioritize supplying N, P and K above a positive organic matter balance if constrained

- [#557](https://github.com/nmi-agro/fdm/pull/557) [`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b) Thanks [@SvenVw](https://github.com/SvenVw)! - Bump to TypeScript V6

- [#559](https://github.com/nmi-agro/fdm/pull/559) [`1d8bbf1`](https://github.com/nmi-agro/fdm/commit/1d8bbf18f00b237dfd99272b9a0662d352d27d53) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate from rollup to tsdown

- Updated dependencies [[`16692f1`](https://github.com/nmi-agro/fdm/commit/16692f1c368e4ff24497ae1a3cbb61f4a0d1a04e), [`a922790`](https://github.com/nmi-agro/fdm/commit/a922790e92121bf5c1371885e17533fab3c27bf8), [`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b), [`e396027`](https://github.com/nmi-agro/fdm/commit/e396027e4422b0dbb402ed7d965d155c7c79424c), [`3ce3f81`](https://github.com/nmi-agro/fdm/commit/3ce3f81256b84d1311b1ffda2eeabd9785f48964), [`b278794`](https://github.com/nmi-agro/fdm/commit/b278794c06af35ce5996965f6bfa020332e6270f), [`7d01bfc`](https://github.com/nmi-agro/fdm/commit/7d01bfcebb3e17dfa16217d462012976dff034d9), [`1d8bbf1`](https://github.com/nmi-agro/fdm/commit/1d8bbf18f00b237dfd99272b9a0662d352d27d53)]:
  - @nmi-agro/fdm-calculator@0.14.0
  - @nmi-agro/fdm-data@0.20.0
  - @nmi-agro/fdm-core@0.32.0

## 0.2.1

### Patch Changes

- [#552](https://github.com/nmi-agro/fdm/pull/552) [`bc66091`](https://github.com/nmi-agro/fdm/commit/bc660919b72abf951d7cbc42f3cd5c527d03fac5) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fix type issue where `fieldMetrics` could possibly be null

- Updated dependencies [[`45718ae`](https://github.com/nmi-agro/fdm/commit/45718ae5288f59797612d8a382f042598ecec163), [`9dfd545`](https://github.com/nmi-agro/fdm/commit/9dfd545b834f90492d3599a0e82fe66978e56889)]:
  - @nmi-agro/fdm-calculator@0.13.1
  - @nmi-agro/fdm-core@0.31.1

## 0.2.0

### Minor Changes

- [#534](https://github.com/nmi-agro/fdm/pull/534) [`2c9d6e9`](https://github.com/nmi-agro/fdm/commit/2c9d6e9fea5a2eabab44ca4bf67951825a3b6aa5) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `fdm-agents` package — a framework for strategic decision support using Agentic AI. Ships the first agent, **Gerrit**, an expert Dutch agronomist that generates agronomically sound and legally compliant fertilizer application plans.

  Key features:
  - **Reasoner-Verifier Architecture:** LLM handles reasoning and narrative; all norm calculations and compliance checks are delegated to deterministic `fdm-calculator` tools — the LLM never does arithmetic itself.
  - **Multi-Strategy Support:** Organic farming, derogation (no mineral phosphate), fill-manure-space, NH₃ emission reduction, nitrogen balance target, and rotation-level (bouwplan) consistency.
  - **RVO Compliance:** Verifies plans against Dutch RVO legal norms at the farm aggregate level while evaluating agronomic needs at the field level.
  - **Soil-Aware Context:** Injects key field metadata (soil type, groundwater class, SOM) into the planning prompt for field-specific recommendations.
  - **Security Hardened:** Sanitizes user-supplied `additionalContext` against prompt-injection (strips code blocks, HTML tags, and known override phrases; hard-capped at 1000 characters). API keys and NMI credentials are strictly server-side and never transmitted to the LLM.

### Patch Changes

- Updated dependencies [[`c570b8a`](https://github.com/nmi-agro/fdm/commit/c570b8a51bb22e513b4c07b0e9efdd072807dd5c), [`ae7d3c9`](https://github.com/nmi-agro/fdm/commit/ae7d3c98be19fb2cd3abf8b5de37f0e5312fd557), [`69122ba`](https://github.com/nmi-agro/fdm/commit/69122ba66cdb6eb791e0fb51acd0f042d8ac7a71), [`0f359ad`](https://github.com/nmi-agro/fdm/commit/0f359adc81efdac957fadab687ac1d61c8ddfc05), [`0f359ad`](https://github.com/nmi-agro/fdm/commit/0f359adc81efdac957fadab687ac1d61c8ddfc05), [`6e1dcea`](https://github.com/nmi-agro/fdm/commit/6e1dceacdbbe2adf3daea171924bba8e26c3dcde), [`6b00be9`](https://github.com/nmi-agro/fdm/commit/6b00be9c0999b3510a3af86b64d2002ee66ecc1b), [`21ef50a`](https://github.com/nmi-agro/fdm/commit/21ef50aa3c9e2b59366b1d27183cf9306c8dbe33), [`2fb53de`](https://github.com/nmi-agro/fdm/commit/2fb53dee72bee18b6db11de2939699e2d567f336), [`2c9d6e9`](https://github.com/nmi-agro/fdm/commit/2c9d6e9fea5a2eabab44ca4bf67951825a3b6aa5), [`7e07507`](https://github.com/nmi-agro/fdm/commit/7e07507a30fa3876a969346e6cef8d310d318bdc), [`4463c5b`](https://github.com/nmi-agro/fdm/commit/4463c5b49b6c297ceb1ce9222aafa231dcdb01de), [`71dcf8a`](https://github.com/nmi-agro/fdm/commit/71dcf8a15801d4faf476c18bbc4f2eb6b488c823), [`ae7d3c9`](https://github.com/nmi-agro/fdm/commit/ae7d3c98be19fb2cd3abf8b5de37f0e5312fd557)]:
  - @nmi-agro/fdm-calculator@0.13.0
  - @nmi-agro/fdm-core@0.31.0
  - @nmi-agro/fdm-data@0.19.3
