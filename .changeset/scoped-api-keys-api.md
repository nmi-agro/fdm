---
"@nmi-agro/fdm-api": minor
---

Scoped API keys. `createApiKeyAuth` now takes the fdm instance as its first argument and resolves the scope of the key once per request; the principal on the request has the resolved `scope`. A request outside the scope returns `403` `forbidden`, like a resource the user cannot access. Keys without `write` get `403` on every `POST`, `PATCH` and `DELETE` before any lookup, and `POST /farms` is refused for restricted keys. List endpoints return only what is in scope. The new option `enforceMethodScope` turns off the method check. The authentication section of the API reference and the changelog describe the scopes.
