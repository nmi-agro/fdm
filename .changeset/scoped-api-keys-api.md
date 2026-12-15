---
"@nmi-agro/fdm-api": minor
---

Scoped API keys. A request outside the scope of the key returns `403` with the new problem type `insufficient-scope`, whether or not the resource exists; within the scope, a resource the user cannot access still returns `403` `forbidden`. Keys without `write` get `403 insufficient-scope` on every `POST`, `PATCH` and `DELETE` before any lookup, and `POST /farms` is refused for keys restricted to farms or organizations. List endpoints return only what is in scope. The principal on the request has the parsed `scope`, and `createApiKeyAuth` has a new option `enforceMethodScope` to turn off the method check. The authentication section of the API reference and the changelog describe the scopes.
