# @nmi-agro/fdm-api

## 0.6.0

### Minor Changes

- [#1065](https://github.com/nmi-agro/fdm/pull/1065) [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the Drainage endpoints: list, create, get, update, replace and delete the drainage of a field (`/fields/{b_id}/drainages`, `/drainages/{b_id_drain}`, `/drainages/{b_id_drain}/replace`), list the drainages of a farm (`/farms/{b_id_farm}/drainages`), and list, create, update and delete level settings (`/drainages/{b_id_drain}/levels`, `/drainage-levels/{b_id_drain_level}`), flushings (`/drainages/{b_id_drain}/flushings`, `/drainage-flushings/{b_id_drain_flushing}`) and onderbemaling statuses (`/fields/{b_id}/subpolder-statuses`, `/subpolder-statuses/{b_id_subpolder}`). A change that breaks a rule of the data model returns `422 Unprocessable Entity`.

  The `Location` header of a new measure now includes the base path the API runs under, as it already did for fertilizers.

- [#1019](https://github.com/nmi-agro/fdm/pull/1019) [`475592f`](https://github.com/nmi-agro/fdm/commit/475592f9549d7d7e9fa295764c9191b69a15d11d) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Document the grazing terms in the nitrogen balance responses: `supply.grazing`, `removal.grazing`, `emission.ammonia.grazing` and `emission.nitrous_oxide.grazing` per field, with the contribution per grazing, and their weighted averages for a farm. A field result also documents `balance.grazing`: the skipped grazings, grass-check warnings and defaults used.

- [#1027](https://github.com/nmi-agro/fdm/pull/1027) [`601871d`](https://github.com/nmi-agro/fdm/commit/601871ddea744f17120a07088f32773a8d3a698b) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Document the grazing supply in the organic matter balance responses: `supply.grazing` per field, with the effective organic matter of the urine and dung of grazing animals per grazing, and `balance.grazing` with the skipped grazings and the defaults used.

- [#1075](https://github.com/nmi-agro/fdm/pull/1075) [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad) Thanks [@SvenVw](https://github.com/SvenVw)! - Catalogue measures return `m_available_start` and `m_available_end`, the period in which the measure is available. `GET /farms/{b_id_farm}/catalogues/measure/items` takes an optional four-digit `year` to list only the measures available in that year. Creating a measure, or changing its start date, returns `422 Unprocessable Entity` when the measure is not available on the start date. The measure options of a field (`GET /fields/{b_id}/measures/catalogue`) leave out measures that are not available in the `year`.

- [#1035](https://github.com/nmi-agro/fdm/pull/1035) [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264) Thanks [@SvenVw](https://github.com/SvenVw)! - The API can send OpenTelemetry metrics to the sink set in `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`: the duration of each request per route, the number of database queries per request, and the duration of each operation per outcome (`fdm.operation.duration`), without principal or farm.

- [#1033](https://github.com/nmi-agro/fdm/pull/1033) [`9f7c454`](https://github.com/nmi-agro/fdm/commit/9f7c4545a7bcf20f1a4281d6dcfcf18e5380a9aa) Thanks [@SvenVw](https://github.com/SvenVw)! - The API can send OpenTelemetry traces over OTLP/HTTP (protobuf) to the sink set in `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`. Each request gets one trace with its route, the principal (also as `posthogDistinctId` on every span, for PostHog), the operation and farm, and its database queries; every operation runs in a span of its own. `requestTelemetry()` returns the middleware for other services that host the operations.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae) Thanks [@SvenVw](https://github.com/SvenVw)! - Breaking: the fertilizer plan endpoints become report endpoints. `GET` and `POST /farms/{b_id_farm}/reports` list (filtered by `year` and `type`) and generate reports, and `GET /reports/{b_id_report}`, `.../pdf` and `DELETE` return, download and delete one. The new `GET /reports/{b_id_report}/json` downloads the content of a report as JSON. Generating takes `{ "b_report_type": "fertilizer_plan", "b_report_year": 2026 }`, for a year from 2020 up to and including next year (other years return 400), and responses use `b_id_report`, `b_report_type`, `b_report_year`, `b_report_date` and `b_report_schema_version`. The `/fertilizer-plans` paths are removed.

### Patch Changes

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47) Thanks [@SvenVw](https://github.com/SvenVw)! - Accepting an invitation for a farm role that the organization no longer accepts returns `422 Unprocessable Entity` instead of a server error.

- [#1082](https://github.com/nmi-agro/fdm/pull/1082) [`a538305`](https://github.com/nmi-agro/fdm/commit/a538305a1991b89a301e4f9c95eaa0255c177859) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - The area-weighted farm scores of the indicator endpoints document the new `index` per indicator: the score without the adopted measures, over the same fields as the score. It is absent when one of those fields has no index.

  `POST /farms/{b_id_farm}/reports` accepts the report type `bbwp` (the BedrijfsBodemWaterPlan) and returns 503 when the indicator scores the report needs are temporarily unavailable. Like the other farm-wide calculations, it now returns 422 for a farm with more fields than the API supports, for every report type. The BBWP gets its own logo and default cover; set `FDM_REPORT_COVER_BBWP` (optional) to replace it, as `FDM_REPORT_COVER` does for the fertilizer plan.

- [#1070](https://github.com/nmi-agro/fdm/pull/1070) [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558) Thanks [@SvenVw](https://github.com/SvenVw)! - The maximum number of database connections per instance can be set with `POSTGRES_POOL_MAX` (default 40; a value that is not a positive whole number keeps the default). Idle connections close after 30 seconds.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec) Thanks [@SvenVw](https://github.com/SvenVw)! - `DELETE /reports/{b_id_report}` returns `409` for a report that the farm owner shared with an organization, until the owner withdraws it. The calculations and indicators of a farm group leave out farms that only shared a report with the organization, as these have no data the organization may read.

- [#1046](https://github.com/nmi-agro/fdm/pull/1046) [`786e8ef`](https://github.com/nmi-agro/fdm/commit/786e8ef9bf60212059833ebcdc539a46862fdb3b) Thanks [@SvenVw](https://github.com/SvenVw)! - `GET /fields/{b_id}/current-soil-data` and `GET /farms/{b_id_farm}/current-soil-data` now combine, per parameter, the sampling zones that were sampled up to four years before the newest zone analysis with a value for that parameter, instead of one month. Values of fields whose zones were sampled in different years can change, and their coverage warning can disappear when the combined zones cover at least 95% of the field.
- Updated dependencies [[`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47), [`387d4fc`](https://github.com/nmi-agro/fdm/commit/387d4fc4082db155dbc2e80e7247bd19527d6772), [`a538305`](https://github.com/nmi-agro/fdm/commit/a538305a1991b89a301e4f9c95eaa0255c177859), [`f6cb9bb`](https://github.com/nmi-agro/fdm/commit/f6cb9bb953fd0cf82eedb6d1b7f716915fdeab40), [`37cb7bb`](https://github.com/nmi-agro/fdm/commit/37cb7bb1fc338eef3a5e939d53655f084e738870), [`d4890cd`](https://github.com/nmi-agro/fdm/commit/d4890cd06bc5f4000464994bbccf70fb4ebf5e11), [`5005de1`](https://github.com/nmi-agro/fdm/commit/5005de1df2d4c8f16761175435bf77642ca7a8e0), [`0d23637`](https://github.com/nmi-agro/fdm/commit/0d236372ad905b6d87949a03b787f2f2520d4938), [`6178520`](https://github.com/nmi-agro/fdm/commit/61785201468a701627911a1b0dd0dcef573b7102), [`435e62e`](https://github.com/nmi-agro/fdm/commit/435e62e410c6d391d695f91d2e0cab6515dac324), [`435e62e`](https://github.com/nmi-agro/fdm/commit/435e62e410c6d391d695f91d2e0cab6515dac324), [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558), [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a), [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a), [`af1b4b1`](https://github.com/nmi-agro/fdm/commit/af1b4b1984138d0fc7d7afd47bd012f43d09cd05), [`ad0c7e7`](https://github.com/nmi-agro/fdm/commit/ad0c7e73d769f8cfb0233bb8c2aa8bb590869de6), [`9b17d28`](https://github.com/nmi-agro/fdm/commit/9b17d287b051abc89e8c86bd0a713e3c7c3a57d0), [`465977d`](https://github.com/nmi-agro/fdm/commit/465977d08e4c75ea40c952ed00370ef127ba6510), [`475592f`](https://github.com/nmi-agro/fdm/commit/475592f9549d7d7e9fa295764c9191b69a15d11d), [`601871d`](https://github.com/nmi-agro/fdm/commit/601871ddea744f17120a07088f32773a8d3a698b), [`2d4c2db`](https://github.com/nmi-agro/fdm/commit/2d4c2db928fdce2004de8d7527d7debff8311265), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`419ab7c`](https://github.com/nmi-agro/fdm/commit/419ab7ca7d25c745d1c7ae74871b726f5e225112), [`585e5e2`](https://github.com/nmi-agro/fdm/commit/585e5e2967368ed2f1029b5f91c253d278d1e2ff), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e4494f4`](https://github.com/nmi-agro/fdm/commit/e4494f4345a445df07652ffd9c3d36e00ff30a68), [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a), [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a), [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`dd804a7`](https://github.com/nmi-agro/fdm/commit/dd804a76f6744c936ce00f539f774ac148c2b71d), [`7371de4`](https://github.com/nmi-agro/fdm/commit/7371de44ac9c05508bdfb04582a26ba2d12a9e0b), [`53532db`](https://github.com/nmi-agro/fdm/commit/53532db7898566cb12b5f2805d3f91f6ad30c25d), [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec), [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae), [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`786e8ef`](https://github.com/nmi-agro/fdm/commit/786e8ef9bf60212059833ebcdc539a46862fdb3b), [`c403437`](https://github.com/nmi-agro/fdm/commit/c40343769a25986a31e0e5b3061c028c5269990b), [`de57bd0`](https://github.com/nmi-agro/fdm/commit/de57bd0c90137b8ab979f91f7bbe4420a3496261), [`2f02e84`](https://github.com/nmi-agro/fdm/commit/2f02e84e9e9be78fe9b1748d0dee97784bece81f)]:
  - @nmi-agro/fdm-core@0.42.0
  - @nmi-agro/fdm-calculator@0.23.0
  - @nmi-agro/fdm-reports@0.2.0
  - @nmi-agro/fdm-data@0.27.0
  - @nmi-agro/fdm-otel@0.1.0
  - @nmi-agro/fdm-rvo@0.8.0

## 0.5.4

### Patch Changes

- [#1051](https://github.com/nmi-agro/fdm/pull/1051) [`71572a0`](https://github.com/nmi-agro/fdm/commit/71572a0039a680f35601472877ab810ce1013d1a) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix the Docker build failing on fresh `@nmi-agro/*` releases: the image now keeps the release-age exclusions from the workspace settings and installs the pnpm version pinned in `packageManager`.

## 0.5.3

### Patch Changes

- Updated dependencies [[`02eedb8`](https://github.com/nmi-agro/fdm/commit/02eedb80f5e4f8c8fe59e787bdbe90e53ac12a30)]:
  - @nmi-agro/fdm-rvo@0.7.2

## 0.5.2

### Patch Changes

- Updated dependencies [[`6a442ff`](https://github.com/nmi-agro/fdm/commit/6a442fffd0fa5a104a46b7566f5bd53908ddd659), [`6a442ff`](https://github.com/nmi-agro/fdm/commit/6a442fffd0fa5a104a46b7566f5bd53908ddd659)]:
  - @nmi-agro/fdm-data@0.26.1
  - @nmi-agro/fdm-core@0.41.1
  - @nmi-agro/fdm-calculator@0.22.1
  - @nmi-agro/fdm-rvo@0.7.1

## 0.5.1

### Patch Changes

- Updated dependencies [[`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb), [`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb)]:
  - @nmi-agro/fdm-core@0.41.0
  - @nmi-agro/fdm-data@0.26.0
  - @nmi-agro/fdm-calculator@0.22.1
  - @nmi-agro/fdm-reports@0.1.2
  - @nmi-agro/fdm-rvo@0.7.1

## 0.5.0

### Minor Changes

- [#988](https://github.com/nmi-agro/fdm/pull/988) [`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072) Thanks [@SvenVw](https://github.com/SvenVw)! - The norm endpoints (`/farms/{b_id_farm}/calculations/norms` and `/fields/{b_id}/calculations/norms`) accept `year=2027`. The 2027 norms are provisional: they use the 2026 rules until the official 2027 tables are published. Each year now gets the norm functions of that year from the calculator, instead of every year other than 2025 falling back to the 2026 functions.

  Without `year`, the endpoints now use the current calendar year instead of always 2026. When the current year has no norms yet, they answer `400` with a message listing the supported years.

### Patch Changes

- Updated dependencies [[`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072), [`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072)]:
  - @nmi-agro/fdm-calculator@0.22.0
  - @nmi-agro/fdm-reports@0.1.1

## 0.4.0

### Minor Changes

- [#736](https://github.com/nmi-agro/fdm/pull/736) [`79bac8e`](https://github.com/nmi-agro/fdm/commit/79bac8e7cf053a81b3632c0b6d9c56b24a0f75c8) Thanks [@SvenVw](https://github.com/SvenVw)! - Creating a farm also enables the RVO animal category catalogue (`rvo`), next to the fertilizer, cultivation and measure catalogues, so the new farm can add herds.

- [#916](https://github.com/nmi-agro/fdm/pull/916) [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1) Thanks [@SvenVw](https://github.com/SvenVw)! - Add endpoints for the farm data features of the web app: custom fertilizers (`POST /farms/{b_id_farm}/fertilizers/custom`, `PATCH /fertilizers/{p_id}`), lists per farm of fertilizer applications, harvests, measures and current soil data, nutrient advice per farm and per field, harvest parameters of a cultivation, farm invitations of the key owner, soil condition score (BCS) parameters, photos and annotations (photos only for an analysis with at least one visual score), importing soil analyses from lab report PDFs in two steps (compare and apply) and keeping the report, a two-step field import from an RVO shapefile, fertilizer plans, and balances, indicators and measures of a farm group or an organization, for all farms together and per farm. Current soil data includes the calculated nitrogen supplying capacity when no analysis has it. Upload endpoints accept `multipart/form-data` with a size limit per endpoint, and a write request without a body needs no `Content-Type`. `createFdmApi` accepts a `storage` and `reportBranding`.

  The standalone fdm-api service needs new configuration for these endpoints. Without it, the endpoints that need a setting below return 503:

  - `GCS_BUCKET_NAME`: the bucket for uploaded and generated files. Use the same bucket as fdm-app, so files are shared between both.
  - `GOOGLE_APPLICATION_CREDENTIALS`, `GCS_SERVICE_ACCOUNT_EMAIL` or `GCS_SERVICE_ACCOUNT_KEY` (optional): credentials for the bucket, as in fdm-app. Without them, Application Default Credentials are used.
  - `NMI_API_KEY`: needed for the nutrient advice, reading lab reports, the fertilizer plans and the soil estimates of new fields after an import.
  - `FDM_REPORT_LOGO`, `FDM_REPORT_LOGO_INVERTED` and `FDM_REPORT_COVER` (optional): paths to the logo, the logo for dark backgrounds and the cover image (PNG or JPEG) of the fertilizer plan, to replace the default images. The files must be available in the fdm-api container. Without them, the plan shows the same logo and cover as fdm-app; the fdm-api image contains these images.

- [#976](https://github.com/nmi-agro/fdm/pull/976) [`d9e06e8`](https://github.com/nmi-agro/fdm/commit/d9e06e82607e4fbfedf5cc64049b728de3bfe736) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `GET /health`, a liveness check for container healthchecks. It needs no API key, does not touch the database and returns `{"status":"ok"}`. The healthcheck of fdm-api in `docker-compose.yml` already called this path, so the container is now reported as healthy instead of unhealthy.

  Stop installing git in the Docker base image. No dependency is fetched from a git repository anymore, so git only made the image build larger and slower.

  An empty `SENTRY_RELEASE` now counts as unset, so Sentry events use the package version instead of an empty release.

- [#937](https://github.com/nmi-agro/fdm/pull/937) [`104576e`](https://github.com/nmi-agro/fdm/commit/104576e826ff758b74250b3edb132204b557c6c5) Thanks [@SvenVw](https://github.com/SvenVw)! - The logic of the JSON endpoints now lives in a shared operations layer, published as `@nmi-agro/fdm-api/operations`, so other services can run the same operations with the same validation, permissions and errors. File downloads and uploads, imports, invitations and fertilizer plans keep their logic in their route handlers. Every route in the OpenAPI document now has an `operationId`. The package also exports `createApiKeyAuth` (with options for the audit channel and a `WWW-Authenticate` challenge), `consumeRateLimit`, `classifyError`, `createErrorHandler`, `createNotFoundHandler` and `defaultServices`. The error helpers accept a log prefix for services other than the REST API.

  The write rate limit is raised from 30 to 120 requests per minute per API key, so that AI assistants and integrations can enter data in larger batches. New usage limits prevent misuse of the API: a farm can have at most 500 fields (adding more fields fails with 422, and farm-level lists, calculations and field imports of a larger farm fail with 422), and a user can create at most 10 farms per 24 hours across all their API keys (429 with `Retry-After`).

  Fixes found by checking real data against the documented schemas: `PATCH /fields/{b_id}` now returns the centroid, area and perimeter of the field; `GET /farms/{b_id_farm}/derogations` returns `b_id_farm` with each derogation, without the undocumented `created` and `updated`; the measure catalogue documents `m_summary`, `m_source_url` and `m_conflicts` as nullable and `m_stage_applicability` as `field` or `farm`. A second harvest of a crop that is harvested once now gives 409 instead of 500, and a field balance with incomplete soil data gives 422 naming the missing parameters instead of 500.

  Coded fields now list every code with the Dutch name the web app shows, so clients and AI assistants can map a user's words to the right code: the application method (`p_app_method`), the acquiring method of a field (`b_acquiring_method`), the source of a soil analysis (`a_source`), the soil type (`b_soiltype_agr`) and the groundwater class (`b_gwl_class`). Requests accept only these codes and answer an unknown code with 400 and the allowed values, instead of failing with 500. A client cannot choose the system-only source `nl-other-nmi`.

- [#951](https://github.com/nmi-agro/fdm/pull/951) [`e1d8e0c`](https://github.com/nmi-agro/fdm/commit/e1d8e0cda1ce0a21932f68a33dd3a0449d35bff2) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Describe the nitrous oxide (N₂O) emission in the OpenAPI schema of the nitrogen balance of a field, a farm and a group of farms: `emission.nitrous_oxide`, in kg N/ha, with its CO₂-equivalent. Only the direct emission is reported (fertilizers, crop residues and organic soils). The N₂O emission is now part of the balance and of the total emission, so the balance and the nitrate leaching become lower.

- [#908](https://github.com/nmi-agro/fdm/pull/908) [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99) Thanks [@SvenVw](https://github.com/SvenVw)! - Return and accept the sampling geometries of soil analyses (`b_sampling_geometry` and `b_sampling_geometry_zone`). **Breaking:** `GET /fields/{b_id}/current-soil-data` lists the contributing soil analyses per parameter in `sources`, with `is_aggregated`, `coverage` and `has_coverage_warning`, instead of a single `a_id`, `b_sampling_date`, `a_source`, `a_depth_upper` and `a_depth_lower` (each source now has its own depths). New endpoint `GET /fields/{b_id}/current-soil-data/zones` returns the current soil data per sampling zone. Sampling geometries that are empty, have a position outside WGS84, or have a sampling zone with an empty polygon or an unclosed ring or a ring of fewer than four positions are rejected with a 422.

### Patch Changes

- [#907](https://github.com/nmi-agro/fdm/pull/907) [`e954d38`](https://github.com/nmi-agro/fdm/commit/e954d388808119903d92e5210b60df7cec6ab0bb) Thanks [@SvenVw](https://github.com/SvenVw)! - Document every field and parameter in the OpenAPI specification, with units, allowed values and the meaning of `null`. The `Cultivation` schema now documents `b_lu_croprotation` and `b_lu_harvestable` with their actual string values instead of as booleans.

- [#982](https://github.com/nmi-agro/fdm/pull/982) [`767bdbf`](https://github.com/nmi-agro/fdm/commit/767bdbf19ab1084c29bb2aed2be8a7f46b9ab77d) Thanks [@SvenVw](https://github.com/SvenVw)! - Remove the "New" badge from the indicator and measure option endpoints that were added in 0.3.0: `GET /fields/{b_id}/indicators`, `GET /farms/{b_id_farm}/indicators` and `GET /fields/{b_id}/measures/catalogue`.

- [#973](https://github.com/nmi-agro/fdm/pull/973) [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Run on Node.js 26: the Docker image now uses `node:26-alpine`, `engines.node` is `>=26.0.0` and the build targets `node26`.

- [#927](https://github.com/nmi-agro/fdm/pull/927) [`2c9cc22`](https://github.com/nmi-agro/fdm/commit/2c9cc22ce8043d60dc8bd8c36d569bef18af52af) Thanks [@SvenVw](https://github.com/SvenVw)! - Update `@hookform/resolvers` to v7 and `postgres` to v4.
- Updated dependencies [[`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`7ff6748`](https://github.com/nmi-agro/fdm/commit/7ff67483a033d2b92f4015d8eaa630490cbb885e), [`7ff6748`](https://github.com/nmi-agro/fdm/commit/7ff67483a033d2b92f4015d8eaa630490cbb885e), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`e33bc95`](https://github.com/nmi-agro/fdm/commit/e33bc95a03a642c9c348289810db6bd22f135732), [`55ae6ba`](https://github.com/nmi-agro/fdm/commit/55ae6ba549684808aa83aba0ea0f446c82fad64b), [`2b531e7`](https://github.com/nmi-agro/fdm/commit/2b531e7314856701cf8b4117da44a3e21d562636), [`466047e`](https://github.com/nmi-agro/fdm/commit/466047e621fa28f294124d25b8e8db0549cbbe9a), [`fd9d527`](https://github.com/nmi-agro/fdm/commit/fd9d527a438690728dc2331230a45ec181bef400), [`9a8d4e0`](https://github.com/nmi-agro/fdm/commit/9a8d4e0fa0af4567ecb0fbed6d270ebb178a9941), [`104576e`](https://github.com/nmi-agro/fdm/commit/104576e826ff758b74250b3edb132204b557c6c5), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`865695a`](https://github.com/nmi-agro/fdm/commit/865695a5b240ccd3806ecb91276653cbc75610df), [`e1d8e0c`](https://github.com/nmi-agro/fdm/commit/e1d8e0cda1ce0a21932f68a33dd3a0449d35bff2), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`06b5af6`](https://github.com/nmi-agro/fdm/commit/06b5af679259944b36df57734bb4a8e18ef0aa5d), [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99), [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99), [`2c9cc22`](https://github.com/nmi-agro/fdm/commit/2c9cc22ce8043d60dc8bd8c36d569bef18af52af)]:
  - @nmi-agro/fdm-calculator@0.21.0
  - @nmi-agro/fdm-core@0.40.0
  - @nmi-agro/fdm-data@0.25.0
  - @nmi-agro/fdm-reports@0.1.0
  - @nmi-agro/fdm-rvo@0.7.0
  - @nmi-agro/fdm-storage@0.1.0

## 0.3.3

### Patch Changes

- [#958](https://github.com/nmi-agro/fdm/pull/958) [`284ba2f`](https://github.com/nmi-agro/fdm/commit/284ba2f56d43646de624f5de08bb8b646900abae) Thanks [@SvenVw](https://github.com/SvenVw)! - Fields without a main cultivation in the requested year get no indicator scores and no measure options. `GET /fields/{b_id}/indicators` and `GET /fields/{b_id}/measures/catalogue` return them with `is_excluded: true`, and both responses have a new `exclusion_reason` (`bufferstrip`, `nature`, `no_main_cultivation` or `null`).
- Updated dependencies [[`284ba2f`](https://github.com/nmi-agro/fdm/commit/284ba2f56d43646de624f5de08bb8b646900abae)]:
  - @nmi-agro/fdm-calculator@0.20.1

## 0.3.2

### Patch Changes

- [#933](https://github.com/nmi-agro/fdm/pull/933) [`e87b8c4`](https://github.com/nmi-agro/fdm/commit/e87b8c4a017f8ab07a14b935ead018ba0a7f47ac) Thanks [@SvenVw](https://github.com/SvenVw)! - Creating or updating a fertilizer application now requires `p_app_amount_display` to be greater than 0 (400 otherwise) and returns a 422 problem response when the amount, converted to kg/ha, is greater than 100,000 kg/ha. The `detail` names the maximum in the unit of the fertilizer. `PATCH /fertilizer-applications/{p_app_id}` without a new amount and without a new fertilizer keeps the stored amount.
- Updated dependencies [[`e87b8c4`](https://github.com/nmi-agro/fdm/commit/e87b8c4a017f8ab07a14b935ead018ba0a7f47ac)]:
  - @nmi-agro/fdm-core@0.39.2
  - @nmi-agro/fdm-calculator@0.20.0

## 0.3.1

### Patch Changes

- Updated dependencies [[`300a018`](https://github.com/nmi-agro/fdm/commit/300a0185e41d5cd2b47932d9a11f203f72e77cfb)]:
  - @nmi-agro/fdm-core@0.39.1
  - @nmi-agro/fdm-calculator@0.20.0

## 0.3.0

### Minor Changes

- [#829](https://github.com/nmi-agro/fdm/pull/829) [`641f7d7`](https://github.com/nmi-agro/fdm/commit/641f7d70815e82a4c3c70ee8de36823bdea7cb8a) Thanks [@SvenVw](https://github.com/SvenVw)! - Add a Changelog page to the API reference, shown directly below the introduction. It is written in `src/changelog.md`, which is copied to `dist` during the build, and lists notable API changes for API users.

- [#873](https://github.com/nmi-agro/fdm/pull/873) [`e4ac9ad`](https://github.com/nmi-agro/fdm/commit/e4ac9ad7d4d2efc0aa43e2595c3f9c3a75ff56ac) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Add the optional query parameter `effective_nitrogen` to `GET /farms/{b_id_farm}/calculations/nitrogen-balance` and `GET /fields/{b_id}/calculations/nitrogen-balance`. With `effective_nitrogen=true`, the nitrogen balance is calculated with effective nitrogen and MINIP mineralization, and the `target` is omitted from the response because it only applies to the balance with total nitrogen. The default remains the balance with total nitrogen.

- [#832](https://github.com/nmi-agro/fdm/pull/832) [`fd705d4`](https://github.com/nmi-agro/fdm/commit/fd705d46a9923b56a6b255300b44fc6ee587eea7) Thanks [@SvenVw](https://github.com/SvenVw)! - Add farm group endpoints: `GET`/`POST /organizations/{organization_id}/farm-groups`, `GET`/`PATCH`/`DELETE /farm-groups/{b_id_group}`, and `POST /farm-groups/{b_id_group}/farms` and `DELETE /farm-groups/{b_id_group}/farms/{b_id_farm}` to add farms and end their membership, and `PATCH /farm-groups/{b_id_group}/farms/{b_id_farm}/{b_group_joined}` to update the join date and/or end date of a period, and `DELETE /farm-groups/{b_id_group}/farms/{b_id_farm}/{b_group_joined}` to delete a period as if the farm never was part of the group in it. The optional dates `b_group_joined` and `b_group_leaved` set from and until when a farm is part of a group. `GET /farms` accepts a `b_id_group` query parameter.

- [#829](https://github.com/nmi-agro/fdm/pull/829) [`1821195`](https://github.com/nmi-agro/fdm/commit/1821195fa5fb7579b8cdfc82661a906dbf01f06b) Thanks [@SvenVw](https://github.com/SvenVw)! - Add read-only indicator endpoints: `GET /fields/{b_id}/indicators`, `GET /farms/{b_id_farm}/indicators` (area-weighted farm scores) and `GET /fields/{b_id}/measures/catalogue` (field measure options with applicability, predicted impacts and recommendations). These endpoints use a new `nmi` rate-limit bucket (10 requests per minute per key), counted instead of the `general` bucket. The API reference marks these operations with a "New" badge. When indicator results are unavailable, the endpoints return a generic 503; the underlying cause is logged server-side under the same `error_id` as the response.

- [#881](https://github.com/nmi-agro/fdm/pull/881) [`feeea94`](https://github.com/nmi-agro/fdm/commit/feeea943853f8ef0b36e10ef48de2a159fa63cb6) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Removed the /farms/{b_id_farm}/fertilizer-catalogue endpoint. Use /farms/{b_id_farm}/catalogues/fertilizer instead.

- [#881](https://github.com/nmi-agro/fdm/pull/881) [`0ae30e9`](https://github.com/nmi-agro/fdm/commit/0ae30e94aba841a757d402bbb92e5b10968d3e43) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Add read-only endpoints for the cultivation, fertilizer and field measure catalogues:

  - `GET /catalogues` lists the available catalogues and their `source` codes.
  - `GET /farms/{b_id_farm}/catalogues/{cultivation|fertilizer|measure}` lists the catalogues enabled on a farm.
  - `GET /farms/{b_id_farm}/catalogues/{cultivation|fertilizer|measure}/items` lists the items in the enabled catalogues, or in one catalogue with the optional `source` query parameter, paginated with `limit` and `offset`. Returns `404` when the catalogue is not enabled on the farm.

  `POST /farms` now enables the default catalogues (`baat` and the farm's own fertilizers, `brp` cultivations and `bln` field measures) and adds the catalogue fertilizers to the farm's fertilizer list, all in the same transaction as the farm itself. Farms created through the API can therefore be used for cultivations, fertilizer applications and measures right away.

### Patch Changes

- [#875](https://github.com/nmi-agro/fdm/pull/875) [`ab316a7`](https://github.com/nmi-agro/fdm/commit/ab316a75bba36d412fea4686a2214b65f6fb741e) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - `GET /fields/{b_id}/measures/catalogue` recommends at most one variant per measure (IDs that differ only in a trailing lowercase letter, such as `bln_BM56b` and `bln_BM56c`) and no variant when another variant of that measure is already adopted on the field. A variant that is not selectable (for example because it conflicts with an adopted measure) no longer hides a selectable variant of the same measure. The API reference and changelog describe this.

- [#870](https://github.com/nmi-agro/fdm/pull/870) [`fdad56f`](https://github.com/nmi-agro/fdm/commit/fdad56f8f24e47a68322272c0e201780dbd59a57) Thanks [@SvenVw](https://github.com/SvenVw)! - Remove the disabled, commented-out mineralization endpoints, which depended on calculator functions that no longer exist.
- Updated dependencies [[`2d9da29`](https://github.com/nmi-agro/fdm/commit/2d9da29dcf294ad8817ce8095fe02a178f49ea67), [`05fcc10`](https://github.com/nmi-agro/fdm/commit/05fcc106e6bf1c5018c436c0d33f296a75f137ba), [`cc8a891`](https://github.com/nmi-agro/fdm/commit/cc8a89101cb6a573a3822be02ced6d17224d54fa), [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f), [`cf1fb25`](https://github.com/nmi-agro/fdm/commit/cf1fb25994f3d8485410e826fc4220143acd4050), [`2e0ab65`](https://github.com/nmi-agro/fdm/commit/2e0ab65ac95fac055d38d494ee08aac366a11eeb), [`1970cef`](https://github.com/nmi-agro/fdm/commit/1970cef75abba6dd5c831a7a70b71c27d043689b), [`d8b1b60`](https://github.com/nmi-agro/fdm/commit/d8b1b602987a3d10448b94dbc3bd66805ef192bd), [`fdad56f`](https://github.com/nmi-agro/fdm/commit/fdad56f8f24e47a68322272c0e201780dbd59a57), [`8498cbc`](https://github.com/nmi-agro/fdm/commit/8498cbce7096b00e466225cbd8b9a2c57bb702e9), [`fa57acb`](https://github.com/nmi-agro/fdm/commit/fa57acb13cb01e8e896661d01cbe3099f150552e), [`4f209c9`](https://github.com/nmi-agro/fdm/commit/4f209c969a41b26a67411a8ffc7ab342f244e196), [`0e9b593`](https://github.com/nmi-agro/fdm/commit/0e9b593b0080553b243d23f68bf56d972d651eda), [`b8d12f1`](https://github.com/nmi-agro/fdm/commit/b8d12f19fd2c7cb859ed500dd01115e24a8b5ebc), [`f7c4ff2`](https://github.com/nmi-agro/fdm/commit/f7c4ff2f57048bb0d5e88a90c2e7d85294ab9d7b)]:
  - @nmi-agro/fdm-calculator@0.20.0
  - @nmi-agro/fdm-core@0.39.0

## 0.2.9

### Patch Changes

- [#852](https://github.com/nmi-agro/fdm/pull/852) [`83f37d5`](https://github.com/nmi-agro/fdm/commit/83f37d5594d6359c6f557a6f4f6456a2fe640148) Thanks [@SvenVw](https://github.com/SvenVw)! - Document that `b_end` and `m_end` are the last day a field is managed or a measure is applied (inclusive, Europe/Amsterdam), and that an end date on 1 January is returned as 31 December of the previous year.

  Dates in API responses are now serialised as their calendar date in Europe/Amsterdam instead of UTC, so a date stored at midnight in Europe/Amsterdam is no longer returned as the previous day. Updating a field without `b_end` now leaves its stored end date untouched.

- Updated dependencies [[`702c643`](https://github.com/nmi-agro/fdm/commit/702c643678d15caae37cffd7a1497c0ce73954ad)]:
  - @nmi-agro/fdm-core@0.38.1
  - @nmi-agro/fdm-calculator@0.19.3

## 0.2.8

### Patch Changes

- Updated dependencies [[`8cc7fb3`](https://github.com/nmi-agro/fdm/commit/8cc7fb3e92dc47d79d3f768de4e148c9f5346c59)]:
  - @nmi-agro/fdm-calculator@0.19.3

## 0.2.7

### Patch Changes

- Updated dependencies [[`7608c10`](https://github.com/nmi-agro/fdm/commit/7608c10a111481871140399a35f5e7f39bd4ecdf)]:
  - @nmi-agro/fdm-calculator@0.19.2

## 0.2.6

### Patch Changes

- Updated dependencies [[`ac78820`](https://github.com/nmi-agro/fdm/commit/ac7882026875aad8147b7a03ad094a36fa02fe52), [`4eb2599`](https://github.com/nmi-agro/fdm/commit/4eb25999b4eaab2fed1079eb9c59dee7d2e82b7a)]:
  - @nmi-agro/fdm-core@0.38.0
  - @nmi-agro/fdm-calculator@0.19.1

## 0.2.5

### Patch Changes

- Updated dependencies [[`e9da046`](https://github.com/nmi-agro/fdm/commit/e9da046dac5e807e04374cb9f9f2c757eff1ea5f), [`3e3230c`](https://github.com/nmi-agro/fdm/commit/3e3230cc91e57e2abc3e3df7081700391f58038b), [`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf), [`85457b3`](https://github.com/nmi-agro/fdm/commit/85457b3c39d1d4e729c89d8f7838854e4edc64d2), [`42beda5`](https://github.com/nmi-agro/fdm/commit/42beda51e13e28b4294c30a001646e17873e73be), [`0b481fb`](https://github.com/nmi-agro/fdm/commit/0b481fb25ff5a66bfeed2461dc1a2620287a5ff9), [`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf), [`da715c6`](https://github.com/nmi-agro/fdm/commit/da715c6e142a35c8a4b5d0ffe47fc18e2df84cc1), [`b1e8cfd`](https://github.com/nmi-agro/fdm/commit/b1e8cfda34f1f36c75460982ee4b977bc01ec5b0)]:
  - @nmi-agro/fdm-calculator@0.19.0
  - @nmi-agro/fdm-core@0.37.0

## 0.2.4

### Patch Changes

- [#693](https://github.com/nmi-agro/fdm/pull/693) [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate to TypeScript V7

- [#660](https://github.com/nmi-agro/fdm/pull/660) [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate for linting and formatting from Biome to oxlint and oxfmt

- Updated dependencies [[`f8ca5b6`](https://github.com/nmi-agro/fdm/commit/f8ca5b6fa0ef4ee109d919e4865e27e797299160), [`af8cf53`](https://github.com/nmi-agro/fdm/commit/af8cf53a82a2c3525c56977f2746c742d04cfdb7), [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6), [`9688dd1`](https://github.com/nmi-agro/fdm/commit/9688dd18bd247283d87f8b7d12a049291d5ffd9f), [`bb689c9`](https://github.com/nmi-agro/fdm/commit/bb689c922ed81bd90f8b26dfb18313f655a69cad), [`5bdd718`](https://github.com/nmi-agro/fdm/commit/5bdd718665ff0e549d12aeefc8e99ad6e7add5d8), [`def7e8f`](https://github.com/nmi-agro/fdm/commit/def7e8f6b378cf7b9dfd89ac15e630116cd113be), [`5aa2d57`](https://github.com/nmi-agro/fdm/commit/5aa2d57759cbae2e44b56f88f961f58cb8146a3a), [`130a468`](https://github.com/nmi-agro/fdm/commit/130a468f037f46466f116f1106a70399f3101fcb), [`94e073f`](https://github.com/nmi-agro/fdm/commit/94e073f935c05413f12cf37cadacdfec63ac8a6d), [`c2cdeb0`](https://github.com/nmi-agro/fdm/commit/c2cdeb02703a94409106fa0c54c97e26471aa46f), [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad), [`7a774d6`](https://github.com/nmi-agro/fdm/commit/7a774d604ed390c682672bf3afc6cf6d3f411027)]:
  - @nmi-agro/fdm-calculator@0.18.0
  - @nmi-agro/fdm-core@0.36.0

## 0.2.3

### Patch Changes

- Updated dependencies [[`845197e`](https://github.com/nmi-agro/fdm/commit/845197e28776b331f6d44e0eb64dc144e786f8f3)]:
  - @nmi-agro/fdm-core@0.35.0
  - @nmi-agro/fdm-calculator@0.17.1

## 0.2.2

### Patch Changes

- Updated dependencies [[`d4e5c73`](https://github.com/nmi-agro/fdm/commit/d4e5c73fad558934c30a1534972cd6118ff2886a)]:
  - @nmi-agro/fdm-calculator@0.17.0
  - @nmi-agro/fdm-core@0.34.1

## 0.2.1

### Patch Changes

- [#656](https://github.com/nmi-agro/fdm/pull/656) [`7957f3a`](https://github.com/nmi-agro/fdm/commit/7957f3a40a9c9fe582f40b686444f0bea92cd2f9) Thanks [@SvenVw](https://github.com/SvenVw)! - Return 404 for all paths that don't match a registered route, before authentication runs.

  Previously, requests to non-existent paths (e.g. from bot scanners hitting `/credentials.json`) would trigger the auth middleware — including a database lookup — and generate a `console.warn` log entry with `status=401`. Now a new `createPathExistenceGuard` middleware short-circuits these requests with a 404 RFC 9457 response and a `console.debug` log, with no auth DB lookup.

- Updated dependencies [[`98e0127`](https://github.com/nmi-agro/fdm/commit/98e0127bd3f02e193ad57a1cfef18fc10df40c67), [`afdd78f`](https://github.com/nmi-agro/fdm/commit/afdd78f16fad2aef17e03e4eace48628ef7a2d51), [`c07e18c`](https://github.com/nmi-agro/fdm/commit/c07e18c7bc178a7c052fcdde0db30a56d508587a), [`98edeca`](https://github.com/nmi-agro/fdm/commit/98edecaebdd50ae8f0e26980cc2fc9c642e3cad9), [`98edeca`](https://github.com/nmi-agro/fdm/commit/98edecaebdd50ae8f0e26980cc2fc9c642e3cad9)]:
  - @nmi-agro/fdm-core@0.34.0
  - @nmi-agro/fdm-calculator@0.16.0

## 0.2.0

### Minor Changes

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`d2ec5cb`](https://github.com/nmi-agro/fdm/commit/d2ec5cb5621a8de8ad00bde8afd437f84cc10ece) Thanks [@SvenVw](https://github.com/SvenVw)! - Add calculation endpoints for balances, norms, nutrient advice to fdm-api

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`14fa569`](https://github.com/nmi-agro/fdm/commit/14fa5694f0b18c917a98ac1f2ab1e8b151131372) Thanks [@SvenVw](https://github.com/SvenVw)! - Initial release

  A new package that hosts the FDM REST API. The Hono-based API is created via `createFdmApi(fdm, auth, config)` and can be mounted in any host application. Includes API key authentication, RFC 7807 error responses, request guards, per-key rate limiting, an OpenAPI 3.1 specification, and interactive API documentation.

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`06f8b12`](https://github.com/nmi-agro/fdm/commit/06f8b129d424d13c8f5e5b4fb226aa01ab6aa9a5) Thanks [@SvenVw](https://github.com/SvenVw)! - Expose all fdm-core domain functions as REST endpoints in fdm-api

### Patch Changes

- Updated dependencies [[`8e454a3`](https://github.com/nmi-agro/fdm/commit/8e454a3d9af12a66b7f13ae0dd7d5e72c2d0a857), [`df22bcb`](https://github.com/nmi-agro/fdm/commit/df22bcb2516cfb04cfe97ab6f490e9a003a67ff5), [`c09b5bf`](https://github.com/nmi-agro/fdm/commit/c09b5bf87af13c2b9cb6f1200c7e293492a12a8c), [`be2f3ae`](https://github.com/nmi-agro/fdm/commit/be2f3aebd1816b832d9915bf1b7f961b16f18585), [`c30057e`](https://github.com/nmi-agro/fdm/commit/c30057ea07f4646bd588d93a1eba894733076dae), [`f243894`](https://github.com/nmi-agro/fdm/commit/f243894ee8f0fe9e64d313d64a0008a7703c1f49), [`e12afe4`](https://github.com/nmi-agro/fdm/commit/e12afe49ad898412dfe12f487b6a4ca46c57c66f)]:
  - @nmi-agro/fdm-core@0.33.0
  - @nmi-agro/fdm-calculator@0.15.0
