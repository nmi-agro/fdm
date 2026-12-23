# fdm-docs

## 0.15.2

### Patch Changes

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47) Thanks [@SvenVw](https://github.com/SvenVw)! - Document the accepted farm roles of organizations in the organizations, authorization and database schema pages.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`6178520`](https://github.com/nmi-agro/fdm/commit/61785201468a701627911a1b0dd0dcef573b7102) Thanks [@SvenVw](https://github.com/SvenVw)! - Document how a farm declines a data request (`declineDataRequest`, table `data_request_declining`).

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`435e62e`](https://github.com/nmi-agro/fdm/commit/435e62e410c6d391d695f91d2e0cab6515dac324) Thanks [@SvenVw](https://github.com/SvenVw)! - Document data requests: verified organizations, what a request asks, the KvK list, reports of only the matching fields, approval by the platform operator recorded as events with the SQL to review, approve and reject, changing and ending a request, the target group, taking part and submitting, the end date of access, with the new tables in the database schema. Shared reports are now only given through a data request.

- [#1065](https://github.com/nmi-agro/fdm/pull/1065) [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a) Thanks [@SvenVw](https://github.com/SvenVw)! - Document drainage and onderbemaling in the database schema and fields pages, the Drainage endpoints of the REST API, and the drainage operations that the MCP server does not offer as tools.

- [#1008](https://github.com/nmi-agro/fdm/pull/1008) [`4c5cb4d`](https://github.com/nmi-agro/fdm/commit/4c5cb4dfad7df337a2e1768f944d574756409bc3) Thanks [@SvenVw](https://github.com/SvenVw)! - Describe Gemini 4 Hydrogen on `@langchain/google` as the default model of FDM Agents, the grouped input of `simulateFarmPlan`, the final plan from the last simulation, the prefetched farm data, the yearly and per-cut grassland advice, and the PostHog sessions and properties.

- [#1019](https://github.com/nmi-agro/fdm/pull/1019) [`475592f`](https://github.com/nmi-agro/fdm/commit/475592f9549d7d7e9fa295764c9191b69a15d11d) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Describe the grazing terms of the nitrogen balance: the N excreted on pasture, the N removed with the grass eaten, and the NH₃ and N₂O emission from urine and dung, with the national ammonia emission factor and the agronomic working coefficient of pasture manure for effective nitrogen (0.15, the working on the N yield of grassland according to Van Dijk et al. 2004, PPO report 337). The docs explain the values per animal category from the Rekenregels van de KringloopWijzer 2026 (WPR-1591), with the national values of CBS for dairy cows and their young stock, the grass intake of dairy cows (1 kg DM per hour in the first 2 hours on pasture and 0.75 kg DM per further hour, at most 15.5 kg DM a day), the N content of fresh grass (34.08 g N per kg DM), and that the excreta of dairy cows count at most 20 hours on pasture a day, as in the KringloopWijzer. The nitrogen balance docs now count peaty soil (`moerige_klei`) as peat for the N₂O emission factors and the nitrate leaching fraction.

- [#1027](https://github.com/nmi-agro/fdm/pull/1027) [`601871d`](https://github.com/nmi-agro/fdm/commit/601871ddea744f17120a07088f32773a8d3a698b) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Describe grazing in the phosphate balance (P₂O₅ excreted on pasture and removed with the grass eaten at the P₂O₅ content of fresh grass of the KringloopWijzer 2026, also in the long-term average) and in the organic matter balance (effective organic matter of urine and dung from the N excreted on pasture, with the organic matter per kg N and the humification coefficient with which the KringloopWijzer counts pasture manure).

- [#1075](https://github.com/nmi-agro/fdm/pull/1075) [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad) Thanks [@SvenVw](https://github.com/SvenVw)! - Document the availability period of catalogue measures (`m_available_start`, `m_available_end`) in the database schema and the REST API endpoints.

- [#1035](https://github.com/nmi-agro/fdm/pull/1035) [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264) Thanks [@SvenVw](https://github.com/SvenVw)! - The tracing page is now the OpenTelemetry page and covers metrics: how to turn them on, their production settings, the metrics that are recorded, sending them to PostHog, and how to add a metric.

- [#1033](https://github.com/nmi-agro/fdm/pull/1033) [`5a32f19`](https://github.com/nmi-agro/fdm/commit/5a32f19cd597cb6b7a71121adcc1aeb3361df414) Thanks [@SvenVw](https://github.com/SvenVw)! - New page on tracing with OpenTelemetry, and the API reference of fdm-otel.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec) Thanks [@SvenVw](https://github.com/SvenVw)! - Document shared reports: the `recipient` role on a report in Authorization, received reports and farm groups in Organizations, the `report_sharing` and `report_unsharing` tables in the database schema, and the `409` when deleting a shared report through the REST API.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae) Thanks [@SvenVw](https://github.com/SvenVw)! - Document the report endpoints of the REST API, the report tables in the database schema and the excluded report operations of the MCP server.

- [#1077](https://github.com/nmi-agro/fdm/pull/1077) [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c) Thanks [@SvenVw](https://github.com/SvenVw)! - The database schema describes the mother's life number of an animal, its coat colour from the RVO reference list, and the arrival and departure methods that follow I&R; the local setup describes the I&R development mode of the animals import.

- [#1046](https://github.com/nmi-agro/fdm/pull/1046) [`9ba8366`](https://github.com/nmi-agro/fdm/commit/9ba83669ae857df46d066efd4001b4cdcb2da4e1) Thanks [@SvenVw](https://github.com/SvenVw)! - The soil analyses page explains that, per parameter, the zones sampled up to four years before the newest zone analysis with a value for that parameter are combined into the current soil data, instead of zones sampled within one month.
- Updated dependencies [[`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`7371de4`](https://github.com/nmi-agro/fdm/commit/7371de44ac9c05508bdfb04582a26ba2d12a9e0b)]:
  - @nmi-agro/fdm-otel@0.1.0

## 0.15.1

### Patch Changes

- [#988](https://github.com/nmi-agro/fdm/pull/988) [`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072) Thanks [@SvenVw](https://github.com/SvenVw)! - Document the provisional 2027 Dutch legal application norms and the `year=2027` option of the norm endpoints.

## 0.15.0

### Minor Changes

- [#878](https://github.com/nmi-agro/fdm/pull/878) [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Document the phosphate balance (`insights/balance/03-phosphate-balance.md`): the input, supply, removal and leaching, the phosphorus saturation degree and its field threshold, the long-term average balance, the projection with its sampling depth, the status assessment and the output. The database schema, cultivation and harvest pages describe the phosphate contents of the cultivation catalogue.

### Patch Changes

- [#916](https://github.com/nmi-agro/fdm/pull/916) [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1) Thanks [@SvenVw](https://github.com/SvenVw)! - List the new REST API endpoints, correct the calculation endpoints (GET requests, including the organic matter balance, norms and nutrient advice), and document the upload limits and the endpoints that count towards the NMI rate limit. Add fdm-storage and fdm-reports to the API reference.

- [#926](https://github.com/nmi-agro/fdm/pull/926) [`993c4dd`](https://github.com/nmi-agro/fdm/commit/993c4dd50c3eff32f01c1a3a3440ecc3b19feae3) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Describe Base UI instead of Radix UI as the component library behind the shadcn/ui components in the fdm-app introduction.

- [#975](https://github.com/nmi-agro/fdm/pull/975) [`be625c0`](https://github.com/nmi-agro/fdm/commit/be625c0934aca9c72c126bc461eaa793bbccc8ca) Thanks [@SvenVw](https://github.com/SvenVw)! - Describe `getFieldsForFarms` on the fields page, for reading the fields of several farms at once.

- [#952](https://github.com/nmi-agro/fdm/pull/952) [`3e30598`](https://github.com/nmi-agro/fdm/commit/3e30598e090fe52afcac52eb9951cd283d20c522) Thanks [@SvenVw](https://github.com/SvenVw)! - Correct the naming conventions page: fertilizer picking links a fertilizer to its catalogue entry and is not a lifecycle ending.

- [#937](https://github.com/nmi-agro/fdm/pull/937) [`104576e`](https://github.com/nmi-agro/fdm/commit/104576e826ff758b74250b3edb132204b557c6c5) Thanks [@SvenVw](https://github.com/SvenVw)! - A new "MCP server" section documents the MCP server for AI assistants: overview, tools with their annotations and rate buckets, client configurations, and local development and adding tools. The audit-channel section lists the `mcp` channel and the limits of audit coverage. The API reference now includes the fdm-api operations layer (`@nmi-agro/fdm-api/operations`), and the REST API limits page describes the write limit of 120 requests per minute and the new usage limits: at most 500 fields per farm and 10 new farms per user per 24 hours. The endpoints page lists the RVO fertilizer codes (`p_type_rvo`) with their Dutch names.

- [#951](https://github.com/nmi-agro/fdm/pull/951) [`e1d8e0c`](https://github.com/nmi-agro/fdm/commit/e1d8e0cda1ce0a21932f68a33dd3a0449d35bff2) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Document the nitrous oxide (N₂O) emission of the nitrogen balance (direct sources, emission factors, its place in the balance, CO₂-equivalent and output), describe the target of the surplus and why its values still apply now that the N₂O emission is subtracted, and correct the description of `m_cropresidue`: `true` means the crop residues are left on the field.

- [#973](https://github.com/nmi-agro/fdm/pull/973) [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - The local setup guide now requires Node.js 26 and installs pnpm with npm, because Node.js 26 no longer bundles Corepack.

- [#908](https://github.com/nmi-agro/fdm/pull/908) [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99) Thanks [@SvenVw](https://github.com/SvenVw)! - Document the sampling zone of soil analyses and how the current soil data combines sampling zones, and list the current soil data endpoints in the REST API reference.

- [#982](https://github.com/nmi-agro/fdm/pull/982) [`8a35089`](https://github.com/nmi-agro/fdm/commit/8a35089906181bd1afc9ed0ca621d959ceb8ee73) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix the type check of the documentation site: drop the deprecated `baseUrl` option inherited from the Docusaurus base config, add the missing React type definitions and include the site in `pnpm check-types`.

## 0.14.1

### Patch Changes

- [#836](https://github.com/nmi-agro/fdm/pull/836) [`722b9c8`](https://github.com/nmi-agro/fdm/commit/722b9c8fc44a744bfafb7605f22fca69b5e81969) Thanks [@SvenVw](https://github.com/SvenVw)! - Add docs about connecting to KvK

- [#887](https://github.com/nmi-agro/fdm/pull/887) [`4bbebb3`](https://github.com/nmi-agro/fdm/commit/4bbebb3ccf1f6269a562165f901e69b277584887) Thanks [@SvenVw](https://github.com/SvenVw)! - Restore the full API reference. After TypeDoc switched to `NodeNext` module resolution, the package entry points could not resolve their re-exports, so most functions and types were missing from the Reference section. The API reference build now fails on type errors instead of silently leaving out symbols it cannot resolve.

- [#868](https://github.com/nmi-agro/fdm/pull/868) [`4f209c9`](https://github.com/nmi-agro/fdm/commit/4f209c969a41b26a67411a8ffc7ab342f244e196) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Corrected the displayed units and names of several soil parameters to match the NMI parameter definitions: `a_c_of` is now shown in g C/kg and `a_n_rt` in mg N/kg, `a_mg_co` uses the same "mmol+/kg" notation as `a_ca_co` and `a_k_co`, and these three exchangeable cations are now labelled "uitwisselbaar" instead of "totale bodemvoorraad". The input range for `a_ca_co_po` is limited to 1–100 %. Bulk density is documented in g/cm³ throughout the calculator.

- [#864](https://github.com/nmi-agro/fdm/pull/864) [`658e02e`](https://github.com/nmi-agro/fdm/commit/658e02ebb07ed7b99857afb308e19ca81a96d733) Thanks [@SvenVw](https://github.com/SvenVw)! - Describe how the period-based nitrogen usage norm for temporary grassland (`Tijdelijk grasland`) and the sowing-date rule for grass for industrial processing (`Gras voor industriële verwerking`) are applied in the 2025 and 2026 nitrogen usage norm documentation. State that the 2026 grassland renewal and destruction reductions apply only on sand and loess. List consumption and seed potato grow-out with haulm destruction after 15 August (`loofvernietiging na 15 augustus`) as not implemented.

## 0.14.0

### Minor Changes

- [#735](https://github.com/nmi-agro/fdm/pull/735) [`69ba843`](https://github.com/nmi-agro/fdm/commit/69ba843bf4a8b1747972b05736194abb9ee54804) Thanks [@SvenVw](https://github.com/SvenVw)! - Add more information about how the fdm data schema works and can be expanded

- [#753](https://github.com/nmi-agro/fdm/pull/753) [`46f75be`](https://github.com/nmi-agro/fdm/commit/46f75be1e49db2a84a3e9f6543fed569cbade4f2) Thanks [@SvenVw](https://github.com/SvenVw)! - Update 2025 and 2026 Dutch nitrogen usage norm (`stikstofgebruiksruimte`) documentation:

  - Document per-teelt accumulation and volgteelt rules per RVO Tabel 2.
  - Document footnote 7a green manure conditions and footnote 2/6 maize exclusions.
  - Document hoofdgewas definition (longest presence in 15 May – 15 July window).
  - Document intentional crop code mappings (quinoa to spinach volgteelt, grass catch crops to grass seed rows, nature/fallow to 0 kg N/ha).
  - Add explicit out-of-scope / not-yet-implemented section covering yield-based norm increases (stikstofdifferentiatie / art. 28c Urm Tabel 1a), French-fry potatoes on clay (Tabel 2a), grass seed with fodder cut, grass seed stubble destruction (footnote 7b), mixed cropping/undersowing, fixed farm norm (footnote 9), and two-year winter crop budget splits (footnote 5/18).

- [#753](https://github.com/nmi-agro/fdm/pull/753) [`63e93f9`](https://github.com/nmi-agro/fdm/commit/63e93f9504cab01560ff7d5f2aa9e1bbd81e8a9c) Thanks [@SvenVw](https://github.com/SvenVw)! - Add documentation about the 2026 fertilizer application norms in the Netherlands and extend the 2025 documentation about catch crops and winter crops

## 0.13.1

### Patch Changes

- [#693](https://github.com/nmi-agro/fdm/pull/693) [`4670727`](https://github.com/nmi-agro/fdm/commit/4670727b0c0f2a32b3c4e577acb119e9fe9651a0) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate to TypeScript V7. However keep TypeScript V6 for typedoc as V7 does not expose the API that typedocs needs (will probably be included in TypeScript V7.1).

- [#660](https://github.com/nmi-agro/fdm/pull/660) [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate for linting and formatting from Biome to oxlint and oxfmt

## 0.13.0

### Minor Changes

- [#636](https://github.com/nmi-agro/fdm/pull/636) [`98e0127`](https://github.com/nmi-agro/fdm/commit/98e0127bd3f02e193ad57a1cfef18fc10df40c67) Thanks [@SvenVw](https://github.com/SvenVw)! - Add section about setting up certificates for signing in with Microsoft

## 0.12.0

### Minor Changes

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`8f1bb7d`](https://github.com/nmi-agro/fdm/commit/8f1bb7d4e31d4030fe8b237870362513dee01531) Thanks [@SvenVw](https://github.com/SvenVw)! - Add REST API documentation section

  Introduces `docs/rest-api/` in `fdm-docs` covering the contract baseline for the new FDM public REST API:
  - **Overview** — target audience (first-party automation, trusted partners, public integrations), compatibility policy (no `/v1`, follows `fdm-core`), FDM-native field names, and the existing internal routes that remain unchanged.
  - **Authentication** — user-owned API keys, `X-API-Key` and `Authorization: Bearer` header support, ambiguity rejection when both headers are present, key lifecycle (active/revoked/expired), rotation guidance, and leaked-key incident response.
  - **Authorization** — effective access model (API key inherits owning user's FDM access), role-based permissions (`owner`/`advisor`/`researcher`), organization-membership access path, membership-removal behaviour, and `audit_channel` tagging.
  - **Limits & Pagination** — 5 MB JSON body limit, 10,000-coordinate GeoJSON limit, per-key rate limits (120 general / 30 write / 10 calculation requests per minute), and offset-based pagination with defaults (limit 50, max 200).
  - **Errors** — RFC 7807 Problem Details format, full error catalog (400–500), and examples for validation, not-found, and internal-error responses.
  - **Endpoints** — endpoint tables with `fdm-core` mappings and example requests/responses for farms, fields, cultivations, soil analyses, and calculation endpoints.
  - **Delete Semantics** — hard-delete behavior and exact cascade chains for `removeFarm`, `removeField`, `removeCultivation`, and `removeSoilAnalysis`, sourced directly from `fdm-core` implementation.

## 0.11.1

### Patch Changes

- [#557](https://github.com/nmi-agro/fdm/pull/557) [`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b) Thanks [@SvenVw](https://github.com/SvenVw)! - Bump to TypeScript V6

## 0.11.0

### Minor Changes

- [#374](https://github.com/nmi-agro/fdm/pull/374) [`81dd1b6`](https://github.com/nmi-agro/fdm/commit/81dd1b684fb10f188ebfb7aa769c4027c69f991f) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the reference for fdm-rvo

- [#534](https://github.com/nmi-agro/fdm/pull/534) [`2c9d6e9`](https://github.com/nmi-agro/fdm/commit/2c9d6e9fea5a2eabab44ca4bf67951825a3b6aa5) Thanks [@SvenVw](https://github.com/SvenVw)! - Add documentation section for `fdm-agents`, covering the Gerrit fertilizer application planner agent: architecture (Reasoner-Verifier), usage examples, planning strategies, security model, and future expansion plans.

### Patch Changes

- [#535](https://github.com/nmi-agro/fdm/pull/535) [`6b00be9`](https://github.com/nmi-agro/fdm/commit/6b00be9c0999b3510a3af86b64d2002ee66ecc1b) Thanks [@SvenVw](https://github.com/SvenVw)! - Set minimum node.js version to v24

## 0.10.0

### Minor Changes

- [#470](https://github.com/nmi-agro/fdm/pull/470) [`70f85ae`](https://github.com/nmi-agro/fdm/commit/70f85aee2792d004e001bf4e71718042b548036c) Thanks [@SvenVw](https://github.com/SvenVw)! - Add invitations to the page about Authorization

### Patch Changes

- [#474](https://github.com/nmi-agro/fdm/pull/474) [`5579ab3`](https://github.com/nmi-agro/fdm/commit/5579ab3674d963e194aa8295b706266f591cbb45) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate organization from `SvenVw` to `nmi-agro`

## 0.9.1

### Patch Changes

- [#415](https://github.com/nmi-agro/fdm/pull/415) [`3675792`](https://github.com/nmi-agro/fdm/commit/36757922dd4e71d4767defd906d2a986757d09f5) Thanks [@SvenVw](https://github.com/SvenVw)! - Updated 2025 nitrogen usage norm documentation to include grassland renewal and destruction reduction rules.

## 0.9.0

### Minor Changes

- ec38fe3: Add an page to core concepts about how harvests work in FDM
- b79086d: Add explanation of how the calculation for nitrate leaching works
- 1da9360: Extend the pages about core-concepts of FDM, update schema description and reorganize the docs
- 86c958a: Add page about the calculation of the organic matter balance

### Patch Changes

- 887ead3: Upgrade to Node.js v24

## 0.8.0

### Minor Changes

- 6ee8422: Update and extend the documentation for 2025 Dutch Fertilizer Application Norms, e.g. explaining how filling is calculated

## 0.7.0

### Minor Changes

- 9cf8827: Update the explanation of how mineralization is calculated in the nitrogen balance: use default values instead of MINIP calculations.
- eb59f37: Update the nitrogen balance description to reflect replacing "volatilization" with "emission".

## 0.6.1

### Patch Changes

- 07392e0: Fix broken link to documentation website at July 2025 Release Notes blog post

## 0.6.0

### Minor Changes

- f78d85e: Add explanation of how Dutch legal norms are calculated with fdm-calculator

### Patch Changes

- db5e7fe: Update dependencies

## 0.5.0

### Minor Changes

- bfcd788: Update database tables description to be up-to-date with the definitions in `fdm-core`
- c865f44: Add documentation explaining ammonia-emission calculation in the nitrogen-balance section.

### Patch Changes

- 14e57e6: Update to react 19

## 0.4.0

### Minor Changes

- 6305c52: Add documentation for nitrogen balance calculation

## 0.3.0

### Minor Changes

- e1fa278: Add autogenerated reference documentation for `fdm-core`, `fdm-data` and `fdm-calculator` based on TypeDoc to the documentation
- e1fa278: Revised the documentation, made it up to date and included complete description of database tables

## 0.2.2

### Patch Changes

- Replace ESLint with Biome and format the code accordingly

## 0.2.1

### Patch Changes

- Rename to `@nmi-agro/fdm-docs` to be consistent in naming with the other packages
- Use the same version for `vite`, `typescript` and `dotenvx` across packages and update those to the latest version

## 0.2.0

### Minor Changes

- Restructure the docs and add a getting started guide

## 0.1.4

### Patch Changes

- 7edc605: Upgrade to docusaurus v3.6 and enable docusaurus/faster

## 0.1.3

### Patch Changes

- 6694029: Upgrade `pnpm` to 9.14.2

## 0.1.2

### Patch Changes

- b357b4c: Trigger test and publish for fdm-docs only if change is made in fdm-docs

## 0.1.1

### Patch Changes

- Fix deployment to GitHub Pages

## 0.1.0

### Minor Changes

- Setup a documentation website for fdm
