---
title: Farms
---

The `Farm` asset is the top-level container for all other assets and actions in the Farm Data Model (FDM). It represents a single farming business or enterprise and is the primary unit within the system.

## Properties

A `Farm` has the following properties, which are stored in the `farms` table:

- **`b_id_farm`**: A unique identifier for the farm. This is the primary key for the `farms` table.
- **`b_name_farm`**: The name of the farm.
- **`b_businessid_farm`**: The business ID associated with the farm (e.g., a Chamber of Commerce number).
- **`b_address_farm`**: The physical address of the farm.
- **`b_postalcode_farm`**: The postal code of the farm address.

Livestock and milk-production status are **derived** from recorded domain data rather than stored on the farm row. `getFarm` in `fdm-core` returns them as:

- `b_farm_livestock`: true when at least one herd or animal arrival exists for the farm.
- `b_farm_dairy`: true when at least one milk tank, herd-level milking row, animal-level milking row, or milk delivery row exists for the farm.

### Looking up farm details in the KvK Handelsregister

In fdm-app, users can fill in `b_name_farm` and `b_address_farm` (and `b_postalcode_farm` when available) by looking up the farm's KvK number in the KvK Handelsregister (Dutch Chamber of Commerce), using the KvK Zoeken API. The lookup only prefills the form: the user checks the details and saves them. The data is stored in the same columns as manually entered data; the form shows that the details come from KvK, but this source is not stored.

The lookup has some limitations:

- **It is data enrichment, not verification.** It confirms that a KvK registration exists and whether it is active. It does not prove that the user represents the company. Because of the GDPR, the KvK APIs do not expose officials, owners or ultimate beneficial owners.
- **The address can be incomplete.** The Zoeken API does not always return the house number and postal code. The user is asked to complete them.
- **The name can be personal data.** For a sole proprietorship (eenmanszaak), the trade name often contains the name of the owner.

When a KvK number has several registrations, the main establishment (hoofdvestiging) is used, then the legal entity (rechtspersoon), then a branch (nevenvestiging). Active registrations are preferred.

## Users and Roles

Users are associated with a `Farm` through the `fdm-authz` schema. The `role` table links a `principal_id` (the user) to a `resource_id` (the `b_id_farm`). This allows you to control who has access to the farm's data and what actions they can perform.

For a detailed explanation of the authorization system, please see the [Authorization](./10-authorization.md) page.

## Farm-Related Data

In addition to the basic properties, a `Farm` can have several other types of data associated with it:

- **Organic Certifications:** You can store information about a farm's organic certifications in the `organicCertifications` and `organicCertificationsHolding` tables. This includes details like the certification body, certification numbers (e.g., TRACES, Skal), and the dates the certification was issued and expires.
- **Derogations:** The `derogations` and `derogationApplying` tables are used to track any special permissions (derogations) that a farm has been granted for a specific year. These are related to legal norms for fertilizer application.
- **Grazing Intentions:** The `intendingGrazing` table allows you to record a farm's intention to graze animals for a specific year. This is a boolean flag associated with the farm and the year.
  When the first grazing action is recorded for a farm in a year, `fdm-core` automatically sets that year's grazing intention to `true`.
- **Catalogue Preferences:** The `fertilizerCatalogueEnabling` and `cultivationCatalogueSelecting` tables allow you to specify which data sources a farm uses for its fertilizer and cultivation catalogues. In addition, livestock categories are managed via the `animal_categories_catalogue` table and farms choose which category sources to use with `animal_category_catalogue_selecting` (linking `b_id_farm` to an `l_category_source`).
  Herds reference the chosen category using `herds.l_id_category` (references `animal_categories_catalogue.l_id_category`), and individual animals carry `animals.l_specie` and `animals.l_sex`. `fdm-calculator` converts animals to livestock units (LSU, GVE) from the herd's category, the animal's birth date and the days it was in the herd, so the conversion can follow the animal's age and differ per method. This provides flexibility in managing standardised livestock data and conversion rules.
