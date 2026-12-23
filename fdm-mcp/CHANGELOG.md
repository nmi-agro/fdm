# @nmi-agro/fdm-mcp

## 0.2.0

### Minor Changes

- [#1035](https://github.com/nmi-agro/fdm/pull/1035) [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264) Thanks [@SvenVw](https://github.com/SvenVw)! - The MCP server can send OpenTelemetry metrics to the sink set in `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`, including the duration of each tool call per tool and outcome (`fdm.tool.duration`), rate-limited calls included.

- [#1033](https://github.com/nmi-agro/fdm/pull/1033) [`9f7c454`](https://github.com/nmi-agro/fdm/commit/9f7c4545a7bcf20f1a4281d6dcfcf18e5380a9aa) Thanks [@SvenVw](https://github.com/SvenVw)! - The MCP server can send OpenTelemetry traces over OTLP/HTTP (protobuf) to the sink set in `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`. Each request gets one trace with the tool, its outcome, the operation and its database queries. Buffered spans are sent on shutdown.

### Patch Changes

- [#1070](https://github.com/nmi-agro/fdm/pull/1070) [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558) Thanks [@SvenVw](https://github.com/SvenVw)! - The maximum number of database connections per instance can be set with `POSTGRES_POOL_MAX` (default 40; a value that is not a positive whole number keeps the default). Idle connections close after 30 seconds.

- [#1065](https://github.com/nmi-agro/fdm/pull/1065) [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a) Thanks [@SvenVw](https://github.com/SvenVw)! - The new drainage operations of the REST API are not available as tools yet; they are listed as excluded operations.

- [#1038](https://github.com/nmi-agro/fdm/pull/1038) [`5b87f18`](https://github.com/nmi-agro/fdm/commit/5b87f189f02ce728e631a9f984395100d43b0bd1) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Describe grazing in the nitrogen and organic matter balance tools: the supply by excreta of grazing animals, the removal by the grass they eat, the ammonia and nitrous oxide from grazing, the supply of effective organic matter by their dung, and the `grazing` information of a field result.

- [#1075](https://github.com/nmi-agro/fdm/pull/1075) [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad) Thanks [@SvenVw](https://github.com/SvenVw)! - The `search_measure_catalogue` tool describes the new `year` filter and the availability period of a measure.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae) Thanks [@SvenVw](https://github.com/SvenVw)! - Exclude the renamed report operations of the REST API from the tools, with a reason; reports become tools together with sharing reports over the API.
- Updated dependencies [[`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47), [`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47), [`a538305`](https://github.com/nmi-agro/fdm/commit/a538305a1991b89a301e4f9c95eaa0255c177859), [`6178520`](https://github.com/nmi-agro/fdm/commit/61785201468a701627911a1b0dd0dcef573b7102), [`435e62e`](https://github.com/nmi-agro/fdm/commit/435e62e410c6d391d695f91d2e0cab6515dac324), [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558), [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558), [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a), [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a), [`af1b4b1`](https://github.com/nmi-agro/fdm/commit/af1b4b1984138d0fc7d7afd47bd012f43d09cd05), [`465977d`](https://github.com/nmi-agro/fdm/commit/465977d08e4c75ea40c952ed00370ef127ba6510), [`475592f`](https://github.com/nmi-agro/fdm/commit/475592f9549d7d7e9fa295764c9191b69a15d11d), [`601871d`](https://github.com/nmi-agro/fdm/commit/601871ddea744f17120a07088f32773a8d3a698b), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`419ab7c`](https://github.com/nmi-agro/fdm/commit/419ab7ca7d25c745d1c7ae74871b726f5e225112), [`585e5e2`](https://github.com/nmi-agro/fdm/commit/585e5e2967368ed2f1029b5f91c253d278d1e2ff), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e4494f4`](https://github.com/nmi-agro/fdm/commit/e4494f4345a445df07652ffd9c3d36e00ff30a68), [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a), [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`9f7c454`](https://github.com/nmi-agro/fdm/commit/9f7c4545a7bcf20f1a4281d6dcfcf18e5380a9aa), [`dd804a7`](https://github.com/nmi-agro/fdm/commit/dd804a76f6744c936ce00f539f774ac148c2b71d), [`7371de4`](https://github.com/nmi-agro/fdm/commit/7371de44ac9c05508bdfb04582a26ba2d12a9e0b), [`53532db`](https://github.com/nmi-agro/fdm/commit/53532db7898566cb12b5f2805d3f91f6ad30c25d), [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec), [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec), [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae), [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`786e8ef`](https://github.com/nmi-agro/fdm/commit/786e8ef9bf60212059833ebcdc539a46862fdb3b), [`786e8ef`](https://github.com/nmi-agro/fdm/commit/786e8ef9bf60212059833ebcdc539a46862fdb3b), [`de57bd0`](https://github.com/nmi-agro/fdm/commit/de57bd0c90137b8ab979f91f7bbe4420a3496261)]:
  - @nmi-agro/fdm-api@0.6.0
  - @nmi-agro/fdm-core@0.42.0
  - @nmi-agro/fdm-otel@0.1.0

## 0.1.5

### Patch Changes

- [#1051](https://github.com/nmi-agro/fdm/pull/1051) [`71572a0`](https://github.com/nmi-agro/fdm/commit/71572a0039a680f35601472877ab810ce1013d1a) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix the Docker build failing on fresh `@nmi-agro/*` releases: the image now keeps the release-age exclusions from the workspace settings and installs the pnpm version pinned in `packageManager`.
- Updated dependencies [[`71572a0`](https://github.com/nmi-agro/fdm/commit/71572a0039a680f35601472877ab810ce1013d1a)]:
  - @nmi-agro/fdm-api@0.5.4

## 0.1.4

### Patch Changes

- Updated dependencies []:
  - @nmi-agro/fdm-api@0.5.3

## 0.1.3

### Patch Changes

- Updated dependencies [[`6a442ff`](https://github.com/nmi-agro/fdm/commit/6a442fffd0fa5a104a46b7566f5bd53908ddd659)]:
  - @nmi-agro/fdm-core@0.41.1
  - @nmi-agro/fdm-api@0.5.2

## 0.1.2

### Patch Changes

- [#993](https://github.com/nmi-agro/fdm/pull/993) [`6eb7c85`](https://github.com/nmi-agro/fdm/commit/6eb7c8545ae9573ad0a6124797e7c1caef47e972) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix the PostHog MCP analytics. The server reads `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST`, with `PUBLIC_POSTHOG_KEY` and `PUBLIC_POSTHOG_HOST` still accepted as fallbacks (an empty value counts as unset, and `docker-compose.yml` passes both names to the container); without a host the analytics go to the EU region (`https://eu.i.posthog.com`). `@posthog/mcp` and `posthog-node` are pinned to exact versions (1.6.0 and 6.0.4), so tool calls keep reporting the model and conversation that an assistant passes with them.
- Updated dependencies [[`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb)]:
  - @nmi-agro/fdm-core@0.41.0
  - @nmi-agro/fdm-api@0.5.1

## 0.1.1

### Patch Changes

- [#988](https://github.com/nmi-agro/fdm/pull/988) [`5b6d4bb`](https://github.com/nmi-agro/fdm/commit/5b6d4bb24257b4b67f132113f929f18cdbd110e5) Thanks [@SvenVw](https://github.com/SvenVw)! - The `get_fertilization_norms` tool accepts `year` 2027 (provisional norms, with the 2026 rules). Without `year` it uses the current calendar year instead of always 2026. The tool description and the server instructions now tell the model to pass the year the user asks about, to ask when the year is unclear, and to say which year the norms are for.
- Updated dependencies [[`33b59b0`](https://github.com/nmi-agro/fdm/commit/33b59b0c7e3b61cc061fe69eb9f5369be0e8d072)]:
  - @nmi-agro/fdm-api@0.5.0

## 0.1.0

### Minor Changes

- [#937](https://github.com/nmi-agro/fdm/pull/937) [`c85ca11`](https://github.com/nmi-agro/fdm/commit/c85ca1110a131eefb35e9c3d1b130bfb4f441666) Thanks [@SvenVw](https://github.com/SvenVw)! - New package: a Model Context Protocol (MCP) server for AI assistants, run as its own service. It serves stateless Streamable HTTP at `/mcp`, authenticates with the same API keys as the REST API (`X-API-Key` or `Authorization: Bearer`, with a `WWW-Authenticate` challenge on 401), records changes in the audit log with channel `mcp`, and shares the per-key rate limits of the REST API. A client that tries OAuth sign-in, which the server does not support yet, gets a message that tells the user to connect with an API key. It checks the API key before it reads a request body, counts every non-tool message of a batch in the general rate limit, and waits for running requests on shutdown. Tools run the fdm-api operations, with annotations (updates and deletes are marked destructive), output schemas, cursor paging and errors the model can act on. It also offers resource templates for farms and fields, server instructions (including not to estimate or make up data, to confirm values the user did not give before saving them, and never to invent field boundaries), and optional PostHog MCP analytics that never send tool arguments, results or error messages (the assistant's stated intent is sent as free text). It offers about 65 tools for farms, farm groups, fields, cultivations, harvests, fertilizers and their applications, soil analyses and soil data, measures, organic certifications, derogations, grazing intentions, catalogue search and calculations (nitrogen and organic matter balances, fertilization norms, doses, nutrient advice and soil quality indicators). Related operations share one tool with a scope argument, for example a field or a farm. Every REST operation is covered by a tool or listed as a deliberate exclusion with a reason, and a test enforces this.

- The `calculate_nitrogen_balance` tool now returns the direct nitrous oxide (N₂O) emission of the nitrogen balance, `emission.nitrous_oxide` in kg N/ha with its CO₂-equivalent. Its description says that the N₂O emission is part of the balance and the nitrate leaching is not.

### Patch Changes

- [#976](https://github.com/nmi-agro/fdm/pull/976) [`d9e06e8`](https://github.com/nmi-agro/fdm/commit/d9e06e82607e4fbfedf5cc64049b728de3bfe736) Thanks [@SvenVw](https://github.com/SvenVw)! - Stop installing git in the Docker base image. No dependency is fetched from a git repository anymore, so git only made the image build larger and slower. The Docker image builds again: `pnpm deploy` stopped because the build scripts of the bundled fdm-api were not allowed.

  An empty `SENTRY_RELEASE` now counts as unset, so Sentry events use the package version instead of an empty release.

- [#973](https://github.com/nmi-agro/fdm/pull/973) [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Run on Node.js 26: the Docker image now uses `node:26-alpine`, `engines.node` is `>=26.0.0` and the build targets `node26`.

- [#967](https://github.com/nmi-agro/fdm/pull/967) [`08fe4a4`](https://github.com/nmi-agro/fdm/commit/08fe4a48a82db4d4c77001412d6380335aa60636) Thanks [@SvenVw](https://github.com/SvenVw)! - Update `posthog-node` to version 6. Analytics events are now sent to the PostHog capture v1 endpoints, so a reverse proxy in front of PostHog must forward `/i/v1/analytics/events` and `/i/v1/ai/events`.
- Updated dependencies [[`79bac8e`](https://github.com/nmi-agro/fdm/commit/79bac8e7cf053a81b3632c0b6d9c56b24a0f75c8), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`e954d38`](https://github.com/nmi-agro/fdm/commit/e954d388808119903d92e5210b60df7cec6ab0bb), [`2b531e7`](https://github.com/nmi-agro/fdm/commit/2b531e7314856701cf8b4117da44a3e21d562636), [`d9e06e8`](https://github.com/nmi-agro/fdm/commit/d9e06e82607e4fbfedf5cc64049b728de3bfe736), [`767bdbf`](https://github.com/nmi-agro/fdm/commit/767bdbf19ab1084c29bb2aed2be8a7f46b9ab77d), [`9a8d4e0`](https://github.com/nmi-agro/fdm/commit/9a8d4e0fa0af4567ecb0fbed6d270ebb178a9941), [`104576e`](https://github.com/nmi-agro/fdm/commit/104576e826ff758b74250b3edb132204b557c6c5), [`104576e`](https://github.com/nmi-agro/fdm/commit/104576e826ff758b74250b3edb132204b557c6c5), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`865695a`](https://github.com/nmi-agro/fdm/commit/865695a5b240ccd3806ecb91276653cbc75610df), [`e1d8e0c`](https://github.com/nmi-agro/fdm/commit/e1d8e0cda1ce0a21932f68a33dd3a0449d35bff2), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`06b5af6`](https://github.com/nmi-agro/fdm/commit/06b5af679259944b36df57734bb4a8e18ef0aa5d), [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99), [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99), [`2c9cc22`](https://github.com/nmi-agro/fdm/commit/2c9cc22ce8043d60dc8bd8c36d569bef18af52af)]:
  - @nmi-agro/fdm-api@0.4.0
  - @nmi-agro/fdm-core@0.40.0
