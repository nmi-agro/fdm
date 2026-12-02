# @nmi-agro/fdm-import-export

## Utility for direct data import and export, to and from FDM.

This package consumes and produces serialized data in the form of FDM CRUD function calls.

### Features

- **Intuitive**: The imported data comes in the form of a sequence of FDM function calls, so the export data.
- **Graceful Error Handling**: The data format is designed to support graceful error handling and allow error correction through the warnings that can be attached to each function call. This way the user can review the import steps in context and correct them as needed.
- **Type Safety**: Fully typed for a seamless development experience.

### Installation

```bash
pnpm add @nmi-agro/fdm-import-export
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

### TypeDoc Generation

To generate API documentation using TypeDoc, ensure your `tsconfig.json` and `typedoc.json` (if applicable) are configured correctly. The package introduction will be included from the JSDoc comment in `src/index.ts`.

### Development

For development and testing, ensure all required `@turf/*` dependencies are installed.
