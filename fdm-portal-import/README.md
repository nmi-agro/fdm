# @nmi-agro/fdm-portal-import

## Utility for direct data import and export, to and from FDM.

This package consumes and produces serialized data in the form of FDM CRUD function calls.

### Features

- **Intuitive**: The imported data comes in the form of a sequence of FDM function calls, so the export data.
- **Graceful Error Handling**: The data format is designed to support graceful error handling and allow error correction through the warnings that can be attached to each function call. This way the user can review the import steps in context and correct them as needed.
- **Type Safety**: Fully typed for a seamless development experience.

### Installation

```bash
pnpm add @nmi-agro/fdm-portal-import
# Or if in a monorepo, ensure it's linked as a workspace dependency
```

### Usage

#### 1. Configuration

Ensure your `fdm-app` or consuming application has the following environment variables configured and exposed via its `serverConfig`:

```env
LEGACY_SERVICE_BASE_URL=<Legacy portal export service base URL like https://localhost:8080>
LEGACY_SERVICE_ID_TOKEN=<ID token configured on Cloud Run to access the legacy portal export service>
```

#### 2. Authentication Flow

The import feature can be tested locally without specificying `LEGACY_SERVICE_ID_TOKEN` environment variable and the variable is only required in the production deployment. If it is specified, should never be shared by third parties or sent to the client-side.

#### 3. Looking up for the user's legacy farm

Use the lookupLegacyFarmOfUser method.

```typescript
try {
  const lookupResult = await lookupLegacyFarmOfUser(fdm, principal_id)

  if (lookupResult.result === "none") {
    return new Response("This user has no legacy farm.", { status: 404 })
  }

  // ...
} catch (err) {
  return new Response(err.message, { status: err.status })
}
```

#### 4. Fetching Exported Legacy Farm Data

Once you know that a farm assigned to this email address exists, you can export it, which will return the sequence of FDM function calls, list of advisors that the user can invite after the farm is created, and counts of each type of warning.

```typescript
try {
  const exportData = await importLegacyFarmOfUser(fdm, principal_id)

  const steps = await revalidateImportSteps(fdm, principal_id, exportData.steps)

  // Do something with the import steps
} catch (err) {
  return new Response(err.message, { status: err.status })
}
```

`revalidateImportSteps` checks the steps against the FDM catalogues of this environment and the links between the steps. It does not throw for bad data: it marks steps `invalid` or `corrected` with a warning code, so the user can review them. The one exception is a missing catalogue step: every import must contain `enableCultivationCatalogue`, `enableFertilizerCatalogue`, `enableMeasureCatalogue` and `enableAnimalCategoryCatalogue`, not `invalid`, or an `invalid_backend_response` error is thrown. Fertilizers are checked against the whole `baat` catalogue, also for a user who has no farm yet.

#### 5. Using the BRP Crops

The cultivations of the legacy portal are not meant to be imported. Before `revalidateImportSteps`, `applyBrpCultivations({ steps, crops, catalogue, calendar, isGrassland })` replaces them by the main cultivation per field and year of the Dutch crop registration (BRP), which the caller looks up. A crop of several years, such as grassland, becomes one cultivation, a winter crop is sown in the year before, and the cultivations of a field never overlap. Harvests move to the BRP crop with the same code, and mowings to the grassland on that day.

It also returns `conflicts`: the fields and years with mowings or grazings but no grassland. Ask the user about them and call the function again with `isGrassland`, which says whether the field was grassland in that year after all. Otherwise these mowings and grazings become `invalid`.

The legacy portal often has no number of animals for a grazing. `lacksOnlyGrazingCount(step)` finds the grazings that are `invalid` only for that reason. Ask the user for the approximate number and request the export again with `importLegacyFarmOfUser(fdm, principal_id, { default_grazing_count })`, so they are imported with that number.

#### 6. Running the Import

After the user has reviewed the steps, `runImportSteps(fdm, principal_id, steps)` runs the `valid` and `corrected` steps in one database transaction: either the whole import is committed or nothing is. It returns the ids of the new farms (`b_id_farms`, in the order of their `addFarm` steps) and the outcome of each step. It checks the catalogue steps again, with the same error, before running anything. The catalogues are enabled on every farm of the import, and each farm gets every fertilizer of its enabled fertilizer catalogues, as a farm created in fdm-app does. A fertilizer application whose fertilizer the farm doesn't have is skipped.

#### 6. Advisors Inviting Their Farmers

An advisor can't import the farms they advised in the legacy portal: importing stays with the farm owner. They can invite each farmer to import their farm instead. `lookupAdvisedFarmersOfUser(fdm, principal_id)` lists the farmers whom the user advised, each with a name, a farm name, a status (`not_invited`, `invited` or `imported`, by this user), `can_invite` and a `lookup_reference`. For an imported farm, `b_id_farm` is the new FDM farm; the user may have no access to it, so check that before you show it. The list contains no legacy identifier and no email address.

The service limits the invitations: at most one per farm per 7 days and 3 per farm in total, counted over all advisors, and at most 100 per advisor per 24 hours. `can_invite` says whether an invitation is allowed now; when it isn't, `invite_limit` names the limit (`farm_week`, `farm_total` or `advisor_day`) and `next_invite_at` says from when, except for `farm_total`, which only the helpdesk can lift. `lookup_reference` is `null` when the farm is already imported or no email address is known for it.

```typescript
try {
  const farmers = await lookupAdvisedFarmersOfUser(fdm, principal_id)

  for (const farmer of farmers) {
    if (!farmer.can_invite || farmer.lookup_reference === null) continue

    const request = await requestFarmerInvitationOfUser(fdm, principal_id, farmer.lookup_reference)

    // Send the invitation to request.email, on the server only
  }
} catch (err) {
  return new Response(err.message, { status: err.status })
}
```

`requestFarmerInvitationOfUser` records the invitation at the service before it is sent, and returns the address to send it to. Send it only to that address, and keep the address on the server. A lookup reference is valid for one hour and only for the user who did the lookup; an expired one throws `lookup_reference_expired`, a farm that was imported in the meantime throws `farmer_already_imported`, and an invitation over a limit throws `advisor_request_limited` (`AdvisorRequestLimitedError`, with `limit` and `retry_at`). When the invitation can't be sent, pass the returned `request_id` to `releaseFarmerInvitationOfUser(fdm, principal_id, request_id)` within an hour, so it doesn't count toward the limits; a request that can't be released throws `advisor_request_not_releasable`.

### TypeDoc Generation

To generate API documentation using TypeDoc, ensure your `tsconfig.json` and `typedoc.json` (if applicable) are configured correctly. The package introduction will be included from the JSDoc comment in `src/index.ts`.

### Development

For development and testing, ensure all required `@turf/*` dependencies are installed.
