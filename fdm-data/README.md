# FDM Data (`fdm-data`)

The `fdm-data` package extends the Farm Data Model (FDM) core functionality by providing predefined catalogues of data records, such as fertilizers, cultivations, crop protection products, and RVO animal categories. This streamlines data entry and ensures consistency by allowing users to select from existing catalogues or easily create their own by submitting a PR to this package.

## Key Features

- **Predefined Catalogues:** `fdm-data` includes ready-to-use catalogues for common agricultural data, such as fertilizers, cultivations, crop protection products, and livestock categories, saving time and effort in data entry.
- **Simplified Data Entry:** Using predefined catalogues simplifies data entry and reduces errors by providing standardized options for common data points. This contributes to cleaner and more reliable data.
- **Data Consistency:** Catalogues enforce consistent terminology and data structures, improving data quality and facilitating analysis.
- **TypeScript Support:** Built with TypeScript, providing type safety and improved developer experience.
- **ES Module:** This package is build as an ES module.

## Getting Started

1. **Installation:**

   ```bash
   pnpm add @nmi-agro/fdm-data
   ```

2. **Integration:** Import `fdm-data` into your application along with `fdm-core`. The catalogues are designed to work directly with the core FDM schema. See the usage examples below.

## Usage

### Cultivations

```typescript
import { getCultivationCatalogue } from "@nmi-agro/fdm-data"

// Get the BRP cultivation catalogue
const brpCatalogue = await getCultivationCatalogue("brp")
console.log(brpCatalogue[0].b_lu_catalogue, brpCatalogue[0].b_lu_name)
```

### Measures

```typescript
import { getMeasuresCatalogue } from "@nmi-agro/fdm-data"

// The BLN measures catalogue is read from the NMI API and needs an API key
const blnCatalogue = await getMeasuresCatalogue("bln", process.env.NMI_API_KEY ?? "")
console.log(blnCatalogue[0])
```

### Fertilizers

```typescript
import { getFertilizersCatalogue } from "@nmi-agro/fdm-data"

// Get the BAAT fertilizer catalogue
const baatCatalogue = getFertilizersCatalogue("baat")

// Now you can use the baatCatalogue data
console.log(baatCatalogue[0]) // Logs the first entry of the baat fertilizer catalogue
```

### Animal categories

```typescript
import { getAnimalCategoriesCatalogue } from "@nmi-agro/fdm-data"

const rvoCatalogue = await getAnimalCategoriesCatalogue("rvo")
console.log(rvoCatalogue[0].l_id_category, rvoCatalogue[0].l_sex_options)
```

Animal-category rows include the RVO identifier and label, species and allowed
sex codes. Livestock units (GVE) are not part of the catalogue: they depend on
the animal's age and the counting period, so `@nmi-agro/fdm-calculator`
computes them.

### Crop protection products

```typescript
import { getCropProtectionCatalogue } from "@nmi-agro/fdm-data"

// Get the crop protection products (pesticides) authorised by Ctgb
const ctgbCatalogue = await getCropProtectionCatalogue("ctgb")
console.log(ctgbCatalogue[0].g_name, ctgbCatalogue[0].uses)
```

The label of a product (`g_label_url`) is the legally binding text.
