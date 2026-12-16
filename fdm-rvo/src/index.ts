/**
 * # @nmi-agro/fdm-rvo: RVO Field Synchronization Logic
 *
 * This package provides the core logic for synchronizing agricultural field data with the
 * RVO (Rijksdienst voor Ondernemend Nederland) webservices. It wraps the
 * `@nmi-agro/rvo-connector` to handle authentication and data fetching, and implements a
 * robust field comparison mechanism to detect new, missing, and conflicting field data
 * between local and RVO records.
 *
 * ## Features
 *
 * -   **RVO Authentication Flow**: Helpers for generating authorization URLs and exchanging
 *     authorization codes for access tokens using the `RvoClient`.
 * -   **Field Data Fetching**: Retrieves agricultural field data from RVO, with GeoJSON
 *     parsing and validation against `RvoFieldSchema`.
 * -   **Field RVO Import Review Engine**:
 *     -   Compares local FDM fields (`@nmi-agro/fdm-core`'s `Field` type) against RVO fields.
 *     -   Utilizes a two-tier matching strategy: ID-based matching followed by spatial
 *         (IoU) matching.
 *     -   Detects and categorizes fields as `MATCH`, `NEW_REMOTE` (in RVO but not local),
 *         `NEW_LOCAL` (in local but not RVO), or `CONFLICT` (different properties in both).
 *     -   Identifies specific differing properties (`b_name`, `b_geometry`, `b_start`, `b_end`)
 *         for conflicts, allowing granular resolution.
 * -   **Animal Data Fetching**: Requests the cattle, sheep, goats and horses of a farm from
 *     I&R (`fetchRvoAnimals`): looks up the farm's UBNs, requests the animal list and the
 *     details of each animal, and returns the stays on the farm. `suggestAnimalCategory`
 *     proposes an RVO animal category for each animal.
 * -   **Animal Import Review**: `toRvoImportAnimals` turns each stay into an FDM animal record
 *     with its arrival and departure method; `compareAnimals` matches them with the farm's
 *     animals by life number, and links animals without a life number by herd and period;
 *     `resolveAnimalImportChoices` turns the choices into a plan that `applyRvoAnimalImport`
 *     saves in one transaction.
 * -   **Type Safety**: Fully typed for a seamless development experience.
 *
 * @packageDocumentation
 */

export * from "./animal-import"
export * from "./animals"
export * from "./apply"
export * from "./auth"
export * from "./compare"
export * from "./data"
export * from "./errors"
export * from "./process"
export * from "./review"
export * from "./shapefile"
export * from "./types"
export * from "./utils"
