# @nmi-agro/fdm-rvo

## RVO Synchronization Logic for FDM

This package provides the core logic for synchronizing agricultural field data with the RVO (Rijksdienst voor Ondernemend Nederland) webservices. It wraps the `@nmi-agro/rvo-connector` to handle authentication and data fetching, and implements a robust field comparison mechanism to detect new, missing, and conflicting field data between local and RVO records.

### Features

- **RVO Authentication Flow**: Helpers for generating authorization URLs and exchanging authorization codes for access tokens using the `RvoClient`.
- **Field Data Fetching**: Retrieves agricultural field data from RVO, with GeoJSON parsing and validation.
- **RVO Import Review Engine**:
  - Compares local FDM fields (`@nmi-agro/fdm-core`'s `Field` type) against RVO fields.
  - Utilizes a two-tier matching strategy: ID-based matching followed by spatial (IoU) matching.
  - Detects and categorizes fields as `MATCH`, `NEW_REMOTE` (in RVO but not local), `NEW_LOCAL` (in local but not RVO), `CONFLICT` (different properties in both), or `EXPIRED_LOCAL` (local field started before the year but missing in RVO).
  - Identifies specific differing properties (`b_name`, `b_geometry`, `b_start`, `b_end`, `b_acquiring_method`, `b_lu_catalogue`, `b_bufferstrip`) for conflicts.
- **Animal Import from I&R**: Requests the cattle, sheep, goats and horses of a farm from the Dutch identification and registration of animals (`fetchRvoAnimals`), turns each stay on the farm into an animal record with its arrival and departure method (`toRvoImportAnimals`), compares them with the farm's animals (`compareAnimals`) and saves the choices in one transaction (`resolveAnimalImportChoices`, `applyRvoAnimalImport`). See [Importing animals](#4-importing-animals).
- **Type Safety**: Fully typed for a seamless development experience.

### Installation

```bash
pnpm add @nmi-agro/fdm-rvo
# Or if in a monorepo, ensure it's linked as a workspace dependency
```

### Usage

#### 1. Configuration

Ensure your `fdm-app` or consuming application has the following environment variables configured and exposed via its `serverConfig`:

```env
RVO_CLIENT_ID=<Your RVO Client ID>
RVO_CLIENT_NAME=<Your RVO Client Name>
RVO_REDIRECT_URI=<Your registered redirect URI with RVO>
RVO_PKIO_PRIVATE_KEY=<Your PKIO Private Key for RVO Client Assertion>
# Optional: log the SOAP XML exchanged with RVO (none | request | response | both). Defaults to none.
RVO_LOG_XML=none
```

`RVO_LOG_XML` is passed as the optional `logXml` argument of `createRvoClient` and is meant for debugging RVO issues. The logged XML can contain farm data and identifiers, so keep it `none` by default, only enable it temporarily, and never commit or share logs containing real data.

#### 2. Authentication Flow

To ensure security, sensitive credentials like `RVO_PKIO_PRIVATE_KEY` and the `exchangeToken` step must **never** be exposed to or executed on the client-side (browser). Instead, use server-side routes (e.g., in React Router v7 / Remix) to handle the authentication flow.

##### A. Initiate Authentication (Server-side Redirect)

Create a server route (e.g., `app/routes/auth.rvo.tsx`) that initiates the redirect to RVO.

```typescript
import { createRvoClient, generateAuthUrl } from "@nmi-agro/fdm-rvo"
// app/routes/auth.rvo.tsx (Server-side)
import { redirect, type LoaderFunctionArgs } from "react-router"
import { getEnv } from "~/lib/env.server" // Your server-side env helper
import { getSession, commitSession } from "~/lib/session.server"

export async function loader({ request }: LoaderFunctionArgs) {
  const env = getEnv()
  const { RVO_CLIENT_ID, RVO_CLIENT_NAME, RVO_REDIRECT_URI, RVO_PKIO_PRIVATE_KEY } = env

  const rvoClient = createRvoClient(
    RVO_CLIENT_ID,
    RVO_CLIENT_NAME,
    RVO_REDIRECT_URI,
    RVO_PKIO_PRIVATE_KEY,
  )

  // 1. Generate a secure random state to prevent CSRF
  const state = crypto.randomUUID()
  const authUrl = generateAuthUrl(rvoClient, state)

  // 2. Persist state in a secure, server-side session
  const session = await getSession(request.headers.get("Cookie"))
  session.set("rvoState", state)

  return redirect(authUrl, {
    headers: { "Set-Cookie": await commitSession(session) },
  })
}
```

##### B. Handle Callback (Server-side Token Exchange)

Create a callback route (matching your `RVO_REDIRECT_URI`) to exchange the code for an access token.

```typescript
import { createRvoClient, exchangeToken } from "@nmi-agro/fdm-rvo"
// app/routes/auth.rvo.callback.tsx (Server-side)
import { redirect, type LoaderFunctionArgs } from "react-router"
import { commitSession, getSession } from "~/lib/session.server"

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const code = url.searchParams.get("code")
  const state = url.searchParams.get("state")

  const session = await getSession(request.headers.get("Cookie"))
  const storedState = session.get("rvoState")

  // 1. Verify state parameter against stored session state
  if (!state || state !== storedState) {
    throw new Error("Invalid or missing OAuth state parameter")
  }

  // 2. Clear state from session after successful verification
  session.unset("rvoState")

  if (!code) throw new Error("No authorization code received")

  const env = process.env // Or your env helper
  const rvoClient = createRvoClient(
    env.RVO_CLIENT_ID!,
    env.RVO_CLIENT_NAME!,
    env.RVO_REDIRECT_URI!,
    env.RVO_PKIO_PRIVATE_KEY!,
  )

  // 3. Exchange the code for an access token securely on the server
  const accessToken = await exchangeToken(rvoClient, code)

  // 4. Store the accessToken in a secure, HTTP-only session cookie
  session.set("rvoAccessToken", accessToken)

  return redirect("/dashboard", {
    headers: { "Set-Cookie": await commitSession(session) },
  })
}
```

#### 3. Fetching and Reconciling Fields

Once the `accessToken` is stored in your server session, you can use it in loaders or actions to fetch and compare data.

```typescript
// app/routes/farm.$id.sync.tsx (Server-side)
import { fetchRvoFields, compareFields } from "@nmi-agro/fdm-rvo"
import { getRvoClient } from "~/lib/rvo.server" // Helper that uses createRvoClient

export async function loader({ request, params }: LoaderFunctionArgs) {
  const session = await getSession(request.headers.get("Cookie"))
  const accessToken = session.get("rvoAccessToken")
  if (!accessToken) return redirect("/auth/rvo")

  const rvoClient = getRvoClient()
  const year = "2024"

  // Fetch RVO fields (server-side).
  // A farmer who logs in with the eHerkenning of their own company omits the KvK number:
  // RVO derives the farm from the authenticated identity.
  const rvoFields = await fetchRvoFields(rvoClient, year)

  // An advisor with a machtiging at RVO for another farm passes that farm's KvK number,
  // which is sent as `ThirdPartyFarmID`:
  // const rvoFields = await fetchRvoFields(rvoClient, year, "12345678")

  // Fetch local fields (server-side)
  const localFields = await db.query.fields.findMany({/* ... */})

  const rvoImportReviewResults = compareFields(localFields, rvoFields, Number(year))
  return { rvoImportReviewResults }
}
```

#### 4. Importing animals

The animals import uses the I&R services. Request them in the login with `generateAuthUrl(rvoClient, state, RVO_ANIMAL_SERVICES)`; fields and animals are separate logins.

```typescript
import {
  applyRvoAnimalImport,
  compareAnimals,
  fetchRvoAnimals,
  getAnimalReviewHash,
  getDefaultAnimalImportChoices,
  resolveAnimalImportChoices,
  toRvoImportAnimals,
} from "@nmi-agro/fdm-rvo"

// 1. Request the animals of the year at I&R, by the farm's KvK number. `onProgress` reports the
//    steps (UBNs, lists, details per animal) and `signal` stops the requests that did not start.
const fetched = await fetchRvoAnimals(
  rvoClient,
  { year: 2026, kvkNumber: "12345678" },
  { onProgress: ({ step, done, total }) => console.log(step, done, total), signal },
)

// 2. One record per stay, with the arrival and departure methods
const { animals, warnings } = toRvoImportAnimals(fetched, referenceDate)

// 3. Compare with the farm's animals of the same period (getAnimalsForFarmInPeriod)
const items = compareAnimals(localAnimals, animals, herds)
const reviewHash = getAnimalReviewHash(items)

// 4. After the review: the choices per item become a plan, saved in one transaction
const plan = resolveAnimalImportChoices(items, choices ?? getDefaultAnimalImportChoices(items), {
  herds,
  categories,
})
await applyRvoAnimalImport(fdm, principal_id, b_id_farm, plan)
```

Animals without a life number, as a herd made with a count has them, are linked to animals at I&R of the same species, sex and period, so the herd history stays. Left-over animals without a life number are proposed for deletion. The responses of I&R contain the name and address of the holder: `fetchRvoAnimals` keeps only the UBN, the species and the animals, and never returns the holder's details.

### TypeDoc Generation

To generate API documentation using TypeDoc, ensure your `tsconfig.json` and `typedoc.json` (if applicable) are configured correctly. The package introduction will be included from the JSDoc comment in `src/index.ts`.

### Development

For development and testing, ensure all required `@turf/*` dependencies are installed.
