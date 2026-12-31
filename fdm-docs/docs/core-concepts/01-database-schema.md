---
title: Database Schema
---

This document provides a comprehensive overview of the Farm Data Model (FDM) database schema. It details each schema and table, their properties, and columns, explaining their purpose and how they relate to the overall data structure.

FDM uses a relational database to store its data. The schema is defined using TypeScript and then translated into a physical database schema using a tool called an **Object-Relational Mapper (ORM)**.

> **What is an ORM?**
>
> An ORM is a library that provides a way to interact with a database using an object-oriented programming language. It maps the tables in a database to classes in the code, and the rows in those tables to instances of those classes. This allows developers to work with the database in a more intuitive and natural way, without having to write raw SQL queries.
>
> FDM uses the [Drizzle ORM](https://orm.drizzle.team/) to manage its database schema.

## Schema Overview

The FDM database is organized into four distinct PostgreSQL schemas:

1. **`fdm`**: Contains the core tables related to farm management, fields, cultivations, fertilizers, soil data, etc.
2. **`fdm-authn`**: Handles authentication, storing user accounts, sessions, organizations, and related information.
3. **`fdm-authz`**: Manages authorization, defining roles, permissions, and maintaining an audit trail.
4. **`fdm-calculator`**: Caches calculation results and stores calculation errors to improve performance and provide better debugging capabilities.

Column and table names follow a consistent system of domain prefixes and parameter codes. See [Naming Conventions](./12-naming-conventions.md) for guidance on reading names such as `b_id_farm`, `p_n_rt` and `a_p_al`.

---

## `fdm` Schema (Core Farm Data)

This schema holds the primary data related to farm operations.

### Farms & Fields

#### **`farms`**

**Purpose**: Stores basic information about each farm entity in the system.

| Column                | Type                       | Constraints | Description                                              |
| --------------------- | -------------------------- | ----------- | -------------------------------------------------------- |
| **b_id_farm**         | `text`                     | Primary Key | Unique identifier for the farm.                          |
| **b_name_farm**       | `text`                     |             | Name of the farm.                                        |
| **b_businessid_farm** | `text`                     |             | Business ID associated with the farm.                    |
| **b_address_farm**    | `text`                     |             | Physical address of the farm.                            |
| **b_postalcode_farm** | `text`                     |             | Postal code of the farm address.                         |
| **created**           | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()). |
| **updated**           | `timestamp with time zone` |             | Timestamp when this record was last updated.             |

**Indexes:**

- Unique index on `b_id_farm`.

#### **`fields`**

**Purpose**: Stores information about each agricultural field, including its geometry and identifiers.

| Column          | Type                            | Constraints | Description                                                                 |
| --------------- | ------------------------------- | ----------- | --------------------------------------------------------------------------- |
| **b_id**        | `text`                          | Primary Key | Unique identifier for the field.                                            |
| **b_name**      | `text`                          | Not Null    | Name of the field.                                                          |
| **b_geometry**  | `geometry` (Polygon, SRID 4326) |             | Polygon geometry representing the field boundary. See Custom Types section. |
| **b_id_source** | `text`                          |             | Optional identifier from an external data source.                           |
| **created**     | `timestamp with time zone`      | Not Null    | Timestamp when this record was created (default: now()).                    |
| **updated**     | `timestamp with time zone`      |             | Timestamp when this record was last updated.                                |

**Indexes:**

- Unique index on `b_id`.
- GIST index on `b_geometry` for spatial queries.

#### **`fieldAcquiring`**

**Purpose**: Tracks the relationship between a farm and a field it manages, including the method and timeframe of acquisition.

| Column                 | Type                       | Constraints                                          | Description                                                          |
| ---------------------- | -------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------- |
| **b_id**               | `text`                     | Not Null, Foreign Key (references `fields.b_id`)     | Identifier of the field being acquired.                              |
| **b_id_farm**          | `text`                     | Not Null, Foreign Key (references `farms.b_id_farm`) | Identifier of the farm acquiring the field.                          |
| **b_start**            | `timestamp with time zone` |                                                      | Timestamp indicating the start of the farm's management/acquisition. |
| **b_acquiring_method** | `acquiringMethodEnum`      | Not Null (default: 'unknown')                        | Method by which the farm acquired the field.                         |
| **created**            | `timestamp with time zone` | Not Null                                             | Timestamp when this record was created (default: now()).             |
| **updated**            | `timestamp with time zone` |                                                      | Timestamp when this record was last updated.                         |

**Constraints:**

- Primary Key on (`b_id`, `b_id_farm`).

##### `acquiringMethodEnum`

- **Name**: `b_acquiring_method`
- **Possible values**: `nl_01`, `nl_02`, `nl_03`, `nl_04`, `nl_07`, `nl_09`, `nl_10`, `nl_11`, `nl_12`, `nl_13`, `nl_61`, `nl_63`, `unknown`

#### **`fieldDiscarding`**

**Purpose**: Marks when a field is no longer actively managed or used within the system.

| Column      | Type                       | Constraints                                         | Description                                                                                                                                                          |
| ----------- | -------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **b_id**    | `text`                     | Primary Key, Foreign Key (references `fields.b_id`) | Identifier of the field being discarded.                                                                                                                             |
| **b_end**   | `timestamp with time zone` |                                                     | Last day the field is managed (inclusive, Europe/Amsterdam), stored as entered. An end date on 1 January is returned as the end of 31 December of the previous year. |
| **created** | `timestamp with time zone` | Not Null                                            | Timestamp when this record was created (default: now()).                                                                                                             |
| **updated** | `timestamp with time zone` |                                                     | Timestamp when this record was last updated.                                                                                                                         |

#### **`reports`**

**Purpose**: An immutable snapshot of a farm for one year and one report type (for example the fertilizer plan), stored with the input it was calculated from and its content. The PDF is stored as a file; the content is the JSON rendition. Access is inherited from the farm through `report_establishing` (resource `report`).

| Column                      | Type                       | Constraints | Description                                                                                                                     |
| --------------------------- | -------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **b_id_report**             | `text`                     | Primary Key | Unique identifier of the report.                                                                                                |
| **b_report_type**           | `text`                     | Not Null    | Report type from the registry in `fdm-reports`, e.g. `fertilizer_plan`.                                                         |
| **b_report_year**           | `integer`                  | Not Null    | Calendar year the report is about.                                                                                              |
| **b_report_parameters**     | `jsonb`                    | Not Null    | Parameters of the report type (default `{}`), such as `b_id_request` for a report of only the fields that match a data request. |
| **b_report_hash**           | `text`                     | Not Null    | SHA-256 hash of the collected input; the report is up to date while the hash of the current input is the same.                  |
| **b_report_input**          | `jsonb`                    |             | The collected input, never shown to recipients. `null` for fertilizer plans made before reports were generalized.               |
| **b_report_output**         | `jsonb`                    |             | The content of the report, its JSON rendition. `null` for fertilizer plans made before reports were generalized.                |
| **b_report_schema_version** | `text`                     |             | Version of the JSON schema of `b_report_output`.                                                                                |
| **b_report_file_path**      | `text`                     | Not Null    | Storage object key of the PDF.                                                                                                  |
| **created**                 | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()).                                                                        |
| **updated**                 | `timestamp with time zone` |             | Timestamp when this record was last updated.                                                                                    |

#### **`reportEstablishing`**

**Purpose**: Records that a farm generated a report, and when.

| Column            | Type                       | Constraints                                                       | Description                                                 |
| ----------------- | -------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------- |
| **b_id_farm**     | `text`                     | Not Null, Foreign Key (references `farms.b_id_farm`, cascade)     | The farm the report is about.                               |
| **b_id_report**   | `text`                     | Not Null, Foreign Key (references `reports.b_id_report`, cascade) | The report.                                                 |
| **b_report_date** | `timestamp with time zone` | Not Null                                                          | When the data of the report was collected (default: now()). |
| **created**       | `timestamp with time zone` | Not Null                                                          | Timestamp when this record was created (default: now()).    |
| **updated**       | `timestamp with time zone` |                                                                   | Timestamp when this record was last updated.                |

#### **`reportSharing`**

**Purpose**: Records that a farm shared a report with an organization. Together with it, the organization gets the `recipient` role on the report. The farm, report type, year and generation date are copied from the report, so the organization keeps an entry after the report is withdrawn and deleted.

| Column                | Type                       | Constraints                                                   | Description                                                                         |
| --------------------- | -------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| **b_id_sharing**      | `text`                     | Primary Key                                                   | Unique identifier of the sharing.                                                   |
| **b_id_report**       | `text`                     | Foreign Key (references `reports.b_id_report`, set null)      | The report; `null` once the report is deleted.                                      |
| **b_id_farm**         | `text`                     | Not Null, Foreign Key (references `farms.b_id_farm`, cascade) | The farm that shared the report.                                                    |
| **b_id_organization** | `text`                     | Not Null                                                      | The organization. Plain text, without a foreign key to `fdm-authn`.                 |
| **b_report_type**     | `text`                     | Not Null                                                      | Report type, copied from the report.                                                |
| **b_report_year**     | `integer`                  | Not Null                                                      | Year of the report, copied from the report.                                         |
| **b_report_date**     | `timestamp with time zone` | Not Null                                                      | When the report was generated: the date of the snapshot, copied from the report.    |
| **b_shared_by**       | `text`                     | Not Null                                                      | The user who shared the report.                                                     |
| **b_sharing_date**    | `timestamp with time zone` | Not Null                                                      | When the report was shared (default: now()).                                        |
| **b_id_request**      | `text`                     | Foreign Key (references `data_requests.b_id_request`)         | The data request the report was submitted for; `null` once that request is deleted. |
| **created**           | `timestamp with time zone` | Not Null                                                      | Timestamp when this record was created (default: now()).                            |
| **updated**           | `timestamp with time zone` |                                                               | Timestamp when this record was last updated.                                        |

#### **`reportUnsharing`**

**Purpose**: Records that a sharing ended: the farm withdrew the report, shared a newer report of the same type and year in its place, the end date of access of the data request it was submitted for passed, or the organization deleted that data request.

| Column                 | Type                       | Constraints                                                                  | Description                                                                     |
| ---------------------- | -------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **b_id_sharing**       | `text`                     | Primary Key, Foreign Key (references `report_sharing.b_id_sharing`, cascade) | The sharing that ended.                                                         |
| **b_unsharing_reason** | `b_unsharing_reason` enum  | Not Null                                                                     | `withdrawn`, `replaced`, `expired` or `request_removed`.                        |
| **b_unshared_by**      | `text`                     | Not Null                                                                     | The user who withdrew, replaced or deleted; for `expired`, the organization.    |
| **b_unsharing_date**   | `timestamp with time zone` | Not Null                                                                     | When the sharing ended (default: now()); for `expired`, the end date of access. |
| **created**            | `timestamp with time zone` | Not Null                                                                     | Timestamp when this record was created (default: now()).                        |
| **updated**            | `timestamp with time zone` |                                                                              | Timestamp when this record was last updated.                                    |

#### **`dataRequests`**

**Purpose**: A data request ("uitvraag"): an organization asks farms for a report. The platform operator approves a request before farms see it. Before approval, the organization changes it in place; after approval only `b_request_title` and `b_request_link_only` change, and to ask something else it ends the request and places a new one. The target group criteria are optional; a farm fits when it meets all criteria that are set. The status (`pending`, `approved`, `rejected` or `ended`) is not stored here: it follows from the placing, approving, rejecting and ending events below.

| Column                             | Type                           | Constraints | Description                                                                                                                                                               |
| ---------------------------------- | ------------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **b_id_request**                   | `text`                         | Primary Key | Unique identifier of the data request.                                                                                                                                    |
| **b_id_organization**              | `text`                         | Not Null    | The organization. Plain text, without a foreign key to `fdm-authn`.                                                                                                       |
| **b_request_title**                | `text`                         | Not Null    | Title shown to farms.                                                                                                                                                     |
| **b_request_purpose**              | `text`                         | Not Null    | What the organization uses the reports for.                                                                                                                               |
| **b_report_type**                  | `text`                         | Not Null    | The requested report type.                                                                                                                                                |
| **b_request_years**                | `integer[]`                    | Not Null    | The calendar years of the requested reports.                                                                                                                              |
| **b_request_deadline**             | `timestamp with time zone`     |             | Reports submitted later are marked as late.                                                                                                                               |
| **b_request_access_end**           | `timestamp with time zone`     |             | After this moment the organization can no longer open the submitted reports.                                                                                              |
| **b_request_region**               | `geometry(MultiPolygon, 4326)` |             | Region: a farm fits when one of its fields intersects it. GiST index.                                                                                                     |
| **b_request_cultivations**         | `text[]`                       |             | Cultivations (`b_lu_catalogue`).                                                                                                                                          |
| **b_request_croprotations**        | `text[]`                       |             | Crop groups (`b_lu_croprotation`).                                                                                                                                        |
| **b_request_species**              | `text[]`                       |             | Animal species (`l_specie`).                                                                                                                                              |
| **b_request_businessids**          | `text[]`                       |             | KvK numbers of 8 digits, stored without spaces or dots; checked against the KvK number a farm entered itself. Only shown to owners and admins of the organization.        |
| **b_request_link_only**            | `boolean`                      | Not Null    | Not listed for farms; reachable only through the invitation link (default: false).                                                                                        |
| **b_request_matching_fields_only** | `boolean`                      | Not Null    | The report holds only the fields that meet the region and crop criteria; farm totals stay those of the whole farm (default: false). Only with a region or crop criterion. |
| **b_created_by**                   | `text`                         | Not Null    | The admin who placed the request.                                                                                                                                         |
| **created**                        | `timestamp with time zone`     | Not Null    | Timestamp when this record was created (default: now()).                                                                                                                  |
| **updated**                        | `timestamp with time zone`     |             | Timestamp when this record was last updated.                                                                                                                              |

#### **`dataRequestPlacing`**, **`dataRequestApproving`**, **`dataRequestRejecting`** and **`dataRequestEnding`**

**Purpose**: What happened to a data request; its status follows from these events. Each references `data_requests.b_id_request` (cascade) and has `created` and `updated`.

- `data_request_placing` (`b_id_placing`, `b_id_request`, `b_request_placed`, `b_placed_by`): the organization placed the request, or changed it while it waited for approval or was rejected. A request has one placing per such moment.
- `data_request_approving` (`b_id_request` as primary key, `b_request_approved`, `b_approved_by`): the platform operator approved the request.
- `data_request_rejecting` (`b_id_rejecting`, `b_id_request`, `b_request_rejected`, `b_rejected_by`, `b_request_rejecting_reason`): the platform operator rejected the request, with the reason the organization sees.
- `data_request_ending` (`b_id_request` as primary key, `b_request_ended`, `b_ended_by`): an owner or admin of the organization ended the approved request.

The status is `ended` once an ending exists, otherwise `approved` once an approving exists, otherwise `rejected` while the latest rejecting is later than the latest placing, and `pending` otherwise.

#### **`dataRequestJoining`** and **`dataRequestLeaving`**

**Purpose**: A farm takes part in a data request (`data_request_joining`: `b_id_request`, `b_id_farm`, `b_request_joined`, `b_joined_by`), and stops taking part, ended by the farm or the organization (`data_request_leaving`: `b_id_request`, `b_id_farm`, `b_request_leaved`, `b_leaved_by`). Joining again after leaving is another joining event. A participation also ends when the organization ends the request. Both have `created` and `updated`, and the request, farm and date as primary key.

#### **`dataRequestDeclining`**

**Purpose**: The farm owner records that the farm does not take part in a data request (`data_request_declining`: `b_id_request`, `b_id_farm`, `b_request_declined`, `b_declined_by`, `created`, `updated`). Only the farm sees it; the farm can still join later. The request and farm form the primary key, so a farm declines a request once.

#### **`farmGroups`**

**Purpose**: A named grouping of farms within an organization. Groups organize overviews and act as a saved farm selection; they do not grant access to farms.

| Column                | Type                       | Constraints | Description                                                                                            |
| --------------------- | -------------------------- | ----------- | ------------------------------------------------------------------------------------------------------ |
| **b_id_group**        | `text`                     | Primary Key | Unique identifier of the group.                                                                        |
| **b_id_organization** | `text`                     | Not Null    | Identifier of the organization the group belongs to. Plain text, without a foreign key to `fdm-authn`. |
| **b_name_group**      | `text`                     | Not Null    | Name of the group, unique within the organization (case-insensitive, enforced by `fdm-core`).          |
| **created**           | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()).                                               |
| **updated**           | `timestamp with time zone` |             | Timestamp when this record was last updated.                                                           |

#### **`farmGroupJoining`**

**Purpose**: Records the date from which a farm is part of a group. The date is chosen by the user and is not the moment the record was made; it can lie in the past or the future. The farms that are part of a group are derived from the joining and leaving events and are never stored.

| Column             | Type                       | Constraints                                                   | Description                                              |
| ------------------ | -------------------------- | ------------------------------------------------------------- | -------------------------------------------------------- |
| **b_id_group**     | `text`                     | Primary Key, Foreign Key (references `farmGroups.b_id_group`) | Identifier of the group.                                 |
| **b_id_farm**      | `text`                     | Primary Key, Foreign Key (references `farms.b_id_farm`)       | Identifier of the farm.                                  |
| **b_group_joined** | `timestamp with time zone` | Primary Key, Not Null                                         | Date from which the farm is part of the group.           |
| **created**        | `timestamp with time zone` | Not Null                                                      | Timestamp when this record was created (default: now()). |
| **updated**        | `timestamp with time zone` |                                                               | Timestamp when this record was last updated.             |

#### **`farmGroupLeaving`**

**Purpose**: Records the date until which a farm is part of a group. The date is chosen by the user and is not the moment the record was made. A period starts at a joining and ends at the first later leaving, or has no end date. Because the date is part of the key, a farm can be part of a group in several periods.

| Column             | Type                       | Constraints                                                   | Description                                              |
| ------------------ | -------------------------- | ------------------------------------------------------------- | -------------------------------------------------------- |
| **b_id_group**     | `text`                     | Primary Key, Foreign Key (references `farmGroups.b_id_group`) | Identifier of the group.                                 |
| **b_id_farm**      | `text`                     | Primary Key, Foreign Key (references `farms.b_id_farm`)       | Identifier of the farm.                                  |
| **b_group_leaved** | `timestamp with time zone` | Primary Key, Not Null                                         | Date until which the farm is part of the group.          |
| **created**        | `timestamp with time zone` | Not Null                                                      | Timestamp when this record was created (default: now()). |
| **updated**        | `timestamp with time zone` |                                                               | Timestamp when this record was last updated.             |

---

### Cultivations

#### **`cultivationsCatalogue`**

**Purpose**: A standardized catalogue of possible cultivation types (crops, cover crops, etc.).

| Column                     | Type                       | Constraints | Description                                                                           |
| -------------------------- | -------------------------- | ----------- | ------------------------------------------------------------------------------------- |
| **b_lu_catalogue**         | `text`                     | Primary Key | Unique identifier for the cultivation type in the catalogue.                          |
| **b_lu_source**            | `text`                     | Not Null    | Identifier for the source of this catalogue entry (e.g., 'BRP', 'EuroCrops').         |
| **b_lu_name**              | `text`                     | Not Null    | Name of the cultivation (often in the local language, e.g., Dutch).                   |
| **b_lu_name_en**           | `text`                     |             | English name of the cultivation.                                                      |
| **b_lu_harvestable**       | `harvestableEnum`          | Not Null    | Indicates if/how the cultivation is typically harvested ('none', 'once', 'multiple'). |
| **b_lu_hcat3**             | `text`                     |             | Hierarchical grouping code (e.g., from EuroCrops).                                    |
| **b_lu_hcat3_name**        | `text`                     |             | Human-readable name of the hierarchical grouping.                                     |
| **b_lu_croprotation**      | `rotationEnum`             |             | Crop rotation category for the cultivation.                                           |
| **b_lu_yield**             | `numeric` (custom)         |             | Typical yield of the cultivation.                                                     |
| **b_lu_hi**                | `numeric` (custom)         |             | Harvest index (ratio of harvested biomass to total biomass).                          |
| **b_lu_n_harvestable**     | `numeric` (custom)         |             | Nitrogen content in the harvested portion.                                            |
| **b_lu_n_residue**         | `numeric` (custom)         |             | Nitrogen content in the crop residue.                                                 |
| **b_lu_p_harvestable**     | `numeric` (custom)         |             | Phosphate content in the harvested portion (g P₂O₅ / kg DM), from the NMI API.        |
| **b_lu_p_residue**         | `numeric` (custom)         |             | Phosphate content in the crop residue (g P₂O₅ / kg DM), from the NMI API.             |
| **b_n_fixation**           | `numeric` (custom)         |             | Nitrogen fixation rate (for legumes).                                                 |
| **b_lu_rest_oravib**       | `boolean`                  |             | Is the cultivation a 'rustgewas' with regards to Dutch manure legislation             |
| **b_lu_variety_options**   | `text[]`                   |             | A set of varieties (cultivars) that a cultivation may be                              |
| **b_lu_start_default**     | `text`                     |             | Default start date of the cultivation (MM-DD).                                        |
| **b_date_harvest_default** | `text`                     |             | Default harvest date of the cultivation (MM-DD).                                      |
| **hash**                   | `text`                     |             | A hash value representing the content of the catalogue entry, for change tracking.    |
| **created**                | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()).                              |
| **updated**                | `timestamp with time zone` |             | Timestamp when this record was last updated.                                          |

**Indexes:**

- Unique index on `b_lu_catalogue`.

##### `harvestableEnum`

- **Name**: `b_lu_harvestable`
- **Possible values**: `none`, `once`, `multiple`

##### `rotationEnum`

- **Name**: `b_lu_croprotation`
- **Possible values**: `other`, `clover`, `nature`, `potato`, `grass`, `rapeseed`, `starch`, `maize`, `cereal`, `sugarbeet`, `alfalfa`, `catchcrop`

#### **`cultivations`**

**Purpose**: Represents an instance of a cultivation being grown, linking it to its catalogue definition.

| Column             | Type                       | Constraints                                                               | Description                                               |
| ------------------ | -------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------- |
| **b_lu**           | `text`                     | Primary Key                                                               | Unique identifier for this specific cultivation instance. |
| **b_lu_catalogue** | `text`                     | Not Null, Foreign Key (references `cultivationsCatalogue.b_lu_catalogue`) | Links to the type of cultivation in the catalogue.        |
| **b_lu_variety**   | `text`                     |                                                                           | Variety of the cultivation.                               |
| **created**        | `timestamp with time zone` | Not Null                                                                  | Timestamp when this record was created (default: now()).  |
| **updated**        | `timestamp with time zone` |                                                                           | Timestamp when this record was last updated.              |

**Indexes:**

- Unique index on `b_lu`.

#### **`cultivationStarting`**

**Purpose**: Records the event of starting a specific cultivation instance on a particular field.

| Column              | Type                       | Constraints                                            | Description                                                            |
| ------------------- | -------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------- |
| **b_id**            | `text`                     | Not Null, Foreign Key (references `fields.b_id`)       | Identifier of the field where the cultivation is started.              |
| **b_lu**            | `text`                     | Not Null, Foreign Key (references `cultivations.b_lu`) | Identifier of the cultivation instance being started.                  |
| **b_lu_start**      | `timestamp with time zone` |                                                        | Timestamp indicating the start of the cultivation (e.g., sowing date). |
| **b_sowing_amount** | `numeric` (custom)         |                                                        | Amount of seed/material used for sowing (units may vary).              |
| **b_sowing_method** | `text`                     |                                                        | Method used for sowing/planting.                                       |
| **created**         | `timestamp with time zone` | Not Null                                               | Timestamp when this record was created (default: now()).               |
| **updated**         | `timestamp with time zone` |                                                        | Timestamp when this record was last updated.                           |

**Constraints:**

- Primary Key on (`b_id`, `b_lu`).

**Indexes:**

- Index on `b_lu`.

#### **`cultivationEnding`**

**Purpose**: Marks the end date for a specific cultivation instance.

| Column            | Type                       | Constraints                                               | Description                                                                         |
| ----------------- | -------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| **b_lu**          | `text`                     | Primary Key, Foreign Key (references `cultivations.b_lu`) | Identifier of the cultivation instance ending.                                      |
| **b_lu_end**      | `timestamp with time zone` |                                                           | Timestamp indicating the end of the cultivation (e.g., final harvest, termination). |
| **m_cropresidue** | `boolean`                  |                                                           | Indicates if crop residue was left on the field.                                    |
| **created**       | `timestamp with time zone` | Not Null                                                  | Timestamp when this record was created (default: now()).                            |
| **updated**       | `timestamp with time zone` |                                                           | Timestamp when this record was last updated.                                        |

#### **`cultivationCatalogueSelecting`**

**Purpose**: Indicates which cultivation catalogues are actively selected or used by a specific farm.

| Column          | Type                       | Constraints                                          | Description                                                    |
| --------------- | -------------------------- | ---------------------------------------------------- | -------------------------------------------------------------- |
| **b_id_farm**   | `text`                     | Not Null, Foreign Key (references `farms.b_id_farm`) | Identifier of the farm selecting the catalogue source.         |
| **b_lu_source** | `text`                     | Not Null                                             | Identifier of the cultivation catalogue source being selected. |
| **created**     | `timestamp with time zone` | Not Null                                             | Timestamp when this record was created (default: now()).       |
| **updated**     | `timestamp with time zone` |                                                      | Timestamp when this record was last updated.                   |

**Constraints:**

- Primary Key on (`b_id_farm`, `b_lu_source`).

---

### Harvestables

#### **`harvestables`**

**Purpose**: Represents a potential or actual harvestable product derived from a cultivation.

| Column               | Type                       | Constraints | Description                                              |
| -------------------- | -------------------------- | ----------- | -------------------------------------------------------- |
| **b_id_harvestable** | `text`                     | Primary Key | Unique identifier for the harvestable product.           |
| **created**          | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()). |
| **updated**          | `timestamp with time zone` |             | Timestamp when this record was last updated.             |

**Indexes:**

- Unique index on `b_id_harvestable`.

#### **`harvestableAnalyses`**

**Purpose**: Stores the results of analyses performed on harvested products.

| Column                        | Type                       | Constraints | Description                                                                       |
| ----------------------------- | -------------------------- | ----------- | --------------------------------------------------------------------------------- |
| **b_id_harvestable_analysis** | `text`                     | Primary Key | Unique identifier for the harvest analysis record.                                |
| **b_lu_yield**                | `numeric` (custom)         |             | Measured dry matter yield of the harvestable product (kg DM / ha).                |
| **b_lu_yield_fresh**          | `numeric` (custom)         |             | Measured fresh yield of the harvestable product (kg fresh / ha).                  |
| **b_lu_yield_bruto**          | `numeric` (custom)         |             | Measured gross yield (including tare) of the harvestable product (kg fresh / ha). |
| **b_lu_tarra**                | `numeric` (custom)         |             | Measured tarra (tare) of the harvestable product (%).                             |
| **b_lu_dm**                   | `numeric` (custom)         |             | Measured dry matter content of the harvestable product (g DM / kg fresh).         |
| **b_lu_moist**                | `numeric` (custom)         |             | Measured moisture content of the harvestable product (%).                         |
| **b_lu_uww**                  | `numeric` (custom)         |             | Measured underwater weight of the harvestable product (g / 5 kg).                 |
| **b_lu_cp**                   | `numeric` (custom)         |             | Measured crude protein content of the harvestable product (g RE / kg DM).         |
| **b_lu_n_harvestable**        | `numeric` (custom)         |             | Nitrogen content in the harvested portion (g N/ kg DM).                           |
| **b_lu_n_residue**            | `numeric` (custom)         |             | Nitrogen content in the crop residue.                                             |
| **b_lu_p_harvestable**        | `numeric` (custom)         |             | Phosphate content in the harvested portion (g P₂O₅ / kg DM).                      |
| **b_lu_p_residue**            | `numeric` (custom)         |             | Phosphate content in the crop residue (g P₂O₅ / kg DM).                           |
| **b_lu_k_harvestable**        | `numeric` (custom)         |             | Potassium content in the harvested portion.                                       |
| **b_lu_k_residue**            | `numeric` (custom)         |             | Potassium content in the crop residue.                                            |
| **created**                   | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()).                          |
| **updated**                   | `timestamp with time zone` |             | Timestamp when this record was last updated.                                      |

**Indexes:**

- Unique index on `b_id_harvestable_analysis`.

#### **`harvestableSampling`**

**Purpose**: Links a harvestable product instance to its analysis results, recording the sampling date.

| Column                        | Type                       | Constraints                                                                        | Description                                                      |
| ----------------------------- | -------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **b_id_harvestable**          | `text`                     | Not Null, Foreign Key (references `harvestables.b_id_harvestable`)                 | Identifier of the harvestable product sampled.                   |
| **b_id_harvestable_analysis** | `text`                     | Not Null, Foreign Key (references `harvestableAnalyses.b_id_harvestable_analysis`) | Identifier of the analysis performed on the sample.              |
| **b_sampling_date**           | `timestamp with time zone` |                                                                                    | Timestamp when the harvestable product was sampled for analysis. |
| **created**                   | `timestamp with time zone` | Not Null                                                                           | Timestamp when this record was created (default: now()).         |
| **updated**                   | `timestamp with time zone` |                                                                                    | Timestamp when this record was last updated.                     |

**Constraints:**

- Primary Key on (`b_id_harvestable`, `b_id_harvestable_analysis`).

**Indexes:**

- Index on `b_id_harvestable_analysis`.

#### **`cultivationHarvesting`**

**Purpose**: Records a specific harvesting event, linking the cultivation instance to the resulting harvestable product.

| Column                | Type                       | Constraints                                                        | Description                                                     |
| --------------------- | -------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------- |
| **b_id_harvesting**   | `text`                     | Primary Key                                                        | Unique identifier for this harvesting event.                    |
| **b_id_harvestable**  | `text`                     | Not Null, Foreign Key (references `harvestables.b_id_harvestable`) | Identifier of the harvestable product obtained from this event. |
| **b_lu**              | `text`                     | Not Null, Foreign Key (references `cultivations.b_lu`)             | Identifier of the cultivation instance that was harvested.      |
| **b_lu_harvest_date** | `timestamp with time zone` |                                                                    | Timestamp when the harvesting event occurred.                   |
| **created**           | `timestamp with time zone` | Not Null                                                           | Timestamp when this record was created (default: now()).        |
| **updated**           | `timestamp with time zone` |                                                                    | Timestamp when this record was last updated.                    |

**Indexes:**

- Index on `b_lu`.
- Index on `b_id_harvestable`.

---

### Fertilizers

#### **`fertilizersCatalogue`**

**Purpose**: A standardized catalogue of fertilizer products, detailing their composition and properties.

| Column                   | Type                       | Constraints | Description                                                                        |
| ------------------------ | -------------------------- | ----------- | ---------------------------------------------------------------------------------- |
| **p_id_catalogue**       | `text`                     | Primary Key | Unique identifier for the fertilizer type in the catalogue.                        |
| **p_source**             | `text`                     | Not Null    | Identifier for the source of this catalogue entry (e.g., 'baat', 'srm').           |
| **p_name_nl**            | `text`                     | Not Null    | Name of the fertilizer (often in Dutch).                                           |
| **p_name_en**            | `text`                     |             | English name of the fertilizer.                                                    |
| **p_description**        | `text`                     |             | Additional descriptive text about the fertilizer.                                  |
| **p_app_method_options** | `applicationMethodEnum[]`  |             | Allowed application methods for the fertilizer.                                    |
| **p_dm**                 | `numeric` (custom)         |             | Dry Matter content (%).                                                            |
| **p_density**            | `numeric` (custom)         |             | Density (e.g., kg/m³).                                                             |
| **p_om**                 | `numeric` (custom)         |             | Organic Matter content (%).                                                        |
| **p_a**                  | `numeric` (custom)         |             | Ammonium content (%).                                                              |
| **p_hc**                 | `numeric` (custom)         |             | Humic content (%).                                                                 |
| **p_eom**                | `numeric` (custom)         |             | Effective Organic Matter (%).                                                      |
| **p_eoc**                | `numeric` (custom)         |             | Effective Organic Carbon (%).                                                      |
| **p_c_rt**               | `numeric` (custom)         |             | Total Carbon content (%).                                                          |
| **p_c_of**               | `numeric` (custom)         |             | Organic Carbon content (%).                                                        |
| **p_c_if**               | `numeric` (custom)         |             | Inorganic Carbon content (%).                                                      |
| **p_c_fr**               | `numeric` (custom)         |             | Carbon content in fresh matter (%).                                                |
| **p_cn_of**              | `numeric` (custom)         |             | Carbon to Nitrogen ratio in organic fraction.                                      |
| **p_n_rt**               | `numeric` (custom)         |             | Total Nitrogen content (%).                                                        |
| **p_n_if**               | `numeric` (custom)         |             | Inorganic Nitrogen content (%).                                                    |
| **p_n_of**               | `numeric` (custom)         |             | Organic Nitrogen content (%).                                                      |
| **p_n_wc**               | `numeric` (custom)         |             | Water-soluble Nitrogen content (%).                                                |
| **p_no3_rt**             | `numeric` (custom)         |             | Total Nitrate content (%).                                                         |
| **p_nh4_rt**             | `numeric` (custom)         |             | Total Ammonium content (%).                                                        |
| **p_p_rt**               | `numeric` (custom)         |             | Total Phosphorus content (%).                                                      |
| **p_k_rt**               | `numeric` (custom)         |             | Total Potassium content (%).                                                       |
| **p_mg_rt**              | `numeric` (custom)         |             | Total Magnesium content (%).                                                       |
| **p_ca_rt**              | `numeric` (custom)         |             | Total Calcium content (%).                                                         |
| **p_ne**                 | `numeric` (custom)         |             | Neutralizing equivalent (%).                                                       |
| **p_s_rt**               | `numeric` (custom)         |             | Total Sulfur content (%).                                                          |
| **p_s_wc**               | `numeric` (custom)         |             | Water-soluble Sulfur content (%).                                                  |
| **p_cu_rt**              | `numeric` (custom)         |             | Total Copper content (%).                                                          |
| **p_zn_rt**              | `numeric` (custom)         |             | Total Zinc content (%).                                                            |
| **p_na_rt**              | `numeric` (custom)         |             | Total Sodium content (%).                                                          |
| **p_si_rt**              | `numeric` (custom)         |             | Total Silicon content (%).                                                         |
| **p_b_rt**               | `numeric` (custom)         |             | Total Boron content (%).                                                           |
| **p_mn_rt**              | `numeric` (custom)         |             | Total Manganese content (%).                                                       |
| **p_ni_rt**              | `numeric` (custom)         |             | Total Nickel content (%).                                                          |
| **p_fe_rt**              | `numeric` (custom)         |             | Total Iron content (%).                                                            |
| **p_mo_rt**              | `numeric` (custom)         |             | Total Molybdenum content (%).                                                      |
| **p_co_rt**              | `numeric` (custom)         |             | Total Cobalt content (%).                                                          |
| **p_as_rt**              | `numeric` (custom)         |             | Total Arsenic content (%).                                                         |
| **p_cd_rt**              | `numeric` (custom)         |             | Total Cadmium content (%).                                                         |
| **p_cr_rt**              | `numeric` (custom)         |             | Total Chromium content (%).                                                        |
| **p_cr_vi**              | `numeric` (custom)         |             | Chromium VI content (%).                                                           |
| **p_pb_rt**              | `numeric` (custom)         |             | Total Lead content (%).                                                            |
| **p_hg_rt**              | `numeric` (custom)         |             | Total Mercury content (%).                                                         |
| **p_cl_rt**              | `numeric` (custom)         |             | Total Chlorine content (%).                                                        |
| **p_ef_nh3**             | `numeric` (custom)         |             | Ammonia emission factor.                                                           |
| **p_type_manure**        | `boolean`                  |             | Flag indicating if it's a manure type fertilizer.                                  |
| **p_type_mineral**       | `boolean`                  |             | Flag indicating if it's a mineral type fertilizer.                                 |
| **p_type_compost**       | `boolean`                  |             | Flag indicating if it's a compost type fertilizer.                                 |
| **p_type_rvo**           | `typeRvoEnum`              |             | RVO manure type code.                                                              |
| **hash**                 | `text`                     |             | A hash value representing the content of the catalogue entry, for change tracking. |
| **created**              | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()).                           |
| **updated**              | `timestamp with time zone` |             | Timestamp when this record was last updated.                                       |

**Indexes:**

- Unique index on `p_id_catalogue`.

#### **`fertilizers`**

**Purpose**: Represents an instance of a fertilizer product (e.g., a specific batch or acquisition).

| Column      | Type                       | Constraints | Description                                              |
| ----------- | -------------------------- | ----------- | -------------------------------------------------------- |
| **p_id**    | `text`                     | Primary Key | Unique identifier for this fertilizer instance.          |
| **created** | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()). |
| **updated** | `timestamp with time zone` |             | Timestamp when this record was last updated.             |

**Indexes:**

- Unique index on `p_id`.

#### **`fertilizerAcquiring`**

**Purpose**: Tracks the acquisition of a specific fertilizer instance by a farm.

| Column                 | Type                       | Constraints                                           | Description                                              |
| ---------------------- | -------------------------- | ----------------------------------------------------- | -------------------------------------------------------- |
| **b_id_farm**          | `text`                     | Not Null, Foreign Key (references `farms.b_id_farm`)  | Identifier of the farm acquiring the fertilizer.         |
| **p_id**               | `text`                     | Not Null, Foreign Key (references `fertilizers.p_id`) | Identifier of the fertilizer instance being acquired.    |
| **p_acquiring_amount** | `numeric` (custom)         |                                                       | Quantity of fertilizer acquired (in kg).                 |
| **p_acquiring_date**   | `timestamp with time zone` |                                                       | Timestamp when the fertilizer was acquired.              |
| **created**            | `timestamp with time zone` | Not Null                                              | Timestamp when this record was created (default: now()). |
| **updated**            | `timestamp with time zone` |                                                       | Timestamp when this record was last updated.             |

#### **`fertilizerPicking`**

**Purpose**: Links a specific fertilizer instance to its corresponding entry in the `fertilizersCatalogue`.

| Column             | Type                       | Constraints                                                              | Description                                                               |
| ------------------ | -------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| **p_id**           | `text`                     | Not Null, Foreign Key (references `fertilizers.p_id`)                    | Identifier of the fertilizer instance.                                    |
| **p_id_catalogue** | `text`                     | Not Null, Foreign Key (references `fertilizersCatalogue.p_id_catalogue`) | Identifier of the catalogue entry matching this fertilizer instance.      |
| **p_picking_date** | `timestamp with time zone` |                                                                          | Timestamp when this fertilizer instance was matched to a catalogue entry. |
| **created**        | `timestamp with time zone` | Not Null                                                                 | Timestamp when this record was created (default: now()).                  |
| **updated**        | `timestamp with time zone` |                                                                          | Timestamp when this record was last updated.                              |

#### **`fertilizerApplication`**

**Purpose**: Logs the event of applying a specific fertilizer instance to a field.

| Column           | Type                       | Constraints                                           | Description                                               |
| ---------------- | -------------------------- | ----------------------------------------------------- | --------------------------------------------------------- |
| **p_app_id**     | `text`                     | Primary Key                                           | Unique identifier for this application event.             |
| **b_id**         | `text`                     | Not Null, Foreign Key (references `fields.b_id`)      | Identifier of the field where the fertilizer was applied. |
| **p_id**         | `text`                     | Not Null, Foreign Key (references `fertilizers.p_id`) | Identifier of the fertilizer instance applied.            |
| **p_app_amount** | `numeric` (custom)         |                                                       | Amount of fertilizer applied (typically kg/ha).           |
| **p_app_method** | `applicationMethodEnum`    |                                                       | Method used for application.                              |
| **p_app_date**   | `timestamp with time zone` |                                                       | Timestamp when the application occurred.                  |
| **created**      | `timestamp with time zone` | Not Null                                              | Timestamp when this record was created (default: now()).  |
| **updated**      | `timestamp with time zone` |                                                       | Timestamp when this record was last updated.              |

**Indexes:**

- Unique index on `p_app_id`.

##### `applicationMethodEnum`

- **Name**: `p_app_method`
- **Possible values**: `slotted coulter`, `incorporation`, `incorporation 2 tracks`, `injection`, `shallow injection`, `spraying`, `broadcasting`, `spoke wheel`, `pocket placement`, `narrowband`

#### **`fertilizerCatalogueEnabling`**

**Purpose**: Indicates which fertilizer catalogue sources are actively enabled or used by a specific farm.

| Column        | Type                       | Constraints                                          | Description                                                  |
| ------------- | -------------------------- | ---------------------------------------------------- | ------------------------------------------------------------ |
| **b_id_farm** | `text`                     | Not Null, Foreign Key (references `farms.b_id_farm`) | Identifier of the farm enabling the catalogue source.        |
| **p_source**  | `text`                     | Not Null                                             | Identifier of the fertilizer catalogue source being enabled. |
| **created**   | `timestamp with time zone` | Not Null                                             | Timestamp when this record was created (default: now()).     |
| **updated**   | `timestamp with time zone` |                                                      | Timestamp when this record was last updated.                 |

**Constraints:**

- Primary Key on (`b_id_farm`, `p_source`).

---

### Soil

#### **`soilAnalysis`**

**Purpose**: Stores the results of a soil analysis.

| Column             | Type                       | Constraints | Description                                                       |
| ------------------ | -------------------------- | ----------- | ----------------------------------------------------------------- |
| **a_id**           | `text`                     | Primary Key | Unique identifier for the soil analysis record.                   |
| **a_date**         | `timestamp with time zone` |             | Timestamp indicating when the analysis was performed or reported. |
| **a_source**       | `soilAnalysisSourceEnum`   |             | Laboratory that performed the analysis.                           |
| **a_al_ox**        | `numeric` (custom)         |             | Aluminum extracted with oxalate (mmol Al/kg).                     |
| **a_c_of**         | `numeric` (custom)         |             | Organic carbon content (g C/kg).                                  |
| **a_ca_co**        | `numeric` (custom)         |             | Calcium, exchangeable, extracted with cohex (mmol+/kg).           |
| **a_ca_co_po**     | `numeric` (custom)         |             | Calcium saturation degree (%).                                    |
| **a_caco3_if**     | `numeric` (custom)         |             | Carbonate lime (%).                                               |
| **a_cec_co**       | `numeric` (custom)         |             | Cation Exchange Capacity (mmol+/kg).                              |
| **a_clay_mi**      | `numeric` (custom)         |             | Clay content (%).                                                 |
| **a_cn_fr**        | `numeric` (custom)         |             | Carbon / Nitrogen ratio (-).                                      |
| **a_com_fr**       | `numeric` (custom)         |             | Carbon / Organic matter ratio (-).                                |
| **a_cu_cc**        | `numeric` (custom)         |             | Copper, plant available (µg Cu/kg).                               |
| **a_density_sa**   | `numeric` (custom)         |             | Bulk density (g/cm³).                                             |
| **a_fe_ox**        | `numeric` (custom)         |             | Iron extracted with oxalate (mmol Fe/kg).                         |
| **a_k_cc**         | `numeric` (custom)         |             | Potassium, plant available (mg K/kg).                             |
| **a_k_co**         | `numeric` (custom)         |             | Potassium, exchangeable, extracted with cohex (mmol+/kg).         |
| **a_k_co_po**      | `numeric` (custom)         |             | Potassium saturation degree (%).                                  |
| **a_mg_cc**        | `numeric` (custom)         |             | Magnesium, plant available (mg Mg/kg).                            |
| **a_mg_co**        | `numeric` (custom)         |             | Magnesium, exchangeable, extracted with cohex (mmol+/kg).         |
| **a_mg_co_po**     | `numeric` (custom)         |             | Magnesium saturation degree (%).                                  |
| **a_n_pmn**        | `numeric` (custom)         |             | Potentially mineralizable Nitrogen (mg N/kg).                     |
| **a_n_rt**         | `numeric` (custom)         |             | Nitrogen, total soil reserve (mg N/kg).                           |
| **a_nh4_cc**       | `numeric` (custom)         |             | Ammonium (NH4-N) (mg N/l).                                        |
| **a_nmin_cc**      | `numeric` (custom)         |             | Available nitrogen reserve (kg N/ha).                             |
| **a_no3_cc**       | `numeric` (custom)         |             | Nitrate (NO3-N) (mg N/l).                                         |
| **a_p_al**         | `numeric` (custom)         |             | Total phosphate content (mg P2O5/100 g).                          |
| **a_p_cc**         | `numeric` (custom)         |             | Phosphorus, plant available (mg P/kg).                            |
| **a_p_ox**         | `numeric` (custom)         |             | Phosphorus extracted with oxalate (mmol P/kg).                    |
| **a_p_rt**         | `numeric` (custom)         |             | Phosphorus, total soil reserve (g P/kg).                          |
| **a_p_sg**         | `numeric` (custom)         |             | Phosphorus saturation degree (%).                                 |
| **a_p_wa**         | `numeric` (custom)         |             | Phosphate extracted with water (mg P2O5/l).                       |
| **a_ph_cc**        | `numeric` (custom)         |             | Acidity measured with CaCl2 extraction (-).                       |
| **a_s_rt**         | `numeric` (custom)         |             | Sulfur, total soil reserve (mg S/kg).                             |
| **a_sand_mi**      | `numeric` (custom)         |             | Sand content (%).                                                 |
| **a_silt_mi**      | `numeric` (custom)         |             | Silt content (%).                                                 |
| **a_som_loi**      | `numeric` (custom)         |             | Organic matter content determined by Loss on Ignition (%).        |
| **a_zn_cc**        | `numeric` (custom)         |             | Zinc, plant available (µg Zn/kg).                                 |
| **b_gwl_class**    | `gwlClassEnum`             |             | Groundwater level classification.                                 |
| **b_soiltype_agr** | `soiltypeEnum`             |             | Agricultural soil type.                                           |
| **created**        | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()).          |
| **updated**        | `timestamp with time zone` |             | Timestamp when this record was last updated.                      |

##### `soiltypeEnum`

- **Name**: `b_soiltype_agr`
- **Possible values**: `moerige_klei`, `rivierklei`, `dekzand`, `zeeklei`, `dalgrond`, `veen`, `loess`, `duinzand`, `maasklei`

##### `gwlClassEnum`

- **Name**: `b_gwl_class`
- **Possible values**: `I`, `Ia`, `Ic`, `II`, `IIa`, `IIb`, `IIc`, `III`, `IIIa`, `IIIb`, `IV`, `IVu`, `IVc`, `V`, `Va`, `Vao`, `Vad`, `Vb`, `Vbo`, `Vbd`, `sV`, `sVb`, `VI`, `VIo`, `VId`, `VII`, `VIIo`, `VIId`, `VIII`, `VIIIo`, `VIIId`

##### `soilAnalysisSourceEnum`

- **Name**: `a_source`
- **Possible values**: `nl-rva-l122` (Eurofins Agro Testing Wageningen B.V.), `nl-rva-l136` (Nutrilab B.V.), `nl-rva-l264` (Normec Robalab B.V.), `nl-rva-l320` (Agrarisch Laboratorium Noord-Nederland/Alnn B.V.), `nl-rva-l335` (Normec Groen Agro Control), `nl-rva-l610` (Normec Dumea B.V.), `nl-rva-l648` (Fertilab B.V.), `nl-rva-l697` (Care4Agro B.V.), `nl-other-nmi` (NMI BodemSchat), `other` (Ander laboratorium)

#### **`soilSampling`**

**Purpose**: Records the details of a soil sampling event, linking a field location to a soil analysis.

| Column                       | Type                                 | Constraints                                            | Description                                                                                                                 |
| ---------------------------- | ------------------------------------ | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| **b_id_sampling**            | `text`                               | Primary Key                                            | Unique identifier for the soil sampling event.                                                                              |
| **b_id**                     | `text`                               | Not Null, Foreign Key (references `fields.b_id`)       | Identifier of the field where the sample was taken.                                                                         |
| **a_id**                     | `text`                               | Not Null, Foreign Key (references `soilAnalysis.a_id`) | Identifier of the analysis performed on this sample.                                                                        |
| **a_depth_upper**            | `numeric` (custom)                   | Not Null, Default: 0                                   | Upper depth of the soil sample (e.g., cm).                                                                                  |
| **a_depth_lower**            | `numeric` (custom)                   |                                                        | Lower depth of the soil sample (e.g., cm).                                                                                  |
| **b_sampling_date**          | `timestamp with time zone`           |                                                        | Timestamp when the sample was collected.                                                                                    |
| **b_sampling_geometry**      | `geometry` (MultiPoint, SRID 4326)   |                                                        | MultiPoint geometry representing the location(s) where the sample(s) were taken. See Custom Types section.                  |
| **b_sampling_geometry_zone** | `geometry` (MultiPolygon, SRID 4326) | GiST index                                             | Area the analysis represents: a zone within the field. `null` means the whole field. A Polygon is stored as a MultiPolygon. |
| **created**                  | `timestamp with time zone`           | Not Null                                               | Timestamp when this record was created (default: now()).                                                                    |
| **updated**                  | `timestamp with time zone`           |                                                        | Timestamp when this record was last updated.                                                                                |

---

### Livestock

#### `animal_categories_catalogue`

**Purpose**: Standardised list of livestock category definitions used for UI lists and reporting. The categories carry no livestock-unit (LSU, GVE) factor: `fdm-calculator` computes livestock units per animal and day from the category, the animal's birth date and its presence (see its livestock-units module).

| Column                             | Type                 | Constraints | Description                                                                       |
| ---------------------------------- | -------------------- | ----------- | --------------------------------------------------------------------------------- |
| **l_id_category**                  | `text`               | Primary Key | Catalogue identifier (opaque id).                                                 |
| **l_category_source**              | `text`               | Not Null    | Source identifier for the catalogue entry (e.g. an official dataset such as RVO). |
| **l_category**                     | `text`               | Not Null    | Human-readable category label (e.g. "adult dairy cow").                           |
| **l_specie**                       | `l_specie` enum      | Not Null    | Species code (see `l_specie` enum: `cattle`, `pig`, `poultry`, ...).              |
| **l_sex_options**                  | `l_sex`[]            | Not Null    | Allowed sex codes for this category (array of `l_sex`, e.g. `['female']`).        |
| **hash**, **created**, **updated** | `text` / `timestamp` |             | Standard catalogue bookkeeping columns.                                           |

**Indexes:**

- Unique index on `l_id_category`.
- Index on `l_category_source`.

#### `animal_category_catalogue_selecting`

**Purpose**: Links a farm to the livestock category sources it uses.

| Column                   | Type        | Constraints                                          | Description                                      |
| ------------------------ | ----------- | ---------------------------------------------------- | ------------------------------------------------ |
| **b_id_farm**            | `text`      | Not Null, Foreign Key (references `farms.b_id_farm`) | Identifier of the farm.                          |
| **l_category_source**    | `text`      | Not Null                                             | Identifier of the chosen animal-category source. |
| **created**, **updated** | `timestamp` |                                                      | Bookkeeping timestamps.                          |

**Constraints:**

- Primary Key on (`b_id_farm`, `l_category_source`).

#### Herds and animals

- **`herds.l_id_category`**: required reference to `animal_categories_catalogue.l_id_category`. Every herd has a standard category, and the animals in it must fit the category's species and sex options.
- **`animals.l_specie`**: species enum used on animal rows (default `cattle`). Note the singular column name `l_specie`.
- **`l_sex` / `l_sex_options`**: `l_sex` is an enum for animal sex; category rows enumerate allowed `l_sex_options` that animals in that category may use.
- **`animals.l_coatcolor`**: enum of the coat colours of the RVO reference list for I&R, as `rvo_` and the RVO code (e.g. `rvo_ZB`, Zwartbont). RVO keeps coat colours for cattle and for equines only; `addAnimal` and `updateAnimal` reject a colour of another species. `animalCoatColorOptions` gives each code its label, species and the period in which RVO accepts it; `getAnimalCoatColorOptions(l_specie, date)` returns the colours valid for a species on a day.
- **Livestock units**: not stored. `getAnimalAssignmentsForFarm` returns the periods animals spent in the herds of a farm, with the herd's category and the animal's birth date; `calculateAverageLivestockUnits` in `fdm-calculator` turns them into the average livestock units over a period.

**RVO source:**

- The Dutch Rijksdienst voor Ondernemend Nederland (RVO) publishes official conversion tables and normative category definitions used by Dutch reporting and calculators. The bundled RVO catalogue uses `l_category_source = "rvo"`. Use the `l_category_source` column to record provenance for additional sources.

**Naming note:**

- The catalogue table has the plural name `animal_categories_catalogue`, while the farm-selection table has the singular name `animal_category_catalogue_selecting`. Integrations and queries must use these exact names.

#### Herds, animals and barns

The livestock assets and their actions follow the asset–action model: an asset table holds what a thing is, and action tables named `<asset>_<verb>ing` record what happened to it over time.

| Table                                                | Kind   | Purpose                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`herds`**                                          | Asset  | A group of animals of one animal category (`l_id_category`, required), with an optional name (`l_herd_name`).                                                                                                                                                                                                                                  |
| **`herd_starting`** / **`herd_ending`**              | Action | When a herd starts and ends on a farm (`b_id_farm`, `l_start`, `l_end`). No `l_start` means no known start: the herd runs from the beginning. An animal can only be moved into a herd that runs on the date of the move.                                                                                                                       |
| **`animals`**                                        | Asset  | An individual animal: life number (`l_id_eartag`), work number (`l_id_worknumber`), species, breed, coat colour, birth date, sex, and the life number of its mother (`l_id_eartag_mother`, not a reference: the mother is often not on the farm).                                                                                              |
| **`animal_arriving`** / **`animal_leaving`**         | Action | When and how an animal arrives on (`born`, `transferred`, `imported`) or leaves (`transferred`, `slaughtered`, `died`, `exported`, `culled`, `missing`) a farm. Each method stands for one way of arrival or one end reason of the Dutch identification and registration of animals (I&R); `transferred` is a move to or from another holding. |
| **`animal_assigning`**                               | Action | Which herd an animal belongs to over time (`l_assigning_start`, `l_assigning_end`; `null` end means current).                                                                                                                                                                                                                                  |
| **`barns`**                                          | Asset  | A barn with an optional name, floor area (`b_floor_area`, m²) and outline (`b_barn_geometry`).                                                                                                                                                                                                                                                 |
| **`barn_constructing`** / **`barn_decommissioning`** | Action | When a barn is built on and taken out of use on a farm.                                                                                                                                                                                                                                                                                        |
| **`herd_housing`**                                   | Action | A herd housed in a barn for a period (`b_housing_start`, `b_housing_end`).                                                                                                                                                                                                                                                                     |

#### Milk, feed and manure

| Table                                           | Kind   | Purpose                                                                                       |
| ----------------------------------------------- | ------ | --------------------------------------------------------------------------------------------- |
| **`milk_tanks`**                                | Asset  | A milk tank on a farm.                                                                        |
| **`herd_milking`** / **`animal_milking`**       | Action | Milk (`l_milking_amount`, kg) from a herd or a single animal into a tank over a period.       |
| **`milk_deliveries`**, **`milk_delivering`**    | Action | Milk delivered from a tank (`l_milkdelivery_date`, `l_milkdelivery_amount`).                  |
| **`milk_sampling`**, **`milk_analyses`**        | Action | Analysis of a delivery: fat, protein, lactose, urea and somatic cell count.                   |
| **`feed_batches`**                              | Asset  | A batch of feed on a farm, linked to a feed catalogue item (`f_id_catalogue`) and its origin. |
| **`feed_sampling`**, **`feed_analyses`**        | Action | Analysis of a feed batch: dry matter, crude protein, VEM, OEB and NDF.                        |
| **`herd_feeding`** / **`animal_feeding`**       | Action | Feed from a batch given to a herd or a single animal over a period (`f_amount`).              |
| **`manure_pits`**                               | Asset  | A manure pit on a farm, with an optional area (`b_pit_area`).                                 |
| **`herd_excreting`**                            | Action | Manure a herd excretes into a pit over a period (`l_excreting_amount`).                       |
| **`manure_deliveries`**, **`manure_disposing`** | Action | Manure taken out of a pit (`p_disposing_date`, `p_disposing_amount`, kg).                     |
| **`manure_sampling`**, **`manure_analyses`**    | Action | Analysis of a manure delivery: total N, phosphate, dry matter and organic matter.             |

Milk can be recorded both per herd and per animal. `getMilkProductionForHerd` counts it once: when animal-level records exist in the timeframe, only those are summed; otherwise the herd-level records are used. Feed works the other way round: feed given to a single animal comes on top of the herd's feed, so `getFeedingSummaryForAnimal` adds herd-level and animal-level feedings together.

#### **`herd_grazing`**

**Purpose**: Records a period in which a herd grazed, on a field or without a known field.

| Column                      | Type                                 | Constraints                                          | Description                                                                                                                                                                               |
| --------------------------- | ------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **l_id_grazing**            | `text`                               | Primary Key                                          | Unique identifier of the grazing record.                                                                                                                                                  |
| **b_id**                    | `text`                               | Foreign Key (references `fields.b_id`)               | The grazed field. `null` when the field is not known.                                                                                                                                     |
| **l_id_herd**               | `text`                               | Not Null, Foreign Key (references `herds.l_id_herd`) | The herd that grazed.                                                                                                                                                                     |
| **l_grazing_start**         | `timestamp with time zone`           | Not Null                                             | Start of the grazing period.                                                                                                                                                              |
| **l_grazing_end**           | `timestamp with time zone`           |                                                      | Last day of the grazing period (inclusive); equal to the start for a grazing of one day. `null` while the herd is still grazing. A herd's grazings on the same field may not share a day. |
| **l_grazing_hours**         | `numeric`                            |                                                      | Grazing hours per day.                                                                                                                                                                    |
| **l_grazing_area**          | `numeric`                            |                                                      | Grazed part of the field (ha) when its location is not known. Only set without a zone.                                                                                                    |
| **l_grazing_geometry_zone** | `geometry` (MultiPolygon, SRID 4326) | GiST index                                           | Grazed part of the field as a zone within the field. `null` means the whole field, or the part given by `l_grazing_area`. A Polygon is stored as a MultiPolygon.                          |
| **created**                 | `timestamp with time zone`           | Not Null                                             | Timestamp when this record was created (default: now()).                                                                                                                                  |
| **updated**                 | `timestamp with time zone`           |                                                      | Timestamp when this record was last updated.                                                                                                                                              |

As with soil sampling zones, a zone is stored as given and clipped to the field outline when areas are calculated. The grazing functions in `fdm-core` return the derived `l_grazing_area_grazed` (ha), and `getGrazedAreaForFarm` combines all zones on a field into one grazed area, so successive strips add up.

---

### Feeds

#### **`feeds_catalogue`**

**Purpose**: Stores standardized and farm-specific feed catalogue entries.

| Column             | Type                       | Constraints | Description                                   |
| ------------------ | -------------------------- | ----------- | --------------------------------------------- |
| **f_id_catalogue** | `text`                     | Primary Key | Opaque catalogue identifier.                  |
| **f_source**       | `text`                     | Not Null    | Catalogue source, such as `nmi` or a farm ID. |
| **f_name_nl**      | `text`                     | Not Null    | Dutch feed name.                              |
| **f_type_rvo**     | `text`                     | Not Null    | Original stable feed option code.             |
| **f_dm**           | `numeric` (custom)         |             | g DM / kg fresh product.                      |
| **f_n_dm**         | `numeric` (custom)         |             | g N / kg DM.                                  |
| **f_p_dm**         | `numeric` (custom)         |             | g P2O5 / kg DM.                               |
| **hash**           | `text`                     |             | Content hash for catalogue synchronization.   |
| **created**        | `timestamp with time zone` | Not Null    | Timestamp when the row was created.           |
| **updated**        | `timestamp with time zone` |             | Timestamp when the row was last updated.      |

The bundled `nmi` source is based on [RVO Tabel 8 (January 2026)](https://www.rvo.nl/sites/default/files/2026-02/Tabel-8-Opbrengst-en-stikstof-en-fosfaat-in-diervoer-2026.pdf). The former `overig` enum value is removed.

#### **`feedCatalogueEnabling`**

**Purpose**: Records which feed catalogue sources a farm has enabled.

The primary key is (`b_id_farm`, `f_source`). Farm-created catalogue entries use the farm ID as `f_source`.

#### **`feed_batches`**

**Purpose**: Stores feed batches and their catalogue reference.

`f_id_catalogue` is a not-null foreign key to `feeds_catalogue.f_id_catalogue`. Batch analysis values remain in `feed_analyses` and do not replace catalogue defaults.

### Derogations & Certifications

#### **`derogations`**

**Purpose**: Stores information about derogations, which is special permissions by year related to legal norms for fertilizer application.

| Column                | Type                       | Constraints | Description                                              |
| --------------------- | -------------------------- | ----------- | -------------------------------------------------------- |
| **b_id_derogation**   | `text`                     | Primary Key | Unique identifier for the derogation.                    |
| **b_derogation_year** | `integer`                  | Not Null    | The year the derogation applies to.                      |
| **created**           | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()). |
| **updated**           | `timestamp with time zone` |             | Timestamp when this record was last updated.             |

**Indexes:**

- Unique index on `b_id_derogation`.

#### **`derogationApplying`**

**Purpose**: Links a farm to a specific derogation, indicating that the farm is applying or making use of that derogation.

| Column              | Type                       | Constraints                                                      | Description                                              |
| ------------------- | -------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------- |
| **b_id_farm**       | `text`                     | Not Null, Foreign Key (references `farms.b_id_farm`)             | Identifier of the farm applying the derogation.          |
| **b_id_derogation** | `text`                     | Not Null, Foreign Key (references `derogations.b_id_derogation`) | Identifier of the derogation being applied.              |
| **created**         | `timestamp with time zone` | Not Null                                                         | Timestamp when this record was created (default: now()). |
| **updated**         | `timestamp with time zone` |                                                                  | Timestamp when this record was last updated.             |

**Constraints:**

- Primary Key on (`b_id_farm`, `b_id_derogation`).

#### **`organicCertifications`**

**Purpose**: Stores information about organic certifications for a farm.

| Column                | Type                       | Constraints | Description                                              |
| --------------------- | -------------------------- | ----------- | -------------------------------------------------------- |
| **b_id_organic**      | `text`                     | Primary Key | Unique identifier for the organic certification.         |
| **b_organic_traces**  | `text`                     |             | TRACES number of the organic certification.              |
| **b_organic_skal**    | `text`                     |             | Skal number of the organic certification.                |
| **b_organic_issued**  | `timestamp with time zone` |             | Timestamp when the certification was issued.             |
| **b_organic_expires** | `timestamp with time zone` |             | Timestamp when the certification expires.                |
| **created**           | `timestamp with time zone` | Not Null    | Timestamp when this record was created (default: now()). |
| **updated**           | `timestamp with time zone` |             | Timestamp when this record was last updated.             |

#### **`organicCertificationsHolding`**

**Purpose**: Links a farm to a specific organic certification.

| Column           | Type                       | Constraints                                                             | Description                                              |
| ---------------- | -------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------- |
| **b_id_farm**    | `text`                     | Not Null, Foreign Key (references `farms.b_id_farm`)                    | Identifier of the farm holding the certification.        |
| **b_id_organic** | `text`                     | Not Null, Foreign Key (references `organicCertifications.b_id_organic`) | Identifier of the organic certification.                 |
| **created**      | `timestamp with time zone` | Not Null                                                                | Timestamp when this record was created (default: now()). |
| **updated**      | `timestamp with time zone` |                                                                         | Timestamp when this record was last updated.             |

**Constraints:**

- Primary Key on (`b_id_farm`, `b_id_organic`).

#### **`intendingGrazing`**

**Purpose**: Stores the grazing intention for a farm for a specific year.

| Column                       | Type                       | Constraints                                          | Description                                              |
| ---------------------------- | -------------------------- | ---------------------------------------------------- | -------------------------------------------------------- |
| **b_id_farm**                | `text`                     | Not Null, Foreign Key (references `farms.b_id_farm`) | Identifier of the farm.                                  |
| **b_grazing_intention**      | `boolean`                  |                                                      | Whether the farm intends to graze animals.               |
| **b_grazing_intention_year** | `integer`                  | Not Null                                             | The year of the grazing intention.                       |
| **created**                  | `timestamp with time zone` | Not Null                                             | Timestamp when this record was created (default: now()). |
| **updated**                  | `timestamp with time zone` |                                                      | Timestamp when this record was last updated.             |

**Constraints:**

- Primary Key on (`b_id_farm`, `b_grazing_intention_year`).

### Drainage

Drainage follows the asset–action model. A drainage (the asset) is installed on a field and later removed or replaced (actions). Its level settings and flushings are actions on the drainage. A field has at most one drainage at any date, `none` included; a `none` drainage records that the field is known to be undrained. Whether a field lies in an area with onderbemaling (subpolder) is recorded per field, as statuses that hold from their date until the next one.

| Table                         | Kind   | Purpose                                                                                                                                                                                       |
| ----------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`drainages`**               | Asset  | The drainage system: type (`b_drain_type`, required), depth (`b_drain_depth`, cm below surface), spacing (`b_drain_spacing`, m), envelope, layout, diameter (mm), slope (mm/m) and KOMO mark. |
| **`drainage_installing`**     | Action | The field of the drainage (`b_id`) and when it was installed (`b_drain_start`; `null` means present since an unknown date).                                                                   |
| **`drainage_removing`**       | Action | When the drainage was removed or replaced (`b_drain_end`, the last day, inclusive).                                                                                                           |
| **`drainage_level_setting`**  | Action | The outlet level of controlled drainage from a date on (`b_drain_level_date`, `b_drain_level` in cm below surface). It holds until the next setting. Unique per drainage and date.            |
| **`drainage_flushing`**       | Action | A date the drains were flushed (`b_drain_flushing_date`). Unique per drainage and date.                                                                                                       |
| **`field_subpolder_setting`** | Action | From a date on, whether the field lies in an area with onderbemaling (`b_subpolder`, `b_subpolder_date`). Unique per field and date.                                                          |

Unknown properties are `null`. The rules that the database cannot express, such as no properties for `none`, level settings only for controlled drainage and between the surface and the drain depth, and dates within the period of the drainage, are checked by the fdm-core functions.

##### `drainageTypeEnum`

- **Name**: `b_drain_type`
- **Possible values**: `none`, `conventional`, `controlled`, `controlled_subirrigation`, `submerged`, `mole`, `other`

##### `drainageEnvelopeEnum`

- **Name**: `b_drain_envelope`
- **Possible values**: `coconut`, `synthetic`, `pp450`, `pp700`, `pp1000`, `polystyrene`, `iron_sand`, `textile_other`, `none`

##### `drainageLayoutEnum`

- **Name**: `b_drain_layout`
- **Possible values**: `single`, `composite`, `herringbone`

### Measures

#### **`measuresCatalogue`**

**Purpose**: A catalogue of soil management measures, synchronized from an external source (currently BLN). The nested fields are a read-only copy of the source: they are displayed, not queried.

| Column                    | Type                         | Constraints | Description                                                                                                      |
| ------------------------- | ---------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------- |
| **m_id**                  | `text`                       | Primary Key | Unique identifier of the measure, prefixed with its source (e.g., 'bln_BM1').                                    |
| **m_source**              | `text`                       | Not Null    | The catalogue the measure comes from (e.g., 'bln').                                                              |
| **m_name**                | `text`                       | Not Null    | Name of the measure.                                                                                             |
| **m_description**         | `text`                       |             | Full description of the measure.                                                                                 |
| **m_summary**             | `text`                       |             | Short summary of the measure.                                                                                    |
| **m_source_url**          | `text`                       |             | Link to the source document of the measure.                                                                      |
| **m_conflicts**           | `text[]`                     |             | `m_id` values of measures that cannot be taken together with this one on the same field.                         |
| **m_stage_applicability** | `stageApplicabilityTypeEnum` |             | Whether the measure is recorded per field or for the whole farm ('field', 'farm').                               |
| **m_effect_costs**        | `numeric` (custom)           |             | Cost indication: 0 (low), 1 (medium) or 2 (high).                                                                |
| **m_effect_type**         | `text`                       |             | How the effect is described: 'qual' (fixed effect), 'classed' (depends on field conditions) or 'quant'.          |
| **m_impacts_score**       | `text[]`                     |             | Score variables the measure affects (e.g., 'S_NUT_N').                                                           |
| **m_applicability**       | `jsonb`                      |             | Conditions that must be met for the measure to apply: per variable the allowed values or a `min`/`max` range.    |
| **m_effect_size**         | `jsonb`                      |             | Effect sizes per score variable: base effects and effects that apply under conditions.                           |
| **m_external_ids**        | `jsonb`                      |             | IDs of the measure in related schemes (e.g., `{ "bbwp": "B121" }`).                                              |
| **m_available_start**     | `date`                       |             | First day the measure is available. Null: no start limit.                                                        |
| **m_available_end**       | `date`                       |             | Last day the measure is available (inclusive). Null: no end limit. A measure that ended in the past is inactive. |
| **hash**                  | `text`                       |             | A hash value representing the content of the catalogue entry, for change tracking.                               |
| **created**               | `timestamp with time zone`   | Not Null    | Timestamp when this record was created (default: now()).                                                         |
| **updated**               | `timestamp with time zone`   |             | Timestamp when this record was last updated by a catalogue sync.                                                 |

**Indexes:**

- Unique index on `m_id`.
- Index on `m_source`.

##### `stageApplicabilityTypeEnum`

- **Name**: `m_stage_applicability`
- **Possible values**: `farm`, `field`

### Crop protection

The catalogue tables hold the crop protection products authorised by Ctgb and their legal uses, and are filled from `fdm-data` only. Every table also has the columns `created` and `updated`. Dates are calendar dates without a time zone, except `g_app_date`. An empty value means that the source gives no value; it never means zero or "no".

#### **`cropProtectionCatalogue`**

**Purpose**: Crop protection products and basic substances (`cropprotection_catalogue`). A product that leaves the source keeps its row.

| Column                | Type      | Constraints | Description                                                                   |
| --------------------- | --------- | ----------- | ----------------------------------------------------------------------------- |
| **g_id_catalogue**    | `text`    | Primary Key | The catalogue and the Ctgb id, e.g. 'ctgb_14709'.                             |
| **g_source**          | `text`    | Not Null    | The catalogue the product comes from ('ctgb').                                |
| **g_name**            | `text`    | Not Null    | Name of the product.                                                          |
| **g_auth_number**     | `text`    |             | Authorisation number. Not unique; empty for basic substances.                 |
| **g_auth_type**       | `text`    | Not Null    | Type of authorisation, e.g. 'Regulier', 'Vrijstelling' or 'Basisstof'.        |
| **g_outcome_types**   | `text[]`  | Not Null    | What the product does, e.g. 'Schimmelbestrijdingsmiddel'.                     |
| **g_auth_start**      | `date`    |             | First day of the authorisation.                                               |
| **g_auth_expiry**     | `date`    |             | Last day of the authorisation. Null: no end.                                  |
| **g_auth_use_up_end** | `date`    |             | Last day on which stocks may be used after the authorisation ended.           |
| **g_organic**         | `boolean` |             | Whether organic farms may use the product. Null: the regulation is not clear. |
| **g_label_url**       | `text`    |             | Link to the label, which is the binding text.                                 |
| **g_label_start**     | `date`    |             | Start date of the current label.                                              |
| **hash**              | `text`    |             | Hash of the product and its substances, for change tracking.                  |

#### **`cropProtectionCatalogueSubstances`**

**Purpose**: Active substances of a product (`cropprotection_catalogue_substances`). A product can have the same substance twice.

| Column                             | Type               | Constraints                                                                 | Description                                                                                |
| ---------------------------------- | ------------------ | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **g_id_product_substance**         | `text`             | Primary Key                                                                 | Unique identifier of the row.                                                              |
| **g_id_catalogue**                 | `text`             | Not Null, Foreign Key (references `cropProtectionCatalogue.g_id_catalogue`) | The product.                                                                               |
| **g_id_substance**                 | `text`             | Not Null                                                                    | Ctgb id of the substance, the same in every product.                                       |
| **g_substance_name**               | `text`             | Not Null                                                                    | Name of the substance.                                                                     |
| **g_substance_cas**                | `text`             |                                                                             | CAS number.                                                                                |
| **g_substance_content**            | `numeric` (custom) |                                                                             | Content, in `g_substance_content_unit`.                                                    |
| **g_substance_content_text**       | `text`             |                                                                             | Content when it is not one number, such as a range.                                        |
| **g_substance_content_unit**       | `text`             |                                                                             | Unit of the content, e.g. 'G/L'.                                                           |
| **g_substance_priority_hazardous** | `boolean`          |                                                                             | Whether it is a priority hazardous substance under Directive 2008/105/EC. Null: not known. |
| **g_substance_organic**            | `boolean`          |                                                                             | Whether it is allowed in organic farming. Null: the regulation is not clear.               |

#### **`cropProtectionCatalogueUses`**

**Purpose**: The legal uses of a product, one row per version (`cropprotection_catalogue_uses`). When a use changes, the old version is closed and a new one is added, so an application keeps pointing to the use as it was on its date.

| Column                                 | Type               | Constraints                                                                             | Description                                                                                |
| -------------------------------------- | ------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **g_id_use**                           | `text`             | Primary Key                                                                             | Unique identifier of this version of the use.                                              |
| **g_id_catalogue**                     | `text`             | Not Null, Foreign Key (references `cropProtectionCatalogue.g_id_catalogue`)             | The product.                                                                               |
| **g_use_key**                          | `text`             | Not Null                                                                                | Key of the use, the same for all its versions. At most one version has no end date.        |
| **g_id_use_crops**                     | `text`             | Not Null, Foreign Key (references `cropProtectionCatalogueUseCrops.g_id_use_crops`)     | List of crops the product may be used on.                                                  |
| **g_id_use_targets**                   | `text`             | Not Null, Foreign Key (references `cropProtectionCatalogueUseTargets.g_id_use_targets`) | List of targets the product may be used against.                                           |
| **g_use_crop_purpose**                 | `text`             |                                                                                         | 'seed', 'propagation' or 'production_and_propagation'. Null: the normal crop.              |
| **g_use_bbch_min**                     | `integer`          |                                                                                         | First growth stage (BBCH, 0-99).                                                           |
| **g_use_bbch_max**                     | `integer`          |                                                                                         | Last growth stage (BBCH, 0-99). Lower than the first when the period runs over the winter. |
| **g_use_months**                       | `integer[]`        |                                                                                         | Months in which the use is allowed (1-12).                                                 |
| **g_use_dose_max**                     | `numeric` (custom) |                                                                                         | Maximum dose per application, in `g_use_dose_unit`.                                        |
| **g_use_dose_unit**                    | `text`             |                                                                                         | Unit of the dose, e.g. 'L/ha'.                                                             |
| **g_use_applications_max_cultivation** | `integer`          |                                                                                         | Maximum number of applications per crop cycle.                                             |
| **g_use_applications_max_12_months**   | `integer`          |                                                                                         | Maximum number of applications per 12 months.                                              |
| **g_use_dose_max_season**              | `numeric` (custom) |                                                                                         | Maximum total dose, in `g_use_dose_max_season_unit`.                                       |
| **g_use_dose_max_season_unit**         | `text`             |                                                                                         | Unit of the maximum total dose.                                                            |
| **g_use_interval_min**                 | `integer`          |                                                                                         | Minimum number of days between applications.                                               |
| **g_use_water_min**                    | `numeric` (custom) |                                                                                         | Lowest water volume (L/ha).                                                                |
| **g_use_water_max**                    | `numeric` (custom) |                                                                                         | Highest water volume (L/ha).                                                               |
| **g_use_pre_harvest_interval**         | `integer`          |                                                                                         | Minimum number of days between the last application and the harvest.                       |
| **g_use_remarks**                      | `text`             |                                                                                         | Remarks on the label.                                                                      |
| **g_use_substance_max**                | `numeric` (custom) |                                                                                         | Maximum amount of active substance (kg/ha per 12 months).                                  |
| **g_use_valid_from**                   | `date`             | Not Null                                                                                | First day of this version.                                                                 |
| **g_use_valid_to**                     | `date`             |                                                                                         | Last day of this version. Null: the current version.                                       |
| **hash**                               | `text`             |                                                                                         | Hash of the content of the use, for change tracking.                                       |

#### Lists of crops and targets

Many uses have the same crops or targets. Each name and each list is therefore stored once, and a use refers to its lists. The identifiers are hashes of the content, so a list never changes: other content gets another identifier.

- **`cropProtectionLabelCrops`** (`cropprotection_label_crops`): each crop on the labels, with `g_id_label_crop` (Primary Key), `g_label_crop_name` and `g_label_crop_groups` (`text[]`, from large to small).
- **`cropProtectionLabelTargets`** (`cropprotection_label_targets`): each target on the labels, with `g_id_label_target` (Primary Key), `g_label_target_name` and `g_label_target_eppo`.
- **`cropProtectionCatalogueUseCrops`** (`cropprotection_catalogue_use_crops`): the lists of crops, with `g_id_use_crops` (Primary Key) and `g_id_label_crops` (`text[]`).
- **`cropProtectionCatalogueUseTargets`** (`cropprotection_catalogue_use_targets`): the lists of targets, with `g_id_use_targets` (Primary Key) and `g_id_label_targets` (`text[]`).

#### **`cropProtectionCatalogueUseRestrictions`**

**Purpose**: Restrictions on the label of a use (`cropprotection_catalogue_use_restrictions`).

| Column                         | Type   | Constraints                                                               | Description                                                                        |
| ------------------------------ | ------ | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **g_id_use_restriction**       | `text` | Primary Key                                                               | Unique identifier of the restriction.                                              |
| **g_id_use**                   | `text` | Not Null, Foreign Key (references `cropProtectionCatalogueUses.g_id_use`) | The version of the use.                                                            |
| **g_use_restriction_category** | `text` | Not Null                                                                  | Category given by Ctgb, e.g. 'Grondwater'.                                         |
| **g_use_restriction_location** | `text` | Not Null                                                                  | Where the restriction applies.                                                     |
| **g_use_restriction_type**     | `text` | Not Null                                                                  | 'ban' (not allowed at that location, all year) or 'condition' (read the sentence). |
| **g_use_restriction_start**    | `text` |                                                                           | First day of the period in each year (MM-DD).                                      |
| **g_use_restriction_end**      | `text` |                                                                           | Last day of the period in each year (MM-DD).                                       |
| **g_use_restriction_sentence** | `text` | Not Null                                                                  | The full sentence on the label.                                                    |

#### **`cropProtectionCatalogueSyncing`**

**Purpose**: The date and version of the source data in the catalogue tables (`cropprotection_catalogue_syncing`).

| Column               | Type      | Constraints | Description                                                                          |
| -------------------- | --------- | ----------- | ------------------------------------------------------------------------------------ |
| **g_source**         | `text`    | Primary Key | The catalogue ('ctgb').                                                              |
| **g_source_date**    | `date`    | Not Null    | Day on which the source data was downloaded.                                         |
| **g_source_version** | `integer` | Not Null    | Version of the content in `fdm-data`. Data with a lower version is not synchronised. |

#### **`cropProtectionCrops`**

**Purpose**: Links the cultivations of FDM to the crops on the labels (`cropprotection_crops`). A cultivation can have several links; the combination of cultivation, term, group and purpose is unique.

| Column                   | Type      | Constraints                                                               | Description                                                  |
| ------------------------ | --------- | ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| **g_id_crop_link**       | `text`    | Primary Key                                                               | Unique identifier of the link.                               |
| **b_lu_catalogue**       | `text`    | Not Null, Foreign Key (references `cultivationsCatalogue.b_lu_catalogue`) | The cultivation in FDM.                                      |
| **g_crop_label_term**    | `text`    |                                                                           | Name of the crop on the labels. Null: no label has the crop. |
| **g_crop_label_group**   | `text`    |                                                                           | Group on the labels in which the name has the right meaning. |
| **g_crop_label_purpose** | `text`    |                                                                           | 'seed' or 'propagation'. Null: the normal crop.              |
| **g_crop_eppo**          | `text`    |                                                                           | EPPO code of the crop.                                       |
| **g_crop_checked**       | `boolean` | Not Null                                                                  | Whether a person has checked the link.                       |

#### **`cropProtectionAreaRules`**

**Purpose**: Public rules on crop protection in the zones around drinking water wells (`cropprotection_area_rules`).

| Column                | Type     | Constraints | Description                                                                             |
| --------------------- | -------- | ----------- | --------------------------------------------------------------------------------------- |
| **g_id_rule**         | `text`   | Primary Key | Unique identifier of the rule.                                                          |
| **g_rule_source**     | `text`   | Not Null    | 'national' or the code of the province.                                                 |
| **g_area_type**       | `text`   | Not Null    | 'water_extraction_area', 'groundwater_protection_area' or 'borehole_free_zone'.         |
| **g_rule_type**       | `text`   | Not Null    | 'ban_all', 'ban_substances', 'allow_only' or 'notice'.                                  |
| **g_rule_substances** | `text[]` |             | `g_id_substance` values. Null with 'ban_substances': all priority hazardous substances. |
| **g_rule_url**        | `text`   | Not Null    | Link to the text of the rule or an explanation.                                         |
| **g_rule_valid_from** | `date`   | Not Null    | First day of the rule.                                                                  |
| **g_rule_valid_to**   | `date`   |             | Last day of the rule. Null: it still applies.                                           |

#### **`cropProtectionApplying`**

**Purpose**: Applications of crop protection products (`cropprotection_applying`), one row per field and product. A treatment of several fields, or a tank mix of several products, has several rows with the same `g_app_pass`.

| Column                  | Type                                 | Constraints                                                                 | Description                                                                                    |
| ----------------------- | ------------------------------------ | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **g_app_id**            | `text`                               | Primary Key                                                                 | Unique identifier of the application.                                                          |
| **g_app_pass**          | `text`                               | Not Null                                                                    | The same for all applications of one pass.                                                     |
| **b_id**                | `text`                               | Not Null, Foreign Key (references `fields.b_id`)                            | The treated field.                                                                             |
| **b_lu**                | `text`                               | Not Null, Foreign Key (references `cultivations.b_lu`)                      | The current cultivation, or the next one for a treatment before sowing or planting.            |
| **g_id_catalogue**      | `text`                               | Not Null, Foreign Key (references `cropProtectionCatalogue.g_id_catalogue`) | The product.                                                                                   |
| **g_id_use**            | `text`                               | Foreign Key (references `cropProtectionCatalogueUses.g_id_use`)             | Version of the use on the label. Null: the use is not on the label in FDM.                     |
| **g_app_date**          | `timestamp with time zone`           | Not Null                                                                    | Date of the application.                                                                       |
| **g_app_start**         | `time`                               |                                                                             | Local start time, for labels that limit the time of the day.                                   |
| **g_app_dose**          | `numeric` (custom)                   |                                                                             | Dose, in `g_app_dose_unit`.                                                                    |
| **g_app_dose_unit**     | `text`                               |                                                                             | Unit of the dose.                                                                              |
| **g_app_water**         | `numeric` (custom)                   |                                                                             | Water volume (L/ha).                                                                           |
| **g_app_area**          | `numeric` (custom)                   |                                                                             | Treated part of the field (ha) when its location is not known. Never set together with a zone. |
| **g_app_geometry_zone** | `geometry` (MultiPolygon, SRID 4326) | GiST index                                                                  | Treated part of the field as a zone, for example where a disease, insect or weed was found.    |
| **g_app_bbch**          | `integer`                            |                                                                             | Growth stage of the crop (BBCH, 0-99).                                                         |
| **g_app_target**        | `text[]`                             |                                                                             | Names of the targets, as on the label.                                                         |
| **g_app_target_note**   | `text`                               |                                                                             | Targets that are not on the label.                                                             |

Without `g_app_area` and `g_app_geometry_zone`, the whole field was treated. A field, cultivation, product or use that has applications cannot be deleted.

---

## `fdm-authn` Schema (Authentication)

This schema handles user authentication, sessions, accounts, organizations, and related functionalities.

**Note:** This schema is largely defined and managed by the [`better-auth`](https://github.com/BetterStackHQ/better-auth) library. While the specific table structures are documented here for completeness, refer to the `better-auth` documentation for the most detailed information on its implementation and usage.

#### **`user`**

**Purpose**: Stores user account information.

| Column              | Type        | Constraints      | Description                                        |
| ------------------- | ----------- | ---------------- | -------------------------------------------------- |
| **id**              | `text`      | Primary Key      | Unique identifier for the user.                    |
| **name**            | `text`      | Not Null         | User's display name.                               |
| **email**           | `text`      | Not Null, Unique | User's email address.                              |
| **emailVerified**   | `boolean`   | Not Null         | Flag indicating if the email address is verified.  |
| **image**           | `text`      |                  | URL to the user's profile image.                   |
| **createdAt**       | `timestamp` | Not Null         | Timestamp when the user account was created.       |
| **updatedAt**       | `timestamp` | Not Null         | Timestamp when the user account was last updated.  |
| **username**        | `text`      | Unique           | User's unique username.                            |
| **displayUsername** | `text`      |                  | User's display username.                           |
| **firstname**       | `text`      |                  | User's first name.                                 |
| **surname**         | `text`      |                  | User's surname.                                    |
| **lang**            | `text`      | Not Null         | User's preferred language code (e.g., 'en', 'nl'). |
| **farm_active**     | `text`      |                  | Identifier of the user's currently active farm.    |

#### **`session`**

**Purpose**: Stores active user sessions.

| Column                   | Type        | Constraints                                                     | Description                                             |
| ------------------------ | ----------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| **id**                   | `text`      | Primary Key                                                     | Unique identifier for the session.                      |
| **expiresAt**            | `timestamp` | Not Null                                                        | Timestamp when the session expires.                     |
| **token**                | `text`      | Not Null, Unique                                                | The session token.                                      |
| **createdAt**            | `timestamp` | Not Null                                                        | Timestamp when the session was created.                 |
| **updatedAt**            | `timestamp` | Not Null                                                        | Timestamp when the session was last updated.            |
| **ipAddress**            | `text`      |                                                                 | IP address associated with the session.                 |
| **userAgent**            | `text`      |                                                                 | User agent string of the client.                        |
| **userId**               | `text`      | Not Null, Foreign Key (references `user.id`, onDelete: cascade) | Identifier of the user associated with the session.     |
| **activeOrganizationId** | `text`      |                                                                 | Identifier of the user's currently active organization. |

#### **`account`**

**Purpose**: Links user accounts to external authentication providers (e.g., OAuth providers) or stores credentials for password-based login.

| Column                    | Type        | Constraints                                                     | Description                                                                |
| ------------------------- | ----------- | --------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **id**                    | `text`      | Primary Key                                                     | Unique identifier for the account link.                                    |
| **accountId**             | `text`      | Not Null                                                        | The user's ID as provided by the external provider or internal system.     |
| **providerId**            | `text`      | Not Null                                                        | Identifier of the authentication provider (e.g., 'google', 'credentials'). |
| **userId**                | `text`      | Not Null, Foreign Key (references `user.id`, onDelete: cascade) | Identifier of the FDM user associated with this account.                   |
| **accessToken**           | `text`      |                                                                 | Access token provided by the OAuth provider.                               |
| **refreshToken**          | `text`      |                                                                 | Refresh token provided by the OAuth provider.                              |
| **idToken**               | `text`      |                                                                 | ID token provided by the OAuth provider.                                   |
| **accessTokenExpiresAt**  | `timestamp` |                                                                 | Timestamp when the access token expires.                                   |
| **refreshTokenExpiresAt** | `timestamp` |                                                                 | Timestamp when the refresh token expires (if applicable).                  |
| **scope**                 | `text`      |                                                                 | Scope granted by the OAuth provider.                                       |
| **password**              | `text`      |                                                                 | Hashed password for credentials-based authentication.                      |
| **createdAt**             | `timestamp` | Not Null                                                        | Timestamp when the account link was created.                               |
| **updatedAt**             | `timestamp` | Not Null                                                        | Timestamp when the account link was last updated.                          |

#### **`verification`**

**Purpose**: Stores tokens used for verification purposes (e.g., email verification, password reset).

| Column         | Type        | Constraints | Description                                                |
| -------------- | ----------- | ----------- | ---------------------------------------------------------- |
| **id**         | `text`      | Primary Key | Unique identifier for the verification record.             |
| **identifier** | `text`      | Not Null    | Identifier associated with the verification (e.g., email). |
| **value**      | `text`      | Not Null    | The verification token or code.                            |
| **expiresAt**  | `timestamp` | Not Null    | Timestamp when the verification token expires.             |
| **createdAt**  | `timestamp` |             | Timestamp when the verification record was created.        |
| **updatedAt**  | `timestamp` |             | Timestamp when the verification record was last updated.   |

#### **`organization`**

**Purpose**: Stores information about organizations in a multi-tenant setup.

| Column                | Type        | Constraints | Description                                                                                                                                                 |
| --------------------- | ----------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **id**                | `text`      | Primary Key | Unique identifier for the organization.                                                                                                                     |
| **name**              | `text`      | Not Null    | Name of the organization.                                                                                                                                   |
| **slug**              | `text`      | Unique      | URL-friendly unique identifier for the organization.                                                                                                        |
| **logo**              | `text`      |             | URL to the organization's logo.                                                                                                                             |
| **createdAt**         | `timestamp` | Not Null    | Timestamp when the organization was created.                                                                                                                |
| **metadata**          | `text`      |             | JSON string for additional organization metadata.                                                                                                           |
| **acceptedFarmRoles** | `text[]`    |             | Farm roles the organization accepts (`owner`, `advisor`, `researcher`). `null` means all roles; an empty list means none. Set by the organization's admins. |
| **defaultFarmRole**   | `text`      |             | Farm role preselected when a farm invites the organization; empty or `null` means none. Ignored while the organization does not accept it.                  |

#### **`member`**

**Purpose**: Links users to organizations and defines their role within that organization.

| Column             | Type        | Constraints                                                             | Description                                                         |
| ------------------ | ----------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------- |
| **id**             | `text`      | Primary Key                                                             | Unique identifier for the membership record.                        |
| **organizationId** | `text`      | Not Null, Foreign Key (references `organization.id`, onDelete: cascade) | Identifier of the organization.                                     |
| **userId**         | `text`      | Not Null, Foreign Key (references `user.id`, onDelete: cascade)         | Identifier of the user.                                             |
| **role**           | `text`      | Not Null                                                                | Role of the user within the organization (e.g., 'admin', 'member'). |
| **createdAt**      | `timestamp` | Not Null                                                                | Timestamp when the membership was created.                          |

#### **`invitation`**

**Purpose**: Stores invitations for users to join an organization.

| Column             | Type        | Constraints                                                             | Description                                                         |
| ------------------ | ----------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------- |
| **id**             | `text`      | Primary Key                                                             | Unique identifier for the invitation.                               |
| **organizationId** | `text`      | Not Null, Foreign Key (references `organization.id`, onDelete: cascade) | Identifier of the organization sending the invitation.              |
| **email**          | `text`      | Not Null                                                                | Email address of the invited user.                                  |
| **role**           | `text`      |                                                                         | Proposed role for the invited user.                                 |
| **status**         | `text`      | Not Null                                                                | Status of the invitation (e.g., 'pending', 'accepted', 'declined'). |
| **expiresAt**      | `timestamp` | Not Null                                                                | Timestamp when the invitation expires.                              |
| **inviterId**      | `text`      | Not Null, Foreign Key (references `user.id`, onDelete: cascade)         | Identifier of the user who sent the invitation.                     |

#### **`rateLimit`**

**Purpose**: Used for tracking and enforcing rate limits on certain actions.

| Column          | Type      | Constraints | Description                                      |
| --------------- | --------- | ----------- | ------------------------------------------------ |
| **id**          | `text`    | Primary Key | Unique identifier for the rate limit record.     |
| **key**         | `text`    |             | Key identifying the resource being rate-limited. |
| **count**       | `integer` |             | Current count of requests for the key.           |
| **lastRequest** | `bigint`  |             | Timestamp (as number/epoch) of the last request. |

---

## `fdm-authz` Schema (Authorization)

This schema manages roles, permissions, and auditing for authorization purposes.

#### **`role`**

**Purpose**: Defines roles assigned to principals (users) for specific resources.

| Column           | Type                       | Constraints | Description                                                      |
| ---------------- | -------------------------- | ----------- | ---------------------------------------------------------------- |
| **role_id**      | `text`                     | Primary Key | Unique identifier for the role assignment.                       |
| **resource**     | `text`                     | Not Null    | Type of the resource (e.g., 'farm', 'field').                    |
| **resource_id**  | `text`                     | Not Null    | Identifier of the specific resource instance.                    |
| **principal_id** | `text`                     | Not Null    | Identifier of the principal (user) being assigned the role.      |
| **role**         | `text`                     | Not Null    | The role being assigned (e.g., 'admin', 'viewer').               |
| **created**      | `timestamp with time zone` | Not Null    | Timestamp when the role assignment was created (default: now()). |
| **deleted**      | `timestamp with time zone` |             | Timestamp when the role assignment was revoked (soft delete).    |

**Indexes:**

- Composite index on (`resource`, `resource_id`, `principal_id`, `role`, `deleted`).

#### **`invitation`**

**Purpose**: Stores pending and historical invitations to access a resource. A role is only granted after the recipient explicitly accepts the invitation.

| Column                  | Type                       | Constraints | Description                                                      |
| ----------------------- | -------------------------- | ----------- | ---------------------------------------------------------------- |
| **invitation_id**       | `text`                     | Primary Key | Unique identifier for the invitation.                            |
| **resource**            | `text`                     | Not Null    | Resource type being shared (e.g. `farm`).                        |
| **resource_id**         | `text`                     | Not Null    | Identifier of the specific resource instance.                    |
| **inviter_id**          | `text`                     | Not Null    | Principal who created the invitation.                            |
| **target_email**        | `text`                     |             | Email address for invitations to unregistered users.             |
| **target_principal_id** | `text`                     |             | Principal ID for invitations to existing users or organizations. |
| **role**                | `text`                     | Not Null    | Role to grant on acceptance (`owner`, `advisor`, `researcher`).  |
| **status**              | `text`                     | Not Null    | Current state: `pending`, `accepted`, `declined`, or `expired`.  |
| **expires**             | `timestamp with time zone` | Not Null    | Expiry cutoff (default: 7 days after creation).                  |
| **created**             | `timestamp with time zone` | Not Null    | Timestamp when the invitation was created.                       |
| **accepted_at**         | `timestamp with time zone` |             | Timestamp when the invitation was accepted.                      |

At least one of `target_email` or `target_principal_id` must be set.

**Indexes:**

- Unique partial index on (`resource`, `resource_id`, `target_email`) where `status = 'pending'` — prevents duplicate pending email invitations.
- Unique partial index on (`resource`, `resource_id`, `target_principal_id`) where `status = 'pending'` — prevents duplicate pending principal invitations.

#### **`audit`**

**Purpose**: Logs authorization checks (audit trail) to record who attempted what action on which resource.

| Column                   | Type                       | Constraints | Description                                                         |
| ------------------------ | -------------------------- | ----------- | ------------------------------------------------------------------- |
| **audit_id**             | `text`                     | Primary Key | Unique identifier for the audit log entry.                          |
| **audit_timestamp**      | `timestamp with time zone` | Not Null    | Timestamp when the audit event occurred (default: now()).           |
| **audit_origin**         | `text`                     | Not Null    | System or component originating the audit log (e.g., 'api', 'app'). |
| **principal_id**         | `text`                     | Not Null    | Identifier of the principal (user) performing the action.           |
| **target_resource**      | `text`                     | Not Null    | Type of the resource being acted upon.                              |
| **target_resource_id**   | `text`                     | Not Null    | Identifier of the specific resource instance being acted upon.      |
| **granting_resource**    | `text`                     | Not Null    | Type of the resource through which access was potentially granted.  |
| **granting_resource_id** | `text`                     | Not Null    | Identifier of the specific granting resource instance.              |
| **action**               | `text`                     | Not Null    | The action being attempted (e.g., 'read', 'update', 'delete').      |
| **allowed**              | `boolean`                  | Not Null    | Whether the action was allowed based on authorization rules.        |
| **duration**             | `integer`                  | Not Null    | Duration of the authorization check in milliseconds.                |

---

## `fdm-calculator` Schema (Calculator)

This schema is used to cache calculation results and store errors that occur during calculations.

#### **`calculationCache`**

**Purpose**: Caches the results of calculations to improve performance.

| Column                   | Type                       | Constraints | Description                                                        |
| ------------------------ | -------------------------- | ----------- | ------------------------------------------------------------------ |
| **calculation_hash**     | `text`                     | Primary Key | A unique hash representing the calculation function and its input. |
| **calculation_function** | `text`                     | Not Null    | The name of the calculation function that was executed.            |
| **calculator_version**   | `text`                     |             | The version of the calculator that was used.                       |
| **input**                | `jsonb`                    | Not Null    | The input parameters for the calculation.                          |
| **result**               | `jsonb`                    | Not Null    | The result of the calculation.                                     |
| **created_at**           | `timestamp with time zone` | Not Null    | Timestamp when the calculation was cached (default: now()).        |

#### **`calculationErrors`**

**Purpose**: Logs errors that occur during calculations.

| Column                   | Type                       | Constraints | Description                                         |
| ------------------------ | -------------------------- | ----------- | --------------------------------------------------- |
| **calculation_error_id** | `text`                     | Primary Key | Unique identifier for the calculation error.        |
| **calculation_function** | `text`                     |             | The name of the calculation function that failed.   |
| **calculator_version**   | `text`                     |             | The version of the calculator that was used.        |
| **input**                | `jsonb`                    |             | The input parameters for the calculation.           |
| **error_message**        | `text`                     |             | The error message.                                  |
| **stack_trace**          | `text`                     |             | The stack trace of the error.                       |
| **created_at**           | `timestamp with time zone` | Not Null    | Timestamp when the error occurred (default: now()). |

---

## Custom Types

These custom types are defined in `schema-custom-types.ts` to handle specific data representations.

#### **`numericCasted`**

- **Purpose**: A workaround for Drizzle ORM potentially returning `numeric` SQL types as strings. This custom type ensures that numeric values are correctly parsed as numbers (`float`) in the application layer.
- **SQL Type**: `numeric` or `numeric(precision, scale)`
- **Application Type**: `number`
- **Note**: Maps SQL `numeric` to TypeScript `number`. Be aware of potential precision loss for values exceeding JavaScript's `Number.MAX_SAFE_INTEGER` range, though this is rare for agricultural data.

#### **`geometry`**

- **Purpose**: Handles PostGIS `geometry` types, allowing storage and retrieval of GeoJSON-like data.
- **SQL Type**: `geometry` (optionally constrained, e.g., `geometry(Polygon, 4326)`)
- **Application Type**: GeoJSON `Geometry` object (e.g., `Polygon`, `MultiPoint`).
- **Dependencies**: Requires the PostGIS extension enabled in the PostgreSQL database.
- **Current Implementation**: The provided code in `schema-custom-types.ts` includes parsing logic primarily for `Polygon` and `MultiPoint` types when reading from the database (especially from hexewkb format). Writing uses `ST_GeomFromGeoJSON`. Support for other geometry types might be limited or require additional parsing logic.
- **SRID**: Assumes SRID 4326 (WGS 84).
- **Note**: Stored as SRID 4326 (WGS 84). Area and distance calculations should cast to `geography` to account for earth curvature.
