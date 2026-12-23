# FDM Calculator (`fdm-calculator`)

`fdm-calculator` calculates agronomic results from the farm data recorded in the Farm Data Model (FDM): nutrient balances, legal application norms, nutrient advice and related indicators. It reads its input through `@nmi-agro/fdm-core` and caches the results in the database.

## What it calculates

- **Nutrient balances** per field and per farm: nitrogen (including ammonia and nitrous oxide emissions), phosphate and organic matter.
- **Application norms** (gebruiksnormen) under Dutch regulation, per calendar year, and how much of each norm is used.
- **Nutrient advice and doses**: the nutrients a crop needs, and the doses supplied by fertilizer applications.
- **Livestock units and grazing**: livestock units per herd and day, and grazing metrics.
- **Results from the NMI API**: nitrogen mineralization, soil quality (BLN3), soil estimates and reading soil analysis reports.

A separate entry point, `@nmi-agro/fdm-calculator/browser`, exports the calculations that need no database or network, for use in the browser.

## Documentation

How the balances are calculated is described in the FDM documentation under [Balance](https://nmi-agro.github.io/fdm/docs/category/balance), and the API reference is generated from the TSDoc in this package.

## Development status

The package is in active development. Results change when calculation rules or regulations change; the changelog lists which results changed in each release.

## Contributing

Contributions and feedback are welcome: propose calculation methods with their sources, contribute code, or report results that look wrong. See [Contributing to FDM](https://nmi-agro.github.io/fdm/docs/category/contributing-to-fdm).

## Made Possible By

FDM is developed by the [Nutriënten Management Instituut](https://www.nmi-agro.nl/) as part of the Horizon Europe projects: [NutriBudget](https://www.nutribudget.eu/) and [PPS BAAT](https://www.handboekbodemenbemesting.nl/nl/handboekbodemenbemesting/pps-baat.htm).

## Contact

Maintainer: @SvenVw
Reviewer: @gerardhros
