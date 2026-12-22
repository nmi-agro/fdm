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

#### 6. Running the Import

After the user has reviewed the steps, `runImportSteps(fdm, principal_id, steps)` runs the `valid` and `corrected` steps in one database transaction: either the whole import is committed or nothing is. It returns the ids of the new farms (`b_id_farms`, in the order of their `addFarm` steps) and the outcome of each step. It checks the catalogue steps again, with the same error, before running anything. The catalogues are enabled on every farm of the import, and each farm gets every fertilizer of its enabled fertilizer catalogues, as a farm created in fdm-app does. A fertilizer application whose fertilizer the farm doesn't have is skipped.

### TypeDoc Generation

To generate API documentation using TypeDoc, ensure your `tsconfig.json` and `typedoc.json` (if applicable) are configured correctly. The package introduction will be included from the JSDoc comment in `src/index.ts`.

### Development

For development and testing, ensure all required `@turf/*` dependencies are installed.
