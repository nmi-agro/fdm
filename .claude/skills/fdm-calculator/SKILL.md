---
name: fdm-calculator
description: Use when working on calculations in the fdm-calculator package — nutrient balances (nitrogen, phosphate, organic matter), legal application norms (gebruiksnormen) and their filling, nutrient advice and doses, livestock units, mineralization, BLN3 and other NMI API-backed results — or when adding a norm year, a coefficient or a new parameter, caching a result, or reviewing a change that alters calculated outcomes. Covers the collect → calculate → cached-get pattern, explainable code, Decimal arithmetic, units and public sources, pandex parameter names, method keys for country-specific rules, norm years and the NMI API clients. Not for the database schema (see fdm-schema), REST endpoints (see fdm-api), or app screens (see fdm-app-conventions).
version: 1.0.0
user-invocable: true
argument-hint: "[explain|add-calculation|add-norm-year|review|test] [target]"
license: MIT
---

`fdm-calculator` turns the farm data recorded in `fdm-core` into the numbers that farmers, advisors and policy makers act on: balances, norms, advice. Every one of those numbers must be **explainable**: when a farmer asks why their nitrogen balance is 85 kg N/ha, an advisor, the manual and a reviewer must be able to follow the answer through the code, term by term, with units and sources. Write calculation code so that it reads like the calculation itself.

**Scope.** This skill owns calculation logic, norms, advice, the caching of results and calls to the NMI API. The records it reads, and their column names, belong to `fdm-schema`; how a result is exposed belongs to `fdm-api` and `fdm-mcp`; how it is shown belongs to `fdm-app-conventions`. The manual's background pages that explain calculations are kept in step through `fdm-user-guide-sync`. See `.claude/skills/README.md`.

## Commands

| Command | Do this |
|---|---|
| `explain [topic]` | Answer from this skill and the code; point to the matching page in `fdm-docs/docs/insights/` or `fdm-app/app/content/manual/background/`. |
| `add-calculation` | Follow The calculation pattern, Explainable code, then Numbers, units and sources. |
| `add-norm-year` | Follow Norms and their years. |
| `review [diff]` | Walk the Anti-patterns table and Changes that alter outcomes against the diff. |
| `test` | Write tests as in Tests; run them with `cd fdm-calculator && pnpm exec dotenvx run -- vitest run src/<path>.test.ts`. |

## Layout

```
fdm-calculator/src/
  balance/<nutrient>/  nitrogen, phosphate, organic-matter: input.ts, index.ts, one file per term
  balance/shared/      helpers for the balances only, such as convertDecimalToNumberRecursive
  norms/               years.ts, the dispatch per year (index.ts), nl/<year>/value and nl/<year>/filling
  nutrient-advice/, doses/  agronomic advice (bemestingsadvies) and doses
  livestock-units/     methods.ts (method keys) and nl-rvo/
  grazing/             grazing metrics, allocation and rest periods
  bcs/                 soil condition score (BodemConditieScore)
  mineralization/, bln3/, estimates/, soilreader/  NMI API-backed results
  other/               smaller calculations without an area of their own (NLV, water supply, cultivation suggestions)
  conversions/         unit and parameter conversions, such as soil organic matter to organic carbon
  shared/              helpers used by more than one area, such as findHoofdteelt
  nmi/client.ts        the shared NMI API clients
  browser.ts           entry point with pure functions only
```

A new helper goes in `balance/shared/` when only the balances use it, and in `shared/` when other areas use it too. A new calculation that fits an existing area goes in that area's folder; `other/` is for the rest.

## The calculation pattern

A calculation has three layers, so that the arithmetic can be tested and explained without a database:

1. **`collectInputFor<X>`** reads what the calculation needs through `fdm-core` functions, with the acting principal, so permission checks happen there. It returns one plain input object. `*ForFarms` variants read many farms in one go.
2. **`calculate<X>`** is pure: input in, result out, no database, no network. This is the function the tests, the explanation and the review focus on.
3. **`get<X>Field`** (or `get<X>`) wraps the pure function with `withCalculationCache(calculate<X>, "<name>", pkg.calculatorVersion, sensitiveKeys)` from `fdm-core`. The build sets `calculatorVersion` from the package version and a hash of the source (`calculator-version.mjs`), so a released change recalculates on its own; never edit the version by hand. List secrets such as API keys in `sensitiveKeys` so they stay out of the cache.

Results are written only through `fdm-core` (the cache lives in the `fdm-calculator` PG schema); this package never writes to the database itself. A calculation rule that `fdm-app`, `fdm-api` and `fdm-mcp` share lives here, and they call it. A rule only `fdm-app` uses may stay in `fdm-app`; move it here when `fdm-api` or `fdm-mcp` needs it too, instead of copying it.

## Explainable code

The structure of the code follows the formula, so a reader can map each line of an explanation to one function.

- **One function per term, named after the agronomic term.** A balance reads as supply minus removal minus emission, each term in its own file (`supply/fixation.ts`, `removal/harvest.ts`, …) and its own function (`calculateNitrogenFixation`). A reader who knows the agronomy finds the term without reading the rest.
- **TSDoc states the formula, the units, the source and the assumptions.** Write the formula as plain text with units, give the unit of every input and output (kg N/ha, kg P₂O₅/ha, g/kg), name the public source and its year, and say what the function assumes. Link the page that explains it to users, so code and explanation can be checked against each other:

  ```ts
  /**
   * Nitrogen supplied by biological fixation on a field, in kg N/ha.
   *
   * N_fixation = Σ b_n_fixation of the cultivations on the field
   *
   * Only cultivations with a fixation value in the cultivation catalogue fix nitrogen;
   * the others count as 0 kg N/ha.
   *
   * Explained in `fdm-docs/docs/insights/balance/01-nitrogen-balance.md`.
   * @returns The total and the value per cultivation (`b_lu`), in kg N/ha.
   */
  ```
  (Illustrative; take the formula, source and page from the code you are documenting.)
- **Comments carry the agronomic reasoning**: why a term counts as 0, why a cap applies, which rule a branch follows. The code already says what it does.
- **Named constants** hold every number, each with its unit and source in TSDoc.
- **Results keep their breakdown**: the terms and the values per field, cultivation or application, next to the total, so the app and the manual can explain an outcome.
- **Each worked example is a test** named after the case ("grass-clover with 100 kg N/ha fixation"). The test pins the number and documents the calculation.
- **Readable and fast.** These functions run for every field of a farm, often for many farms at once, so keep each function small without giving up speed: look up with a `Map` instead of searching an array inside a loop, compute a value once outside the loop, and read the data for many farms in one go in `collectInputFor*ForFarms`. Where the fast version is harder to read, keep it and explain it in a comment. `balance/nitrogen/performance.test.ts` guards the nitrogen balance.

Apply this standard to new functions and to functions you refactor. A fix or small improvement keeps the scope of the task: make the code you add or change explainable (its comment, unit, constant or test), and leave the rest of the function as it is.

## Numbers, units and sources

- **Arithmetic uses `Decimal`** (`decimal.js`) from input to result. Convert to `number` only where the result types (`*Numeric`) are built, with `convertDecimalToNumberRecursive`.
- **Every coefficient has a public source**: a regulation table, a publication or a public dataset, with its year, named in TSDoc. Describe the formula and its parameters; internal systems, lab software and spreadsheets stay out (see `AGENTS.md`). When no public source exists, the value is an own choice: agree it with a maintainer, and mark it in TSDoc as an assumption with its unit and the reasoning behind it, so it can be replaced when a source becomes available.
- **Units travel with the name or the TSDoc**: a value without a documented unit is a bug waiting to happen.

## Parameter names

Inputs, outputs and result fields use names in the pandex naming convention: the prefix vocabulary and the unit and method suffixes in `fdm-schema` § Naming (`b_lu_yield`, `p_n_rt`, `a_p_al`, `b_n_fixation`).

1. Look for an existing name first: in `fdm-core/src/db/schema.ts`, the `fdm-data` catalogues and this package's `types.d.ts` files, and in pandex if you have access.
2. Reuse the existing name with its meaning and unit.
3. When a new name is needed, compose it from the vocabulary and list it in the PR description as "New parameter: `x` (unit, meaning)", so a maintainer can check it against pandex.

## Method keys for country-specific rules

Rules that belong to one country or scheme sit behind a method key, as livestock units do (`livestock-units/methods.ts`: `LIVESTOCK_UNIT_METHODS`, `getLivestockUnitMethod`, default `nl-rvo`). Generic code asks for the method and calls it; it does not import `nl-rvo` modules directly. Build only the `nl-rvo` method; the key keeps the door open for others.

## Advice and norms are different things

- **Nutrient advice** (`nutrient-advice/`, `doses/`) is agronomic: what a crop needs for a good yield, from soil analyses and crop data.
- **Application norms** (`norms/`, gebruiksnormen) are legal: the maximum a farm may apply in a calendar year under Dutch regulation, with their filling (how much of the norm is used).

They come from different sources and answer different questions. Use the one the task asks for, name which one a result is in TSDoc and in user-facing text, and keep values of one out of the other.

## Norms and their years

- `norms/years.ts` lists the calculable years (`NORMS_YEARS`); `norms/index.ts` dispatches each year to its functions. Each year has `nl/<year>/value` (the norm) and `nl/<year>/filling` (its use).
- **Earlier years stay reproducible.** A rule change for a new year goes in new files under `nl/<year>/`; the files of earlier years keep the rules of their year.
- **A year without new rules reuses the previous year's functions** through the dispatch, with its own tests in its folder, as 2027 does with the 2026 rules. Mark such a year as provisional in `years.ts` until the official tables are published.
- Every norm value names its legal source and year (the RVO table and its version) in TSDoc.
- `NormNotApplicableError` (`src/error.ts`) covers two expected cases: the cultivation has no norm entry, or required input is missing (for example a soil analysis for the phosphate norm). Say which case it is in the error message, so an explanation never tells a user that no norm applies when data is missing. Other failures are bugs.
- A new or changed year also changes the manual: hand that to `fdm-user-guide-sync` ("Current year first").

## NMI API

Call the NMI API only through the shared clients in `nmi/client.ts` (`bln3Client`, `soilEstimatesClient`, `soilReaderClient`, `dynaClient`, `weatherClient`). They handle timeouts, retries with back-off and concurrency limits. A new endpoint gets a client there with limits that fit it. API keys are passed in by the caller, listed in `sensitiveKeys` when cached, and never logged.

## Browser entry

`src/browser.ts` exports pure functions for use in the browser. A function exported there, and everything it imports, uses no `fdm-core` runtime, database, file system or Node-only module. Everything in `browser.ts` is also exported from `src/index.ts`.

## Tests

Tests are colocated as `<file>.test.ts` and run with Vitest. The suite's global setup migrates the test database, so a run needs PostgreSQL with PostGIS (see `AGENTS.md`), even for tests that don't touch it.

- **`calculate*`**: plain input objects, no database or mocks. Compare `Decimal` results with `.equals(new Decimal(x))`, or `toBeCloseTo` after `.toNumber()` when rounding matters. Cover the worked examples, the zero and empty cases, and each branch of the rule.
- **`collectInputFor*`**: mock the `fdm-core` functions it calls with `vi.mock("@nmi-agro/fdm-core", …)`, and check that the input object is assembled correctly. Use a real database (`createFdmServer`) only when the query itself is what you test.
- **NMI API calls**: stub `fetch` (`vi.stubGlobal`); tests never call the real API.
- **Errors**: test that missing input and "no norm applies" throw the expected error.

## Changes that alter outcomes

A change that alters a calculated result for existing data needs three things:

1. A test that pins the new result for a known case.
2. A line in the PR description: "Changes outcomes: <what>, <old value> → <new value> for <case>".
3. A note that the matching background page in `fdm-app/app/content/manual/background/` needs an agronomic review. Only a maintainer changes its `lastReviewed`.

The changeset for `@nmi-agro/fdm-calculator` says which results change and why.

## Anti-patterns

| Anti-pattern | Instead |
|---|---|
| A calculation rule copied between `fdm-app`, `fdm-api` or `fdm-mcp` | A function in `fdm-calculator` that they call |
| Database reads inside a `calculate*` function | Read in `collectInputFor*`; keep `calculate*` pure |
| A calculation without `withCalculationCache`, or with a hand-edited version | `get*` wrapper with `pkg.calculatorVersion` |
| `a * b` on plain numbers | `new Decimal(a).times(b)`; convert at the result types |
| One long function for a whole balance | One function per term, named after the term |
| TSDoc that says "amount of nitrogen" | The formula, the unit (kg N/ha), the source and the assumptions |
| `0.6` in the code | A named constant with unit and source |
| Only a total in the result | The total and its breakdown |
| A value with no public source, presented as fact | A choice agreed with a maintainer, marked as an assumption with its reasoning |
| A new parameter named in camelCase or invented without checking | An existing pandex-style name, or a new one listed in the PR |
| `nl-rvo` rules imported into generic code | A method key and `get…Method` |
| Advice values used as a norm, or a norm as advice | The source the task asks for, named as such |
| Editing an earlier norm year for a new rule | New files under `nl/<year>/` |
| `fetch` to the NMI API | A client from `nmi/client.ts` |
| A new calculation rule that mostly repeats an existing one | The existing function, extended or built on where needed |
| A changed outcome with only the code diff | Test, "Changes outcomes" line and review note |
