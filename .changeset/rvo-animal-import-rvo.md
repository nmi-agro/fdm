---
"@nmi-agro/fdm-rvo": minor
---

Import animals from the identification and registration of animals (I&R) at RVO. `fetchRvoAnimals` requests the cattle, sheep, goats and horses of a farm's UBNs for a year, reports its progress per step and animal (`onProgress`) and can be stopped (`signal`), `toRvoImportAnimals` turns each stay into an animal record with its arrival and departure method, `compareAnimals` matches them with the farm's animals by life number and links counted animals without one, and `resolveAnimalImportChoices` and `applyRvoAnimalImport` save the choices in one transaction. `generateAuthUrl` takes the services to request (`RVO_ANIMAL_SERVICES` for I&R), `createRvoAbaClient` logs in with an I&R account on the acceptance environment for development, and `isRvoPermissionDeniedError` recognises a missing machtiging at I&R. Requires `@nmi-agro/rvo-connector` 2.5.0, which adds the I&R requests.
