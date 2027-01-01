---
title: Phosphate Balance
sidebar_label: Phosphate Balance
---

This document explains how the phosphate (P₂O₅) balance is calculated within the FDM Calculator, and how the balance is linked to the phosphorus status of the soil. The balance gives the phosphate inputs and outputs per field, aggregated to the farm and the organisation. Because phosphate is stored in the soil rather than lost, the balance is shown together with its effect on the soil phosphate stock (P-AL) and on the phosphorus saturation degree (PSD).

:::caution Prototype
The phosphate balance is experimental (`@alpha`). Where FDM departs from a published method, the text says so as a choice for FDM, with its reason. Results are indicative and are meant to show the direction and the order of magnitude, not exact values.
:::

## 1. Overview

Phosphorus behaves differently from nitrogen:

- There are no gaseous losses, and losses by leaching are small (roughly 0.1–3 kg P / ha / year) compared with the inputs. The field balance is therefore almost a closed mass balance: a surplus is stored in the soil and a deficit is taken from the soil stock.
- The soil stock changes slowly. The balance of a single year changes P-AL by less than what a soil analysis can detect. The value of the balance lies in its effect on the soil stock over several years.
- A negative balance is often the right choice: most Dutch agricultural soils are above the agronomic and environmental phosphorus targets, and reducing a high stock costs little yield.

The balance of a field is:

```text
P Balance (kg P₂O₅ / ha) = P Supply + P Removal + P Leaching
```

Where:

- **P Supply:** phosphate from fertilizers, mineralisation of soil organic matter, atmospheric deposition and the excreta of grazing animals (positive).
- **P Removal:** phosphate in the harvested products, in crop residues that are removed from the field and in the grass eaten by grazing animals (negative).
- **P Leaching:** dissolved phosphate that the precipitation surplus carries through the groundwater to ditches and trenches, estimated with the PLEASE model (Section 3.3; negative).

Unlike nitrate in the nitrogen balance, the leaching is part of the balance: it follows from the P status of the soil and the water flux, not from the balance itself. Surface runoff and erosion are not estimated (see [Limitations](#6-limitations)). All phosphate is counted at 100% (no working coefficients: these belong to fertilizer advice, not to a balance).

The calculations are performed for a user-defined **Time Frame**, normally one calendar year. For the effect on the soil, a **long-term average balance** is used: the average over this year and up to four earlier years that have data (Section 3.4.3), so that a crop rotation is taken into account.

## 2. Required Input Data

- **Field Information:** ID, area (ha) and whether the field is a buffer strip. Buffer strips and fields whose main cultivation is a nature cultivation or a landscape element are not calculated: their field result has `exclusion` (`bufferstrip`, `nature` or `landscape_element`) instead of a balance, and they are left out of the farm average (Section 4).
- **Cultivation Data (per field):**
  - Crop type (`b_lu_catalogue`) and crop rotation group (`b_lu_croprotation`). A field is treated as grassland (sampling depth 0–10 cm) as the phosphate application standards decide it: its hoofdteelt of the year (the cultivation present longest between 15 May and 15 July) has one of their grassland codes (`nl_265`, `nl_266`, `nl_331`, `nl_332`, `nl_335`); otherwise as arable land (0–25 cm). A grass catch crop, or a sward that ends in spring before an arable crop, does not make the field grassland.
  - Crop residue management (`m_cropresidue`): `false` means the residues are removed from the field.
- **Harvest Data (per field):**
  - Yield (`b_lu_yield`, kg DM / ha) and phosphate content (`b_lu_p_harvestable`, g P₂O₅ / kg DM) from the `harvestable_analyses` of the harvest. When a value is missing, the default of the cultivation catalogue is used.
- **Soil Analysis Data (per field):** all soil analyses of the field are used, not only those in the time frame; the most recent value of each parameter is taken.
  - Oxalate-extractable P, Fe and Al (`a_p_ox`, `a_fe_ox`, `a_al_ox`, mmol / kg).
  - Phosphorus saturation degree (`a_p_sg`, %), when delivered by the laboratory or the NMI API.
  - P-AL (`a_p_al`, mg P₂O₅ / 100 g) and P-CaCl₂ (`a_p_cc`, mg P / kg).
  - Agricultural soil type (`b_soiltype_agr`) and groundwater class (`b_gwl_class`).
  - Organic matter (`a_som_loi`, %), bulk density (`a_density_sa`, g / cm³) and sampling depth (`a_depth_upper`, `a_depth_lower`, cm).
  - Values estimated by NMI BodemSchat (`a_source = nl-other-nmi`) are used when no measurement is available. They are treated as estimates in the app.
- **Fertilizer Application Data (per field):** application amount (`p_app_amount`, kg / ha) and fertilizer (`p_id_catalogue`).
- **Grazing Data (per field, optional):** the grazings on the field (`grazing`: start, end, hours on pasture and herd), the animal category of each herd and its number of animals over time. The input collection collects them for the time frame and the earlier years; a field without grazing has no `grazing`.
- **Catalogue Data:**
  - Fertilizers: phosphate content (`p_p_rt`, g P₂O₅ / kg) and type (`p_type`: mineral, manure, compost or other).
  - Cultivations: default yield (`b_lu_yield`), harvest index (`b_lu_hi`), whether the crop is harvested (`b_lu_harvestable`) and the phosphate contents of the harvested product and the residues (`b_lu_p_harvestable`, `b_lu_p_residue`, g P₂O₅ / kg DM). The phosphate contents come from the BRP cultivation catalogue of fdm-data (see [Cultivations](../../core-concepts/04-cultivations.md)).

## 3. Calculation Components

### 3.1. Phosphate Supply (kg P₂O₅ / ha)

#### 3.1.1. Fertilizers

For each fertilizer application:

```text
P supply = p_app_amount (kg / ha) × p_p_rt (g P₂O₅ / kg) / 1000
```

The supply is reported per fertilizer type (`mineral`, `manure`, `compost`, `other`), with the applications of each type. A fertilizer without a phosphate content (for example a nitrogen fertilizer) adds nothing.

#### 3.1.2. Mineralisation of Soil Organic Matter

Organic phosphorus that mineralises becomes available as inorganic phosphate. Because the soil stock is tracked as P-AL and P-ox, which mainly contain inorganic phosphate, this is a supply to the modelled pool and not double counting. (If the stock were ever tracked as total soil P, this term would have to be removed.)

Two tracks are used:

- **Mineral soils** (all soil types except `veen`): the degradation of soil organic matter from the [organic matter balance](./02-organic-matter.md) is used:

  ```text
  P mineralisation = OM degradation (kg OM / ha) × f_P2O5 × 0.65
  ```

  with `f_P2O5` = 0.0046 kg P₂O₅ / kg OM on grassland and 0.0034 on arable land, and 0.65 the net / gross ratio (microbial immobilisation). Without an organic matter content (`a_som_loi`) the mineralisation is set to 0 and a note is shown. When the bulk density is missing, the default of the soil type is used.

- **Peat** (`veen`): the organic matter degradation formula strongly underestimates the oxidation of drained peat, so it is not used. Instead:

  ```text
  P mineralisation (kg P / ha / year) = 12 t OM × f_GWL × 0.774 × 1.7 kg P / t OM × 0.65
  ```

  converted to P₂O₅ (× 2.2914). 12 t OM / ha / year is the reference peat oxidation at groundwater class V, 0.774 the temperature factor at 9.3 °C, 1.7 kg P / t OM the P content of fertilised peat grassland. `f_GWL` depends on the groundwater class: I and II 0.3, III 0.75, IV 0.9, V 1.0, VI 1.2, VII and VIII 1.4 (classes such as `IIIb` or `sVb` are matched on their Roman numeral; unknown class: 1.0 with a note). This gives about 23 kg P₂O₅ / ha / year at Gt V. Choice for FDM: no table of P release per groundwater class is published, so `f_GWL` is derived from CO₂ and subsidence emission factors per class (± 30%).

  When the groundwater class of a peat field differs between its soil analyses, a warning is shown that iron-bound phosphate can be released on rewetting. This release is not calculated.

Both tracks are scaled to the length of the time frame (days / 365).

#### 3.1.3. Atmospheric Deposition

A fixed deposition of 0.7 kg P₂O₅ / ha / year, scaled to the length of the time frame.

#### 3.1.4. Grazing

Grazing animals drop urine and dung on the field and eat its grass. Per grazing and per day of the grazing inside the time frame and the period of the field, with _n_ animals of the herd on that day and _h_ hours on pasture (for the excreta at most 20 a day for dairy cows, as in the [nitrogen balance](./01-nitrogen-balance.md); 24 for the other animal categories), the supply is `n * h * P₂O₅ excretion per hour / 1000` (kg P₂O₅), divided by the area of the whole field; the removal is in Section 3.2.3. The excretion and grass intake per hour on pasture, the animal categories and the skipped grazings are the same as in the [nitrogen balance](./01-nitrogen-balance.md#34-grazing). All phosphate in the excreta counts, as for fertilizers. Days after the current date count, as future fertilizer applications do.

#### 3.1.5. Not Included

- Biological fixation does not exist for phosphorus.

### 3.2. Phosphate Removal (kg P₂O₅ / ha)

Removal is calculated with the same rules as in the nitrogen balance and reported as negative values.

#### 3.2.1. Harvested Products

For each harvest:

```text
P removal = − b_lu_yield (kg DM / ha) × b_lu_p_harvestable (g P₂O₅ / kg DM) / 1000
```

The yield and phosphate content of the harvest analysis are used when present, otherwise the catalogue defaults. When a harvest has several analyses, their average is used. A warning is returned when the phosphate content or the yield is unknown, and when a harvestable cultivation that ended in the time frame (or is harvested several times, like grassland) has no harvest: in those cases the removal is 0.

#### 3.2.2. Crop Residues

Only when the residues are removed from the field (`m_cropresidue = false`):

```text
P removal = − yield / b_lu_hi × (1 − b_lu_hi) × b_lu_p_residue / 1000
```

where `yield` is the average yield of the harvests of the cultivation, or the catalogue default without harvests.

#### 3.2.3. Grass Eaten by Grazing Animals

Per grazing and per day of the grazing inside the time frame (see Section 3.1.4):

```text
grass eaten (kg DM) = n * grass intake per day for H hours
P removal (kg P₂O₅) = − grass eaten * 10.08 g P₂O₅ / kg DM / 1000
per ha              = sum / area of the whole field (also when only a zone was grazed)
```

with _H_ the recorded hours on pasture per day. Dairy cows eat grass as the KringloopWijzer counts it (Rekenregels van de KringloopWijzer 2026, WPR-1591), 1 kg DM per hour in the first 2 hours and 0.75 kg DM per further hour, at most 15.5 kg DM a day, as in the [nitrogen balance](./01-nitrogen-balance.md#34-grazing). The P content of the grass is that of fresh production grass in the KringloopWijzer, 4.4 g P per kg DM, so 4.4 × 2.291 = 10.08 g P₂O₅ per kg DM (WPR-1591, section 2.2.15), for every grazing, as the N content in the [nitrogen balance](./01-nitrogen-balance.md#34-grazing). The removal counts on every grazing day, also on a day with a recorded harvest (cut) of the grassland.

### 3.3. Leaching (kg P₂O₅ / ha)

Leaching is the dissolved phosphate that the precipitation surplus carries through the groundwater to ditches and trenches. It is estimated per field with the PLEASE model (Schoumans et al., 2013) and is a removal term of the balance, like the harvest. It follows from the P status of the soil and the water flux, not from the balance, so it also occurs when the balance is negative.

```text
# Schoumans et al. (2013), Eq. 1
P leaching (kg P / ha / year) = Σ_z J(z) × TP(z) ÷ 100
P leaching (kg P₂O₅ / ha / year) = − P leaching (kg P / ha / year) × 2.2914
```

with J(z) the lateral water flux of a 5 cm slice (mm / year) and TP(z) the total dissolved P in it (mg P / L); 1 mm over 1 ha is 10 000 L, and 10 000 mg is 0.01 kg, hence ÷ 100. Eq. 1 is an integral over depth; it is summed over 5 cm slices, as in the worked example of Schoumans et al. (2013, Fig. 2).

**Water flux J(z).** The amount of water is the precipitation surplus (`d_psp`, mm / year) of the main cultivation of the year:

```text
d_psp = Σ_month (P_month − ET_ref,month × f_month)
```

with P and ET_ref the national monthly means 1990–2020 of precipitation and Makkink reference evapotranspiration, and f the Makkink crop factor of the main cultivation (at least 0.6 from October to March when a catch crop follows it). This is the method of the Open Bodem Index (`calc_psp`); regional weather is not taken into account. Without a main cultivation the surplus is unknown and the leaching of that year is 0, with a warning.

The groundwater levels (`b_gwl_ghg`, `b_gwl_glg`, cm below surface, from the NMI estimate of the field) set the depth at which the water flows:

```text
# Schoumans et al. (2013), Eq. 13
h(D)   = β₀ + β₁ × GHG + β₂ × GLG
β₀     = 8.9 + 1.025 D − 1.189 D² + 0.08882 D³
β₁     = 0.97 + 0.01333 D − 0.01583 D² + 0.00059 D³
β₂     = −0.23 + 0.1228 D
# Schoumans et al. (2013), Eq. 11
q_dr(h) = max(0, h_d1 − h) / r₁ + max(0, h_d2 − h) / r₂
# Schoumans et al. (2013), Eq. 12
r₂ / r₁ = 1.4 × L₂ / L₁
# Schoumans et al. (2013), Eq. 10
J(z)   = Σ_h q_dr(h) / (z_L − h) × D(h),   for h ≤ z < z_L
# Schoumans et al. (2013), Eq. 9
Σ_z J(z) = d_psp
# Schoumans et al. (2013), Eq. 14
J_0.5  = 5 + 45 × e^(−0.015 × GHG)  (mm / year)
```

- h(D) is the groundwater depth (cm) that the groundwater stands above during D months (van der Sluijs, 1982), valid for D from 0.5 to 11.5 months. The year is sampled every 0.06 months (0.5 % of the year) over that range.
- h_d1 and h_d2 are the depths of the ditches and the trenches, r₁ and r₂ their drainage resistances and L₁ and L₂ their spacings. z_L, the bottom of the profile, is 1 m below the deepest drainage level (Schoumans et al., 2013, p. 140).
- The resistances are set by one factor that PLEASE fits so that the flux sums to the annual discharge (Schoumans et al., 2013, Eq. 9 and 12). Because J is proportional to 1 / r₁, the rates are scaled to the precipitation surplus instead.
- J_0.5 is the discharge in the wettest half month, at most the surplus. In the driest half month the lateral flux is negligible (Schoumans et al., 2013, p. 142).

Choices for FDM:

- The depths of ditches and trenches are not recorded, so GLG stands in for h_d1 and GHG for h_d2, and z_L = GLG + 1 m.
- The trench spacing is 25 % of the ditch spacing, so r₂ / r₁ = 1.4 × 0.25 = 0.35. A ratio of 1.2–1.6 in place of 1.4 changes the load by 0 % (Schoumans et al., 2013, Table 2).
- J_0.5 flows through 0–20 cm. Schoumans et al. (2013, p. 142) give its amount, not its depth; in very wet periods overland flow and lateral flow through the P-rich layers occur.
- Tile drains and seepage are not used: all of the precipitation surplus discharges laterally. PLEASE needs the place of the drains among the ditches and trenches, which is not recorded; on test fields a drain depth changed the leaching by at most 2 %.

**Concentration TP(z).** The soil is divided into the PLEASE layers 0–20 cm, 20–50 cm and from 50 cm to z_L (Schoumans et al., 2013, p. 139), in 5 cm slices; the water of a slice carries the P of that slice. The concentration and the sorbed P are linked by the Langmuir isotherm:

```text
# Schoumans et al. (2013), Eq. 2 and 4
Q   = Q_m × K_L × c / (1 + K_L × c),   c = C / 31
# Schoumans & Chardon (2015), Eq. 16
Q_m = β_max × (Fe-ox + Al-ox)
```

with Q the sorbed P and Q_m the sorption maximum (mmol / kg), C the ortho-P concentration (mg P / L), c the same in mol / m³ (31 g / mol, the molar mass of P), K_L the Langmuir affinity (m³ / mol) and β_max = 0.167 (0.125 for peat).

- **0–20 cm:** constant (tilled). C₁ = 0.26 × P-CaCl₂ (Koopmans et al., 2006). K_L is the one that puts the topsoil PSD in equilibrium with C₁: K_L = β_max × PSD / ((C₁ / 31) × α_max × (100 − PSD)) (van Doorn et al., 2025, Eq. 6).
- **20–50 cm:** the sorbed P at 20 cm is in equilibrium with C₁ (Schoumans et al., 2013, Eq. 4) and changes exponentially with depth so that its mean equals the mean of the layer:

  ```text
  # Schoumans et al. (2013), Eq. 5
  Q(z) = Q_T × e^(−k × (z − z_T))
  # Schoumans et al. (2013), Eq. 6
  Q̄   = Q_T × (1 − e^(−k × d)) / (k × d)
  ```

  with Q_T the sorbed P at the top of the layer, z_T = 0.2 m, d = 0.3 m and k (1 / m) solved from Eq. 6. Q̄ follows from the oxalate analysis of a 20–50 cm sample, with its own Fe-ox + Al-ox.

- **Below 50 cm:** the sorbed P changes exponentially from its value at 50 cm to the value in equilibrium with the background concentration of 0.05 mg ortho-P / L at z_L: k₃ = ln(Q(0.5) / Q(z_L)) / (z_L − 0.5) (Schoumans et al., 2013, Eq. 7; background from Table 1). Where the concentration at 50 cm is below the background, k₃ is negative and the concentration rises towards it.
- **Total dissolved P:** TP = 1.1 × ortho-P + 0.1 × e^(−ortho-P) (mg P / L; Schoumans et al., 2013, Eq. 8, after Chardon et al., 2007).

Choices for FDM:

- PLEASE derives C from the P-water value of each layer (Schoumans et al., 2013, Eq. 3), with one K_L of 35 m³ / mol (Table 1). FDM uses P-CaCl₂ and a K_L per field from the formula of van Doorn et al. (2025, Eq. 6), because P-CaCl₂ and the PSD are in the soil analyses and P-water often is not. For the leaching, C is the soil-solution concentration, 0.26 × P-CaCl₂; the PSD threshold (Section 3.4.2) uses the concentration in the CaCl₂ extract, 0.1 × P-CaCl₂, as van Doorn et al. (2025) do. The two K_L values of a field therefore differ.
- Without a 20–50 cm analysis, the mean concentration of that layer is 0.28 × C₁, applied to the concentration as if P-water were proportional to it. 0.28 is the median Pw(20–50) / Pw(0–20) of the 28 paired profiles used as PLEASE input in Dupas & van der Salm (2010, Tables 11, 16 and 18) and Schoumans et al. (2013, Table 1), with a range of 0.03–0.96. One value is used for all fields: with fewer than 30 profiles, a split by land use or soil type cannot be extended to all of the Netherlands. In Table 16 the 0–20 cm values of Beltrum come from 0–30 cm samples, and the Pw of Vlietpolder was calculated from oxalate P, not measured (Dupas & van der Salm, 2010, §4.2.1).
- A 20–50 cm layer richer than its top (Q̄ ≥ Q_T) is taken as constant at its mean. Eq. 5 with a negative k would let Q approach the sorption maximum at 50 cm, where the Langmuir concentration grows without bound (on a test field 44 instead of 1.3 kg P / ha / year).
- The background of 0.05 mg P / L is the value of the worked example (Schoumans et al., 2013, Table 1) and is used for every soil type. On sand, 0.023 (Schuitenbeek) or the 25–75 % range of 0.006–0.046 mg P / L changes the load by ±4 % (Schoumans et al., 2013, Table 2).
- Eq. 8 is applied to the soil solution of every layer. Chardon et al. (2007) found a much higher organic share in the topsoil solution of grassland, so the dissolved organic P of that route is probably underestimated.

The leaching is not calculated, with a warning, without P-CaCl₂ or a PSD, or without the groundwater levels.

**Timeframe.** The leaching of each calendar year uses the main cultivation of that year, times the part of the year in the timeframe (× 366 / 365 in a leap year). The soil and the groundwater levels are the same for every year.

### 3.4. Soil Phosphorus Status

#### 3.4.1. Phosphorus Saturation Degree (PSD)

```text
PSC (mmol / kg) = α_max × (Fe-ox + Al-ox),   α_max = 0.5
PSD (%)         = P-ox / PSC × 100
```

The PSD is taken from the first available source:

1. `a_p_ox`, `a_fe_ox` and `a_al_ox` of the most recent soil analysis that has all three (measured, or NMI estimates).
2. `a_p_sg` as delivered.

Without either, the PSD is missing (it is not estimated from P-AL), and the field status is based on P-AL only (Section 3.4.4).

There are no soil-type defaults for Fe-ox and Al-ox. A delivered PSD (`a_p_sg`) without Fe-ox and Al-ox is kept, but without a PSC it cannot be projected; without any of these values the PSD is unknown and the status uses P-AL only. In the app, a field without a soil analysis that has P-ox, Fe-ox and Al-ox gets the NMI BodemSchat estimate of its location (oxalate values, P-CaCl₂ and PSD) as an undated analysis, so measured analyses still come first. Notes are returned for soils where the PSD is less reliable: calcareous sand (`duinzand`) and calcareous marine clay, and peat, dalgrond and moerige klei (oxalate also dissolves organically bound Fe and Al, so the PSD is probably underestimated).

#### 3.4.2. Field Threshold

The threshold is the environmental PSD threshold of the topsoil (van Doorn, 2026, Eq. 5.5):

```text
K_L     = β_max × PSD / ((C_P / 31) × α_max × (100 − PSD))
PSD_env = 100 × α_max × K_L × (C_env / 31) / (β_max + α_max × K_L × (C_env / 31))
```

- `C_P` (mg P / L) = P-CaCl₂ (mg P / kg) × 0.1 (1:10 extraction); divided by 31, the molar mass of P, it is in mol / m³, the unit of the Langmuir isotherm (Schoumans & Chardon, 2015).
- `C_env` from the groundwater class: 0.1 mg P / L at a mean highest groundwater level ≤ 25 cm, rising linearly to 0.3 mg P / L at ≥ 100 cm. The groundwater class is translated to a mean highest groundwater level with the GHG ranges of the Dutch groundwater class definitions: the middle of a closed range (e.g. Gt VI, 40–80 cm: 60 cm), and the lower bound of an open-ended range (e.g. Gt IVc, > 80 cm: 80 cm; Gt VIII, > 140 cm: 140 cm), so the strictest value of the class. An unknown class uses the strictest value.
- `β_max` = 0.167, 0.125 for peat.

Without P-CaCl₂ or PSD, a threshold of 25% is used.

#### 3.4.3. Projection and Year Classes

The projection shows what happens to the soil if the long-term average balance is repeated every year. It is illustrative, not a prediction.

**Long-term average balance.** The balance is averaged over the selected year and up to four years before it, so a crop rotation (for example potatoes in one year and cereals in the next) is taken into account:

- **Years:** the selected year and every earlier year with a cultivation on the field. Registered cultivations are collected with the input (`history`; `collectInputForPhosphateBalance` collects four earlier years by default, `historyYears: 4`). For years without registered cultivations, the crop history of the field (`cultivation_history`: the BRP crops from the NMI soil estimates, added by the input collection when it gets an `nmiApiKey`) is used, and when that has no crop for the year either, the main cultivation of the selected year. When an earlier year has no crop or no fertilizer applications, a warning says that the long-term balance is only indicative.
- **Only years with data:** an earlier year counts only when it has registered fertilizer applications or harvests, or a grazing that gives a supply (more than 0). A grazing without hours on pasture or of an animal category without defaults gives no supply and does not make the year count. A crop alone (e.g. from the BRP history) is not enough. Without any such year, the trend uses the balance of the selected year only, and a warning asks the user to add the fertilisation and harvests of the earlier years. The app then shows the balance of the year instead of an average.
- **Removal, mineralisation, deposition and grazing** are averaged over these years; the grazings of each earlier year are collected with the input. In earlier years, a crop without a registered harvest gets the default yield and phosphate content of the cultivation catalogue: once for a crop that is harvested once, every year for grassland. For grassland this default is taken as the yield of the whole year, so the grass eaten by grazing animals in that year is not counted again; their excreta still count. When no default is known, or the crop has no catalogue details (e.g. from a catalogue that is no longer enabled; its harvests are then left out), the app names the crop and asks the user to add the harvest.
- **Fertilizer supply** is averaged over the years with registered fertilizer applications (the selected year always counts), because missing applications in earlier years usually mean "not registered" rather than "not fertilized". The app asks the user to add the fertilizer applications of those years.
- **Leaching** is calculated for each year with the precipitation surplus of the main cultivation of that year, and is part of the balance of that year, so the long-term balance includes its average.
- The average balance (`long_term`) is used for the projection. The earlier years use the same soil data and parameters as the selected year, but their own land use (grassland or arable land) for the mineralisation.

```text
effective balance (kg P₂O₅ / ha / year) = long-term balance − fixation
```

`fixation` is 20 kg P₂O₅ / ha / year on mineral soils and 0 on peat. Choice for FDM: one net value from long-term trials, the surplus that kept the P status level (20 kg P₂O₅ / ha / year on the grassland trials of Soerendonk and Zegveld; Ehlert et al., 2018) and the value of the Handboek Bodem en Bemesting. It also contains leaching, so it overlaps with the PLEASE leaching (Section 6).

- **P-AL:** `ΔP-AL per year = effective balance / buffer`. The buffer (kg P₂O₅ / ha per P-AL unit: 65 for sandy soils and dalgrond, 50 for clay, moerige klei and loess, 45 for peat, with ranges; choice for FDM, as no published buffer per soil type exists: on sand these values reproduce the P-AL decline of a long-term trial, −0.95 predicted against −1.0 measured per year) refers to 0–25 cm and is scaled to the sampling depth. The app shows P-AL as low (< 35), medium (35–45, class Goed of the Handboek Bodem en Bemesting, all soil types) or high (> 45).
- **PSD** (van Doorn, 2026, Eq. 5.7): `ΔP-ox (mmol / kg) = effective balance / 2.2914 / (ρ × 1000 × d × 0.31)` and `ΔPSD = ΔP-ox / PSC × 100`, with ρ the bulk density (g / cm³; soil-type default when missing) and d the sampling depth (m; from the most recent analysis with a phosphorus value — P-AL, P-ox or PSD — otherwise 0.10 on grassland and 0.25 on arable land). The same depth scales the P-AL buffer.

The time until the PSD crosses the field threshold (back below it, or above it) is reported as a class: `reached`, `< 5`, `5–10`, `10–20`, `> 20` years, or `not_reached` at this balance.

#### 3.4.4. Status and Advice

`assessPhosphateStatus(balance)` judges a field from its long-term average balance: where the soil phosphorus is relative to a target zone, which way it goes and how long it takes. It is a pure function of the field result (also exported from `@nmi-agro/fdm-calculator/browser`), so the rules can be tuned without recalculating cached balances. The rules are in `PHOSPHATE_STATUS_RULES`. The P-AL bounds (`p_al_min`, `p_al_high`) follow the class "Goed" of the Handboek Bodem en Bemesting. The margins (`p_al_margin` 3, `psd_margin` 2), the time horizons (`reach_horizon` 10 years, `stay_horizon` 20 years, `leave_soon` 5 years) and the stable-balance limit (`stable_balance` 1 kg P₂O₅ / ha / year) are choices for FDM, not taken from literature.

**Target zone.** The lower bound is agronomic: P-AL ≥ 35, the lower bound of class Goed and the target value (streefgetal) of the Handboek Bodem en Bemesting, for all soil types. The upper bound is environmental: the PSD at or below the field threshold (Section 3.4.2). When the PSD is missing or not reliable for the soil type (`psd_valid` is false, e.g. calcareous sand), P-AL 35–45 is the zone.

| Position                                  | Aim (`aim`)   | Bound that sets it (`binding`)  |
| ----------------------------------------- | ------------- | ------------------------------- |
| PSD above the threshold                   | `afbouwen`    | `psd`                           |
| P-AL below 35                             | `opbouwen`    | `p_al`                          |
| P-AL above 45, no usable PSD              | `afbouwen`    | `p_al`                          |
| In the zone                               | `onderhouden` | the bound crossed first, if any |
| PSD above the threshold and P-AL below 35 | `onderhouden` | `psd`, with `conflict`          |

When the PSD is above the threshold while P-AL is not high (≤ 45), the environment comes first and `conflict` is set: reducing is needed for the environment, not for the yield. `p_al_min_years` gives the years until P-AL reaches 35 at the current balance. When the PSD is above the threshold and P-AL is also below 35, no single direction is right and the zone cannot be reached. The app then does not choose a goal: it shows what the balance does to both indicators (PSD towards or away from the threshold, P-AL towards or away from 35) and the effect of a lower or a higher balance.

**Close enough.** Exact targets are not needed. Within 2 PSD percentage points of the threshold, or 3 P-AL units of a P-AL bound, counts as reached. The direction is `stable` when the effective balance (Section 3.4.3) is within ±1 kg P₂O₅ / ha / year.

**Verdict.**

- Outside the zone: `good` when the zone (with its margin) is reached within 10 years, `attention` when the direction is right but slower, `adjust` when the direction is wrong or there is no change.
- Inside the zone: `good`, unless the PSD crosses the field threshold: `attention` when that happens within 5–20 years, `adjust` within 5 years. A P-AL that declines towards 35 keeps the verdict `good`, because P-AL 35–45 is class "Goed" of the Handboek Bodem en Bemesting; the years until P-AL falls below 35 are still shown.
- `unknown` without P-AL and PSD.

`years` (with a range from the P-AL buffer) gives the time to reach the zone, or to leave it when inside. `indicative` is set when the PSD is not usable or less reliable for the soil type, the threshold is the general 25%, or the soil data are NMI estimates only.

**Needed balance.** When the verdict is not `good`, `balance_needed` gives the long-term average balance that reaches the zone edge in 10 years (outside the zone), or keeps the status in the zone for 20 years (inside the zone), as a maximum or minimum. It inverts the projection with the same buffer, PSC, bulk density, depth, fixation. Like the long-term balance, it includes the leaching. `balance_needed.fertilizers` is the average fertilizer supply per year that gives this balance at the current removal, mineralisation and deposition. The app compares it with the phosphate application standard (fosfaatgebruiksnorm) of the field and warns when the standard is lower; the standard applies at farm level. The needed balance is a guide for the direction and size of a change, not a fertilisation advice.

**Advice text.** The app builds one diagnosis and one action sentence from the aim, verdict and needed balance. It does not advise lowering the fertilisation when no phosphate fertilizer is applied (`has_fertilizer_input` is false); then only more removal (e.g. removing crop residues, crops with a high phosphate offtake) speeds up the reduction.

## 4. Field, Farm and Organisation Level Balance

- **Field balance:** `Supply − Removal` as above, in kg P₂O₅ / ha for the time frame. Results are cached per field (`getPhosphateBalanceField`) and recalculated after a calculator release.
- **Farm balance:** the area-weighted average per ha of the balance, supply, removal, leaching and their terms over all fields that could be calculated. Buffer strips, nature and landscape elements (see below) and fields that failed are left out; a failing field is reported in `fields[].errorMessage` without failing the farm. The cache of all fields is read at once and only the missing fields are calculated, as for the nitrogen and organic matter balances. Values are rounded to two decimals.
- **Excluded fields:** buffer strips, and fields whose main cultivation of the year is a landscape element (BRP codes of the landscape elements) or a nature cultivation (`b_lu_croprotation` is `nature`), are not calculated (`getPhosphateFieldExclusion`, the same rule as the mineralisation). They are not farmed for production, so a balance and a soil phosphorus aim say little about them. Their field result has `exclusion` with the reason, no `balance` and no `errorMessage`.
- **Organisation:** `getPhosphateBalanceForFarms` calculates the area-weighted average over all fields of the selected farms and the farm balance of each farm. Per farm, it shows the share of the area per verdict, and judges the farm as good when at least half of the judged area is good.
- **Long-term average:** per field as in Section 3.4.3; the farm and organisation show the area-weighted average of the fields (`long_term_balance`).

## 5. Output

The farm output (`PhosphateBalance`) provides:

- `balance`, `supply`, `removal`, `leaching` and `long_term_balance` (kg P₂O₅ / ha, area-weighted), and `terms` with the supply per fertilizer type, mineralisation, deposition and grazing, and the removal by harvests, residues and grazing. `leaching` is the leaching over the time frame, the part of `balance`.
- `status_area`: the area (ha) and number of fields per verdict of `assessPhosphateStatus`, without buffer strips.
- `fields`: per field the ID, area, buffer strip flag and either the `balance` (`PhosphateBalanceField`), an `exclusion` (buffer strip, nature or landscape element; no balance) or an `errorMessage`.
- `hasErrors`, `fieldErrorMessages`, and `errorMessage` when no balance could be calculated at all (e.g. `No fields in input`).

The field output (`PhosphateBalanceField`) contains:

- `balance`, `supply` (total, fertilizers per type with their applications, mineralisation with its track and notes, deposition, grazing) and `removal` (total, harvests, residues, grazing). The grazing terms have a breakdown per grazing (`grazings`, with `id` and `value`).
- `grazing`, only for a field with grazing: the skipped grazings, grass-check warnings and the defaults used.
- `leaching`: the PLEASE leaching per year of the year of the time frame (its middle): `total` (kg P₂O₅ / ha), `total_p` and `ortho_p` (kg P / ha), the `routes` per layer (0–20 cm, 20–50 cm, deeper), the flux-weighted concentrations (mg P / L), `water_discharge` (mm), the `inputs` with their sources (measured, NMI estimate or default), and `warnings`. `inputs` is `null` when the leaching could not be calculated.
- `leaching_in_balance`: the leaching over the time frame (kg P₂O₅ / ha), the amount that `balance` includes.
- `long_term` (average balance, fertilizer supply and leaching per year, all part of the balance, and the years included).
- `saturation` (source, PSC, PSD, P-ox, P-AL, soil-type note and warnings) and `projection` (effective balance, fixation, depth, bulk density, P-AL track and PSD track with threshold and year class).
- `warnings`: missing data that make the removal incomplete.

Values are not rounded by the calculator.

## 6. Limitations

- **Surface runoff and erosion are not included.** Only leaching of dissolved phosphate is estimated. Phosphate that is carried over the surface with water and soil particles (particulate P) is not. In the Netherlands this is usually a small loss because most agricultural land is flat, but it can matter locally: on the sloping loess soils of South Limburg, and on fields where overland flow reaches open ditches and trenches (on sandy soils, part of the trench losses in van Doorn et al. (2026) were particulate, assumed 10% of total P on grassland and 50% on arable land). In regions with more relief or higher erosion, runoff and erosion can be a major P loss and need their own estimate (for example with a soil-erosion model and the P content of the eroded soil).
- **Leaching from a static soil profile.** The leaching uses the current P status and groundwater levels for every year; the P status does not change with the leaching over time. The choices for FDM in Section 3.3 (ditch and trench depths from GLG and GHG, no tile drains or seepage, one background concentration, one 20–50 cm ratio for all fields, Eq. 8 in every layer) and the absence of regional weather limit the estimate for a single field. Losses measured via open trenches on P-saturated sandy soils (0.8–2.1 kg P / ha / year, van Doorn et al., 2026) can be higher than this estimate.
- **Parameters without a published source.** The 20–50 cm ratio of 0.28, the peat factor `f_GWL`, the P-AL buffers and the fixation of 20 kg P₂O₅ / ha / year are choices for FDM (see their sections). The fixation partly contains leaching, which the balance also subtracts with PLEASE; this overlap is not corrected.
- **Estimated soil data.** Where no soil analysis is available, the NMI estimates of P-ox, Fe-ox and Al-ox are used. Their uncertainty is not shown, and the PSD may be less reliable on peat, dalgrond, moerige klei and calcareous soils.
- **Grazing with fixed values.** Excretion and grass intake per hour on pasture are the fixed values of the KringloopWijzer per animal category, and national averages for dairy cows and their young stock, not the values of the farm. The P content of the grass is the default of fresh grass of the KringloopWijzer, also when a grass silage analysis of the farm is known.
- **Not modelled:** the release of iron-bound phosphate when peat is rewetted (only flagged).
- **Average repeated.** The projection repeats the long-term average balance (up to five years); it is an illustration of the direction and the time scale, not a prediction. Changes in soil data between years are not taken into account.

## 7. References

- van Doorn, M. (2026). _Phostering sustainability._ PhD thesis, Wageningen University. https://doi.org/10.18174/681704
- van Doorn, M., et al. (2024). The phosphorus saturation degree as a universal agronomic and environmental soil P test. _Critical Reviews in Environmental Science and Technology_ 54(5), 385–404. https://doi.org/10.1080/10643389.2023.2240211
- van Doorn, M., et al. (2024). High-resolution digital soil mapping of amorphous iron- and aluminium-(hydr)oxides to guide sustainable phosphorus and carbon management. _Geoderma_ 443, 116838. https://doi.org/10.1016/j.geoderma.2024.116838
- van Doorn, M., et al. (2025). Using the phosphorus saturation degree as a guide for sustainable phosphorus management. _Journal of Environmental Management_ 384, 125617. https://doi.org/10.1016/j.jenvman.2025.125617
- van Doorn, M., et al. (2026). Phosphorus leaching and runoff risks from non-calcareous sandy soils with a low sorption capacity and high hydrological connectivity. _Journal of Environmental Quality_ 55, e70180. https://doi.org/10.1002/jeq2.70180
- van der Salm, C., van Middelkoop, J.C. & Ehlert, P.A.I. (2017). Changes in soil phosphorus pools of grasslands following 17 yrs of balanced application of manure and fertilizer. _Soil Use and Management_ 33(1), 2–12. https://doi.org/10.1111/sum.12333
- Schoumans, O.F., van der Salm, C. & Groenendijk, P. (2013). PLEASE: a simple model to determine P losses by leaching. _Soil Use and Management_ 29(S1), 138–146. https://doi.org/10.1111/sum.12008
- Ehlert, P., van Middelkoop, J., Regelink, I., de Haan, J. & van Geel, W. (2018). _Veeljarige fosfaatveldproeven op gras- en bouwland; Syntheserapport._ Wageningen Environmental Research, Rapport 2906.
- Dupas, R. & van der Salm, C. (2010). _Validation of the model PLEASE at site scale._ Alterra-rapport 1968.2, Wageningen.
- van der Sluijs, P. (1982). De relatie tussen grondwatertrappen en de duur van grondwaterstanden op een bepaalde diepte. _H2O_ 15, 42–46.
- Koopmans, G.F., Chardon, W.J., Dekker, P.H.M., Römkens, P.F.A.M. & Schoumans, O.F. (2006). Comparing different extraction methods for estimating phosphorus solubility in various soil types. _Soil Science_ 171(2), 103–116. https://doi.org/10.1097/01.ss.0000187361.00600.d6
- Chardon, W.J., Mol, G., van der Salm, C. & Sival, F.P. (2007). _De sorptie van orthofosfaat in veengronden en kalkrijke zandgronden en het belang van organisch gebonden fosfaat._ Alterra-rapport 1480, Wageningen.
- Schoumans, O.F. & Chardon, W.J. (2015). Phosphate saturation degree and accumulation of phosphate in various soil types in The Netherlands. _Geoderma_ 237–238, 325–335. https://doi.org/10.1016/j.geoderma.2014.08.015
- Handboek Bodem en Bemesting: [bodemgericht fosfaatadvies op basis van P-AL](https://www.handboekbodemenbemesting.nl/bemestingsadviezen/fosfaat/bodemgericht-advies-op-basis-van-p-al/).
