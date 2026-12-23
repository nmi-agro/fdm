# @nmi-agro/fdm-rvo

## 0.8.0

### Minor Changes

- [#1077](https://github.com/nmi-agro/fdm/pull/1077) [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c) Thanks [@SvenVw](https://github.com/SvenVw)! - Import animals from the identification and registration of animals (I&R) at RVO. `fetchRvoAnimals` requests the cattle, sheep, goats and horses of a farm's UBNs for a year, reports its progress per step and animal (`onProgress`) and can be stopped (`signal`), `toRvoImportAnimals` turns each stay into an animal record with its arrival and departure method and its coat colour as an RVO code (`toCoatColor`), `compareAnimals` matches them with the farm's animals by life number and links counted animals without one, and `resolveAnimalImportChoices` and `applyRvoAnimalImport` save the choices in one transaction. A new herd from the import gets a short name for its category (`getDefaultHerdName` from `@nmi-agro/fdm-data`), such as "Melkkoeien" instead of the full RVO label. `generateAuthUrl` takes the services to request (`RVO_ANIMAL_SERVICES` for I&R), `createRvoAbaClient` logs in with an I&R account on the acceptance environment for development, and `isRvoPermissionDeniedError` recognises a missing machtiging at I&R. Requires `@nmi-agro/rvo-connector` 2.5.0, which adds the I&R requests.

### Patch Changes

- Updated dependencies [[`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47), [`6178520`](https://github.com/nmi-agro/fdm/commit/61785201468a701627911a1b0dd0dcef573b7102), [`435e62e`](https://github.com/nmi-agro/fdm/commit/435e62e410c6d391d695f91d2e0cab6515dac324), [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558), [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a), [`af1b4b1`](https://github.com/nmi-agro/fdm/commit/af1b4b1984138d0fc7d7afd47bd012f43d09cd05), [`ad0c7e7`](https://github.com/nmi-agro/fdm/commit/ad0c7e73d769f8cfb0233bb8c2aa8bb590869de6), [`465977d`](https://github.com/nmi-agro/fdm/commit/465977d08e4c75ea40c952ed00370ef127ba6510), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`419ab7c`](https://github.com/nmi-agro/fdm/commit/419ab7ca7d25c745d1c7ae74871b726f5e225112), [`585e5e2`](https://github.com/nmi-agro/fdm/commit/585e5e2967368ed2f1029b5f91c253d278d1e2ff), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad), [`e4494f4`](https://github.com/nmi-agro/fdm/commit/e4494f4345a445df07652ffd9c3d36e00ff30a68), [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a), [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264), [`dd804a7`](https://github.com/nmi-agro/fdm/commit/dd804a76f6744c936ce00f539f774ac148c2b71d), [`53532db`](https://github.com/nmi-agro/fdm/commit/53532db7898566cb12b5f2805d3f91f6ad30c25d), [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec), [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`786e8ef`](https://github.com/nmi-agro/fdm/commit/786e8ef9bf60212059833ebcdc539a46862fdb3b), [`de57bd0`](https://github.com/nmi-agro/fdm/commit/de57bd0c90137b8ab979f91f7bbe4420a3496261)]:
  - @nmi-agro/fdm-core@0.42.0
  - @nmi-agro/fdm-data@0.27.0

## 0.7.2

### Patch Changes

- [#1048](https://github.com/nmi-agro/fdm/pull/1048) [`02eedb8`](https://github.com/nmi-agro/fdm/commit/02eedb80f5e4f8c8fe59e787bdbe90e53ac12a30) Thanks [@SvenVw](https://github.com/SvenVw)! - Use `@nmi-agro/rvo-connector` 2.4.2, which sends EDI-Crop requests to RVO's new hosts (`edicrop-s.rvo.nl` in production, `edicrop-s-acc.rvo.nl` in acceptance). RVO switched off the old URLs after 1 December 2026, so requesting fields from RVO failed with `fetch failed`.

## 0.7.1

### Patch Changes

- Updated dependencies [[`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb)]:
  - @nmi-agro/fdm-core@0.41.0

## 0.7.0

### Minor Changes

- [#916](https://github.com/nmi-agro/fdm/pull/916) [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `applyRvoImport`, which saves a reviewed field import (fields to add, update and remove) in one transaction, and the building blocks of a two-step import: `reviewShapefileImport` (reads a shapefile export and compares it with a farm), `compareShapefileFields` (with the buffer strip estimate for shapefiles), `getAllowedImportActions`, `getReviewHash`, `getImportItemValues` and `resolveImportChoices`, which turns one action per item with optional per-field values into the changes to save. `processRvoImport` now uses the same code: `UPDATE_FROM_REMOTE` only changes the values that differ or are missing locally, `CLOSE_LOCAL` only sets the end date, and a new field without buffer strip information is not a buffer strip. It returns the created, updated, closed and removed fields and throws `ImportChoiceError` when an action does not fit the status of its item. Each review status has one action that changes nothing: `KEEP_LOCAL` for items with a local field and `IGNORE` for new fields from RVO. `processRvoImport` follows the same rule, so `IGNORE` for an item with a local field now throws `ImportChoiceError`; use `KEEP_LOCAL` or `NO_ACTION` instead.

- [#973](https://github.com/nmi-agro/fdm/pull/973) [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Require Node.js 26 or higher (`engines.node` is now `>=26.0.0`) and build for the `node26` target.

### Patch Changes

- Updated dependencies [[`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018), [`2b531e7`](https://github.com/nmi-agro/fdm/commit/2b531e7314856701cf8b4117da44a3e21d562636), [`9a8d4e0`](https://github.com/nmi-agro/fdm/commit/9a8d4e0fa0af4567ecb0fbed6d270ebb178a9941), [`104576e`](https://github.com/nmi-agro/fdm/commit/104576e826ff758b74250b3edb132204b557c6c5), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`865695a`](https://github.com/nmi-agro/fdm/commit/865695a5b240ccd3806ecb91276653cbc75610df), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd), [`06b5af6`](https://github.com/nmi-agro/fdm/commit/06b5af679259944b36df57734bb4a8e18ef0aa5d), [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99), [`2c9cc22`](https://github.com/nmi-agro/fdm/commit/2c9cc22ce8043d60dc8bd8c36d569bef18af52af)]:
  - @nmi-agro/fdm-core@0.40.0

## 0.6.3

### Patch Changes

- Updated dependencies [[`cc8a891`](https://github.com/nmi-agro/fdm/commit/cc8a89101cb6a573a3822be02ced6d17224d54fa), [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f), [`cf1fb25`](https://github.com/nmi-agro/fdm/commit/cf1fb25994f3d8485410e826fc4220143acd4050), [`4f209c9`](https://github.com/nmi-agro/fdm/commit/4f209c969a41b26a67411a8ffc7ab342f244e196), [`0e9b593`](https://github.com/nmi-agro/fdm/commit/0e9b593b0080553b243d23f68bf56d972d651eda), [`b8d12f1`](https://github.com/nmi-agro/fdm/commit/b8d12f19fd2c7cb859ed500dd01115e24a8b5ebc)]:
  - @nmi-agro/fdm-core@0.39.0

## 0.6.2

### Patch Changes

- [#852](https://github.com/nmi-agro/fdm/pull/852) [`f33e384`](https://github.com/nmi-agro/fdm/commit/f33e3847dd0e5b5222bfa9e8767cbf61f7e48fff) Thanks [@SvenVw](https://github.com/SvenVw)! - Compare field start and end dates, and the start of the import year, as calendar dates in Europe/Amsterdam, consistent with how fdm-core returns `b_end`. An RVO end date on 1 January now matches a local field that ends on 31 December.
- Updated dependencies [[`702c643`](https://github.com/nmi-agro/fdm/commit/702c643678d15caae37cffd7a1497c0ce73954ad)]:
  - @nmi-agro/fdm-core@0.38.1

## 0.6.1

### Patch Changes

- [#848](https://github.com/nmi-agro/fdm/pull/848) [`3ec0953`](https://github.com/nmi-agro/fdm/commit/3ec0953a87fcc2615e58f0c127b109ecacc18f7a) Thanks [@SvenVw](https://github.com/SvenVw)! - Support requesting RVO fields for the authenticated company itself:

  - `fetchRvoFields`: the `kvkNumber` parameter is now optional. Omit it when a farmer requests the fields of their own farm; RVO then derives the farm from the eHerkenning identity. Pass it only when requesting data on behalf of another farm with a machtiging, as it is sent to RVO as `ThirdPartyFarmID`.
  - `isRvoPermissionDeniedError`: recognises the `EDI009` (Toegang geweigerd) SOAP fault, which RVO returns with HTTP status 500 and which `@nmi-agro/rvo-connector` 2.4.0 throws as `RvoSoapFaultError`.
  - Add `getRvoErrorDetails`, which returns the HTTP status, EDI-Crop error code and a short description of an RVO client error, without the raw response body.
  - Upgrade `@nmi-agro/rvo-connector` to 2.4.0.

## 0.6.0

### Minor Changes

- [#821](https://github.com/nmi-agro/fdm/pull/821) [`13aa9d6`](https://github.com/nmi-agro/fdm/commit/13aa9d63dea0ebbffba2613379b372d9b963894d) Thanks [@SvenVw](https://github.com/SvenVw)! - Upgrade `@nmi-agro/rvo-connector` to `^2.3.0` and add an optional `logXml` parameter to `createRvoClient` (`none`, `request`, `response` or `both`; default `none`) to log the SOAP XML exchanged with RVO. Logged XML can contain farm data, so only enable it temporarily for debugging.

## 0.5.0

### Minor Changes

- [#803](https://github.com/nmi-agro/fdm/pull/803) [`54fe321`](https://github.com/nmi-agro/fdm/commit/54fe321c5e2299684311d2ae07f1a1da86831c3a) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixed the case when a Shapefile does not have an ending date for a field, yet it defines a start date. Before this change, if a matched FDM field had an end date that is before the Shapefile start date, for example, this would cause `updateField` thus the whole import to fail.

### Patch Changes

- Updated dependencies [[`ac78820`](https://github.com/nmi-agro/fdm/commit/ac7882026875aad8147b7a03ad094a36fa02fe52), [`4eb2599`](https://github.com/nmi-agro/fdm/commit/4eb25999b4eaab2fed1079eb9c59dee7d2e82b7a)]:
  - @nmi-agro/fdm-core@0.38.0

## 0.4.0

### Minor Changes

- [#730](https://github.com/nmi-agro/fdm/pull/730) [`d51f9e5`](https://github.com/nmi-agro/fdm/commit/d51f9e515ee0015696edfc9ae39aa5c63c5f79c6) Thanks [@SvenVw](https://github.com/SvenVw)! - Add isRvoPermissionDeniedError to separate permission errors and server errors

### Patch Changes

- Updated dependencies [[`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf), [`0b481fb`](https://github.com/nmi-agro/fdm/commit/0b481fb25ff5a66bfeed2461dc1a2620287a5ff9), [`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf), [`da715c6`](https://github.com/nmi-agro/fdm/commit/da715c6e142a35c8a4b5d0ffe47fc18e2df84cc1)]:
  - @nmi-agro/fdm-core@0.37.0

## 0.3.2

### Patch Changes

- [#693](https://github.com/nmi-agro/fdm/pull/693) [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate to TypeScript V7

- [#660](https://github.com/nmi-agro/fdm/pull/660) [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate for linting and formatting from Biome to oxlint and oxfmt

- Updated dependencies [[`af8cf53`](https://github.com/nmi-agro/fdm/commit/af8cf53a82a2c3525c56977f2746c742d04cfdb7), [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6), [`bb689c9`](https://github.com/nmi-agro/fdm/commit/bb689c922ed81bd90f8b26dfb18313f655a69cad), [`5bdd718`](https://github.com/nmi-agro/fdm/commit/5bdd718665ff0e549d12aeefc8e99ad6e7add5d8), [`def7e8f`](https://github.com/nmi-agro/fdm/commit/def7e8f6b378cf7b9dfd89ac15e630116cd113be), [`5aa2d57`](https://github.com/nmi-agro/fdm/commit/5aa2d57759cbae2e44b56f88f961f58cb8146a3a), [`c2cdeb0`](https://github.com/nmi-agro/fdm/commit/c2cdeb02703a94409106fa0c54c97e26471aa46f), [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad)]:
  - @nmi-agro/fdm-core@0.36.0

## 0.3.1

### Patch Changes

- Updated dependencies [[`845197e`](https://github.com/nmi-agro/fdm/commit/845197e28776b331f6d44e0eb64dc144e786f8f3)]:
  - @nmi-agro/fdm-core@0.35.0

## 0.3.0

### Minor Changes

- [#644](https://github.com/nmi-agro/fdm/pull/644) [`1e74b1a`](https://github.com/nmi-agro/fdm/commit/1e74b1ac76a0eec217020459a473c2449bb29da3) Thanks [@SvenVw](https://github.com/SvenVw)! - Add function `validateShapefileYear` to check whether has no fields with a starting date greater than selected year

### Patch Changes

- [#634](https://github.com/nmi-agro/fdm/pull/634) [`afdd78f`](https://github.com/nmi-agro/fdm/commit/afdd78f16fad2aef17e03e4eace48628ef7a2d51) Thanks [@SvenVw](https://github.com/SvenVw)! - Resolve all TypeScript errors in `fdm-app`, making it fully type-safe. Includes `MultiPolygon` support in `fdm-core` schema types and geometry fixes in `fdm-rvo`.

- Updated dependencies [[`98e0127`](https://github.com/nmi-agro/fdm/commit/98e0127bd3f02e193ad57a1cfef18fc10df40c67), [`afdd78f`](https://github.com/nmi-agro/fdm/commit/afdd78f16fad2aef17e03e4eace48628ef7a2d51), [`98edeca`](https://github.com/nmi-agro/fdm/commit/98edecaebdd50ae8f0e26980cc2fc9c642e3cad9)]:
  - @nmi-agro/fdm-core@0.34.0

## 0.2.3

### Patch Changes

- Updated dependencies [[`8e454a3`](https://github.com/nmi-agro/fdm/commit/8e454a3d9af12a66b7f13ae0dd7d5e72c2d0a857), [`df22bcb`](https://github.com/nmi-agro/fdm/commit/df22bcb2516cfb04cfe97ab6f490e9a003a67ff5), [`c30057e`](https://github.com/nmi-agro/fdm/commit/c30057ea07f4646bd588d93a1eba894733076dae), [`e12afe4`](https://github.com/nmi-agro/fdm/commit/e12afe49ad898412dfe12f487b6a4ca46c57c66f)]:
  - @nmi-agro/fdm-core@0.33.0

## 0.2.2

### Patch Changes

- [#557](https://github.com/nmi-agro/fdm/pull/557) [`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b) Thanks [@SvenVw](https://github.com/SvenVw)! - Bump to TypeScript V6

- [#559](https://github.com/nmi-agro/fdm/pull/559) [`1d8bbf1`](https://github.com/nmi-agro/fdm/commit/1d8bbf18f00b237dfd99272b9a0662d352d27d53) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate from rollup to tsdown

- Updated dependencies [[`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b), [`e396027`](https://github.com/nmi-agro/fdm/commit/e396027e4422b0dbb402ed7d965d155c7c79424c), [`3ce3f81`](https://github.com/nmi-agro/fdm/commit/3ce3f81256b84d1311b1ffda2eeabd9785f48964), [`b278794`](https://github.com/nmi-agro/fdm/commit/b278794c06af35ce5996965f6bfa020332e6270f), [`7d01bfc`](https://github.com/nmi-agro/fdm/commit/7d01bfcebb3e17dfa16217d462012976dff034d9), [`1d8bbf1`](https://github.com/nmi-agro/fdm/commit/1d8bbf18f00b237dfd99272b9a0662d352d27d53)]:
  - @nmi-agro/fdm-core@0.32.0

## 0.2.1

### Patch Changes

- [#564](https://github.com/nmi-agro/fdm/pull/564) [`585a38a`](https://github.com/nmi-agro/fdm/commit/585a38a9df86ba0e2b8b6a20ac1e3acaff077efd) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix `exchangeToken` to return `tokenResponse.access_token` (was returning `unknown` via the wrong camelCase property)

## 0.2.0

### Minor Changes

- [#374](https://github.com/nmi-agro/fdm/pull/374) [`b57842f`](https://github.com/nmi-agro/fdm/commit/b57842f9c8217867057a76c8c10766048bf1e6a2) Thanks [@SvenVw](https://github.com/SvenVw)! - Initial version of `fdm-rvo` that provides the logic for fdm-app to connect to RVO and sync fields with fdm-core

### Patch Changes

- Updated dependencies [[`ae7d3c9`](https://github.com/nmi-agro/fdm/commit/ae7d3c98be19fb2cd3abf8b5de37f0e5312fd557), [`69122ba`](https://github.com/nmi-agro/fdm/commit/69122ba66cdb6eb791e0fb51acd0f042d8ac7a71), [`0f359ad`](https://github.com/nmi-agro/fdm/commit/0f359adc81efdac957fadab687ac1d61c8ddfc05), [`6b00be9`](https://github.com/nmi-agro/fdm/commit/6b00be9c0999b3510a3af86b64d2002ee66ecc1b), [`21ef50a`](https://github.com/nmi-agro/fdm/commit/21ef50aa3c9e2b59366b1d27183cf9306c8dbe33), [`2fb53de`](https://github.com/nmi-agro/fdm/commit/2fb53dee72bee18b6db11de2939699e2d567f336)]:
  - @nmi-agro/fdm-core@0.31.0
