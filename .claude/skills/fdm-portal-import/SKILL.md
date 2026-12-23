---
name: fdm-portal-import
description: Use when working on the fdm-portal-import package — the legacy portal farm import: looking up a legacy farm by email, fetching the export as a sequence of fdm-core calls, validating the steps against the FDM catalogues, running them with runImportSteps, the step and warning schemas, the error codes, or writing fdm-portal-import tests. Covers the data-minimisation rule (legacy farm ids and other unnecessary data never reach fdm-app, except in the helpdesk), the step status model, the single-transaction runner and the mocking pattern of its tests. Not for the fdm-core functions the steps call (see fdm-schema and the fdm-core conventions in AGENTS.md), the import screens in fdm-app (fdm-app-conventions), REST endpoints (fdm-api), or the fdm-rvo field import.
version: 1.13.0
user-invocable: true
argument-hint: "[explain|add-step|review|test] [target]"
license: MIT
---

`fdm-portal-import` moves a farm from the legacy portal into FDM. The legacy portal export service returns the farm as a **sequence of fdm-core function calls** ("steps") with a status and warnings per step. This package fetches that sequence, validates it against the FDM catalogues, lets fdm-app show it to the user, and runs the approved steps in fdm-core. It has no data logic of its own beyond that: the farm data model is fdm-core's.

**Scope.** This skill owns the package in `fdm-portal-import/`. The fdm-core functions that the steps call belong to the `fdm-schema` skill and the fdm-core rules in `AGENTS.md`; the import screens belong to `fdm-app-conventions`. See `.claude/skills/README.md`.

## The rule: legacy data stays out of fdm-app

The legacy farm belongs to the user's email address. fdm-app only needs what the user must review to import it. Everything else stays in this package or in the export service.

| Data | Reaches fdm-app? |
|---|---|
| Legacy farm id (`legacy_farm_id`, `LegacyFarmIdSchema`) | **Only the helpdesk** (the endpoints and screens for users with helpdesk access). The service's claim response holds it, but `FarmClaimSchema` strips it, so `claimLegacyFarmOfUser` never returns it. Never in the lookup summary, the export steps, loader data, the URL, a form field, logs or analytics. |
| Ids inside the steps (`b_id_farm_source`, `b_id_source`, `b_lu_id_source`, …) | Only as far as needed to link the steps of **one** export. They are obfuscated and differ between exports. Don't store them, don't show them, don't use them as a lasting reference. |
| Any other legacy identifier, internal code, user or account data | No. If an endpoint starts returning one, drop it in this package before fdm-app sees it, and tell the maintainers of the export service. |
| Email address | Server side only, taken from the signed-in user (`resolveUserEmailAddress`), never typed in by the user. Send it in the JSON POST body, never in a URL: URLs are logged. |
| ID token (`LEGACY_SERVICE_ID_TOKEN`, or the Cloud Run ID token that `authorized()` gets with `google-auth-library`) | Server side only. Never in client bundles, loader data or logs. |
| Advisor suggestions (`invitationSuggestions`) | Personal data. fdm-app passes only user suggestions on (email and role, `getPortalImportInvitations`), in the `done` event of the import, to offer them in the wizard's advisors step. The wizard keeps them in sessionStorage only until the invitations went out or the user skipped that step (`clearInvitations`); don't persist them anywhere else, and never send them to logs or analytics (counts only). The service doesn't export a claimed farm again, so they can't be fetched a second time: in another tab the advisors step says so and links to the access settings. |
| Advised farmers (`lookupAdvisedFarmersOfUser`) | Only the farmer's name, farm name, status, invitation date, the invitation-limit state (`can_invite`, `invite_limit`, `next_invite_at`) and an opaque `lookup_reference` (valid for one hour, only for that user). The id of the new FDM farm (`b_id_farm`) stays server side unless the user has access to that farm. No legacy id and no email address. fdm-app keeps the list in memory only (`app/store/advised-farmers.ts`), never in the browser's storage, and sends only counts to analytics. |
| Recipient address of an advisor request (`requestFarmerInvitationOfUser`) | **Server side only**: fdm-app sends the invitation email to it and never returns it to the client, logs or analytics. The advisor can't change it; a wrong address goes through the helpdesk. The `request_id` of the response stays server side too. |

Rules that follow:

- **Return the minimum.** Schemas for what fdm-app receives (`LegacyFarmSummarySchema`, the step schemas) list only the fields the screens need. A new field needs a reason; "the service already sends it" is not one. Zod objects strip unknown keys, so keep them non-`looseObject` unless a count may grow (see the `counts` of the summary).
- **Only the helpdesk gets legacy ids**, behind its own permission check, and through its own schemas (`legacyFarmRefShape` and the claim schemas), never through the import schemas.
- **Don't log or send** emails, response bodies, steps or error messages that contain them to logs, Sentry or analytics. Log the function name, outcome and error code only.
- **Import server-only.** fdm-app calls this package from `.server.ts` modules and loaders/actions, not from components.
- **This is a public repository**: tests and docs use synthetic data only (see `AGENTS.md`). No real farm, field or person, no real coordinates, no internal system names. Describe the legacy portal only as "the legacy portal".

## Flow

```
lookupLegacyFarmOfUser ─▶ importLegacyFarmOfUser ─▶ applyBrpCultivations ─▶ revalidateImportSteps ─▶ user review ─▶ runImportSteps ─▶ claimLegacyFarmOfUser
   POST /lookups              POST /farms/export        catalogue checks        (fdm-app)      one transaction     POST /farm-claims
   summary + counts           steps + warnings          + step linkage                         in fdm-core         after the commit
```

Every request goes through `authorized()` (`src/legacy-service-client.ts`): `LEGACY_SERVICE_ID_TOKEN` when set (local development against a deployed service), no token for a service on localhost, and otherwise a Cloud Run ID token for the origin of `LEGACY_SERVICE_BASE_URL` from the credentials of the environment (one cached `IdTokenClient` per audience). Tests stub the env or spy on `googleAuth.getIdTokenClient`, and call `resetIdTokenClients()`.

| Function | Does |
|---|---|
| `lookupLegacyFarmOfUser(fdm, principal_id)` / `lookupLegacyFarmByEmail(email)` | Summary of the legacy farm: name (`null` for the portal's default name `Farm 1`, which the user didn't choose), years, counts. `LegacyFarmNotFoundError` when there is none. |
| `importLegacyFarmOfUser(fdm, principal_id, options?)` | Fetches the export (`ExportFarmResponseSchema`): `stats`, `steps`, `invitationSuggestions`. `default_grazing_count` is the number of animals, according to the user, for the grazings without one. |
| `lacksOnlyGrazingCount(step)` | Whether a grazing is `invalid` only because it has no number of animals. fdm-app counts these in the check and asks the user once for the number; the import then exports the farm again with `default_grazing_count`. The service makes the herds, so the number can't be filled in here. |
| `applyBrpCultivations({ steps, crops, catalogue, calendar, isGrassland })` | Pure function (`src/brp-cultivations.ts`): replaces the legacy cultivations by the BRP crops, moves the harvests to them and reports grassland conflicts. See "BRP cultivations". |
| `revalidateImportSteps(fdm, principal_id, steps)` | Checks the steps against the FDM catalogues and links; marks steps `invalid` or `corrected` with a warning. Never throws for bad data, except `invalid_backend_response` when one of the four catalogue steps is missing or `invalid`. |
| `runImportSteps(fdm, principal_id, steps, onProgress?)` | Runs the `valid` and `corrected` steps in fdm-core in one transaction; `onProgress({ completed, total })` is called after each step that runs (imported or skipped), inside the transaction. |
| `claimLegacyFarmOfUser(fdm, principal_id, b_id_farm)` | Records at the service that the legacy farm was imported into `b_id_farm`, so later lookups return `already_imported`. Needs write access to the farm. Idempotent (`created: false` for an existing claim); `ClaimConflictError` (409, `claim_conflict`) when it is claimed for another farm. Call it after the import committed; fdm-app reports a failure but doesn't fail the import. |
| `lookupAdvisedFarmersOfUser(fdm, principal_id)` / `lookupAdvisedFarmersByEmail(email, principal_id)` | `POST /advisor-lookups`: the farmers whom the user advised in the legacy portal, with status `not_invited`, `invited` or `imported` (by this user). Advisors don't import; they invite. The service owns the invitation limits (per farm over all advisors: 1 per 7 days, 3 in total; 100 per advisor per 24 hours) and returns `can_invite`, `invite_limit` and `next_invite_at`; don't compute limits from `invited_at`. Farm names as in the lookup (`null` for `Farm 1`). |
| `requestFarmerInvitationOfUser(fdm, principal_id, lookup_reference)` | `POST /advisor-requests`: records the invitation before it is sent and returns `request_id` and the recipient address. `lookup_reference_expired` (404 from the service), `farmer_already_imported` (409) and `advisor_request_limited` (429 with the limit in its body; `AdvisorRequestLimitedError` with `limit` and `retry_at`), all status 400. A 429 without that body stays `too_many_requests`. |
| `releaseFarmerInvitationOfUser(fdm, principal_id, request_id)` | `POST /advisor-requests/release`: releases a request whose invitation could not be sent, within an hour, so it doesn't count toward the limits. `advisor_request_not_releasable` (404 from the service), status 400. |

The `…OfUser` variants look up the email address of the principal first (`getPrincipals`); organizations are refused (`OrganizationNotAllowedError`). The `…ByEmail` variants skip that lookup and trust the caller to pass an email address that was verified server side (for example in a helpdesk override); they are also what the tests call.

## Steps, status and warnings

A step is `{ functionName, status, warnings, arguments }`, one variant per fdm-core function (`ExportFarmStepSchema`, a discriminated union in `src/schemas.ts`). The catalogue steps (`enableCultivationCatalogue`, `enableFertilizerCatalogue`, `enableMeasureCatalogue`, `enableAnimalCategoryCatalogue`) take no arguments.

- `valid`: as is. `corrected`: the data was changed to make it valid, see `warnings`. `invalid`: could not be made valid; skipped on import.
- Arguments that are `null` "only when the step is invalid" are never `null` on a `valid` or `corrected` step. The runner fails on one that is (`required()`).
- Warnings are codes, not text. The list in the schema description is the contract; new codes can appear, so show an unknown code as is. A new code goes in that description.
- A step only gets worse: `invalid` outranks `corrected`, which outranks `valid` (`withIssue`). Validators return new objects and never mutate their input.

## Validation (`src/validation.ts`)

The validators are pure functions of `(steps, catalogue)`; `revalidateImportSteps` loads the catalogues and runs them. Order matters: the catalogue checks run first and `validateImportStepLinkage` runs **last**, so a step that failed a catalogue check invalidates the steps that belong to it. The linkage also runs once **before** `validateImportedMeasures`, so a measure of a missing, later or invalid field can't make another measure conflict; it is idempotent, so running it twice adds no warnings.

| Validator | Marks invalid / corrected, with warning |
|---|---|
| `validateImportedFarms` | a farm with the portal's default name `Farm 1` (ignoring case and whitespace): *corrected* to `Mijn Bedrijf`, `default_name_overridden` |
| `validateImportedFields` | a field of several separate parts (MultiPolygon), which fdm-core can't store: *corrected* to the largest part, `field_parts_dropped` |
| `validateImportedCultivations` | unknown catalogue code `unknown_cultivation`; end not after start (as `addCultivation` requires) `invalid_end_date`; a year outside `b_lu_ya` (checked without iterating over the period, so a very long period can't bypass it) `cultivation_not_valid_in_year` |
| `validateImportedHarvests` | a once-harvested cultivation with its own harvest step (not invalid, dated, after the cultivation; the last one counts) whose end date differs from the harvest date: *corrected* to the harvest date, `cultivation_ended_by_harvest`. A harvest dated before the start of its cultivation (any kind): invalid, `invalid_harvest_date`, and it doesn't count for the end date. Runs before `validateImportedCultivations`, so that one checks the years against that end date |
| `validateImportedFertilizerApplications` | unknown fertilizer `unknown_fertilizer`; amount (kg/ha, step `addFertilizerApplicationInKgHa`) missing, not finite or ≤ 0 `invalid_amount`; more than the fdm-core maximum: *corrected* to the maximum, `amount_too_high` |
| `validateImportedMeasures` | unknown measure `unknown_measure`; no start `missing_start_date`; end before start `invalid_end_date`; not available on any day of its period, such as a withdrawn measure: kept as is, without a warning (`runImportSteps` calls `addMeasure` with `allowUnavailable`; the measure stays visible as history and doesn't count in the scores); available for part of it: *corrected*, start and end clipped to the availability, `measure_time_period_clipped`; conflicts are checked on the clipped period: of conflicting catalogue measures that are both available, or the same measure twice, on the same field with overlapping periods, the one with the largest sum of base effects (`m_effect_size`) is kept, the first one on a tie; the others get `conflicting_measure`. As in fdm-core, an end date on 1 January counts as 31 December of the year before |
| `validateImportedHerds` | unknown category `unknown_cattle_type` |
| `validateImportedSoilAnalyses` | an NMI BodemSchat estimate (`a_source` `nl-other-nmi`) without `REQUIRED_ESTIMATE_SOIL_PARAMETERS` `missing_soil_parameter` |
| `validateImportStepLinkage` | a parent (farm, field, cultivation, herd) that is missing, later in the steps or invalid: the child becomes invalid, its parent id becomes `null` where the schema allows it (not the farm id of a field, derogation or herd, nor the herd id of `addAnimalsToHerd`/`removeAnimalsFromHerd`), and gets `unknown_*` / `invalid_*`. A grazing whose herd and field belong to different farms (fdm-core refuses it): invalid, `field_of_other_farm`, ids kept |
| `fillImportedHarvestDefaults` | not a check: a harvest parameter that is `null` gets the cultivation's default from the `brp` catalogue (`getDefaultsForHarvestParameters`, once per code). Status and warnings unchanged. Runs **after** the last linkage, so only harvests that will be imported (not invalid, with a valid cultivation) are filled; `runImportSteps` passes only the non-null parameters |

The new farm doesn't exist yet at validation time, so `revalidateImportSteps` reads the `baat` catalogue with `getFertilizersFromPublicCatalogues` of fdm-core, which needs no farm with the catalogue enabled. The other fdm-core fertilizer getters only return catalogues enabled on a farm of the principal.

## BRP cultivations (`src/brp-cultivations.ts`)

The cultivations of the legacy portal are never imported; they only tell which crop a harvest belongs to and which grassland a field had. The BRP main crop per field and year is the only source. fdm-app looks the crops up (`prepareImportSteps`, the NMI estimates of the field's location) and applies them **before** the validation, because the steps run in order and fdm-core refuses a grazing on a day without grassland, which rolls the whole import back.

- **Years**: those in which the field is in use between 15 May and 15 July (grassland: on any day), up to the calendar year. No BRP crop, an unknown code or a failed lookup leaves the year empty; never fall back on the legacy crop.
- **Periods**: consecutive years of a crop that is not harvested `once` are one cultivation, without an end date when it is the last one (unless the field ends or its code is discontinued). Start dates are the catalogue defaults, in the year before when after 15 July, also before the field starts.
- **No overlap**: a multi-year crop ends before the next crop starts, and a crop after a `once` crop starts after its harvest. Grassland stays until its last mowing or grazing before the next crop. The test with random crops checks this; keep it.
- **Grassland** is `b_lu_croprotation` `grass` with `b_lu_harvestable` `multiple`. A mowing or grazing without it is a conflict per field and year. Confirmed by the user: the legacy grassland code (not one of a `missing_grass` step), or `nl_266`. Not confirmed: the steps become invalid (`no_matching_cultivation`, `no_grassland`). A grazing that only lacks its number of animals counts for the conflicts too, although it is `invalid`, so the user gets both questions at once.

## Running the steps (`src/import.ts`)

- **One transaction.** `runImportSteps` opens `fdm.transaction` and passes the transaction handle to every fdm-core call; fdm-core functions that open a transaction themselves become savepoints. Either everything is committed or nothing is.
- **Missing parent → skip.** A step whose farm, field, cultivation or herd was not imported is skipped (`missing_parent`); so is an `invalid` step (`invalid`). Result: `{ b_id_farms, results[] }` (the steps may add several farms) with `imported` or `skipped` per step.
- **Any other error → abort.** It is rethrown as `Exception for runImportSteps: step N (functionName) failed, nothing was imported` with the original error as `cause`, and the database rolls back. Steps without a farm also throw.
- **Ids are mapped.** The runner keeps maps from the obfuscated ids to the ids fdm-core creates. They live for one call only.
- **Catalogue steps are required.** All four (`CATALOGUE_STEPS` in `validation.ts`) must be present and not `invalid`; `assertCatalogueSteps` throws `invalid_backend_response` otherwise (the export is broken). `revalidateImportSteps` checks it so a bad export fails before the review, and `runImportSteps` checks it again before it runs anything, because the steps come back from fdm-app.
- **Gaps it bridges:** the four catalogues `brp`, `baat`, `bln` and `rvo` are enabled on every farm of the import as the farm is added, wherever the catalogue steps are placed (so a measure or cultivation step before its catalogue step still finds the catalogue enabled); right after that, each farm gets every fertilizer of its enabled catalogues (`getFertilizersFromCatalogue`, then `addFertilizer(..., null, null)` one at a time, as `farm.create._index.tsx` in fdm-app does); a fertilizer application uses the farm's fertilizer with its catalogue code, and is skipped (`missing_parent`) when the farm has none; a harvest of a once-harvested cultivation first removes the harvest(s) it already has (`removeHarvest`, which clears the end date), so the default harvest that `addCultivation` adds on the end date doesn't make `addHarvest` fail; dates `YYYY-MM-DD` are read as midnight UTC (as in fdm-api).
- The runner calls fdm-core with the principal, so fdm-core's permission checks apply; the user becomes owner through `addFarm`.

## Errors

Errors are `BaseError` subclasses from `makeError(status, code, description)` in `src/error.ts`; wrap unknown exceptions with `handleError(err, message)`. The domain errors in `legacy-service-util.ts` use status **400**, not 401/403/404, so that fdm-app does not trigger a new sign-in; `ClaimConflictError` is 409. `handleErrorResponse` maps other service statuses to codes (`unauthorized`, `forbidden`, `too_many_requests`, …). A response that is not JSON or doesn't match the schema is `invalid_backend_response` (`parseResponseBody`). Don't put emails or response bodies in a message.

## Adding or changing a step type

1. Schema in `src/schemas.ts`: arguments schema (described, with the `NULL_WHEN_INVALID` rule), a variant in `ExportFarmStepSchema`, new warning codes in its description. Don't add legacy identifiers to the arguments.
2. Validation in `src/validation.ts`: a pure validator, in `revalidateImportSteps` before the linkage; linkage if the step belongs to a parent.
3. Runner: a `case` in `run()` in `src/import.ts` (the switch is exhaustive; `tsc` points at it). Use `created()` for parents and `required()` for arguments that are only `null` when invalid.
4. Tests for each, then docs: TSDoc, the README of the package, a changeset (`pnpm changeset`), and this skill if a rule changes.

## Tests

`cd fdm-portal-import && pnpm test` (needs PostgreSQL + PostGIS via `.env`, see `.env.example`; `src/setup-test.ts` migrates it and fails when a migration was not applied, because `runMigration` only logs failures). Type check with `pnpm exec tsc --noEmit`.

- The service client is mocked: `vi.mock("./legacy-service-client")` replaces `legacyExportServiceClient.request`, and responses are `Response.json(...)`. Use `Response` objects with a status and a content type to cover 404, other statuses, non-JSON and schema mismatches.
- fdm-core is **real**; don't mock it. Tests run on the test database with the helpers of `src/test-utils.ts` (`createTestFdm`, `createTestUser`, `createTestOrganization`, `seedCatalogues`, `createFarmWithFertilizers`). `import.test.ts` asserts through the fdm-core getters and checks rollback by looking for the farm afterwards. `validation.test.ts` uses real catalogue codes (`nl_265`, `nl_2025`, `BAAT002`, `rvo_100`) and the synthetic `bln_TEST*` measures. The database is shared between test files, so give each test that needs a clean state its own user.
- **Exceptions**: provoke a real failure where one exists (an unknown catalogue code, a harvest before the cultivation, a `null` required argument). Mock the database (`vi.spyOn(fdm, "transaction")`) only when no constraint can be violated, such as a failing lookup or connection.
- `readme.test.ts` runs the README examples with the real fdm-core and a test user; only the service client is mocked. Keep the examples there in sync with the README.
- Build steps with a small factory (`step("addCultivation", { … })`) with defaults, and override one argument per test.
- Cover each validator for: the valid case, each warning, steps that are already `invalid`, other step types untouched, and that the input is not mutated.

## Anti-patterns

| Anti-pattern | Instead |
|---|---|
| Returning or storing `legacy_farm_id` (or any legacy id) outside the helpdesk | Keep it in the helpdesk schemas and routes only |
| Storing or showing the obfuscated ids of an export | Use them only to link the steps of that export |
| Passing fdm-app more of the service response than the screens need | Pick the fields; strip the rest in this package |
| Email in a URL or query string, or typed in by the user | POST body, from the signed-in user |
| Logging bodies, steps, emails or error messages | Log function name, outcome and code |
| Real or realistic farm data in a fixture | Synthetic data |
| Running steps one by one, outside a transaction | `runImportSteps` |
| Swallowing an fdm-core error and importing on | Rethrow; the transaction rolls back |
| A validator that mutates its input or throws for bad data | Return an `invalid` or `corrected` copy with a warning |
| Running the linkage check before the catalogue checks | Linkage last |
| Skipping the validation when "the service already validates" | The service can't know the FDM catalogues of this environment |
