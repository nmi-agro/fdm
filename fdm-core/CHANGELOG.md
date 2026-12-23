# Changelog fdm-core

## 0.42.0

### Minor Changes

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`0dde0b9`](https://github.com/nmi-agro/fdm/commit/0dde0b9b46bafac340076997b1935b7dc5653d47) Thanks [@SvenVw](https://github.com/SvenVw)! - Add accepted farm roles to organizations. The new `acceptedFarmRoles` column of the organization table lists the farm roles an organization accepts. A new organization accepts `advisor` and `researcher` unless it chooses otherwise; existing organizations have no value, which means all roles. `createInvitation`, `grantRole` and `updateRole` reject a farm role the target organization does not accept, so a pending invitation for such a role can no longer be accepted. The new `defaultFarmRole` column holds the farm role to preselect when a farm invites the organization; it counts only while the organization accepts it. `getPrincipals` and `lookupPrincipal` return `acceptedFarmRoles` and `defaultFarmRole` for every principal, the new `listFarmsWithUnacceptedRole` lists the farms on which an organization still holds a role it no longer accepts, and the new `revokeOrganizationFromFarm` lets an owner or admin of an organization give up the organization's role on a farm. `listPrincipalsForFarm` now reads principal details through `getPrincipals`, so a user without a username is listed with the email address instead of `unknown`.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`6178520`](https://github.com/nmi-agro/fdm/commit/61785201468a701627911a1b0dd0dcef573b7102) Thanks [@SvenVw](https://github.com/SvenVw)! - `listReportSharings` now returns the `b_id_request` a report was submitted for, plus the logo (`organization_logo`) and verification (`organization_is_verified`) of the organization. The `organization` of a data request (`DataRequestOrganization`) now also has its `logo`. Adds `getDataRequestNotification`: for an owner or admin of the organization, the farms concerned by a data request (those that take part, and those with a report for it that is still shared, or one given farm), each with the e-mail addresses of its owners, so an app can tell them when the request ends, is deleted or their participation ends. The addresses are personal data: an app tells a farm before it joins that the organization gets them for these messages, and uses them for nothing else. Adds `declineDataRequest`: the farm owner records that the farm does not take part in an open data request, in the new table `data_request_declining`. The organization does not see it. `listDataRequestsForFarm` then returns the request under the new `declined` list instead of `open` (a request reached only through its invitation link is in neither list), `DataRequestForFarm` gets `b_request_declined`, and the farm can still join while the request is open.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`435e62e`](https://github.com/nmi-agro/fdm/commit/435e62e410c6d391d695f91d2e0cab6515dac324) Thanks [@SvenVw](https://github.com/SvenVw)! - Data requests ("uitvragen"): an organization asks farms for a report of one type for one or more years (from 2020 up to and including next year), with a purpose, an optional deadline, an optional end date of access and an optional target group (a region, cultivations, crop groups, animal species and KvK numbers). KvK numbers must have 8 digits and are stored without spaces or dots; a farm fits the KvK list with the KvK number it entered itself. Owners and admins of a verified organization place and change a request (`createDataRequest`, `updateDataRequest`; an organization has one open request per report type and year), and members read them (`getDataRequest`, `listDataRequests`; the KvK list only for owners and admins). A new request waits for approval by the platform operator (`pending`); farms see it only once it is `approved`, and a `rejected` request shows the operator's reason to the organization. The status (`b_request_status` on the returned request) follows from events: placing, approving, rejecting and ending, each with who did it and when. A pending or rejected request changes in place and is placed again, so a rejected one waits for approval again; an approved request only changes its title and `b_request_link_only`. `endDataRequest` ends an approved request: farms can no longer take part or submit, the participations end, and submitted reports stay readable until the end date of access. `isDataRequestOpen` tells whether a request is approved and its access has not ended. `checkEligibility` tells whether a farm fits the target group. With a region or crop criterion, a request can ask for a report of only the matching fields (`b_request_matching_fields_only`); `getMatchingFieldIds` lists those fields of a farm in a year. A farm sees the requests it takes part in and the open requests it fits (`listDataRequestsForFarm`, `getDataRequestForFarm`); others are not found. A request with `b_request_link_only` is not listed and is reached only through its invitation link. Owners and admins delete a request with its participations (`removeDataRequest`); the reports submitted for it stop being shared with the new reason `request_removed`, and the organization keeps the entries without content. The farm owner joins (`joinDataRequest`) and submits a report (`submitReport`; a later submission of the same year replaces the earlier one and one after the deadline is marked late), and either side ends the participation (`leaveDataRequest`); `listDataRequestParticipants` shows the organization who takes part and what they submitted. `submitReport` checks that the report covers what the request asks: only the matching fields (a report made for the request) or the whole farm.

  Adds the tables `data_requests`, `data_request_placing`, `data_request_approving`, `data_request_rejecting`, `data_request_ending`, `data_request_joining`, `data_request_leaving` and `report_sharing.b_id_request`. When an organization is deleted, its roles are revoked; an organization that is the only owner of a farm cannot be deleted until the farm has another owner. Organizations get an `isVerified` column that the auth library does not accept as input, so only the platform operator sets it; `getPrincipals` reads it instead of the organization metadata, and new organizations no longer get `isVerified` in their metadata. A submitted report stops being shared, with the new reason `expired`, once the end date of access has passed; `listReceivedReports` returns the `b_id_request`. A farm that takes part in a data request of an organization can be put in its farm groups.

- [#1065](https://github.com/nmi-agro/fdm/pull/1065) [`6eae814`](https://github.com/nmi-agro/fdm/commit/6eae8142a2fcd0da9cf584ddaa3d7112b690941a) Thanks [@SvenVw](https://github.com/SvenVw)! - Record drainage per field. A field has at most one drainage at any date: its type (`none`, `conventional`, `controlled`, `controlled_subirrigation`, `submerged`, `mole` or `other`) and, when known, depth, spacing, envelope, layout, diameter, slope and KOMO mark. New tables `drainages`, `drainage_installing`, `drainage_removing`, `drainage_level_setting` and `drainage_flushing` hold the drainage with the level settings of controlled drainage and the flushings, and `field_subpolder_setting` holds whether a field lies in an area with onderbemaling, as statuses over time.

  New functions:

  - `addDrainage`, `getDrainage`, `getDrainages`, `getDrainagesForFarm`, `updateDrainage`, `replaceDrainage` and `removeDrainage`;
  - `addDrainageLevel`, `getDrainageLevel`, `updateDrainageLevel` and `removeDrainageLevel`;
  - `addDrainageFlushing`, `getDrainageFlushing`, `updateDrainageFlushing` and `removeDrainageFlushing`;
  - `addSubpolderStatus`, `getSubpolderStatus`, `getSubpolderStatuses`, `updateSubpolderStatus` and `removeSubpolderStatus`;
  - the helpers `isDrained`, `hasLevelControl` and `isSubpolder`.

  A change that breaks a rule of the data model is refused with a `DrainageRuleError`, and a missing record with a `DrainageNotFoundError`, both as the `cause` of the returned error. `removeField` also removes the drainage and onderbemaling records of the field.

- [#1029](https://github.com/nmi-agro/fdm/pull/1029) [`af1b4b1`](https://github.com/nmi-agro/fdm/commit/af1b4b1984138d0fc7d7afd47bd012f43d09cd05) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Add `addFertilizerApplicationInKgHa`, which adds a fertilizer application with the applied amount in kg/ha instead of in the display unit of the fertilizer. The amount is stored as given, so no density is needed, and the same range check applies as for `addFertilizerApplication`.

- [#1014](https://github.com/nmi-agro/fdm/pull/1014) [`465977d`](https://github.com/nmi-agro/fdm/commit/465977d08e4c75ea40c952ed00370ef127ba6510) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - `addGrazing`, `addGrazings` and `updateGrazing` now refuse a grazing on a field that does not have grassland on every day of the grazing. A day counts as grassland when a cultivation of the field whose catalogue crop rotation is `grass` has started on or before that day and has not ended before it. The grass does not have to be the main cultivation, and grass cultivations that follow each other may together cover the grazing. A correction of an existing grazing is checked against its corrected days, also when only the hours or the grazed part change.

- [#1007](https://github.com/nmi-agro/fdm/pull/1007) [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4) Thanks [@SvenVw](https://github.com/SvenVw)! - Remove the column `l_lsu` from `animal_categories_catalogue` and from the results of `getAnimal`, `getAnimalsForHerd`, `getAnimalsForFarm`, `getAnimalAssignmentHistory`, `getCensusForFarm`, `getHerd`, `getHerdsForFarm`, `getHerdsForFarmInPeriod` and `getGrazingCalendarForFarm`. Add `getAnimalAssignmentsForFarm`, which returns the periods animals spent in the herds of a farm within a timeframe, with the herd's category and the animal's birth date.

- [#1090](https://github.com/nmi-agro/fdm/pull/1090) [`419ab7c`](https://github.com/nmi-agro/fdm/commit/419ab7ca7d25c745d1c7ae74871b726f5e225112) Thanks [@SvenVw](https://github.com/SvenVw)! - `addMeasure` takes the optional `allowUnavailable` (default `false`), which accepts a measure that is not available in the catalogue on its start date. It is meant for imports of measures that were recorded elsewhere.

  Adding and removing cultivations and harvests is much faster for farms with many fields: `cultivation_starting`, `cultivation_harvesting` and `harvestable_sampling` have indexes on the columns that these functions look up. This needs a migration.

- [#1075](https://github.com/nmi-agro/fdm/pull/1075) [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad) Thanks [@SvenVw](https://github.com/SvenVw)! - The measures catalogue stores the period in which a measure is available, in the new `date` columns `m_available_start` and `m_available_end` (`null` means no limit on that side). Both are returned by `getMeasureFromCatalogue`, `getMeasuresFromCatalogue`, `getMeasure`, `getMeasures` and `getMeasuresForFarm`.

  - `getMeasuresFromCatalogue(fdm, year?)` takes an optional year and then returns only the measures available on at least one day of that year.
  - `addMeasure` refuses a measure that is not available on its start date, and `updateMeasure` does so when the start date changes, with a `MeasureNotAvailableError` as the `cause` of the returned error. A recorded measure can still be ended after its period.
  - New helpers `isMeasureAvailableOn` and `isMeasureAvailableInYear`, which compare calendar dates in Europe/Amsterdam.

  Until the next catalogue sync fills the new columns, every measure counts as available.

- [#1090](https://github.com/nmi-agro/fdm/pull/1090) [`e4494f4`](https://github.com/nmi-agro/fdm/commit/e4494f4345a445df07652ffd9c3d36e00ff30a68) Thanks [@SvenVw](https://github.com/SvenVw)! - A user, organization or email address can have up to 200 pending invitations at once, instead of 10 (`MAX_INVITATIONS_PENDING_PER_TARGET`), so an advisor can be invited by many farmers in the same week. Expired invitations no longer count toward this maximum.

- [#1066](https://github.com/nmi-agro/fdm/pull/1066) [`2037227`](https://github.com/nmi-agro/fdm/commit/2037227ad8cd29d1187623c6cac54cdb61f4408a) Thanks [@SvenVw](https://github.com/SvenVw)! - Add multi-farm getters that read the records of several farms in one query each: `getCultivationsForFarms`, `getFertilizerApplicationsForFarms`, `getHarvestsForFarms`, `getSoilAnalysesForFarms`, `getCurrentSoilDataForFarms`, `getGrazingForFarms`, `getHerdsForFarmsInPeriod` and `getAnimalAssignmentsForFarms`. Each returns a map per farm with what the single-farm getter returns for that farm.

  `checkPermission` now also accepts a list of resource IDs: every resource needs the permission, and they are checked with one role query per level of the resource chains and one audit insert with an entry per resource. The multi-farm getters, `getFieldsForFarms`, `getEnabledCultivationCataloguesForFarms` and `getEnabledFertilizerCataloguesForFarms` use it, so several farms cost no more permission queries than one.

- [#1035](https://github.com/nmi-agro/fdm/pull/1035) [`56c3ed7`](https://github.com/nmi-agro/fdm/commit/56c3ed785179290932944eaa88710ae3e3af3264) Thanks [@SvenVw](https://github.com/SvenVw)! - Cached calculations record the OpenTelemetry metrics `fdm.calculation.duration` (per call or batch) and `fdm.calculation.inputs` (inputs read from the cache or calculated), per calculation function. Without a metrics setup in the service, this does nothing.

- [#1033](https://github.com/nmi-agro/fdm/pull/1033) [`dd804a7`](https://github.com/nmi-agro/fdm/commit/dd804a76f6744c936ce00f539f774ac148c2b71d) Thanks [@SvenVw](https://github.com/SvenVw)! - Cached calculations create an OpenTelemetry span with the function, the calculator version, whether the result came from the cache and, for a batch, the number of cache hits and misses. Without a tracing setup in the service, this does nothing.

- [#1049](https://github.com/nmi-agro/fdm/pull/1049) [`53532db`](https://github.com/nmi-agro/fdm/commit/53532db7898566cb12b5f2805d3f91f6ad30c25d) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added `getFertilizersFromPublicCatalogues`, which returns the fertilizers of the public catalogues (`srm`, `baat`) without a farm that has them enabled, for example to check the fertilizers of a farm that is still being imported. Catalogues of a farm can't be read with it. `PUBLIC_FERTILIZER_CATALOGUES` lists the public catalogue IDs.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`b709411`](https://github.com/nmi-agro/fdm/commit/b709411eba9f0ba64ad07358707cbac373cda4ec) Thanks [@SvenVw](https://github.com/SvenVw)! - A farm owner can give an organization a single report without giving it a farm role, by submitting it for a data request of that organization (see the data requests). Submitting grants the organization the new read-only `recipient` role on that report, so its members can read the report (content, farm name and farm ID, never the input) and nothing else of the farm. A farm cannot share a report outside a data request, so an organization only holds reports it asked for. `withdrawReport` ends the sharing; an organization holds one current report per farm, type and year, and an older report never replaces a newer one. `listReportSharings` lists the current sharings of a farm, `listReceivedReports` the reports an organization received, including withdrawn and replaced ones without their content, and `getSharingNotification` the details and recipients of the e-mail to the organization. `removeReport` refuses a report that is shared. `addFarmToGroup` also accepts a farm of which the organization holds a current report, and such a farm leaves the organization's groups when it withdraws its last report. `getReport` also returns the farm name. Adds the tables `report_sharing` and `report_unsharing`.

- [#1010](https://github.com/nmi-agro/fdm/pull/1010) [`5f4805c`](https://github.com/nmi-agro/fdm/commit/5f4805cfd6d6c389817d8f07bb17e712e1a120ae) Thanks [@SvenVw](https://github.com/SvenVw)! - Breaking: fertilizer plans become generic reports. The tables `fertilizer_plans` and `fertilizer_plan_establishing` are renamed to `reports` and `report_establishing`, their columns move from the `p_plan_*` prefix to `b_report_*`, and the new columns `b_report_type`, `b_report_parameters`, `b_report_input`, `b_report_output` and `b_report_schema_version` store the type, parameters, collected input, content and schema version of a report. Existing plans become reports of type `fertilizer_plan` without input and output; their PDFs stay where they are. The functions `getFertilizerPlans`, `getFertilizerPlan`, `addFertilizerPlan` and `removeFertilizerPlan` are replaced by `getReports` (with a filter on type and year), `getReport`, `addReport` and `removeReport`; `updateFertilizerPlanFilePath` is removed. `addReport` requires the content and its schema version; `getReport` returns the content of a report but never its input. The authorization resource `fertilizer_plan` is renamed to `report`.

- [#1077](https://github.com/nmi-agro/fdm/pull/1077) [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c) Thanks [@SvenVw](https://github.com/SvenVw)! - Animal arrival and departure methods follow the identification and registration of animals (I&R). `l_arriving_method` is `born`, `transferred` or `imported`; `l_leaving_method` is `transferred`, `slaughtered`, `died`, `exported`, `culled` or `missing`. The migration converts `purchased` and `sold` to `transferred`.

  Animals have the life number of their mother (`l_id_eartag_mother`), normalized like `l_id_eartag`. `updateAnimal` can change the arrival date and method; the first herd assignment moves along. `getAnimalsForFarmInPeriod` returns the animals that were on a farm in a period, including those that left, with their last herd in the period. An update that moves both the arrival and the departure checks the new arrival against the new departure, so a whole stay can move in one call.

  The coat colour of an animal (`l_coatcolor`) is an enum of the RVO reference list for I&R: `rvo_` and the RVO code, such as `rvo_ZB` (Zwartbont). `animalCoatColorOptions` gives each code its label, species (cattle or equines) and the period in which RVO accepts it, and `getAnimalCoatColorOptions` returns the colours valid for a species on a day. `addAnimal` and `updateAnimal` reject a colour of another species.

- [#1046](https://github.com/nmi-agro/fdm/pull/1046) [`786e8ef`](https://github.com/nmi-agro/fdm/commit/786e8ef9bf60212059833ebcdc539a46862fdb3b) Thanks [@SvenVw](https://github.com/SvenVw)! - Current soil data now combines sampling zones that were sampled in different years. Per parameter, the zone analyses sampled up to four years before the newest zone analysis with a value for that parameter are combined, instead of those sampled within one calendar month.

  - `getCurrentSoilData` and `getCurrentSoilDataForFarm`: a field whose parts were sampled in different years gets one area-weighted value per parameter over all those parts. The coverage warning only disappears when the contributing zones cover at least 95% of the field. Within a zone that was sampled in several years, the most recent analysis still counts.
  - `getCurrentSoilDataPerZone` still returns the values split per zone; with the wider window, more zones can appear in the result.
  - **Breaking:** the export `SOIL_ZONE_MAX_DATE_SPAN_MONTHS` is removed and replaced by `SOIL_ZONE_MAX_DATE_SPAN_YEARS` (4).

### Patch Changes

- [#1070](https://github.com/nmi-agro/fdm/pull/1070) [`8d8b0a0`](https://github.com/nmi-agro/fdm/commit/8d8b0a02ca8a329a541dea43e664991d3a524558) Thanks [@SvenVw](https://github.com/SvenVw)! - `createFdmServer` closes connections that have been idle for 30 seconds, so an instance that is quiet holds fewer database connections. A pool size that is not a positive whole number falls back to the default of 40.

- [#1063](https://github.com/nmi-agro/fdm/pull/1063) [`585e5e2`](https://github.com/nmi-agro/fdm/commit/585e5e2967368ed2f1029b5f91c253d278d1e2ff) Thanks [@SvenVw](https://github.com/SvenVw)! - Raise the limit on verifying a magic link or sign-in code from 5 requests per 15 minutes to 50 requests per 5 minutes per client IP address, so users who sign in from one network (such as a workshop on shared WiFi) no longer block each other.

- [#1070](https://github.com/nmi-agro/fdm/pull/1070) [`de57bd0`](https://github.com/nmi-agro/fdm/commit/de57bd0c90137b8ab979f91f7bbe4420a3496261) Thanks [@SvenVw](https://github.com/SvenVw)! - `updateField` checks the permission before it opens its transaction, so it no longer needs a second database connection while the transaction is open, and the record of the check is kept when the update fails.
- Updated dependencies [[`ad0c7e7`](https://github.com/nmi-agro/fdm/commit/ad0c7e73d769f8cfb0233bb8c2aa8bb590869de6), [`7a16102`](https://github.com/nmi-agro/fdm/commit/7a161025a7726bf0c83897ee9c744573e283f1a4), [`48dd05e`](https://github.com/nmi-agro/fdm/commit/48dd05e9a90dcb79db2b1f3fe12f388d1158622c), [`e7fed75`](https://github.com/nmi-agro/fdm/commit/e7fed755f2ecfe21379dd1439fcebf47d276adad)]:
  - @nmi-agro/fdm-data@0.27.0

## 0.41.1

### Patch Changes

- [#1030](https://github.com/nmi-agro/fdm/pull/1030) [`6a442ff`](https://github.com/nmi-agro/fdm/commit/6a442fffd0fa5a104a46b7566f5bd53908ddd659) Thanks [@SvenVw](https://github.com/SvenVw)! - `syncCatalogues` fills the phosphate contents of the BRP cultivations from fdm-data, also without an NMI API key and when the NMI API is unreachable. The `nmiApiKey` option is now used for the measures catalogue only. On the next sync, BRP rows whose stored phosphate contents differ from fdm-data (for example rows synced without a key) get a new hash and are updated; rows that already store the same contents are left as they are.
- Updated dependencies [[`6a442ff`](https://github.com/nmi-agro/fdm/commit/6a442fffd0fa5a104a46b7566f5bd53908ddd659)]:
  - @nmi-agro/fdm-data@0.26.1

## 0.41.0

### Minor Changes

- [#993](https://github.com/nmi-agro/fdm/pull/993) [`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb) Thanks [@SvenVw](https://github.com/SvenVw)! - Only move an animal to a herd whose category it can become. `assignAnimalToHerd`, `reassignHerdAnimals` and `updateAnimalAssigning` now reject a move to another species, back to a younger age group, or to a category the animal's sex can't reach (for example a red deer stag from 974 back to 973, a water buffalo to the dairy cows, or a bull calf to the heifers). A move in the past and a corrected assignment are also checked against the herd the animal is in after it. `reassignHerdAnimals` moves all animals of a herd or none, and leaves animals that only join the source herd after the reassignment date where they are instead of refusing the whole move.

  An animal of unknown sex gets the sex of a move or category that only one sex can make or have: a calf that moves to the heifers becomes female, and animals added to a herd of dairy cows by `addAnimal`, `addAnimalsToHerd` or `createHerdWithAnimals` are female.

  New exports: `checkAnimalCategoryMove` and `getAnimalSexForCategory`, with the types `AnimalCategoryMove` and `AnimalSex`.

### Patch Changes

- Updated dependencies [[`54cc506`](https://github.com/nmi-agro/fdm/commit/54cc506cc94c368b7d79510ea3a6753a83cbc0fb)]:
  - @nmi-agro/fdm-data@0.26.0

## 0.40.0

### Minor Changes

- [#916](https://github.com/nmi-agro/fdm/pull/916) [`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `getSoilImage` and `getSoilImageAnnotation`, which return a single soil image or annotation (`undefined` when it does not exist) and check read access to the field. Add `getFarmIdsOfOrganization`, which returns the farms an organization has access to for a member of that organization. Add `isFarmGroupMembershipInYear` and `getFarmIdsOfFarmGroupInYear` for the farms of a group in a calendar year, `getEffectiveHarvestable` (only grassland can have multiple harvests) and `getFertilizerTypesByRvoCode` (the fertilizer type of existing fertilizers per RVO code).

- [#959](https://github.com/nmi-agro/fdm/pull/959) [`97d64f0`](https://github.com/nmi-agro/fdm/commit/97d64f08103a4e5978ecb3305e76651c36cc3018) Thanks [@SvenVw](https://github.com/SvenVw)! - Add a batch API to the calculation cache. A function wrapped with `withCalculationCache` now has a `many(fdm, inputs, options)` method. It reads the cache for all inputs with one query and calculates only the misses, identical inputs once. The option `concurrency` limits how many misses run at the same time, and `limit` runs each miss through a limiter that other work can share. New results and errors are written in batches: results that are ready within a second of each other share one insert, so a slow calculation does not hold back the others. `many` returns one promise per input, so a cached result is available without waiting for the misses. An input that cannot be hashed rejects only its own promise; an invalid `concurrency` rejects all of them. The result is copied before it waits to be written, so later changes by the caller do not reach the cache.

  An error that cannot be turned into text no longer breaks the error logging; it is recorded as "Unknown error".

  New exports: `getCachedCalculations`, `setCachedCalculations` and the types `CachedCalculation`, `CachedCalculationManyOptions` and `CachedCalculationRow`. Empty results (`null` or `undefined`) are no longer written to the cache. Other falsy results, such as `0` or `false`, are now read as a hit instead of being calculated again.

- [#975](https://github.com/nmi-agro/fdm/pull/975) [`2b531e7`](https://github.com/nmi-agro/fdm/commit/2b531e7314856701cf8b4117da44a3e21d562636) Thanks [@SvenVw](https://github.com/SvenVw)! - Add reads that serve several farms, organizations or cultivations with a fixed number of queries. Each checks the permission of the principal itself.

  - `getFieldsForFarms` reads the fields of several farms at once. It checks read access once per farm and returns a `Map` from farm ID to the farm's fields, with the same fields, timeframe filter and order (largest area first) as `getFields` returns per farm.
  - `listFarmGroupsOfOrganizations` lists the farm groups of several organizations and gives the same groups per organization as `listFarmGroups`.
  - `listOrganizationRolesOfUser` returns the roles of a user in each of the user's organizations with one query. Only the user itself may read its roles.
  - `getDefaultDatesOfCultivations` returns the default start and end dates of several cultivations and gives the same dates per cultivation as `getDefaultDatesOfCultivation`.

- [#736](https://github.com/nmi-agro/fdm/pull/736) [`9a8d4e0`](https://github.com/nmi-agro/fdm/commit/9a8d4e0fa0af4567ecb0fbed6d270ebb178a9941) Thanks [@SvenVw](https://github.com/SvenVw)! - Add the livestock and dairy domain: Drizzle schema tables and enums, CRUD functions, authorization rules and tests for animals, herds, barns and housing, milking, milk tanks and deliveries, feed batches and feeding, manure pits and excretion, and grazing. The action tables are named after their asset: `herd_housing`, `herd_milking`, `animal_milking`, `herd_feeding`, `animal_feeding`, `herd_excreting` and `herd_grazing`. Every herd has an animal category (`l_id_category`), so `addHerd` and `createHerdWithAnimals` require one.

  `createHerdWithAnimals` and `addAnimalsToHerd` take an optional `l_arriving_date` with the animal properties: the date the new animals arrived and joined the herd (default: now), for example the first day of the year when the actual date is unknown. The herd must run on that date; `expected_count` is still checked on the current count.

  Like the other catalogues, an animal category catalogue is enabled for a farm by the caller that creates it, with `enableAnimalCategoryCatalogue` (for example `"rvo"`); `addFarm` does not enable one. A herd needs a category from an enabled catalogue.

  An animal takes the animal category of its herd. `assignAnimalToHerd` moves an animal to a herd that the caller chooses, optionally on a date in the past, for example when a heifer calves and joins the dairy cows. It closes the current herd assignment on that date and opens a new one, so the history is kept.

  A new herd has no start date unless one is given, and then counts as running from the beginning. Adding or assigning an animal to a herd (`addAnimal`, `addAnimalsToHerd`, `createHerdWithAnimals`, `assignAnimalToHerd`, `reassignHerdAnimals`, `updateAnimalAssigning`) is rejected when that herd has not started yet or has already ended on the date of the assignment. An assignment also cannot run past the end of its herd or the animal's departure: a move, a bulk move, `addAnimal`, `addAnimalsToHerd` and a correction with `updateAnimalAssigning` (also one that only changes the end) are refused when the assignment would stay open or end after the herd's end or the departure; shortening an assignment stays allowed. `getHerdsForFarmInPeriod` lists the herds of a farm that run at some moment in a period, including a herd that ends or starts during it. Corrections with `updateAnimalAssigning` may not end before they start or overlap another assignment of the animal. The category of a herd can no longer change once the herd has had animals. The census (`getCensusForFarm`) counts the herds that run on its date.

  An animal with a departure in the future stays in its herd until that date: `getAnimal`, `getAnimalsForHerd`, the census and the bulk moves (`reassignHerdAnimals`, `leaveHerd`) treat it as present until then, and a move keeps the departure. Moving or clearing a departure with `updateAnimal` moves or clears the end of the herd assignment, and an animal that becomes present again must have unique numbers.

  Milk, feed, excretion and housing records can only link a herd or animal to a milk tank, feed batch, manure pit or barn of the same farm. On one farm, adding animals, moves (single and bulk), departures and reductions, assignment corrections, changes to a herd's category or end, and adding or changing housing run one after another. A departure cannot come before a move to another herd that is already recorded, and correcting a departure only moves the end of the animal's last assignment: the one created last, so a start corrected afterwards does not change which assignment that is. A herd can only end (`updateHerd` with `l_end`) when no animal is in it on its end date; `leaveHerd` ends a herd together with its animals. A reduction only picks animals that are already in the herd on its date. `addAnimalsToHerd` and `removeAnimalsFromHerd` take an optional `expected_count`: when the herd no longer holds that number of animals, the change is refused, so two changes made from the same stale count don't both apply. `removeAnimalsFromHerd` counts on its leaving date, so two departures scheduled from the same count are not both applied either. Setting, moving or clearing a departure changes the assignment the previous departure closed (or the open one), not an assignment emptied by a correction, and cannot extend that assignment beyond the end of its herd. An assignment, also a correction, cannot start before the animal arrived. `updateAnimal` and `updateAnimalAssigning` only write their documented fields.

  `getMilkProductionForHerd` and `getMilkingSummaryForAnimal` count milk once: when animal-level milking records exist in the timeframe, only those are summed; otherwise the herd-level records are used. Feed is summed: `getFeedingSummaryForAnimal` adds the herd-level and animal-level feedings together. A feed batch only uses an item of a standard feed catalogue (`nmi`) or one of the farm's own items; for a feed type, the standard item comes before the farm's own one. `enableFeedCatalogue` only enables a standard catalogue or the farm's own catalogue (with the farm ID as source).

  Every grazing is on a field: `addGrazing` and `addGrazings` require `b_id`. `addGrazing` returns the ID of the new grazing. A grazing record covers the whole field, a zone within the field (`l_grazing_geometry_zone`, a Polygon or MultiPolygon clipped to the field when read), or an area without a known location (`l_grazing_area`). The grazing functions return the derived grazed area `l_grazing_area_grazed`. `getGrazingZonesForField` lists earlier zones on a field for reuse, and `getGrazedAreaForFarm` combines all zones per field into one grazed area.

  Grazing hours must be above 0 and at most 24 hours a day. The first grazing recorded in a year turns the farm's grazing intention for that year on; this also applies when `updateGrazing` moves a grazing into a year without other grazings. `getGrazingZonesForField` takes optional `from`, `to` and `exclude_l_id_grazing` filters, so a caller can find the zones in use around a date without the grazing being edited; `from` and `to` keep the grazings that overlap the period.

  Every grazing has a start and an end date: `addGrazing` and `addGrazings` require `l_grazing_end`, and `updateGrazing` cannot clear it. A grazing must lie within the period of its herd: it cannot start before the herd started, and once the herd has ended it must end before the herd's end. `updateGrazing` only writes its documented fields. Grazing changes, also `removeGrazing`, take the farm's livestock lock, so the 24-hour check cannot be passed twice by concurrent changes, and `updateGrazing` fails when the grazing was removed in the meantime. A herd can have several grazings on one day, also on the same field (two zones, or the same zone in the morning and the afternoon), as long as their hours add up to at most 24 on every calendar day; a grazing without hours counts as 0. `addGrazing`, `addGrazings` (counting the rows of the batch together) and `updateGrazing` refuse a grazing that would exceed this.

  The grazing reads (`getGrazingForHerd`, `getGrazingForFarm`, `getGrazingCalendarForFarm`, `getGrazingForField` and `getGrazedAreaForFarm`) return every grazing that overlaps the timeframe, also one that started before it and is still running, instead of only the grazings that start in it.

  `addAnimal` and `updateAnimal` check the life number (`l_id_eartag`) of cattle with `parseCattleEartag` from `@nmi-agro/fdm-data`: an invalid Dutch life number is rejected, and a valid one is stored as `NL` followed by its digits. Without an explicit `l_id_worknumber`, `addAnimal` takes the work number from a Dutch life number, and otherwise numbers automatically from 10001. Work number and life number must be unique among the animals that are still on the farm, so a departed animal's numbers can be used again. `updateAnimal` now checks this too and clears the life number when it is given as an empty string or `null`.

  Dates are checked against each other. A departure cannot come before the animal's arrival, in `addAnimal` and `updateAnimal`; leaving at the moment of arrival stays allowed. For an animal born on the farm, a corrected birth date in `updateAnimal` moves the arrival and the start of its first herd assignment along, unless that would pass its departure, the end of that assignment or a later move. A herd cannot end before its start (`addHerd`, `updateHerd`), and `updateHerd` and `leaveHerd` refuse an end on or before the last day of a recorded grazing of the herd. Feedings and milkings cannot end before they start. A correction of a feeding or milking (and `updateMilkTank`) only writes its documented fields. At the moment an animal moves to another herd, a herd feeding or milking counts for the new herd only. A feed batch refuses a sampling date without analysis values, and an unsampled batch returns `f_id_feed_analysis: null`. A feed catalogue item that leaves out a nutrient clears it on the next sync. `removeAnimalsFromHerd`, `leaveHerd` and `reassignHerdAnimals` check access before their transaction, so a denied attempt stays in the audit log, and `addGrazings` works on its own copy of the rows.

- [#937](https://github.com/nmi-agro/fdm/pull/937) [`104576e`](https://github.com/nmi-agro/fdm/commit/104576e826ff758b74250b3edb132204b557c6c5) Thanks [@SvenVw](https://github.com/SvenVw)! - The audit log accepts a third channel, `mcp`, for changes made through the Model Context Protocol (MCP) server for AI assistants, next to `app` and `api`. `getAuditContext` is now exported, so services can read the active audit context. No database migration is needed.

- [#923](https://github.com/nmi-agro/fdm/pull/923) [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - The measures catalogue stores the full details of each measure.

  - `measures_catalogue` gets the columns `m_effect_costs` (cost indication 0–2), `m_effect_type`, `m_impacts_score`, `m_applicability`, `m_effect_size` and `m_external_ids`. `getMeasuresFromCatalogue` returns them, and the `MeasureCatalogue` type has them as optional fields.
  - `syncMeasuresCatalogueArray` writes the new fields.
  - New function `getMeasureFromCatalogue(fdm, m_id)` returns a single entry of the measures catalogue, with `created` and `updated`, or `undefined` when the measure does not exist. The new type `MeasureCatalogueDetails` describes the result.

- [#973](https://github.com/nmi-agro/fdm/pull/973) [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Require Node.js 26 or higher (`engines.node` is now `>=26.0.0`) and build for the `node26` target.

- [#878](https://github.com/nmi-agro/fdm/pull/878) [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Add `b_lu_p_harvestable` and `b_lu_p_residue` (phosphate content of the harvested product and of the crop residues, g P₂O₅ / kg DM) to the cultivation catalogue, with a migration. `addCultivationToCatalogue` accepts both values.

  `syncCatalogues(fdm, { nmiApiKey })` passes the NMI API key to the cultivation catalogue, which then fills in the phosphate contents from the NMI API. Without a key, or when the NMI API cannot be reached, the catalogue is synchronised without them and the stored values are kept. With a key, a row that lacks phosphate contents is filled in on the next synchronisation even when its hash is unchanged. Because the catalogue items have new fields, every BRP row is updated once on the first synchronisation after the upgrade.

- [#912](https://github.com/nmi-agro/fdm/pull/912) [`06b5af6`](https://github.com/nmi-agro/fdm/commit/06b5af679259944b36df57734bb4a8e18ef0aa5d) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - `lookupPrincipal` now finds users only by their exact email address (case-insensitive) by default; organizations are still found by partial name or slug. Pass `{ includeUserNameSearch: true }` to keep the partial search on username, firstname, surname and name. `identifyPrincipal` is now exported and matches username, email and organization slug case-insensitively. On the access page, people are added with their full email address and organizations by name (including names with spaces); a matched user is shown with their name and the typed email address.

  `createInvitation` and `grantRoleToFarm` now reject a target that resolves to a registered user unless it is an email address, so users can no longer be invited by username. Organizations are still invited by slug. The principal lookup returns a user's email address as the selectable value.

- [#908](https://github.com/nmi-agro/fdm/pull/908) [`905679c`](https://github.com/nmi-agro/fdm/commit/905679cc6e8b474c3252d53113f05d45c06a7e99) Thanks [@SvenVw](https://github.com/SvenVw)! - Store and use the sampling geometries of soil analyses, so that fields sampled per zone get consistent current soil data.

  - `soil_sampling` gets the column `b_sampling_geometry_zone` (MultiPolygon, WGS84): the area the analysis represents, or `null` for the whole field. `addSoilAnalysis`, `updateSoilAnalysis`, `getSoilAnalysis`, `getSoilAnalyses` and `getSoilAnalysesForFarm` now write and return `b_sampling_geometry` and `b_sampling_geometry_zone`. A `Polygon` zone is stored as a `MultiPolygon`; an empty MultiPoint or zone is stored as `null`; other geometry types and non-WGS84 coordinates are rejected.
  - **Breaking:** `CurrentSoilDataItem` no longer has `a_id`, `b_sampling_date`, `a_source`, `a_depth_upper` and `a_depth_lower`. It lists the contributing analyses in `sources` instead, with `is_aggregated`, `coverage` and `has_coverage_warning`.
  - `getCurrentSoilData` and `getCurrentSoilDataForFarm` combine sampling zones per parameter. When the most recent analysis for a parameter has a zone, the zone analyses sampled within one calendar month of it are combined: numeric parameters by the area-weighted mean, `b_soiltype_agr` and `b_gwl_class` by the value with the largest area. A warning is set when the zones cover less than 95% of the field. Fields without zones give the same values as before.
  - New function `getCurrentSoilDataPerZone` returns the current soil data per sampling zone.
  - Fix reading `MultiPoint` geometries from the database, which returned wrong coordinates.

### Patch Changes

- [#969](https://github.com/nmi-agro/fdm/pull/969) [`865695a`](https://github.com/nmi-agro/fdm/commit/865695a5b240ccd3806ecb91276653cbc75610df) Thanks [@SvenVw](https://github.com/SvenVw)! - `getFarms` reads the roles of the principal on all listed farms in one query instead of one query per farm, so listing farms no longer slows down as a user gets access to more farms. The internal `getRolesOfPrincipalForResources` returns the roles per resource for several resources at once; `getRolesOfPrincipalForResource` now uses it.

- [#927](https://github.com/nmi-agro/fdm/pull/927) [`2c9cc22`](https://github.com/nmi-agro/fdm/commit/2c9cc22ce8043d60dc8bd8c36d569bef18af52af) Thanks [@SvenVw](https://github.com/SvenVw)! - Update `@hookform/resolvers` to v7 and `postgres` to v4.
- Updated dependencies [[`971f138`](https://github.com/nmi-agro/fdm/commit/971f138a51fe4a3fa02b77d6c00930a81adf4fd1), [`466047e`](https://github.com/nmi-agro/fdm/commit/466047e621fa28f294124d25b8e8db0549cbbe9a), [`0d3b76d`](https://github.com/nmi-agro/fdm/commit/0d3b76d810ffb925beac26311dc075936f0c9f7f), [`8ca24d1`](https://github.com/nmi-agro/fdm/commit/8ca24d1702ca08556173f8cd341dac837977120c), [`9c3e86f`](https://github.com/nmi-agro/fdm/commit/9c3e86f0cdbdec414278eaaf1c40a5be010ca6cd)]:
  - @nmi-agro/fdm-data@0.25.0

## 0.39.2

### Patch Changes

- [#933](https://github.com/nmi-agro/fdm/pull/933) [`e87b8c4`](https://github.com/nmi-agro/fdm/commit/e87b8c4a017f8ab07a14b935ead018ba0a7f47ac) Thanks [@SvenVw](https://github.com/SvenVw)! - `addFertilizerApplication` and `updateFertilizerApplication` now reject an applied amount that, converted to kg/ha, is not greater than 0 or is greater than 100,000 kg/ha. The thrown error has an `AppAmountOutOfRangeError` as its `cause`, which carries the unit of the fertilizer and the maximum in that unit. Existing records outside this range can still be read, and `updateFertilizerApplication` without a new amount keeps the stored amount. Adds `P_APP_AMOUNT_MAX`, `isAppAmountInRange`, `getAppAmountDisplayRange` and `AppAmountOutOfRangeError`.

## 0.39.1

### Patch Changes

- [#917](https://github.com/nmi-agro/fdm/pull/917) [`300a018`](https://github.com/nmi-agro/fdm/commit/300a0185e41d5cd2b47932d9a11f203f72e77cfb) Thanks [@SvenVw](https://github.com/SvenVw)! - Update Better Auth to 1.7.16. Google and Microsoft sign-ins now only mark an email address as verified when the provider reports it as verified, so an unverified address is no longer linked automatically to an existing account. Adds `isMicrosoftEmailVerified`, which accepts `email_verified`, `xms_edov`, `verified_primary_email`/`verified_secondary_email` and personal Microsoft accounts.

## 0.39.0

### Minor Changes

- [#832](https://github.com/nmi-agro/fdm/pull/832) [`cc8a891`](https://github.com/nmi-agro/fdm/commit/cc8a89101cb6a573a3822be02ced6d17224d54fa) Thanks [@SvenVw](https://github.com/SvenVw)! - Add farm groups: named, organization-scoped groupings of farms. New tables `farm_groups`, `farm_group_joining` (`b_group_joined`) and `farm_group_leaving` (`b_group_leaved`), a `farm_group` authorization resource and the functions `createFarmGroup`, `getFarmGroup`, `listFarmGroups`, `renameFarmGroup`, `removeFarmGroup`, `addFarmToGroup`, `removeFarmFromGroup`, `updateFarmGroupMembership` and `removeFarmGroupMembership`. `removeFarmFromGroup` ends a membership and keeps the history, moving a later planned end date forward; `removeFarmGroupMembership` deletes a period, as if the farm never was part of the group in it. The dates are the dates from which and until which a farm is part of a group, chosen by the user, not the moment of recording. Membership periods are derived from the joining and leaving events. `removeFarm` now also removes the farm from its groups.

- [#863](https://github.com/nmi-agro/fdm/pull/863) [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - The cultivation catalogue data model now supports the `b_lu_ya` field, which is the array of years the cultivation catalogue code is available in the RVO Basisregistratie Percelen. It is synchronized with the `b_lu_ya` data available in fdm-data, which currently encompasses 2009 through 2026. Just like in fdm-data, `b_lu_ya` being null means that it is available in all years the catalogue is available for. `getCultivationsFromCatalogue` now supports an extra `year` argument which will filter the result by the given availability year. `addCultivationToCatalogue` also supports adding this field.

- [#870](https://github.com/nmi-agro/fdm/pull/870) [`cf1fb25`](https://github.com/nmi-agro/fdm/commit/cf1fb25994f3d8485410e826fc4220143acd4050) Thanks [@SvenVw](https://github.com/SvenVw)! - Export `convertHarvestParameters` and its result type `StandardHarvestParameters`, so other packages can derive the dry matter yield and nitrogen content of a harvest from the parameters of its harvest class without saving it.

- [#887](https://github.com/nmi-agro/fdm/pull/887) [`0e9b593`](https://github.com/nmi-agro/fdm/commit/0e9b593b0080553b243d23f68bf56d972d651eda) Thanks [@SvenVw](https://github.com/SvenVw)! - Add database indexes to speed up reading fields and soil analyses. `field_acquiring` gets an index on `b_id_farm`; `soil_sampling` gets an index on `b_id` with `b_sampling_date` (descending, nulls last) and an index on `a_id`. Before, `getFields` scanned the whole `field_acquiring` table, and `getSoilAnalyses`, `getCurrentSoilData`, `getSoilAnalysis` and their farm-level variants scanned the whole `soil_sampling` table on every call. The migration only creates indexes and does not change any data.

### Patch Changes

- [#868](https://github.com/nmi-agro/fdm/pull/868) [`4f209c9`](https://github.com/nmi-agro/fdm/commit/4f209c969a41b26a67411a8ffc7ab342f244e196) Thanks [@octavianchiriac-agro](https://github.com/octavianchiriac-agro)! - Corrected the displayed units and names of several soil parameters to match the NMI parameter definitions: `a_c_of` is now shown in g C/kg and `a_n_rt` in mg N/kg, `a_mg_co` uses the same "mmol+/kg" notation as `a_ca_co` and `a_k_co`, and these three exchangeable cations are now labelled "uitwisselbaar" instead of "totale bodemvoorraad". The input range for `a_ca_co_po` is limited to 1–100 %. Bulk density is documented in g/cm³ throughout the calculator.

- [#876](https://github.com/nmi-agro/fdm/pull/876) [`b8d12f1`](https://github.com/nmi-agro/fdm/commit/b8d12f19fd2c7cb859ed500dd01115e24a8b5ebc) Thanks [@SvenVw](https://github.com/SvenVw)! - Update `safe-stable-stringify` to v3, which is used to hash calculation inputs for the cache.
- Updated dependencies [[`0faf07a`](https://github.com/nmi-agro/fdm/commit/0faf07a43c60272aa59ee51eabc4ac49c1168102), [`23d5b19`](https://github.com/nmi-agro/fdm/commit/23d5b19b517523ac206ac528ef59abbb5e9f144f)]:
  - @nmi-agro/fdm-data@0.24.0

## 0.38.1

### Patch Changes

- [#852](https://github.com/nmi-agro/fdm/pull/852) [`702c643`](https://github.com/nmi-agro/fdm/commit/702c643678d15caae37cffd7a1497c0ce73954ad) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix fields and measures that end exactly at the start of a calendar year still being returned for that year:

  - `b_end` and `m_end` are stored as entered. When fields and measures are read (`getField`, `getFields`, `updateField`, `getMeasure`, `getMeasures` and `getMeasuresForFarm`), an end date on 1 January (Europe/Amsterdam) is returned as the end of 31 December of the previous year. Ending a field or measure on 31 December or on 1 January therefore gives the same result, and it is no longer returned for the next calendar year.
  - A measure ended on 1 January no longer overlaps a measure of the same type that starts on 1 January.
  - Add `adjustEndDateAtYearStart`, `toFdmDateString`, `startOfDayInFdmTimeZone` and `FDM_TIME_ZONE`.

## 0.38.0

### Minor Changes

- [#808](https://github.com/nmi-agro/fdm/pull/808) [`ac78820`](https://github.com/nmi-agro/fdm/commit/ac7882026875aad8147b7a03ad094a36fa02fe52) Thanks [@SvenVw](https://github.com/SvenVw)! - `updateSoilAnalysis` can now also update the sampling date (`b_sampling_date`) and lower sampling depth (`a_depth_lower`) of the related soil sampling. Pass `null` for a nullable field, such as a BodemConditieScore indicator, to clear its value.

- [#802](https://github.com/nmi-agro/fdm/pull/802) [`4eb2599`](https://github.com/nmi-agro/fdm/commit/4eb25999b4eaab2fed1079eb9c59dee7d2e82b7a) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Upgrade better-auth to 1.7 and switch Microsoft sign-in from the generic OAuth plugin to the built-in Microsoft provider, keeping certificate based authentication and tenant support. Microsoft accounts are now identified by the `oid` claim, and a migration backfills the `account_id` of existing Microsoft accounts from their stored id_token.

## 0.37.0

### Minor Changes

- [#730](https://github.com/nmi-agro/fdm/pull/730) [`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf) Thanks [@SvenVw](https://github.com/SvenVw)! - When a farm has a verified relationship between an user and the farm (based on KvK number), the b_businessid_farm is not possible to update

- [#730](https://github.com/nmi-agro/fdm/pull/730) [`c5286b4`](https://github.com/nmi-agro/fdm/commit/c5286b4098cb76633c5032fb02013f4f4390a8cf) Thanks [@SvenVw](https://github.com/SvenVw)! - Add functions and table to store verified relationships between user and farm: addFarmVerification, getActiveFarmVerifications, getFarmVerifications, getLatestFarmVerification, isFarmVerifiedForPrincipal and revokeFarmVerification.

- [#773](https://github.com/nmi-agro/fdm/pull/773) [`da715c6`](https://github.com/nmi-agro/fdm/commit/da715c6e142a35c8a4b5d0ffe47fc18e2df84cc1) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Generated bemestingsplan PDFs are now saved in Google Cloud Storage and their up-to-dateness is checked by comparing the current data hash with the PDFs stored data hash.

### Patch Changes

- [#730](https://github.com/nmi-agro/fdm/pull/730) [`0b481fb`](https://github.com/nmi-agro/fdm/commit/0b481fb25ff5a66bfeed2461dc1a2620287a5ff9) Thanks [@SvenVw](https://github.com/SvenVw)! - Return the `audit_id` at `writeAuditEntry` instead of nothing
- Updated dependencies [[`800258c`](https://github.com/nmi-agro/fdm/commit/800258c90a2bebf54f6bdb2404570138541b9707)]:
  - @nmi-agro/fdm-data@0.23.1

## 0.36.0

### Minor Changes

- [#721](https://github.com/nmi-agro/fdm/pull/721) [`af8cf53`](https://github.com/nmi-agro/fdm/commit/af8cf53a82a2c3525c56977f2746c742d04cfdb7) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `m_stage_applicability` to the MeasureCatalogue and Measure items so it is returned for measures if they are applicable on farm or field level

- [#718](https://github.com/nmi-agro/fdm/pull/718) [`5bdd718`](https://github.com/nmi-agro/fdm/commit/5bdd718665ff0e549d12aeefc8e99ad6e7add5d8) Thanks [@SvenVw](https://github.com/SvenVw)! - Add `d_n_supply_base` as soil parameter (NLV, mineralisation by soil organic matter from soil) that can have a 'calculated' source

- [#712](https://github.com/nmi-agro/fdm/pull/712) [`5aa2d57`](https://github.com/nmi-agro/fdm/commit/5aa2d57759cbae2e44b56f88f961f58cb8146a3a) Thanks [@SvenVw](https://github.com/SvenVw)! - Add for `p_type_rvo` the Mestcodes for Renure: 130, 131, 132, 133, 134

- [#683](https://github.com/nmi-agro/fdm/pull/683) [`c2cdeb0`](https://github.com/nmi-agro/fdm/commit/c2cdeb02703a94409106fa0c54c97e26471aa46f) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Uploaded soil analysis PDFs are now stored in the GCS bucket, and the a_file_path in a soil analysis is set. With this, the user is able to later download the PDF. If the user deletes the soil analysis later, its saved PDF is deleted from the GCS bucket alongside it.

### Patch Changes

- [#693](https://github.com/nmi-agro/fdm/pull/693) [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate to TypeScript V7

- [#712](https://github.com/nmi-agro/fdm/pull/712) [`bb689c9`](https://github.com/nmi-agro/fdm/commit/bb689c922ed81bd90f8b26dfb18313f655a69cad) Thanks [@SvenVw](https://github.com/SvenVw)! - `syncFertilizerCatalogueArray` (and therefore `syncCatalogues`, run on app startup) now automatically acquires a newly introduced fertilizer catalogue product for every existing farm that already has that catalogue source enabled, mirroring the bulk-acquisition that happens when a new farm is created. Previously, only farms created after a product was added to the catalogue would ever see it; existing farms had no automatic or manual way to pick up new catalogue products (e.g. the new Renure BAAT products). This only applies to genuinely new catalogue items (first-time insert); updates to existing catalogue items are unaffected.

- [#690](https://github.com/nmi-agro/fdm/pull/690) [`def7e8f`](https://github.com/nmi-agro/fdm/commit/def7e8f6b378cf7b9dfd89ac15e630116cd113be) Thanks [@SvenVw](https://github.com/SvenVw)! - Switch the magic-link sign-in code to a 6-digit numeric code (previously an 8-character alphanumeric code). This ensures mobile devices consistently show a numeric keypad for entry and makes the code faster to type, while remaining safe from brute-forcing thanks to the existing 5-attempts-per-15-minutes rate limit on code verification.

- [#660](https://github.com/nmi-agro/fdm/pull/660) [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate for linting and formatting from Biome to oxlint and oxfmt

- Updated dependencies [[`a73a977`](https://github.com/nmi-agro/fdm/commit/a73a97733453191cd486f3261f5bb613a7f8b512), [`30f2748`](https://github.com/nmi-agro/fdm/commit/30f274831dfcc0b8404046e2e8c103e8d48e28a6), [`f09806b`](https://github.com/nmi-agro/fdm/commit/f09806b1df03d193740dcdbe578be42ffc611b48), [`5da4dc5`](https://github.com/nmi-agro/fdm/commit/5da4dc5445c6c4613dcab9e8a78ce9ccff4867ad)]:
  - @nmi-agro/fdm-data@0.23.0

## 0.35.0

### Minor Changes

- [#711](https://github.com/nmi-agro/fdm/pull/711) [`845197e`](https://github.com/nmi-agro/fdm/commit/845197e28776b331f6d44e0eb64dc144e786f8f3) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Now users are able to see farm invitations for their organization even if they are just a member. This is handled through the new `include_readonly` flag that can be passed to the fdm-core `listPendingInvitationsForUser` and `listPendingInvitationsForPrincipal` methods. In fdm-app the users see no accept and decline buttons, and a message that says their admin can accept or decline the invitation, if they can't accept or decline the invitation themselves.

## 0.34.1

### Patch Changes

- Updated dependencies [[`af91940`](https://github.com/nmi-agro/fdm/commit/af91940e7b683741787b6c37ed53580a815bfd2c), [`2a169b4`](https://github.com/nmi-agro/fdm/commit/2a169b467d8bd3900fae8f85bf19ff807312f1ce)]:
  - @nmi-agro/fdm-data@0.22.0

## 0.34.0

### Minor Changes

- [#636](https://github.com/nmi-agro/fdm/pull/636) [`98e0127`](https://github.com/nmi-agro/fdm/commit/98e0127bd3f02e193ad57a1cfef18fc10df40c67) Thanks [@SvenVw](https://github.com/SvenVw)! - Switch to use certificates for sign-in with Microsoft instead of using a client secret to improve security

- [#632](https://github.com/nmi-agro/fdm/pull/632) [`98edeca`](https://github.com/nmi-agro/fdm/commit/98edecaebdd50ae8f0e26980cc2fc9c642e3cad9) Thanks [@SvenVw](https://github.com/SvenVw)! - Add visual soil analysis (BCS) data model and CRUD functions.
  - BCS indicator scores (`a_ss_bcs` … `a_rt_bcs`) added directly to `soil_analysis` table; soil sampling links analysis to field via `b_id_sampling`
  - New tables: `soil_image` (stores GCS path, type, order, caption per sampling event) and `soil_image_annotating` (pins, circles, arrows, freehand drawings with optional BCS indicator link)
  - Column naming follows FDM conventions: `a_image_path`, `a_image_type`, `a_image_order`, `a_image_caption`; annotation columns `a_image_annotation_type`, `a_image_annotation_coordinates` (jsonb), `a_image_annotation`, `a_image_annotation_bcs`, `a_image_annotation_order`
  - New functions: `addSoilImage`, `getSoilImages`, `removeSoilImage`, `addSoilImageAnnotation`, `updateSoilImageAnnotation`, `removeSoilImageAnnotation`
  - Authorization: `soil_image` added as a named resource in the chain (farm → field → soil_image via `b_id_sampling`)
  - Database migration included (`0030_graceful_hawkeye.sql`)

### Patch Changes

- [#634](https://github.com/nmi-agro/fdm/pull/634) [`afdd78f`](https://github.com/nmi-agro/fdm/commit/afdd78f16fad2aef17e03e4eace48628ef7a2d51) Thanks [@SvenVw](https://github.com/SvenVw)! - Resolve all TypeScript errors in `fdm-app`, making it fully type-safe. Includes `MultiPolygon` support in `fdm-core` schema types and geometry fixes in `fdm-rvo`.

## 0.33.0

### Minor Changes

- [#606](https://github.com/nmi-agro/fdm/pull/606) [`df22bcb`](https://github.com/nmi-agro/fdm/commit/df22bcb2516cfb04cfe97ab6f490e9a003a67ff5) Thanks [@SvenVw](https://github.com/SvenVw)! - Add BLN3 measures tables and CRUD layer. New schema tables `measures_catalogue`, `measures`, and `measure_adopting` follow the action-asset model. Exports `addMeasure`, `getMeasure`, `getMeasures`, `getMeasuresForFarm`, `getMeasuresFromCatalogue`, `updateMeasure`, `removeMeasure`, `syncMeasuresCatalogueArray`, `enableMeasureCatalogue`, `disableMeasureCatalogue`, `isMeasureCatalogueEnabled`, `getEnabledMeasureCatalogues`, and the `Measure` / `MeasureCatalogue` types. `syncCatalogues` now accepts an optional `nmiApiKey` to populate the measures catalogue. All existing farms have the `bln` catalogue enabled by default via migration.

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`e12afe4`](https://github.com/nmi-agro/fdm/commit/e12afe49ad898412dfe12f487b6a4ca46c57c66f) Thanks [@SvenVw](https://github.com/SvenVw)! - Add API key support and audit channel tracking

  Users can now authenticate with personal API keys in addition to browser sessions. The database schema includes a new table for storing API keys securely (hashed), and every permission check now records whether it was triggered from the web app or the API.

### Patch Changes

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`8e454a3`](https://github.com/nmi-agro/fdm/commit/8e454a3d9af12a66b7f13ae0dd7d5e72c2d0a857) Thanks [@SvenVw](https://github.com/SvenVw)! - Add permission check to getFertilizer and deleteFertilizer

- [#611](https://github.com/nmi-agro/fdm/pull/611) [`c30057e`](https://github.com/nmi-agro/fdm/commit/c30057ea07f4646bd588d93a1eba894733076dae) Thanks [@SvenVw](https://github.com/SvenVw)! - Store the credential_id in the audit table, thus session_id (when using the application) or key_id (when using the api).

- Updated dependencies [[`3319d6a`](https://github.com/nmi-agro/fdm/commit/3319d6a3b4c51dabe8e1813570350e9a851f0dd6)]:
  - @nmi-agro/fdm-data@0.21.0

## 0.32.1

### Patch Changes

- [#624](https://github.com/nmi-agro/fdm/pull/624) [`463e0c1`](https://github.com/nmi-agro/fdm/commit/463e0c1127bd9f5fe33fe971458719fe1459d0e3) Thanks [@SvenVw](https://github.com/SvenVw)! - Fixes to retrieve custom fertilizers when user has access to farm via organization

## 0.32.0

### Minor Changes

- [#565](https://github.com/nmi-agro/fdm/pull/565) [`3ce3f81`](https://github.com/nmi-agro/fdm/commit/3ce3f81256b84d1311b1ffda2eeabd9785f48964) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - addFertilizerApplication and updateFertilizerApplication functions now expect an application value in the unit defined for the fertilizer, instead of kg/ha for every fertilizer. The unit is included in the return values of `getFertilizer`, `getFertilizers` etc. as `p_app_amount_unit`. `getFertilizerApplication`, `getFertilizerApplications` etc. now include `p_app_amount_display` and `p_app_amount_unit` which are to be shown to the user instead of p_app_amount and `kg/ha`.

### Patch Changes

- [#557](https://github.com/nmi-agro/fdm/pull/557) [`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b) Thanks [@SvenVw](https://github.com/SvenVw)! - Bump to TypeScript V6

- [#591](https://github.com/nmi-agro/fdm/pull/591) [`e396027`](https://github.com/nmi-agro/fdm/commit/e396027e4422b0dbb402ed7d965d155c7c79424c) Thanks [@SvenVw](https://github.com/SvenVw)! - In case Microsoft does not provide an email address at sign-in, ask users to use the magic link instead

- [#587](https://github.com/nmi-agro/fdm/pull/587) [`b278794`](https://github.com/nmi-agro/fdm/commit/b278794c06af35ce5996965f6bfa020332e6270f) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Created missing database indices for the field acquiring and discarding, cultivation starting and ending, fertilizer catalogue enabling, and cultivation catalogue selecting tables, improving the performance of various getSomething functions.

- [#559](https://github.com/nmi-agro/fdm/pull/559) [`7d01bfc`](https://github.com/nmi-agro/fdm/commit/7d01bfcebb3e17dfa16217d462012976dff034d9) Thanks [@SvenVw](https://github.com/SvenVw)! - Drop support for pglite as it is not used and not planned to be used anymore

- [#559](https://github.com/nmi-agro/fdm/pull/559) [`1d8bbf1`](https://github.com/nmi-agro/fdm/commit/1d8bbf18f00b237dfd99272b9a0662d352d27d53) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate from rollup to tsdown

- Updated dependencies [[`a922790`](https://github.com/nmi-agro/fdm/commit/a922790e92121bf5c1371885e17533fab3c27bf8), [`fa0fc06`](https://github.com/nmi-agro/fdm/commit/fa0fc06516ec743dd29b285c020e501c98d5868b), [`1d8bbf1`](https://github.com/nmi-agro/fdm/commit/1d8bbf18f00b237dfd99272b9a0662d352d27d53)]:
  - @nmi-agro/fdm-data@0.20.0

## 0.31.2

### Patch Changes

- [#583](https://github.com/nmi-agro/fdm/pull/583) [`8aa9fb4`](https://github.com/nmi-agro/fdm/commit/8aa9fb405136da1d7c7b2928be8c14112c7c3a07) Thanks [@SvenVw](https://github.com/SvenVw)! - Fixed a performance issue where parallel calculator cache INSERT queries caused PostgreSQL lock contention, leading to nitrogen balance page timeouts (~90s requests). Cache writes (`setCachedCalculation`) and error logging (`setCalculationError`) in `withCalculationCache` are now fire-and-forget, eliminating the INSERT bottleneck while still persisting results asynchronously.

## 0.31.1

### Patch Changes

- [#552](https://github.com/nmi-agro/fdm/pull/552) [`9dfd545`](https://github.com/nmi-agro/fdm/commit/9dfd545b834f90492d3599a0e82fe66978e56889) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Fixes some type issues at tests for missing invitations

## 0.31.0

### Minor Changes

- [#515](https://github.com/nmi-agro/fdm/pull/515) [`ae7d3c9`](https://github.com/nmi-agro/fdm/commit/ae7d3c98be19fb2cd3abf8b5de37f0e5312fd557) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Added `getEnabledCultivationCataloguesForFarms` and `getEnabledFertilizerCataloguesForFarms` to retrieve the enabled catalogues for multiple farms in one query. Added `getCultivationsFromCatalogues` and `getFertilizersFromCatalogues` to fetch catalogue items for a given list of catalogue source IDs. These composable building blocks replace the removed `getCultivationsFromCatalogueForFarms` and `getFertilizersFromCatalogueForFarms` functions.

- [#519](https://github.com/nmi-agro/fdm/pull/519) [`69122ba`](https://github.com/nmi-agro/fdm/commit/69122ba66cdb6eb791e0fb51acd0f042d8ac7a71) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Renamed CultivationCatalogue's `b_lu_eom_residues` to `b_lu_eom_residue` to make it consistent with fdm-data.

- [#547](https://github.com/nmi-agro/fdm/pull/547) [`0f359ad`](https://github.com/nmi-agro/fdm/commit/0f359adc81efdac957fadab687ac1d61c8ddfc05) Thanks [@SvenVw](https://github.com/SvenVw)! - Add farm-level batch query functions to avoid N+1 database round-trips when processing all fields of a farm at once.

  New functions (all return a `Map` keyed by field or cultivation ID):
  - `getCultivationsForFarm(fdm, principal_id, b_id_farm, timeframe?)` → `Map<b_id, Cultivation[]>`
  - `getSoilAnalysesForFarm(fdm, principal_id, b_id_farm, timeframe?)` → `Map<b_id, SoilAnalysis[]>`
  - `getFertilizerApplicationsForFarm(fdm, principal_id, b_id_farm, timeframe?)` → `Map<b_id, FertilizerApplication[]>`
  - `getHarvestsForFarm(fdm, principal_id, b_id_farm, timeframe?)` → `Map<b_lu, Harvest[]>`
  - `getCurrentSoilDataForFarm(fdm, principal_id, b_id_farm, timeframe?)` → `Map<b_id, CurrentSoilData>`

  Each function performs a single farm-level permission check and retrieves all data for the farm in one query, grouping results in memory by field or cultivation ID.

### Patch Changes

- [#535](https://github.com/nmi-agro/fdm/pull/535) [`6b00be9`](https://github.com/nmi-agro/fdm/commit/6b00be9c0999b3510a3af86b64d2002ee66ecc1b) Thanks [@SvenVw](https://github.com/SvenVw)! - Set minimum node.js version to v24

- [#499](https://github.com/nmi-agro/fdm/pull/499) [`21ef50a`](https://github.com/nmi-agro/fdm/commit/21ef50aa3c9e2b59366b1d27183cf9306c8dbe33) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Updated better-auth to 1.5.

- [#504](https://github.com/nmi-agro/fdm/pull/504) [`2fb53de`](https://github.com/nmi-agro/fdm/commit/2fb53dee72bee18b6db11de2939699e2d567f336) Thanks [@SvenVw](https://github.com/SvenVw)! - Add missing parameters to Fertilizer type

- Updated dependencies [[`6e1dcea`](https://github.com/nmi-agro/fdm/commit/6e1dceacdbbe2adf3daea171924bba8e26c3dcde), [`6b00be9`](https://github.com/nmi-agro/fdm/commit/6b00be9c0999b3510a3af86b64d2002ee66ecc1b), [`7e07507`](https://github.com/nmi-agro/fdm/commit/7e07507a30fa3876a969346e6cef8d310d318bdc), [`4463c5b`](https://github.com/nmi-agro/fdm/commit/4463c5b49b6c297ceb1ce9222aafa231dcdb01de)]:
  - @nmi-agro/fdm-data@0.19.3

## 0.30.1

### Patch Changes

- [#528](https://github.com/nmi-agro/fdm/pull/528) [`e9a3cd4`](https://github.com/nmi-agro/fdm/commit/e9a3cd4de585c2e05fc215ff0c5e758005c48f73) Thanks [@SvenVw](https://github.com/SvenVw)! - Set `emailVerified` to `true` when using social sign-ins

## 0.30.0

### Minor Changes

- [#470](https://github.com/nmi-agro/fdm/pull/470) [`ecd4d21`](https://github.com/nmi-agro/fdm/commit/ecd4d2184de555cbace8d031d0b63d121de9971f) Thanks [@SvenVw](https://github.com/SvenVw)! - Instead of directly granting roles, `grantRoleToFarm` now creates a pending invitation (7-day expiry) that must be accepted by the target principal. The invitation system has been refactored to be resource-agnostic, so any resource type (farm, field, etc.) can be shared via invitations.

  **New generic functions (work for any resource):**
  - `createInvitation` — creates a pending invitation for a resource
  - `acceptInvitation` — accepts a pending invitation and grants the role
  - `declineInvitation` — declines a pending invitation
  - `listPendingInvitationsForPrincipal` — lists pending invitations for a principal across all resources
  - `autoAcceptInvitationsForNewUser` — auto-accepts email-based invitations on email verification

  **Farm-specific functions:**
  - `listPendingInvitationsForFarm` — lists active invitations for a farm (requires share permission)
  - `listPendingInvitationsForUser` — lists pending farm invitations for the current user, enriched with farm name and org name

- [#477](https://github.com/nmi-agro/fdm/pull/477) [`4fe42b1`](https://github.com/nmi-agro/fdm/commit/4fe42b1b0345c20ccb4b6697174259dd3ccbef6b) Thanks [@SvenVw](https://github.com/SvenVw)! - Add function `cancelInvitationForFarm` and `updateRoleOfInvitationForFarm` to enable managing invitations

- [#426](https://github.com/nmi-agro/fdm/pull/426) [`1ac14fe`](https://github.com/nmi-agro/fdm/commit/1ac14fed4dca7a830f5d51c498976c0d17e53868) Thanks [@BoraIneviNMI](https://github.com/BoraIneviNMI)! - Farm roles are now provided as a list of objects with keys `role`, `principal_id`, and `principal_type` ("user" or "organization") in order to provide more context to the user.

### Patch Changes

- [#474](https://github.com/nmi-agro/fdm/pull/474) [`5579ab3`](https://github.com/nmi-agro/fdm/commit/5579ab3674d963e194aa8295b706266f591cbb45) Thanks [@SvenVw](https://github.com/SvenVw)! - Migrate organization from `SvenVw` to `nmi-agro`

- Updated dependencies [[`5579ab3`](https://github.com/nmi-agro/fdm/commit/5579ab3674d963e194aa8295b706266f591cbb45)]:
  - @nmi-agro/fdm-data@0.19.2

## 0.29.0

### Minor Changes

- [#403](https://github.com/nmi-agro/fdm/pull/403) [`ae0468c`](https://github.com/nmi-agro/fdm/commit/ae0468c9b37f1326634bff24bd667ec5003d4bed) Thanks [@SvenVw](https://github.com/SvenVw)! - Remove organization functions as better-auth can handle them now server-side as well

- [#407](https://github.com/nmi-agro/fdm/pull/407) [`c316515`](https://github.com/nmi-agro/fdm/commit/c3165156c249931f56a97fa4a0b82493a5e25c9b) Thanks [@SvenVw](https://github.com/SvenVw)! - For withCalculationCache add the option to provide which sensitive keys should be redacted in the cache

- [#422](https://github.com/nmi-agro/fdm/pull/422) [`da3e50a`](https://github.com/nmi-agro/fdm/commit/da3e50a571483c576dd88abecd3e70ca0b9f22ba) Thanks [@SvenVw](https://github.com/SvenVw)! - Replace the derived field parameter `b_isproductive` with the stored parameter `b_bufferstrip` so users can set it explicitly.

- [#422](https://github.com/nmi-agro/fdm/pull/422) [`bcd3a32`](https://github.com/nmi-agro/fdm/commit/bcd3a3289c9a13ffc36ea108e502661496164bf7) Thanks [@SvenVw](https://github.com/SvenVw)! - Set for existing fields the b_bufferstrip based on the same logic as in determineIfFieldIsBuffer

### Patch Changes

- [#403](https://github.com/nmi-agro/fdm/pull/403) [`75553c4`](https://github.com/nmi-agro/fdm/commit/75553c41830c8519788a68560d9403192790d051) Thanks [@SvenVw](https://github.com/SvenVw)! - Fix type of FdmAuth by including plugins and other settings

## 0.28.0

### Minor Changes

- 1885f8a: Implement read-safe OTP generation for magic links and add custom rate limiting for the verification endpoint.

### Patch Changes

- 022a347: Cultivation ending date can now be cleared. If the cultivation can only be harvested once, any harvestings are deleted along with the cultivation ending date.
- 2c5de99: Make fdm-data, fdm-calculator and fdm-data fully type-safe, including inferring dependencies in the monorepo
- Updated dependencies [2c5de99]
  - @nmi-agro/fdm-data@0.19.1

## 0.27.0

### Minor Changes

- d8dcd23: Added the optional `strict` parameter to the `checkPermission` function, which, when specified as false, disables audit logging, and throwing an exception if the principal has no permission.
- 7a8f5a9: Add dry matter content column (`b_lu_dm`) to cultivation catalogue for standardizing harvest parameter calculations
- dd3a6f1: Add `b_lu_harvestcat` to cultivations_catalogue table to define which class of harvest parameters the cultivation uses
- f51b412: When adding a cultivation with b_lu_harvestable is 'once' the harvest will get default values for the relevant harvest parameters
- f51b412: Add getDefaultsForHarvestParameters to get default values for various relevant harvest parameters of a cultivation
- 92fdf21: Add `b_lu_eom` and `b_lu_eom_residue` as new parameters in cultivation catalogue to list the input of effective organic matter content via the crop and the residue

### Patch Changes

- 6f51ad5: Members of an organization now inherit its roles on a farm properly.
- 0268ecd: Optimize build configuration:
  - Fix issue where dependencies could be accidentally bundled into the output.
  - Improve development build performance by skipping minification.
  - Standardize source map generation.

- Updated dependencies [43d35b2]
- Updated dependencies [cd8a771]
- Updated dependencies [0268ecd]
- Updated dependencies [b24d2d1]
- Updated dependencies [9283c86]
- Updated dependencies [b24d2d1]
  - @nmi-agro/fdm-data@0.19.0

## 0.26.1

### Patch Changes

- Updated dependencies [ed53b86]
  - @nmi-agro/fdm-data@0.18.1

## 0.26.0

### Minor Changes

- a226f7e: Adds `b_lu_start_default` and `b_date_harvest_default` to cultivations catalogue as the default start and harvest dates of a cultivation
- a00a331: Add the functions `setGrazingIntention`, `removeGrazingIntention`, `getGrazingIntention` and `getGrazingIntentions` to manage if a farm is planning to do grazing
- 8f9d4ff: Improve check for `b_isproductive` by checking if name contains 'buffer'
- 2f7b281: Adds getDefaultDatesOfCultivation as helper function to determine default dates for cultivations
- c939de9: Add the table `intending_grazing` to store if the farm is planning to perform grazing
- b58cd07: Add the functions `addOrganicCertification`, `isOrganicCertificationValid`, `listOrganicCertifications`, `getOrganicCertification`, and `removeOrganicCertification` to manage organic certifications of a farm.
- b58cd07: Add tables `organic_certifications` and `organic_certifications_holding`to store information of farm if they have organic certificates
- ac5d94f: Add `p_type_rvo` as new parameter to fertilizersCatalogue. It describes the 'Mestcode' according to RVO (Dutch government)
- 91d4103: Add new db schema `fdm-calculator` to cache calculation results and store calculation errors. The decorator function `withCalculationCache` enables adds the functionality to add caching to calculator functions

### Patch Changes

- 6bcb528: Add the missing options for b_acquiring_method: "In gebruik van een terreinbeherende organisatie" (nl_03), "Tijdelijk gebruik in het kader van landinrichting" (nl_04), "Pacht van geringe oppervlakten" (nl_10) and "Natuurpacht" (nl_11)
- Updated dependencies [97083dd]
- Updated dependencies [d6b8900]
  - @nmi-agro/fdm-data@0.18.0

## 0.25.1

### Patch Changes

- Updated dependencies [e4ce36a]
  - @nmi-agro/fdm-data@0.17.1

## 0.25.0

### Minor Changes

- af57dd1: Add `removeFarm` to delete a farm and all of the related data to it
- 29b0937: Adds `b_isproductive` to output of `getCultivationPlan`
- aa7a1b1: Expose `b_perimeter` and `b_isproductive` in the output of `getField` and `getFields`
- 8cc6e4a: Add function `isAllowedToDeleteFarm` to check if principal has the right to delete a farm
- 5cf76d4: Made the magic link email timeout 15 minutes.

### Patch Changes

- 86e16c2: Removed `null` for `p_app_date` at FertilizerApplication
- Updated dependencies [16270d6]
- Updated dependencies [e844f9d]
  - @nmi-agro/fdm-data@0.17.0

## 0.24.2

### Patch Changes

- 787fa53: Fix `getFields` filtering: include fields acquired before the timeframe start if they overlap the timeframe (end is within the timeframe or undefined).
- cd4cc8a: Fields are sorted by descending area instead of alphabetical name.

## 0.24.1

### Patch Changes

- e964a18: Fix to return cultivations at `getCultivationPlan` and `getCultivation` when cultivation starts before `timeFrame.start` and has no `ending date
- 0c29661: Fixes validation check that harvest or end date of cultivation cannot happen on start date of cultivation

## 0.24.0

### Minor Changes

- 344e75c: Add `b_lu_variety` to `cultivations` for selecting the variety of a cultivation and `b_lu_variety_options` to list the possible varieties of a cultivation

### Patch Changes

- Updated dependencies [34ce6df]
- Updated dependencies [5790000]
- Updated dependencies [34ce6df]
  - @nmi-agro/fdm-data@0.16.0

## 0.23.2

### Patch Changes

- 828ad89: Remove unnecessary line in DB migration

## 0.23.1

### Patch Changes

- d331cca: Fix that the classes of `b_gwl_class` are aligned with the latest definition

## 0.23.0

### Minor Changes

- 52e0959: Add `b_area` to output `getCultivationPlan`
- 0f8e4eb: Refactor b_acquiring_method options to align with RVO codes
- b502367: Add function updateHarvest to update values of an harvest event
- b40cffa: Add derogation and functions to manage derogation `addDerogation`, `removeDerogation`, `listDerogations` and `isDerogationGrantedForYear`
- 51722cc: Add `listAvailableAcquiringMethods` to retrieve all acquiring-method options.
- 2ac1471: Add function `removeField` to delete a field and all cascading data (e.g. cultivations, soil analysis, etc.) as well

### Patch Changes

- db5e7fe: Update dependencies
- cbf5340: Fix exception when removing a cultivation with an harvest
- Updated dependencies [db5e7fe]
- Updated dependencies [6821ee9]
  - @nmi-agro/fdm-data@0.15.0

## 0.22.1

### Patch Changes

- Updated dependencies [ffd1b3e]
  - @nmi-agro/fdm-data@0.14.1

## 0.22.0

### Minor Changes

- ce5ffa8: Add parameter `p_ef_nh3` to the fertilizersCatalogue to represent the ammonia emission factor of a fertilizer.
- 780e8c4: Add syncing of `baat` catalogue for fertilizers
- a58b367: Add the new function `getSoilParameterDescription` to obtain details about fertilizer parameters
- afe2a32: Add `b_lu_croprotation` to the output of `getCultivation` and `getCultivations`.
- e6c0fa3: Add parameters `p_no3_rt` and `p_nh4_rt` to `fertilizerCatalogue`
- 75693e4: Add the parameter `p_app_method_options` to `fertilizer_catalogue` to represent the possible methods that can be used to apply the fertilizer

### Patch Changes

- b6721b4: Fix typo for `p_cr_rt` at input of addFertilizerToCatalogue
- ac05d8b: Fixes a bug in `syncCatalogue` where, when an item already exists but its hash has changed, the other properties were not updated
- Updated dependencies [093784b]
- Updated dependencies [e37b6f0]
- Updated dependencies [7f95233]
- Updated dependencies [a898e30]
  - @nmi-agro/fdm-data@0.14.0

## 0.21.1

### Patch Changes

- 8cb4399: Fix typo in parameter name `p_cl_rt` in the type Fertilizer
- Updated dependencies [5eb6ef2]
  - @nmi-agro/fdm-data@0.13.1

## 0.21.0

### Minor Changes

- 004c58d: Add option to sign in with magic-link
- 7b447f6: Make the function `createDisplayUserName` available
- 842aac4: Add the function `updateUserProfile` to update the profile parameters of the user

### Patch Changes

- 7b447f6: Make the type `FdmAuth` available

## 0.20.0

### Minor Changes

- e260795: Add `a_c_of` to soil analysis. It represents the amount of organic carbon (g C / kg) that is reported on the soil analysis
- 0dc93fd: Change `a_source` to a list of options
- 5a3bf78: Add `b_n_fixation` as property of cultivation catalogue. It represents the amount of nitrogen that can be fixated by the cultivation as kg N / ha
- 249138c: Add `a_nmin_cc` as parameter for soil analysis
- f05e1cb: Add `b_lu_n_residue` as property of cultivation catalogue. It represents the nitrogen content (g N / kg) of the crop residues for the cultivation that can be used as a default.
- 9a5be3b: Add parameter `m_cropresidue` to cultivationEnding to indicate whether crop residues are left behind or not when cultivation is ended
- 6292cf3: Add function lookup for users and organizations
- f05e1cb: Add `b_lu_hi` as property of cultivation catalogue. It represents the fraction of the crop biomass that is commercially valueable
- 286abb9: The response of `getFarm` and `getFarms` include now the roles on the farm that the principal has
- bdf0cb0: This change introduces a suite of helper functions within `fdm-core` to facilitate comprehensive organization management and user interaction as `better-auth` does not provide server functions to interact with organizations. These functions enable users and administrators to manage organizations, invite members, and control access.
  - `createOrganization`: Creates a new organization.
  - `updateOrganization`: Updates an existing organization.
  - `getOrganization`: Retrieves information about a specific organization.
  - `checkOrganizationSlugForAvailability`: Checks if a given organization slug is available for use.
  - `getOrganizationsForUser`: Retrieves a list of organizations a user belongs to.
  - `deleteOrganization`: Deletes an organization.
  - `getUsersInOrganization`: Retrieves a list of users within a specific organization.
  - `removeUserFromOrganization`: Removes a user from an organization.
  - `updateRoleOfUserAtOrganization`: Updates the role of a user within an organization.
  - `inviteUserToOrganization`: Sends an invitation to a user to join an organization.
  - `getPendingInvitationsForUser`: Retrieves a list of pending invitations for a user.
  - `getPendingInvitation`: Retrieves a specific pending invitation.
  - `acceptInvitation`: Accepts a pending invitation to join an organization.
  - `rejectInvitation`: Rejects a pending invitation to join an organization.
  - `getPendingInvitationsForOrganization`: Retrieves a list of pending invitations for an organization.
  - `cancelPendingInvitation`: Cancels a pending invitation to join an organization.

- 343c580: At soil sampling rename `a_depth` to `a_depth_lower` and add `a_depth_upper`
- e260795: Add `a_density_sa` to soil analysis. It represents the soil bulk density (g/cm^3) that is reported on a soil analysis
- 18f195b: Add `b_centroid` to output of `getField` and `getFields`. It repesents the [longitude, latitude] of the center of the field
- 7e881c1: Add new soil parameters: `a_al_ox`, `a_ca_co`, `a_ca_co_po`, `a_caco3_if`, `a_cec_co`, `a_cn_fr`, `a_com_fr`, `a_cu_cc`, `a_fe_ox`, `a_k_cc`, `a_k_co`, `a_k_co_po`, `a_mg_cc`, `a_mg_co`, `a_mg_co_po`, `a_n_pmn`,`a_p_ox`, `a_p_rt`, `a_p_sg`, `a_p_wa`, `a_ph_cc`, `a_s_rt`, `a_sand_mi`, `a_silt_mi`, `a_zn_cc`
- c44812f: Adds `a_cn_fr` as property of soil analysis. It represents the carbon to nitrogen (-) ratio reported on a soil analysis
- ec0494c: Add `b_lu_n_harvestable` as property of cultivation catalogue. It represents the nitrogen content (g N / kg) of the harvestable parts of the crop for a cultivation and can be used as default
- ec0494c: Add `b_lu_yield` as property of cultivation catalogue. It represents an average dry matter yield (kg / ha) for the cultivation that can be used as default
- 6676992: Adds functions to manage user and organization access to farms.

  **New Functions:**
  - `grantRoleToFarm`: Grants a role to a principal (user/org) on a farm.
  - `isAllowedToShareFarm`: Checks if a principal can share a farm.
  - `listPrincipalsForFarm`: Lists principals with access to a farm.
  - `revokePrincipalFromFarm`: Removes access for a principal.
  - `updateRoleOfPrincipalAtFarm`: Updates a principal's role.

  **Purpose:** Enables granular control over farm data access between users and organizations.

- 4027c9a: Add `a_nh4_cc` and `a_no3_cc` to soil analysis

### Patch Changes

- c44812f: Add `a_n_rt` as property of soil analysis. It represents the total nitrogen content (mg N / kg) as reported on a soil analysis
- cf399ca: Make types `Harvestable`, `Harvest` and `HarvestableAnalysis` available
- ef8a2c6: Add `b_lu_croprotation` as property to cultivation catalogue. It represents the type in the crop rotation
- 13210e6: Limit that each harvest can have only 1 harvestable and not multiple
- a550805: Rename types `getFertilizerType` and `GetFertilizerApplicationsType` to `Fertilizer` and `FertilizerApplication`
- d4a7e02: Make types `Cultivation`, `CultivationPlan`, `CultivationCatalogue` available
- e0a779c: Round `b_area`at `getField` and `getFields` to 2 decimals
- dd7bb7b: Make type `SoilAnalysis` available
- 0a546d4: Make type `Field` available
- Updated dependencies [af2c6a2]
  - @nmi-agro/fdm-data@0.13.0

## 0.19.0

### Minor Changes

- eed1780: Provide the auth settings as input argument instead of environmental variables

## 0.18.0

### Minor Changes

- c240486: Adapt function `addFertilizerToCatalogue` to add custom fertilizers for a farm
- 82f4767: Add function `getSoilParameterDescription` to obtain a description of the soil parameters
- a52796a: Add function `updateFertilizerFromCatalogue` to alter properties of custom fertilizer
- 9ea6795: Change at `getSoilAnalysis` argument `b_id` to `a_id` to retrieve details of specific soil analysis
- a259ff6: Add to the output of `getFertilizer` and `getFertilizers` the values for `p_type_*` and `p_source`
- 0944ef1: Add `timeframe` argument to `getCultivations`, `getCultivationPlan`, `getFertilizerApplications`, `getFields`, `getHarvests` and `getSoilAnalyses`
- 9f4d818: Add `getCurrentSoilData` to retrieve for every soil parameter the most recent value

### Patch Changes

- e9926cb: Rename `p_cl_cr` to `p_cl_rt` as the previous name was a typo
- 01081b3: Rename db migration files to version tags
- d693cdb: Fix that soil data without sampling date is not excluded
- 175ea6a: Minify the code during rollup with terser
- Updated dependencies [e9926cb]
- Updated dependencies [7e66231]
- Updated dependencies [1218ab7]
- Updated dependencies [175ea6a]
  - @nmi-agro/fdm-data@0.12.0

## 0.17.0

### Minor Changes

- 9bfd0a8: Improved parsing of names of Microsoft accounts at registration

## 0.16.0

### Minor Changes

- e134cfc: Remove `migrateFdmServer` as it is replaced by `runMigration`

## 0.15.0

### Minor Changes

- b601b5f: Add tables `fertilizer_catalogue_enabling` and `cultivation_catalogue_selecting` to store which catalogues at farm level are enabled
- f056396: Add `syncCatalogues` to enabling syncing of catalogue data in fdm instance and `fdm-data`
- cdb1d02: Add the functions `getEnabledFertilizerCatalogues`, `getEnabledCultivationCatalogues`, `enableFertilizerCatalogue`, `enableCultivationCatalogue`, `disableCultivationCatalogue`, `disableFertilizerCatalogue`, `isFertilizerCatalogueEnabled` and `isCultivationCatalogueEnabled`
- 9a6e329: The function `getFertilizersFromCatalogue` and `getCultivationFromCatalogue` now require `principal_id` and `b_id_farm` as argument

### Patch Changes

- 9b1f522: Fix documentation about `addFertilizer`, so that it describes acquiring a fertilizer not applying
- Updated dependencies [7499eae]
- Updated dependencies [c93c076]
- Updated dependencies [5a93b69]
- Updated dependencies [ae3447f]
  - @nmi-agro/fdm-data@0.11.0

## 0.14.0

### Minor Changes

- 4d1dbd9: Rename table `cultivation_terminating` to `cultivation_ending`
- 4d1dbd9: Rename `b_terminating_date` to `b_lu_end`
- 0224544: Rename table `field_sowing` to `cultivation_starting`
- 0b28bd5: Rename `b_harvesting_date` to `b_lu_harvest_date`
- 1a295b0: Rename `b_discarding_date` to `b_end`
- 972bac8: Rename `b_sowing_date` to `b_lu_start`
- 7387530: Rename `b_acquiring_date` to `b_start`

### Patch Changes

- 6a01698: Fix value for option `-` at `b_gwl_class`

## 0.13.0

### Minor Changes

- 9830186: Add `createFdmAuth` to create a better-auth instance for fdm

### Patch Changes

- 06619e7: Rename schema `fdm-dev` to `fdm`

## 0.12.0

### Minor Changes

- 5d2871e: Add `b_lu_harvestable` to the table `cultivations_catalogue`
- 644a159: Switch format of `b_geometry` from WKT to GeoJSON
- e518d78: Export the interfaces `getFertilizerType` and `getFertilizerApplicationType`
- 9e05058: Add properties of harvestable analysis: b*lu*[n/p/l]\_[harveable/residue]
- d2a2ab7: Renamed column `b_harvest_date` to `b_harvesting_date`
- 488f898: For `addCultivation` and `updateCultivation` automatically add harvest if `b_terminating_date` is set and `b_lu_harvestable_type` is `once`
- aede4a7: Add `harvests` to output of `getCultivationPlan`
- 9e6f2d7: Add the functions `addHarvest`, `getHarvest`, `getHarvests`, `removeHarvest`

### Patch Changes

- 1b435a3: Drop `drizzle-graphql` as dependency while it is not used
- ed82ff6: Fix that typescript declarations are included in the build
- d2a2ab7: Add `b_harvesting_id` to table `cultivation_harvesting`
- 644a159: Remove `wkx` as a dependency

## 0.11.3

### Patch Changes

- bc52f62: Rename `b_terminate_date` to `b_terminating_date` to be consistent with other parameter names
- 9b53632: Add function to standardize error handling across functions

## 0.11.2

### Patch Changes

- 444bff1: Use global setup for fdm-core unit tests to prevent concurrent migration errors
- 444bff1: Add Github Action for unit test and coverage

## 0.11.1

### Patch Changes

- 0d80fcb: Fix updateCultivation bug due to missing {

## 0.11.0

### Minor Changes

- 341b0a3: Changed type of `b_manage_start` and `b_manage_end` to `timestamptz`
- 0d97679: Add to output of `getFertilizerApplication` and `getFertilizerApplications` the parameters `p_id_catalogue` and `p_name_nl`
- f7d7a50: Rename `b_manage_start` to `b_acquiring_date` and `b_manage_end` to `b_discarding_date`
- 899b99c: Add tables `cultivation_harvesting`, `cultivation_terminating`, `harvestable_analyses`, `harvestable_sampling` and `harvestables`
- f7d7a50: Renamed table `farm_managing` into `field_acquiring`
- c584d5a: Switch from Vite to Rollup to fix building errors (and Rollup is better suited for server-only modules)
- f7d7a50: Add table `field_discarding`
- 073b92e: Add the value `unknown` to `b_manage_type` and set to default

## 0.10.2

### Patch Changes

- Replace ESLint with Biome and format the code accordingly

## 0.10.1

### Patch Changes

- Use the same version for `vite`, `typescript` and `dotenvx` across packages and update those to the latest version

## 0.10.0

### Minor Changes

- 520a074: Adds the `getFarms` function
- 2171b68: Add `b_address`, `b_businessid_farm` and `b_postalcode_farm` as columns to `farms`
- 2171b68: Remove `b_sector` as column of `farms`

## 0.9.1

### Patch Changes

- Replace id's with 16 characters and only safe and not lookalike characters

## 0.9.0

### Minor Changes

- 441decd: Change `b_sowing_date` from date column with string input to timestamp with Date input
- 5d0e1f7: Add `updateCultivation` to update details of a cultivation
- 315710b: Add functions for soil analysis: `AddSoilAnalysis`, `updateSoilAnalysis`, `removeSoilAnalysis`, `getSoilAnalysis` and `getSoilAnalyses`

### Patch Changes

- 71cbba3: Refactored depecrated index function

## 0.8.0

### Minor Changes

- 6a3e6db: Remove `iam` functions from package as `fdm-app` handles authentication

### Patch Changes

- 83c589b: Upgrade `drizzle-orm` to v0.38.2 and `drizzle-kit` to v0.30.1

## 0.7.0

### Minor Changes

- 7af3fda: Rename `p_amount` at `fertilizer_acquiring` to `p_acquiring_amount`
- bc4e75f: Rename `p_date_acquiring` to `p_acquiring_date` anc convert type from timestamp to date
- efa423d: Export `getFertilizer` and `getFertilizers`
- b0c001e: Add functions `addFertilizerApplication`, `updateFertilizerApplication`, `removeFertilizerApplication`, `getFertilizerApplication` and `getFertilizerApplications`
- 6ef3d44: Alter `p_acquiring_date` and `p_picking_date` from date to timestamptz
- 61da12f: Add to output of `getCultivationPlan` the `fertilizer_applications`
- 5be0abc: `getFertilizers` returns the details of the fertilizers similiar as `getFertilizer`
- 4189f5d: Add `fertilizer_application` table

### Patch Changes

- a948c61: Fix by adding `b_name` to output type of `getCultivationPlan`
- Upgrade to use ES2022

## 0.6.1

### Patch Changes

- Patch for CVE-2024-55565

## 0.6.0

### Minor Changes

- c316d5c: Add `b_area` with the area of the field in hectares to the output of `getField` and `getFields`
- b1dea77: Export type `FdmServerType`
- 49aa60c: Add cultivation management functionality with the following features:
  - Catalogue Management:
    - `addCultivationToCatalogue`: Adds new cultivation entries to the catalogue
    - `getCultivationsFromCatalogue`: Retrieves available cultivations
    - `extendCultivationsCatalogue`: Extends catalogue with BRP data (partially implemented)

  - Field Operations:
    - `addCultivation`: Associates a cultivation with a field
    - `removeCultivation`: Removes a cultivation association
    - `getCultivation`: Retrieves specific cultivation details
    - `getCultivations`: Lists cultivations for a field
    - `getCultivationPlan`: Retrieves farm-level cultivation planning

  Known limitations:
  - BRP catalogue integration needs additional work (see index.test.ts)
  - Edge case handling for duplicate entries and invalid data pending
  - Test coverage to be expanded for error scenarios

### Patch Changes

- 35c55e1: Add example configuration file as `.env.example`
- 6694029: Upgrade `pnpm` to 9.14.2

## 0.5.0

### Minor Changes

- 5fa0cdc: Add `getFields` function to get details of fields based on `b_id_farm`
- f9050b0: Setting arguments for `updateFields` to undefined won't update the values anymore
- Add `b_geometry` for fields
- 7aff5c6: Add `signUpUser` and `getUserFromSession` to create a user and retrieve user information from session

## 0.4.0

### Minor Changes

- For `addFertilizersToCatalogue` include all parameters in `properties`
- a2ee857: Add to `fertilizers_catalogue` the columns:`p_density`, `p_type_manure`, `p_type_mineral` and `p_type_compost`

## 0.3.1

### Patch Changes

- 6f6b1c4: Fix building by updating `vite-plugin-dts`
- 1750661: Add GitHub Action to publish dev version of fdm-core to GitHub Packages

## 0.3.0

### Minor Changes

- 73bdd1c: Set license to MIT
- 3160e82: Add exporting type `FdmType`

### Patch Changes

- 6fb7d11: Replace `dotenv` with `dotenvx`

## v0.2.0

### Added

- Adds functions related to fertilizers available on a farm:
  - `getFertilizersFromCatalogue()`
  - `addFertilizerToCatalogue()`
  - `addFertilizer()`
  - `removeFertilizer()`
  - `getFertilizers()`
  - `getFertilizer()`

## v.0.1.0

A first prototype that includes 3 tables: `farms`, `fields` and `farm_managing` to check and test the approach of this package
