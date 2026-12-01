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

POST /lookups to the legacy service. Use the user's email address coming from Better Auth. Never an email address they have filled in manually. It is a POST endpoint since request URL with search params is logged, thus we need to add the email address to the request body to keep it private.

```typescript
const formData = new FormData()
formData.append("email", "test@example.com")

const headers = {
  Authorization: `Bearer ${LEGACY_SERVICE_ID_TOKEN}`,
  "Content-Type": "multipart/form-data",
}

await fetch(`/lookups`, { method: "POST", headers: headers, body: formData })
```

#### 4. Fetching Exported Legacy Farm Data

Once you know that a farm assigned to this email address exists, you can export it, which will return the sequence of FDM function calls, list of advisors that the user can invite after the farm is created, and counts of each type of warning.

```typescript
const formData = new FormData()
formData.append("email", "test@example.com")

const headers = {
  Authorization: `Bearer ${LEGACY_SERVICE_ID_TOKEN}`,
  "Content-Type": "multipart/form-data",
}

await fetch(`/export`, { method: "POST", headers: headers, body: formData })
```

#### 5. Managing Claimed Farms

Once a user has finished importing a farm, you mark it as already imported by POSTing `/farm-claims`

```typescript
const formData = new FormData()
formData.append("email", "test@example.com")

const headers = {
  Authorization: `Bearer ${LEGACY_SERVICE_ID_TOKEN}`,
  "Content-Type": "multipart/form-data",
}

await fetch(`/export`, { method: "POST", headers: headers, body: formData })
```

If the user has read access to the entire helpdesk, let them call the following endpoints. They will return a list of what FDM user claimed which farm, and when.

```typescript
const headers = {
  Authorization: `Bearer ${LEGACY_SERVICE_ID_TOKEN}`,
}

await fetch(`/export?pageOffset=20&pageLimit=20&includeReleased=true`, {
  method: "GET",
  headers: headers,
})
```

You can also POST the following endpoints.

- `/farm-claims/by-user` (with `principal_id`, `pageOffset`, `pageLimit` in the form data)
- `/farm-claims/by-farm` (with `b_id_farm`, `pageOffset`, `pageLimit` in the form data)

#### 6. Overriding Ownership

If the user has read access to the entire helpdesk, let them call the following endpoints.

### TypeDoc Generation

To generate API documentation using TypeDoc, ensure your `tsconfig.json` and `typedoc.json` (if applicable) are configured correctly. The package introduction will be included from the JSDoc comment in `src/index.ts`.

### Development

For development and testing, ensure all required `@turf/*` dependencies are installed.
