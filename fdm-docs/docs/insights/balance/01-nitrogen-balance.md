---
title: Nitrogen Balance
sidebar_label: Nitrogen Balance
---

This document explains how the nitrogen (N) balance is calculated within the FDM Calculator. The balance provides insights into nitrogen inputs, outputs, and potential surpluses or deficits on a per-field basis, which are then aggregated to the farm level. It serves as a critical tool for agronomists and farmers to optimize nutrient management, enhance crop productivity, and minimize environmental impacts.

## 1. Overview

Nitrogen is a macronutrient essential for plant growth, playing a vital role in photosynthesis, protein synthesis, and overall crop development. However, nitrogen is also highly dynamic in agricultural systems, subject to various inputs, outputs, and transformations. An accurate nitrogen balance helps in understanding the nitrogen cycle on a farm, identifying potential nutrient deficiencies or surpluses, and guiding sustainable fertilization practices.

The final nitrogen balance for each field is determined by the formula:

```text
N Balance (kg N / ha) = N Supply - N Removal - N-NH3 Emission - N-N2O Emission
```

Where:

- **N Supply:** Nitrogen added to the field.
- **N Removal:** Nitrogen taken off the field.
- **N-NH3 Emission:** Nitrogen lost to the environment due to ammonia volatilization.
- **N-N2O Emission:** Nitrogen lost to the environment as nitrous oxide (N₂O), directly from the field.

(Note: In the calculation, N Removal and the emissions are typically treated as negative values when summing components to derive the final balance.)

Next to the balance, the calculator reports the nitrate leaching of each field. Together with the ammonia and N₂O emission it forms the total emission. The nitrate leaching is calculated from the balance and is not subtracted in it (see Section 3.3).

The calculations are performed for a user-defined **Time Frame**.

## 2. Required Input Data

Accurate N balance calculation relies on comprehensive input data that captures the various aspects of farm management and environmental conditions influencing nitrogen dynamics.

- **Field Information:** Essential for defining the spatial and temporal boundaries of the calculation. Field area is used for scaling, and centroid coordinates are crucial for location-specific environmental data like atmospheric deposition.
  - Unique ID, area (ha), centroid coordinates (for deposition).
  - Start and end dates defining the field's existence (if different from the balance time frame).
- **Cultivation Data (per field):** Crop type significantly influences nitrogen demand, uptake patterns, and potential for biological nitrogen fixation. Residue management dictates whether nitrogen in crop residues is returned to the soil or removed from the field.
  - Crop type (via `b_lu_catalogue` linking to `CultivationCatalogue`).
  - Crop residue management (`m_cropresidue` flag: `true` if residues are left on the field, `false` if they are removed; unknown if `null`).
- **Harvest Data (per field):** Harvested products represent the primary pathway of nitrogen removal from the field. Accurate yield and nitrogen content data are critical for quantifying this export.
  - Links to the specific `b_lu` (cultivation instance).
  - `harvestable_analyses` array containing:
    - Yield of harvested product (`b_lu_yield`, kg / ha).
    - N content of harvested product (`b_lu_n_harvestable`, g N / kg product).
    - (If these are not in `harvestable_analyses`, defaults from `CultivationCatalogue` are used).
- **Soil Analysis Data (per field):** Soil properties are fundamental to understanding the inherent nitrogen supply capacity of the soil (e.g., through mineralization) and its ability to retain or lose nitrogen.
  - Multiple analyses can be provided. The system uses the most recent available data for each parameter.
  - Key parameters used:
    - Agricultural soil type (`b_soiltype_agr`).
    - Total N content (`a_n_rt`, mg N / kg).
    - Organic carbon (`a_c_of`, g C / kg).
    - C / N ratio (`a_cn_fr`).
    - Bulk density (`a_density_sa`, g / cm³).
    - Soil Organic Matter (SOM) by Loss on Ignition (`a_som_loi`, %).
  - If some parameters are missing, they may be estimated (see Section 3.1.4.1).
- **Fertilizer Application Data (per field):** These represent direct, managed inputs of nitrogen to the field, crucial for meeting crop nutrient demands.
  - Application amount (`p_app_amount`, kg / ha).
  - Link to fertilizer type via `p_id_catalogue`.
- **Grazing Data (per field):** Grazing animals eat grass on the field and drop urine and dung on it.
  - The grazings on the field that overlap the time frame (`herd_grazing`): herd, start and end date, and hours on pasture per day (`l_grazing_hours`).
  - The animal category of each herd (`l_id_category`) and the number of animals per day, from the herd assignments of the animals.
- **Catalogue Data:** Standardized data from catalogues ensures consistency and provides default values for various crop and fertilizer characteristics, which are essential for modeling when specific field-level data is unavailable.
  - `FertilizerCatalogue` (`FertilizerDetail`):
    - Total N content (`p_n_rt`, g N / kg).
    - Nitrate content (`p_no3_rt`, g N / kg)
    - Ammonium content (`p_nh4_rt`, g N/ kg)
    - Sulfur content (`p_s_rt`, g SO3 / kg)
    - Type flag: `p_type` ("manure", "mineral", "compost" or `null`).
    - Nitrogen working coefficient (`p_n_wc`, fraction 0-1). Only used with `useEffectiveNitrogen`.
  - `CultivationCatalogue` (`CultivationDetail`):
    - Default yield (`b_lu_yield`, kg / ha).
    - Default N content of harvestable product (`b_lu_n_harvestable`, g N / kg).
    - N content of crop residue (`b_lu_n_residue`, g N / kg residue).
    - Harvest Index (`b_lu_hi`, fraction).
    - Biological N fixation rate (`b_n_fixation`, kg N / ha / year for the crop).

## 3. Calculation Components

### 3.1. Nitrogen Supply (kg N / ha)

Nitrogen supply encompasses all pathways by which nitrogen becomes available to the crop and the soil system. Understanding these inputs is crucial for optimizing nutrient management and ensuring adequate nitrogen for crop growth while minimizing environmental losses.

Total N supply is the sum of N from fertilizers, biological fixation, atmospheric deposition, soil mineralization and the excreta of grazing animals (Section 3.4).

#### 3.1.1. Fertilizers

Fertilizers are a primary and often controlled source of nitrogen input in agricultural systems, applied to meet specific crop nutrient demands. Different fertilizer types have varying nitrogen forms and release characteristics.

- **Formula per application:**
  `N_supplied (kg N / ha) = Amount_applied (kg / ha) * (Total_N_content (g N / kg)  /  1000)`
- Contributions are summed for each category:
  - **Mineral Fertilizers:** Mineral fertilizers providing readily available nitrogen (e.g., urea, ammonium nitrate).
  - **Manure:** Organic fertilizers derived from animal feces, providing both readily available and slowly mineralizing nitrogen.
  - **Compost:** Stabilized organic matter, releasing nitrogen slowly over time as it decomposes.
  - **Other Fertilizers:** Any other types of fertilizers not classified as mineral, manure, or compost.

- **Effective nitrogen (optional):** With `useEffectiveNitrogen: true` in the input, the supply by fertilizers is calculated with effective nitrogen, using the nitrogen working coefficient of the fertilizer (`p_n_wc`, fraction 0-1). If `p_n_wc` is missing, it is treated as 1.
  `N_supplied (kg N / ha) = Amount_applied (kg / ha) * Total_N_content (g N / kg) * p_n_wc / 1000`
  In this mode, soil mineralization is calculated with the MINIP model (Section 3.1.4) instead of the default values. Nitrate leaching (Section 3.3.1) is calculated from the surplus of the balance with total nitrogen, so it is the same in both modes. The target value is meant for the balance with total nitrogen; in the app, the target and status are therefore not shown for the balance with effective nitrogen. Note that the working coefficient already accounts for part of the ammonia loss after application, while ammonia emission is still subtracted. In the app, this option is available with the switch "Totale stikstof / Werkzame stikstof" on the nitrogen balance pages.

#### 3.1.2. Biological Fixation

Biological nitrogen fixation is a natural process where atmospheric nitrogen (N2) is converted into plant-available forms (e.g., ammonia) by microorganisms, primarily symbiotic bacteria associated with leguminous crops (e.g., clover, beans, peas). This process significantly contributes to the nitrogen supply in agricultural ecosystems, reducing the need for mineral nitrogen fertilizers.

- **Source:** The `b_n_fixation` value (kg N / ha for the specific crop) is taken directly from the `CultivationCatalogue` for each cultivation present. This value represents the estimated net nitrogen input from fixation for that crop type.
- These values are summed if multiple N-fixing crops are involved.

#### 3.1.3. Atmospheric Deposition

Atmospheric deposition refers to the input of nitrogen compounds from the atmosphere to the Earth's surface. This occurs through both wet deposition (e.g., nitrogen dissolved in rain, snow) and dry deposition (e.g., gaseous ammonia, nitric acid vapor, particulate matter). These deposited nitrogen forms can be utilized by plants, thus contributing to the overall nitrogen supply in the field.

- **Method:**
  1. The system uses the field's centroid coordinates to pinpoint its geographical location.
  2. It queries a GeoTIFF raster file for annual total N deposition. This raster dataset provides spatially explicit annual nitrogen deposition rates.
     - Currently uses data for the Netherlands, year 2022 (`nl/ntot_2022.tiff` from RIVM, via FDM public data URL).
  3. The annual deposition rate (kg N / ha / year) for the field's specific location is extracted.
  4. This annual rate is pro-rated for the balance `Time Frame` to reflect the actual period of calculation:
     `Deposition_period (kg N / ha) = Annual_Deposition (kg N / ha / year) * (Days_in_TimeFrame + 1)  /  365`

#### 3.1.4. Soil Mineralization

Soil mineralization is a crucial biological process where organic nitrogen (N) compounds in soil organic matter (SOM) are converted by microorganisms into inorganic, plant-available forms, primarily ammonium (NH4+). This process can be a source of nitrogen for crops. The calculation of nitrogen mineralization is based on default values that depend on the soil type and land use (grassland or arable land).

- **Method:**
  1. The calculation is performed for each year within the specified `TimeFrame`.
  2. For each year, the system determines if the field is considered "grassland" or "arable land". A field is considered "grassland" for a given year if it has a cultivation with a crop rotation code corresponding to grassland (e.g., BRP code 265) that is active between May 15th and July 15th of that year. Otherwise, it is considered "arable land".
  3. Based on the soil type (`b_soiltype_agr`) and whether the field is grassland, a default annual N mineralization rate (kg N / ha / year) is assigned:

| Soil Type (`b_soiltype_agr`) | Land Use            | Annual N Mineralization (kg N / ha / year) |
| :--------------------------- | :------------------ | :----------------------------------------- |
| `dalgrond`                   | Arable or Grassland | 20                                         |
| `veen`                       | Grassland           | 160                                        |
| `veen`                       | Arable Land         | 20                                         |
| Other                        | Arable or Grassland | 0                                          |

    4.  The annual mineralization rate is then pro-rated for the number of days the field is active within the `TimeFrame` for that year:
        `Mineralization_period (kg N / ha) = Annual_N_Min (kg N / ha / year) * Days_in_TimeFrame_for_the_year / 365`

- **MINIP (balance with effective nitrogen only):** With `useEffectiveNitrogen: true`, the annual mineralization is calculated with the MINIP model from the organic carbon content (`a_c_of`), the C/N ratio (`a_cn_fr`) and the bulk density (`a_density_sa`) of the soil analysis, for a topsoil of 20 cm and an average yearly temperature of 10.6 °C. It is pro-rated for the time frame in the same way. If one of these parameters is missing and cannot be estimated, the balance of the field cannot be calculated.

### 3.2. Nitrogen Removal (kg N / ha)

Nitrogen removal accounts for the nitrogen that leaves the field system, primarily through the harvest of crops and the removal of crop residues. Quantifying these outputs is essential for understanding the net nitrogen balance and assessing nutrient cycling efficiency. These are calculated as negative values in the balance equation.

#### 3.2.1. Harvested Products

The harvest of crops is typically the largest pathway for nitrogen removal from agricultural fields. Nitrogen is assimilated by plants during growth and stored in various plant parts, including the economically valuable harvested portion (e.g., grain, tubers, forage).

- **Formula per harvest:**
  `N_removed (kg N / ha) = Yield (kg / ha) * N_Content_Harvestable (g N / kg) / 1000 * -1`
- Yield and N content are taken from `HarvestableAnalysis` if available, otherwise from `CultivationCatalogue` defaults. Using actual analysis data provides a more precise estimate of N removal.
- If a harvest event has multiple analyses (e.g., for different components of the harvested product), their N removal values are averaged.

#### 3.2.2. Crop Residues

Crop residues (e.g., straw, stover, roots) contain significant amounts of nitrogen. Their management is crucial for the field's nitrogen balance. If residues are removed from the field (e.g., for animal feed, bedding, or bioenergy), the nitrogen contained within them is considered a removal from the field system. If residues are left on the field and incorporated into the soil, their nitrogen contributes to the soil organic matter pool and will be subject to mineralization.

- **Nitrogen Removal Condition:** Nitrogen is considered removed by crop residues only if the `m_cropresidue` flag is `false` for the cultivation, indicating that residues are taken off the field.
- **Residue Mass Estimation:** 1. Average yield for the cultivation is determined (from actual harvests or catalogue default). 2. Harvest Index (`b_lu_hi`) is from `CultivationCatalogue`. The Harvest Index is the ratio of harvested biomass to total above-ground biomass. 3. Residue Proportion = `1 - b_lu_hi`. This represents the fraction of total above-ground biomass that remains as residue. 4. `Residue_Mass (kg / ha) = Average_Yield (kg / ha) * Residue_Proportion`.
- **N Content of Residue:** `b_lu_n_residue` (g N / kg residue) from `CultivationCatalogue`. This value represents the typical nitrogen concentration in the crop residues for a given crop type.
- **Formula per cultivation:**
  `N_removed_residue (kg N / ha) = Residue_Mass (kg / ha) * N_Content_Residue (g N / kg) / 1000 * -1`

### 3.3. Nitrogen Emission (kg N / ha)

Nitrogen emission refers to the loss of nitrogen from the agricultural system to the wider environment. This includes losses to the atmosphere, such as ammonia (NH₃) volatilization, and losses to water, such as nitrate (NO₃⁻) leaching. Accurately quantifying these emissions is crucial for improving nitrogen use efficiency and minimizing environmental impacts like air and water pollution.

The total N emission is the sum of all calculated emission pathways. This includes ammonia emissions from fertilizers and crop residues, nitrate leaching to groundwater and the nitrous oxide emission (Section 3.3.5).

The calculations for ammonia emissions are derived from the **NEMA model (Nutrient Emission Model for Agriculture)**, a Dutch model used to estimate nutrient losses from agricultural sources.

#### 3.3.1. Nitrate Leaching

Nitrate leaching represents the loss of nitrogen to water bodies (groundwater). In the FDM Calculator, this is calculated as a fraction of the **Nitrogen Surplus**. The surplus is defined as `N Supply - N Removal - Ammonia Emission - N2O Emission`. This approach acknowledges that leaching is primarily driven by the excess nitrogen that remains in the soil.

- **Formula:**
  `NO3 Leaching (kg N / ha) = Nitrogen Surplus (kg N / ha) * Leaching Factor * -1`
  - _Note: Leaching is only calculated if the Nitrogen Surplus is positive. If the surplus is negative or zero, leaching is 0._

- **Leaching Factor:**
  The leaching factor is determined based on the **Land Use** (Grassland vs. Cropland), **Agricultural Soil Type** (`b_soiltype_agr`), and for sandy soils, the **Groundwater Level Class (Gt)** (`b_gwl_class`).
  1. **Land Use Determination:**
     - **Grassland:** If the field has a cultivation with a grassland crop rotation code (and is not a "bare soil" type).
     - **Cropland:** If the field has a cultivation with a cropland crop rotation code (and is not a "bare soil" type) and no grassland cultivation.
     - **Bare Soil:** If neither of the above, or if the crop code is specifically for bare soil/fallow.

  2. **Factor Determination:**

  | Soil Type                                                         | Land Use  | Gt (Groundwater Level)                 | Leaching Factor (Fraction) |
  | :---------------------------------------------------------------- | :-------- | :------------------------------------- | :------------------------- |
  | **Peat** (veen)                                                   | Grassland | All                                    | 0.06                       |
  |                                                                   | Cropland  | All                                    | 0.17                       |
  | **Clay** (klei, e.g. moerige_klei, rivierklei, zeeklei, maasklei) | Grassland | All                                    | 0.11                       |
  |                                                                   | Cropland  | All                                    | 0.33                       |
  | **Loess** (loess)                                                 | Grassland | All                                    | 0.14                       |
  |                                                                   | Cropland  | All                                    | 0.74                       |
  | **Sand** (zand, e.g. dekzand, dalgrond, duinzand)                 | Grassland | I, Ia, Ic, II, IIa, IIb, IIc           | 0.02                       |
  |                                                                   |           | III, IIIa                              | 0.03                       |
  |                                                                   |           | IIIb                                   | 0.10                       |
  |                                                                   |           | IV, IVu, IVc                           | 0.14                       |
  |                                                                   |           | V, Va, Vao, Vad, Vb, Vbo, Vbd, sV, sVb | 0.16                       |
  |                                                                   |           | VI, VIo, VId                           | 0.21                       |
  |                                                                   |           | VII, VIIo, VIId                        | 0.27                       |
  |                                                                   |           | VIII, VIIIo, VIIId                     | 0.32                       |
  | **Sand** (zand)                                                   | Cropland  | I, Ia, Ic, II, IIa, IIb, IIc           | 0.04                       |
  |                                                                   |           | III, IIIa                              | 0.07                       |
  |                                                                   |           | IIIb                                   | 0.28                       |
  |                                                                   |           | IV, IVu, IVc                           | 0.38                       |
  |                                                                   |           | V, Va, Vao, Vad, Vb, Vbo, Vbd, sV, sVb | 0.44                       |
  |                                                                   |           | VI, VIo, VId                           | 0.58                       |
  |                                                                   |           | VII, VIIo, VIId                        | 0.74                       |
  |                                                                   |           | VIII, VIIIo, VIIId                     | 0.89                       |

#### 3.3.2. Ammonia from Fertilizers

Ammonia emissions from fertilizers are calculated differently depending on the fertilizer type.

- **Manure, Compost, and Other Organic Fertilizers:**
  For these organic fertilizers, the emission is calculated based on the Total Ammoniacal Nitrogen (TAN) content, as this is the amount of nitrogen that is readily available for volatilization.
  - **Formula:**
    `NH3 Emission (kg N / ha) = Application Amount (kg / ha) * TAN Content (g N / kg) / 1000 * Emission Factor (fraction)`
    Where:
    - `Application Amount`: `p_app_amount` (kg / ha) - The total amount of fertilizer applied.
    - `TAN Content`: `p_nh4_rt` (g N / kg) - The amount of total nitrogen that is in ammoniacal form.
    - `Emission Factor`: A dimensionless factor representing the proportion of TAN that is volatilized as ammonia. This factor is determined by the application method and the type of land (grassland, cropland, or bare soil) at the time of application.

  - **Emission Factors for Manure and Compost:**

        | Application Method    | Grassland | Cropland | Bare Soil |
        | :-------------------- | :-------- | :------- | :-------- |
        | Broadcasting          | 0.68      | N/A      | 0.69      |
        | Narrowband            | 0.264     | 0.36     | 0.36      |
        | Slotted Coulters      | 0.217     | N/A      | 0.30      |
        | Shallow Injection     | 0.17      | 0.24     | 0.25      |
        | Incorporation         | N/A       | N/A      | 0.22      |
        | Incorporation 2 Tracks| N/A       | N/A      | 0.46      |

        *Note: "N/A" indicates that the method is not typically used or supported for that land type in the calculation model, and will result in an error if attempted.*

- **Mineral Fertilizers:**
  For mineral fertilizers, the emission is calculated based on the **total nitrogen content (`p_n_rt`)** of the fertilizer and the **emission factor**.
  - **Formula:**
    `NH3 Emission (kg N / ha) = Application Amount (kg / ha) * Total N Content (g N / kg) * Emission Factor (fraction)`
    Where:
    - `Application Amount`: `p_app_amount` (kg / ha).
    - `Total N Content`: `p_n_rt` (g N / kg).
    - `Emission Factor`: `p_ef_nh3` (fraction). This factor can be directly provided in the `FertilizerDetail`. If it is not provided, it is calculated using an empirical formula based on the fertilizer's composition:

      `Emission Factor = p_n_org^2 * K_1 + p_no3_rt * p_s_rt * K_2 + p_nh4_rt^2 * K_3`

      Where:

    - `p_n_org`: Organic nitrogen content (calculated as `p_n_rt - p_no3_rt - p_nh4_rt`).
    - `p_no3_rt`: Nitrate content.
    - `p_nh4_rt`: Ammonium content (TAN).
    - `p_s_rt`: Sulfur content.
    - `K_1`, `K_2`, `K_3`: Empirical constants.
      - If an inhibitor is present: `K_1 = 3.166 * 10^-5`
      - If no inhibitor: `K_1 = 7.021 * 10^-5`
      - `K_2 = -4.308 * 10^-5`
      - `K_3 = 2.498 * 10^-4`
        _Note: Currently, the presence of an inhibitor (`p_inhibitor`) is hardcoded to `false` in the calculation._

#### 3.3.3. Ammonia from Crop Residues

Ammonia emissions from crop residues occur when residues are left on the field and decompose, releasing nitrogen compounds that can volatilize. The calculation of these emissions is based on the amount of nitrogen in the crop residues and a specific emission factor.

- **Formula per cultivation:**
  `NH3 Emission (kg N / ha) = Residue N Content (kg N / ha) * Emission Factor (fraction)`
  Where:
  - `Residue N Content`: The amount of nitrogen contained in the crop residues left on the field. This is derived from the `Residue_Mass` (calculated in Section 3.2.2) and the `N_Content_Residue` (`b_lu_n_residue` from `CultivationCatalogue`).
  - `Emission Factor`: This factor is calculated based on the nitrogen content of the crop residue in g/kg dry matter (`b_lu_n_residue`).

  - **Emission Factor Formula:**
    `Emission Factor = (0.41 * b_lu_n_residue (g/kg dry matter)) - 5.42`
    Where:
    - `b_lu_n_residue`: Nitrogen content of the crop residue in grams per kilogram of dry matter (`b_lu_n_residue` from `CultivationCatalogue`).

_Note: Ammonia emissions from crop residues are only calculated if the `m_cropresidue` flag is `true`, indicating that residues are left on the field._

#### 3.3.4. Ammonia from Grazing

The ammonia emission from the urine and dung of grazing animals on the field (`emission.ammonia.grazing`) is calculated per grazing as described in Section 3.4.

#### 3.3.5. Nitrous Oxide (N₂O)

Nitrous oxide is a strong greenhouse gas that is formed in the soil during nitrification and denitrification. The calculator estimates the N₂O emission with the emission factors of the NEMA model, as described in _Emissies naar lucht uit de landbouw berekend met NEMA voor 1990-2023_ (WOT-technical report 283). The emission is the nitrogen that leaves the field as N₂O (N₂O-N), reported in kg N / ha as a negative value like the other nitrogen losses, together with its CO₂-equivalent.

Like the ammonia emission, the N₂O emission is subtracted in the balance, and the nitrate leaching is calculated from the surplus after it. It is also included in the total emission (`emission.total`). Only the direct emission from the field is calculated. It is reported in `emission.nitrous_oxide`, as the sum of four parts:

- **Fertilizers:** per application, `N2O (kg N / ha) = Application Amount (kg / ha) * Total N Content (g N / kg) / 1000 * Emission Factor`. The total nitrogen applied is used; the ammonia emission is not subtracted.
- **Crop residues:** `N2O (kg N / ha) = Residue N Content (kg N / ha) * 0.01`, with the same residue N as in Section 3.3.3. Only residues that are left on the field (`m_cropresidue` is `true`) are counted.
- **Organic soils:** a yearly emission from the mineralisation of organic soils: 4.67 kg N / ha / year for `veen` (233.5 kg N mineralised × 0.02) and 4.09 kg N / ha / year for `moerige_klei` (204.5 kg N mineralised × 0.02). It is pro-rated for the time frame like the deposition: `Annual_Emission * (Days_in_TimeFrame + 1) / 365`. Other soil types have no emission from mineralisation.
- **Grazing** (`nitrous_oxide.grazing`): `N2O (kg N / ha) = − N excreted on pasture (kg N) / field area (ha) * 0.025` (mineral soils) or `0.060` (peat), see Section 3.4. These factors come from the same NEMA table as those for manure (WOT-technical report 283, table 2.7, "weidemest", grassland).

**Emission factors for fertilizers** (fraction of the total nitrogen applied):

| Fertilizer                                                       | Grassland, peat | Grassland, other soils | Cropland, peat | Cropland, other soils |
| :--------------------------------------------------------------- | :-------------- | :--------------------- | :------------- | :-------------------- |
| Manure, surface spreading (`broadcasting`, `spraying`)           | 0.005           | 0.001                  | 0.005          | 0.006                 |
| Manure, low-emission application (all other application methods) | 0.010           | 0.003                  | 0.010          | 0.013                 |
| Mineral fertilizer (all types)                                   | 0.030           | 0.008                  | 0.030          | 0.007                 |

- Sewage sludge (`p_type_rvo` 113 or 114): 0.009. Compost and other fertilizers: 0.004.
- Peat is `b_soiltype_agr` = `veen`; all other soil types, including `moerige_klei`, use the factors for other soils.
- Grassland or cropland follows from the crop rotation (`b_lu_croprotation`) of the cultivations that are active on the date of application. Bare soil is treated as cropland.
- A manure application without an application method (`p_app_method`) results in an error, as for the ammonia emission.

**CO₂-equivalent:** `CO2-eq (kg CO2-eq / ha) = |N2O-N (kg N / ha)| * 44 / 28 * 265`, with a global warming potential of 265 for N₂O (IPCC AR5), as used by NEMA. The CO₂-equivalent is reported as a positive value.

All four parts, including the N₂O emission from the excreta of grazing animals (`nitrous_oxide.grazing`), are part of the total N₂O emission and of the CO₂-equivalent.

The indirect N₂O emission (formed outside the field from the ammonia volatilised and the nitrate leached from it) is not calculated. The emission factors are national averages; differences between types of mineral fertilizer, inhibitors and the timing of application are not taken into account.

### 3.4. Grazing

Grazing animals eat grass on the field and drop urine and dung on it. Per grazing and per day of the grazing inside the time frame, with _n_ animals of the herd on that day, _H_ the recorded hours on pasture per day and _h_ those hours up to 20 for dairy cows and 24 for the other animal categories (see below):

```text
N excreted (kg N)   = n * h * N excretion per hour / 1000
N supply (kg N)     = N excreted (* 0.15 with useEffectiveNitrogen, see below)
grass eaten (kg DM) = n * grass intake per day for H hours (see below)
N removal (kg N)    = grass eaten * 34.08 g N / kg DM / 1000 * -1
TAN (kg N)          = N excreted * TAN share of the animal category
NH3-N (kg N)        = TAN * EF_national * -1
N2O-N (kg N)        = N excreted * 0.025 (mineral soils) or 0.060 (peat, veen) * -1
per ha              = sum / area of the whole field (also when only a zone was grazed)
```

- **Values per animal category:** the values are per RVO animal category and follow the calculation rules of the KringloopWijzer 2026 (Van Dijk et al., 2026, _Rekenregels van de KringloopWijzer 2026_, Wageningen Research report WPR-1591). The figures of each year are kept per publication year; a new year lists only the values that changed.
- **Grazing animals other than dairy cattle:** bulls, suckler and beef cattle, rosé calves, water buffalo, sheep, lambs, goats, horses, ponies and donkeys get the fixed values of the KringloopWijzer per animal per year: gross N excretion and the TAN share of pasture manure (table 3.1), P₂O₅ excretion (table 2.6) and total feed intake (table 2.3). The KringloopWijzer counts a grazing day as a whole day on pasture with all feed from grass on that day (sections 2.2.17 and 3.2.3.2), so the N excretion per hour is the yearly gross excretion / 8,760 hours, and the grass eaten on a full grazing day is the yearly feed intake / 365 days, converted at 943 VEM2022 per kg DM of fresh grass (section 2.2.15). A grazing of _H_ hours counts _H_/24 of that day. White veal calves and deer have no values in the KringloopWijzer and are skipped.
- **Dairy cows and their young stock:** the KringloopWijzer calculates their excretion per farm from the feed and the milk production, which the balance does not have. Their N excretion on pasture per hour comes from the national calculation of manure and minerals instead (CBS, _Dierlijke mest en mineralen 2025_, tables 3.3.1 and 3.3.3), with the TAN share of WOT-technical report 283 (table B3.4). Young stock eat the grass of the national feed figures per grazing day (Van Bruggen & Gosseling, 2019).
- **Grass intake of dairy cows:** dairy cows eat grass as the KringloopWijzer counts it: 1 kg DM per hour in the first 2 hours on pasture of a day and 0.75 kg DM per further hour, for at most 20 hours, so _H_ kg DM a day up to 2 hours and 2 + 0.75 × (_H_ − 2) kg DM above, at most 15.5 kg DM (WPR-1591, sections 2.2.12 and 2.2.15). That is 5.75 kg DM at 7 hours and 12.5 kg DM at 16 hours. The KringloopWijzer also corrects this intake for the milk production and breed of the cows, lowers it to 85 % (unlimited grazing) or 75 % (limited grazing) for cows milked by an automatic milking system, and then corrects it with the measured use of grass silage and maize silage; the balance has no data on these and leaves them out. The grazing planner uses the same intake, so that planned and recorded grazings give the same intake. Other sources give a range: the national calculation comes to 0.75 kg DM per hour for dairy cows in 2025 (651 kg DM over 866 hours), with regional figures for 2025 of 0.47 (south-east) to 0.99 kg DM per hour (north-west), as CBS calculates the grass intake as what is left of the feed need after all other feed; the rule of thumb of 1 kg DM per hour applies to grass alone with ample grass on offer; and farmers often find the intake of the KringloopWijzer too high (Klootwijk et al., 2020).
- **Hours on pasture for the excreta:** a dairy grazing counts at most 20 hours of excreta a day, as the KringloopWijzer counts unlimited grazing at 10 to 20 hours and puts the share _U_/24 of a day's excretion on the pasture for _U_ hours of grazing (WPR-1591, sections 2.2.9 and 3.2.3.1). The excretion rates per hour of the national calculation come to about 1/24 of the excretion per day, so the same rule; the grass intake counts the same hours. The other animal categories count up to 24 hours.
- **N content of the grass:** fresh production grass of the KringloopWijzer, 213 g crude protein per kg DM, so 213 / 6.25 = 34.08 g N per kg DM (WPR-1591, section 2.2.15), for every grazing. The KringloopWijzer derives the content from the farm's own grass silage when it has an analysis; the balance does not and uses the default.
- **Ammonia emission factor:** `EF_national` is the national factor of the balance year, 4.0 % of the TAN (WOT-technical report 283, table 2.6; the same factor as the KringloopWijzer, WPR-1591 section 3.2.8), on every field. Like the national factors for applied manure (Section 3.3.2), it has no correction for soil, weather or management; NEMA gives it an uncertainty of 100 %.
- **Total and effective nitrogen:** urine and dung on pasture are a manure type of their own, pasture manure. With total nitrogen, the supply by grazing is all N excreted, as the KringloopWijzer counts pasture manure in its soil balance (WPR-1591, table 4.1). With `useEffectiveNitrogen`, it is multiplied by the agronomic N working coefficient of pasture manure, 0.15 for all animal categories, as applied manure is multiplied by its `p_n_wc`. The coefficient is the working of pasture manure on the N yield of grassland at usual N rates, about 14–15 %; on the dry-matter yield it is about 0 %, because urine and dung fall on patches that get more N than the grass can use (Van Dijk et al., 2004, _Onderbouwing N-werkingscoëfficiënt organische mest_, PPO report 337, chapter 5). These values are for dairy cattle; for the other grazing animals no values are known, so they get the same coefficient. The legal working coefficients of RVO table 9 are for the norms only. The nitrate leaching keeps using the total nitrogen.
- **Days with a cut:** the removal by grazing counts on every grazing day, also on a day with a recorded harvest (cut) of the grassland: the animals eat grass on that day as well, and the cut is a separate removal.
- **Future grazing:** days after the current date count, as future fertilizer applications do.
- **Skipped grazings:** a grazing without a field gets no terms and appears in the `grazing.incompleteRecords` of no field, as the grazings are collected per field. Grazings on a field but without hours, or of an animal category without values get no terms and are listed in `grazing.incompleteRecords` of that field. A grazing can only be recorded on days when its field has grassland, so the balance does not check that again. The field also gets a warning when the grass eaten exceeds the estimated grass on offer.

## 4. Field and Farm Level Balance

- **Field Surplus (Field Balance):** For each field, the **N Surplus** is calculated as `N Supply - N Removal - Ammonia Emission - N2O Emission`. This value is reported as the `balance` for each field in the output.
- **Farm Balance:**
  1. The N supplied, removed and emitted (ammonia, nitrate and nitrous oxide) for each field (kg N / ha \* field area (ha) = kg N per field) are summed across all fields.
  2. These total farm-level amounts (in kg N) are then divided by the total farm area (ha) to provide an average farm-level balance (`N Supply - N Removal - Ammonia Emission - N2O Emission`) in kg N / ha. The total emission is the sum of its rounded parts.
  3. The N₂O emission is aggregated in the same way. The farm CO₂-equivalent is the area-weighted average of the CO₂-equivalents of the fields.

### 4.1. Target

Each field gets a target for its surplus (`target`, in kg N / ha), derived from research on nitrogen target values (Ros et al., 2023). The target depends on the land use (grassland when a cultivation of the field has the crop rotation `grass`, otherwise arable land), the soil type and the groundwater class:

| Land use    | Soil type                             | Groundwater class | Target (kg N / ha per year) |
| ----------- | ------------------------------------- | ----------------- | --------------------------- |
| Grassland   | Sand or loess                         | Dry (VII, VIII)   | 80                          |
| Grassland   | Other                                 | Any               | 125                         |
| Arable land | Sand or loess                         | Dry (VII, VIII)   | 50                          |
| Arable land | Sand or loess                         | Average (V, VI)   | 70                          |
| Arable land | Sand or loess                         | Wet (I to IV)     | 125                         |
| Arable land | Clay or peat (including moerige_klei) | Dry (VII, VIII)   | 115                         |
| Arable land | Clay or peat (including moerige_klei) | Average or wet    | 125                         |

For a time frame shorter than a year, the target is scaled by (number of days + 1) / 365. The farm target is the area-weighted average of the field targets.

The target values are used unchanged for the surplus as defined in this document, which subtracts both the ammonia and the direct N₂O emission. The direct N₂O emission is a small term compared with the targets: with the NEMA emission factors it is typically a few kg N / ha per year on mineral soils, and higher on peat, where the emission factors are higher and the soil itself emits N₂O (Section 3.3.5). Subtracting it lowers the surplus by that amount, so a field just above its target can come out just below it. The nitrate leaching fractions (Section 3.3.1) are applied to the same surplus.

## 5. Output

The final output (`NitrogenBalanceNumeric`) provides:

- Overall farm balance, supply, removal, and total emission (kg N / ha).
- A list of balances for each field (`NitrogenBalanceFieldNumeric`), which includes:
  - Field ID.
  - Field-specific **N Surplus** (reported as `balance`, in kg N / ha). This is calculated as `N Supply - N Removal - Ammonia Emission - N2O Emission`.
  - Supply breakdown (total, fertilizers by type, fixation, deposition, mineralization, grazing).
  - Removal breakdown (total, harvests, residues, grazing).
  - Emission breakdown (total, plus sub-components for ammonia, nitrate and nitrous oxide). The ammonia emission is split into fertilizers, crop residues and grazing. The nitrous oxide emission (`nitrous_oxide`) is split into fertilizers (by type and per application), crop residues, organic soils and grazing, with the CO₂-equivalent (`co2eq`).
  - The grazing terms have a breakdown per grazing (`grazings`, with `id` and `value`). A field with grazing also has `grazing`, with the skipped grazings, grass-check warnings and the defaults used.

All values are rounded to whole numbers, except the nitrous oxide emission and its CO₂-equivalent. These have three decimals in the field results, so that the farm average is not built from rounded values, and one decimal in the farm results. The total emission is the sum of its rounded parts, with the nitrous oxide emission rounded to one decimal.
