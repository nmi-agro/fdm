import type {
  BaseFertilizerApplication,
  Cultivation,
  CultivationCatalogue,
  CurrentSoilData,
  Fertilizer,
  Field,
  Harvest,
  SoilAnalysis,
} from "@nmi-agro/fdm-core"
import type { Decimal } from "decimal.js"
import type { FieldGrazingInput } from "../shared/grazing/input"
import type { GrazingFlagCode, GrazingGrassCheck, GrazingSkipReason } from "../shared/grazing/types"

/**
 * A grazing term of the nitrogen balance: the total and the contribution per grazing, in kg N / ha.
 * Supply is positive; removal and emissions are negative, like the other terms.
 */
export type NitrogenGrazingTerm = {
  /** The total of all grazings on the field. */
  total: Decimal
  /** The part of `total` that comes from planned (future) grazing days. */
  planned: Decimal
  /** The contribution per grazing (`id` is the grazing) and its planned part. */
  grazings: { id: string; value: Decimal; planned: Decimal }[]
}

/**
 * What the grazing terms of a field were calculated without, as reported by the grazing
 * calculation: skipped grazings, missing data, grass-check warnings and the defaults used.
 */
export type NitrogenGrazingInfo = {
  incompleteRecords: { l_id_grazing: string; reason: GrazingSkipReason }[]
  flags: { l_id_grazing: string; b_id: string; code: GrazingFlagCode }[]
  grassCheckWarnings: GrazingGrassCheck[]
  defaultsUsed: { years: number[]; herds: string[] }
}

/**
 * Represents the nitrogen supply derived from various fertilizer applications.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenSupplyFertilizers = {
  /**
   * The total amount of nitrogen supplied by all types of fertilizers combined.
   */
  total: Decimal
  /**
   * The nitrogen supply specifically from mineral fertilizers.
   */
  mineral: {
    /**
     * The total amount of nitrogen supplied by all mineral fertilizers.
     */
    total: Decimal
    /**
     * A detailed list of individual mineral fertilizer applications.
     * Each entry includes the application's unique identifier (`id`) and the amount of nitrogen supplied (`value`).
     */
    applications: { id: string; value: Decimal }[]
  }
  /**
   * The nitrogen supply specifically from manure.
   */
  manure: {
    /**
     * The total amount of nitrogen supplied by manure.
     */
    total: Decimal
    /**
     * A detailed list of individual manure applications.
     * Each entry includes the application's unique identifier (`id`) and the amount of nitrogen supplied (`value`).
     */
    applications: { id: string; value: Decimal }[]
  }
  /**
   * The nitrogen supply specifically from compost.
   */
  compost: {
    /**
     * The total amount of nitrogen supplied by all compost applications.
     */
    total: Decimal
    /**
     * A detailed list of individual compost applications.
     * Each entry includes the application's unique identifier (`id`) and the amount of nitrogen supplied (`value`).
     */
    applications: { id: string; value: Decimal }[]
  }
  /**
   * The nitrogen supply specifically from other fertilizers than mineral, manure or compost.
   */
  other: {
    /**
     * The total amount of nitrogen supplied by all other fertilizer applications.
     */
    total: Decimal
    /**
     * A detailed list of individual other fertilizer applications.
     * Each entry includes the application's unique identifier (`id`) and the amount of nitrogen supplied (`value`).
     */
    applications: { id: string; value: Decimal }[]
  }
}

/**
 * Represents the nitrogen supply derived from fixation by cultivations.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenSupplyFixation = {
  /**
   * The total amount of nitrogen fixed by all crops on the field.
   */
  total: Decimal
  /**
   * A detailed list of cultivations that fix nitrogen.
   * Each entry includes the cultivation's unique identifier (`id`) and the amount of nitrogen fixed (`value`).
   */
  cultivations: { id: string; value: Decimal }[]
}

/**
 * Represents the nitrogen supply derived from atmospheric deposition.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenSupplyDeposition = {
  /**
   * The total amount of nitrogen deposited on the field.
   */
  total: Decimal
}

/**
 * Represents the amount of nitrogen supply derived from soil mineralization.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenSupplyMineralization = {
  /**
   * The total amount of nitrogen supply derived from soil mineralization on the field.
   */
  total: Decimal
  /**
   * The total amount of nitrogen supply derived from soil mineralization on the field per year.
   */
  years: { year: number; value: Decimal }[]
}

/**
 * Represents the total nitrogen supply for a field, considering all sources.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenSupply = {
  /**
   * The total amount of nitrogen supplied to the field, encompassing all sources (fertilizers, fixation, deposition, and mineralization).
   */
  total: Decimal
  /**
   * The nitrogen supplied specifically from fertilizer applications.
   */
  fertilizers: NitrogenSupplyFertilizers
  /**
   * The nitrogen supplied through biological fixation by crops.
   */
  fixation: NitrogenSupplyFixation
  /**
   * The amount of nitrogen supplied through atmospheric deposition.
   */
  deposition: NitrogenSupplyDeposition
  /**
   * The amount of nitrogen supplied through mineralization of organic matter in the soil during a cultivation
   */
  mineralisation: NitrogenSupplyMineralization
  /**
   * The nitrogen excreted by grazing animals on the field (urine and dung). With effective nitrogen,
   * the working coefficient for manure of grazing animals on a farm with grazing (45 %) is applied.
   */
  grazing: NitrogenGrazingTerm
}

/**
 * The nitrogen removed specifically through harvested crops.
 */
export type NitrogenRemovalHarvests = {
  /**
   * The total amount of nitrogen removed by all harvested crops.
   */
  total: Decimal
  /**
   * A detailed list of individual harvested crops.
   * Each entry includes the crop's unique identifier (`id`) and the amount of nitrogen removed (`value`).
   */
  harvests: { id: string; value: Decimal }[]
}

/**
 * The nitrogen removed specifically through crop residues.
 */
export type NitrogenRemovalResidues = {
  /**
   * The total amount of nitrogen removed by all crop residues.
   */
  total: Decimal
  /**
   * A detailed list of crop residues.
   * Each entry includes the residue's unique identifier (`id`) and the amount of nitrogen removed (`value`).
   */
  cultivations: { id: string; value: Decimal }[]
}

/**
 * Represents the total nitrogen removal from a field.
 * All units are in kg N / ha.
 */
export type NitrogenRemoval = {
  /**
   * The total amount of nitrogen removed from the field through all means (harvested crops and residues).
   */
  total: Decimal
  /**
   * The nitrogen removed specifically through harvested crops.
   */
  harvests: NitrogenRemovalHarvests
  /**
   * The nitrogen removed specifically through crop residues.
   */
  residues: NitrogenRemovalResidues
  /**
   * The nitrogen removed with the grass eaten by grazing animals.
   */
  grazing: NitrogenGrazingTerm
}

/**
 * Represents the ammonia nitrogen emissions from various fertilizer sources.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenEmissionAmmoniaFertilizers = {
  /**
   * The total amount of ammonia nitrogen emitted from all fertilizer sources.
   */
  total: Decimal
  /**
   * Ammonia nitrogen emissions specifically from mineral fertilizers.
   */
  mineral: {
    /**
     * The total amount of ammonia nitrogen emitted from mineral fertilizers.
     */
    total: Decimal
    /**
     * A detailed list of individual mineral fertilizer applications.
     * Each entry includes the application's unique identifier (`id`) and the amount of ammonia nitrogen emitted (`value`).
     */
    applications: { id: string; value: Decimal }[]
  }
  /**
   * Ammonia nitrogen emissions specifically from manure.
   */
  manure: {
    /**
     * The total amount of ammonia nitrogen emitted from manure.
     */
    total: Decimal
    /**
     * A detailed list of individual manure applications.
     * Each entry includes the application's unique identifier (`id`) and the amount of ammonia nitrogen emitted (`value`).
     */
    applications: { id: string; value: Decimal }[]
  }
  /**
   * Ammonia nitrogen emissions specifically from compost.
   */
  compost: {
    /**
     * The total amount of ammonia nitrogen emitted from compost.
     */
    total: Decimal
    /**
     * A detailed list of individual compost applications.
     * Each entry includes the application's unique identifier (`id`) and the amount of ammonia nitrogen emitted (`value`).
     */
    applications: { id: string; value: Decimal }[]
  }
  /**
   * Ammonia nitrogen emissions specifically from other.
   */
  other: {
    /**
     * The total amount of ammonia nitrogen emitted from other.
     */
    total: Decimal
    /**
     * A detailed list of individual other applications.
     * Each entry includes the application's unique identifier (`id`) and the amount of ammonia nitrogen emitted (`value`).
     */
    applications: { id: string; value: Decimal }[]
  }
}

export type NitrogenEmissionAmmoniaFertilizersTotal = {
  /**
   * The total amount of ammonia nitrogen emitted from all fertilizer sources.
   */
  total: Decimal
  /**
   * The total amount of ammonia nitrogen specifically from mineral fertilizers.
   */
  mineral: Decimal
  /**
   * The total amount of ammonia nitrogen specifically from manure.
   */
  manure: Decimal
  /**
   * The total amount of ammonia nitrogen specifically from compost.
   */
  compost: Decimal
  /**
   * The total amount of ammonia nitrogen specifically from other.
   */
  other: Decimal
}

/**
 * Represents the ammonia nitrogen emissions specifically from crop residues.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenEmissionAmmoniaResidues = {
  /**
   * The total amount of ammonia nitrogen emitted from all crop residues.
   */
  total: Decimal
  /**
   * A detailed list of crop residues.
   * Each entry includes the residue's unique identifier (`id`) and the amount of ammonia nitrogen emitted (`value`).
   */
  cultivations: { id: string; value: Decimal }[]
}

/**
 * Represents the total ammonia nitrogen emissions for a field, considering all sources.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenEmissionAmmonia = {
  /**
   * The total amount of ammonia nitrogen emitted from the field, encompassing all sources (fertilizers and residues).
   */
  total: Decimal
  /**
   * Ammonia nitrogen emissions specifically from fertilizer applications.
   */
  fertilizers: NitrogenEmissionAmmoniaFertilizers
  /**
   * Ammonia nitrogen emissions specifically from crop residues.
   */
  residues: NitrogenEmissionAmmoniaResidues
  /**
   * Ammonia nitrogen emissions from urine and dung of grazing animals on the field.
   */
  grazing: NitrogenGrazingTerm
}

/**
 * Represents the total nitrate nitrogen emissions for a field.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenEmissionNitrate = {
  /**
   * The total amount of nitrate nitrogen emitted from the field.
   */
  total: Decimal
}

/**
 * Represents the direct nitrous oxide (N₂O) emission from fertilizer applications, by type of
 * fertilizer and per application. All values are in kilograms of nitrogen per hectare
 * (kg N / ha, as N₂O-N) and negative.
 */
export type NitrogenEmissionNitrousOxideFertilizers = {
  /**
   * The N₂O emission from all fertilizer applications.
   */
  total: Decimal
  /**
   * The N₂O emission from mineral fertilizers, in total and per application (`id`, `value`).
   */
  mineral: { total: Decimal; applications: { id: string; value: Decimal }[] }
  /**
   * The N₂O emission from manure, in total and per application (`id`, `value`).
   */
  manure: { total: Decimal; applications: { id: string; value: Decimal }[] }
  /**
   * The N₂O emission from compost, in total and per application (`id`, `value`).
   */
  compost: { total: Decimal; applications: { id: string; value: Decimal }[] }
  /**
   * The N₂O emission from other fertilizers, such as sewage sludge, in total and per application (`id`, `value`).
   */
  other: { total: Decimal; applications: { id: string; value: Decimal }[] }
}

/**
 * Represents the direct nitrous oxide (N₂O) emission from the nitrogen in the above-ground crop
 * residues left on the field. All values are in kilograms of nitrogen per hectare
 * (kg N / ha, as N₂O-N) and negative.
 */
export type NitrogenEmissionNitrousOxideResidues = {
  /**
   * The N₂O emission from all crop residues left on the field.
   */
  total: Decimal
  /**
   * The N₂O emission per cultivation (`id`, `value`).
   */
  cultivations: { id: string; value: Decimal }[]
}

/**
 * Represents the direct nitrous oxide (N₂O) emission from the mineralisation of peat and peaty
 * soils, in kilograms of nitrogen per hectare (kg N / ha, as N₂O-N) and negative.
 */
export type NitrogenEmissionNitrousOxideSoil = {
  /**
   * The N₂O emission from the mineralisation of the soil.
   */
  total: Decimal
}

/**
 * Represents the direct nitrous oxide (N₂O) emission of a field, calculated according to the Dutch
 * National Emission Model for Agriculture (NEMA).
 *
 * The N₂O emission is part of the nitrogen balance and of `NitrogenEmission.total`. Emissions are in
 * kilograms of nitrogen per hectare (kg N / ha, as N₂O-N) and negative, like the other nitrogen
 * losses. The CO₂-equivalent is in kilograms of CO₂-equivalent per hectare (kg CO₂-eq / ha) and positive.
 */
export type NitrogenEmissionNitrousOxide = {
  /**
   * The total N₂O emission: fertilizers, crop residues and soil.
   */
  total: Decimal
  /**
   * The N₂O emission from fertilizer applications.
   */
  fertilizers: NitrogenEmissionNitrousOxideFertilizers
  /**
   * The N₂O emission from the crop residues left on the field.
   */
  residues: NitrogenEmissionNitrousOxideResidues
  /**
   * The N₂O emission from the mineralisation of peat and peaty soils.
   */
  soil: NitrogenEmissionNitrousOxideSoil
  /**
   * The N₂O emission from the N excreted by grazing animals on the field.
   */
  grazing: NitrogenGrazingTerm
  /**
   * The total N₂O emission expressed as CO₂-equivalent (kg CO₂-eq / ha), positive.
   */
  co2eq: Decimal
}

/**
 * Represents the area-weighted average nitrous oxide (N₂O) emission of a farm.
 * Emissions are in kg N / ha (as N₂O-N) and negative; the CO₂-equivalent is in kg CO₂-eq / ha and positive.
 */
export type NitrogenEmissionNitrousOxideFarm = {
  total: Decimal
  fertilizers: {
    total: Decimal
    mineral: Decimal
    manure: Decimal
    compost: Decimal
    other: Decimal
  }
  residues: Decimal
  soil: Decimal
  grazing: Decimal
  co2eq: Decimal
}

/**
 * Represents the total nitrogen emitted for a field, through ammonia emissions, nitrate leaching and
 * nitrous oxide emission. All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenEmission = {
  total: Decimal
  /**
   * The total amount of nitrogen volatilized as ammonia.
   */
  ammonia: NitrogenEmissionAmmonia
  /**
   * The total amount of nitrogen leached as nitrate.
   */
  nitrate: NitrogenEmissionNitrate
  /**
   * The nitrous oxide (N₂O) emission, included in `total` and in the balance.
   */
  nitrous_oxide: NitrogenEmissionNitrousOxide
}

/**
 * Represents the nitrogen balance for a single field, including supply, removal, and emission.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenBalanceField = {
  /**
   * The unique identifier for the field.
   */
  b_id: string
  /**
   * The overall nitrogen balance for the field.
   */
  balance: Decimal
  /**
   * The total nitrogen supply for the field.
   */
  supply: NitrogenSupply
  /**
   * The total nitrogen removal from the field.
   */
  removal: NitrogenRemoval
  /**
   * The total nitrogen emission from the field.
   */
  emission: NitrogenEmission
  /**
   * The target value for the nitrogen balance for the field
   */
  target: Decimal
  /**
   * What the grazing terms were calculated without; only for a field with grazing input.
   */
  grazing?: NitrogenGrazingInfo
}

/**
 * Represents the result of a nitrogen balance calculation for a single field, which may include an error message.
 */
export type NitrogenBalanceFieldResult = {
  b_id: string
  b_area: number
  balance?: NitrogenBalanceField
  errorMessage?: string
}

/**
 * Represents the total nitrogen balance across all fields.
 * All values are in kilograms of nitrogen per hectare (kg N / ha).
 */
export type NitrogenBalance = {
  /**
   * The overall nitrogen balance across all fields, a sum or average of individual field balances.
   */
  balance: Decimal
  /**
   * The total nitrogen supply across all fields.
   */
  supply: {
    total: Decimal
    deposition: Decimal
    fixation: Decimal
    mineralisation: Decimal
    fertilizers: {
      total: Decimal
      mineral: Decimal
      manure: Decimal
      compost: Decimal
      other: Decimal
    }
    grazing: Decimal
  }
  /**
   * The total nitrogen removal across all fields.
   */
  removal: {
    total: Decimal
    harvests: Decimal
    residues: Decimal
    grazing: Decimal
  }
  /**
   * The total nitrogen emission across all fields.
   */
  emission: {
    total: Decimal
    ammonia: {
      total: Decimal
      fertilizers: NitrogenEmissionAmmoniaFertilizersTotal
      residues: Decimal
      grazing: Decimal
    }
    nitrate: Decimal
    /**
     * The area-weighted average nitrous oxide (N₂O) emission, included in `total` and in the balance.
     */
    nitrous_oxide: NitrogenEmissionNitrousOxideFarm
  }
  /**
   * The average target value for the nitrogen balance for all the fields
   */
  target: Decimal
  /**
   * A detailed breakdown of the nitrogen balance for each individual field.
   */
  fields: NitrogenBalanceFieldResult[]
  /**
   * Indicates if any field calculations failed.
   */
  hasErrors: boolean
  /**
   * A list of error messages for fields that failed to calculate.
   */
  fieldErrorMessages: string[]
}

export type SoilAnalysisPicked = Pick<
  SoilAnalysis,
  | "a_c_of" // g C / kg
  | "a_cn_fr" // -
  | "a_density_sa" // g / cm^3
  | "a_n_rt" // mg N / kg
  | "a_som_loi" // %
  | "b_soiltype_agr"
  | "b_gwl_class"
>

/**
 * Represents the structure of fields with related entities for nitrogen balance calculation
 */
export type FieldInput = {
  field: Pick<Field, "b_id" | "b_centroid" | "b_area" | "b_start" | "b_end" | "b_bufferstrip">
  cultivations: Pick<
    Cultivation,
    | "b_lu"
    | "b_lu_start"
    | "b_lu_end"
    | "b_lu_catalogue"
    | "m_cropresidue"
    | "b_lu_name"
    | "b_lu_croprotation"
  >[]
  harvests: Harvest[]
  /**
   * The current soil data of the field, as returned by `getCurrentSoilData` in fdm-core: the
   * current value per soil parameter. Uses `a_c_of`, `a_cn_fr`, `a_density_sa`, `a_n_rt`,
   * `a_som_loi`, `b_soiltype_agr` and `b_gwl_class`; missing values are estimated where possible.
   */
  currentSoilData: CurrentSoilData
  fertilizerApplications: BaseFertilizerApplication[]
  depositionSupply?: NitrogenSupplyDeposition
  /**
   * The grazings on the field with their herds and the current date, as collected by the input
   * collection. Leave it out for a field without grazing.
   */
  grazing?: FieldGrazingInput
}

/**
 * Represents cultivation details, specifically the cultivation catalogue identifier.
 */
export type CultivationDetail = Pick<
  CultivationCatalogue,
  | "b_lu_catalogue"
  | "b_lu_croprotation"
  | "b_lu_yield" // kg / ha
  | "b_lu_hi"
  | "b_lu_n_harvestable" // g N /kg
  | "b_lu_n_residue" // g N /kg
  | "b_n_fixation" // kg N / ha
>

/**
 * Represents fertilizer details needed for nitrogen balance calculation.
 */
export type FertilizerDetail = Pick<
  Fertilizer,
  | "p_id_catalogue"
  | "p_n_rt" // Total nitrogen content (g N / kg fertilizer)
  | "p_no3_rt" // Nitrate content (g N / kg fertilizer)
  | "p_nh4_rt" // Ammonium content (g N / kg fertilizer)
  | "p_s_rt" // Sulfur content (g SO3 / kg fertilizer)
  | "p_ef_nh3" // Ammonia emission factor
  | "p_type"
  // | "p_inhibitor" // TODO: implement inhibitor types
> &
  Partial<Pick<Fertilizer, "p_n_wc" | "p_type_rvo">> // Nitrogen working coefficient (-), used with `useEffectiveNitrogen`; RVO fertilizer type, used for the N₂O emission of sewage sludge

/**
 * Represents the overall input structure required for nitrogen balance calculation for an entire farm.
 */
export type NitrogenBalanceInput = {
  fields: FieldInput[]
  fertilizerDetails: FertilizerDetail[]
  cultivationDetails: CultivationDetail[]
  timeFrame: {
    start: Date
    end: Date
  }
  /**
   * When `true`, the nitrogen supply by fertilizers is calculated with effective nitrogen
   * (`p_n_rt * p_n_wc`) instead of total nitrogen (`p_n_rt`), and the soil mineralization with the
   * MINIP model. Nitrate leaching is still based on the surplus of the balance with total nitrogen.
   * Defaults to `false`.
   */
  useEffectiveNitrogen?: boolean
}

/**
 * Represents the input structure required for nitrogen balance calculation for a single field.
 */
export type NitrogenBalanceFieldInput = {
  fieldInput: FieldInput
  fertilizerDetails: FertilizerDetail[]
  cultivationDetails: CultivationDetail[]
  timeFrame: {
    start: Date
    end: Date
  }
  /**
   * When `true`, the nitrogen supply by fertilizers is calculated with effective nitrogen
   * (`p_n_rt * p_n_wc`) instead of total nitrogen (`p_n_rt`), and the soil mineralization with the
   * MINIP model. Nitrate leaching is still based on the surplus of the balance with total nitrogen.
   * Defaults to `false`.
   */
  useEffectiveNitrogen?: boolean
}

// Numeric version of NitrogenGrazingTerm
export type NitrogenGrazingTermNumeric = {
  total: number
  planned: number
  grazings: { id: string; value: number; planned: number }[]
}

// Numeric version of NitrogenSupplyFertilizers
export type NitrogenSupplyFertilizersNumeric = {
  total: number
  mineral: {
    total: number
    applications: { id: string; value: number }[]
  }
  manure: {
    total: number
    applications: { id: string; value: number }[]
  }
  compost: {
    total: number
    applications: { id: string; value: number }[]
  }
  other: {
    total: number
    applications: { id: string; value: number }[]
  }
}

// Numeric version of NitrogenSupplyFixation
export type NitrogenSupplyFixationNumeric = {
  total: number
  cultivations: { id: string; value: number }[]
}

// Numeric version of NitrogenSupplyMineralization
export type NitrogenSupplyMineralizationNumeric = {
  total: number
}

// Numeric version of NitrogenSupply
export type NitrogenSupplyNumeric = {
  total: number
  fertilizers: NitrogenSupplyFertilizersNumeric
  fixation: NitrogenSupplyFixationNumeric
  deposition: { total: number }
  mineralisation: NitrogenSupplyMineralizationNumeric
  grazing: NitrogenGrazingTermNumeric
}

// Numeric version of NitrogenRemovalHarvests
export type NitrogenRemovalHarvestsNumeric = {
  total: number
  harvests: { id: string; value: number }[]
}

// Numeric version of NitrogenRemovalResidues
export type NitrogenRemovalResiduesNumeric = {
  total: number
  cultivations: { id: string; value: number }[]
}

// Numeric version of NitrogenRemoval
export type NitrogenRemovalNumeric = {
  total: number
  harvests: NitrogenRemovalHarvestsNumeric
  residues: NitrogenRemovalResiduesNumeric
  grazing: NitrogenGrazingTermNumeric
}

// Numeric version of NitrogenEmissionAmmoniaFertilizers
export type NitrogenEmissionAmmoniaFertilizersNumeric = {
  total: number
  mineral: {
    total: number
    applications: { id: string; value: number }[]
  }
  manure: {
    total: number
    applications: { id: string; value: number }[]
  }
  compost: {
    total: number
    applications: { id: string; value: number }[]
  }
  other: {
    total: number
    applications: { id: string; value: number }[]
  }
}

// Numeric version of NitrogenEmissionAmmoniaResidues
export type NitrogenEmissionAmmoniaResiduesNumeric = {
  total: number
  cultivations: { id: string; value: number }[]
}

// Numeric version of NitrogenEmissionAmmonia
export type NitrogenEmissionAmmoniaNumeric = {
  total: number
  fertilizers: NitrogenEmissionAmmoniaFertilizersNumeric
  residues: NitrogenEmissionAmmoniaResiduesNumeric
  grazing: NitrogenGrazingTermNumeric
}

// Numeric version of NitrogenEmissionNitrousOxide
export type NitrogenEmissionNitrousOxideNumeric = {
  total: number
  fertilizers: {
    total: number
    mineral: { total: number; applications: { id: string; value: number }[] }
    manure: { total: number; applications: { id: string; value: number }[] }
    compost: { total: number; applications: { id: string; value: number }[] }
    other: { total: number; applications: { id: string; value: number }[] }
  }
  residues: { total: number; cultivations: { id: string; value: number }[] }
  soil: { total: number }
  grazing: NitrogenGrazingTermNumeric
  co2eq: number
}

// Numeric version of NitrogenEmissionNitrousOxideFarm
export type NitrogenEmissionNitrousOxideFarmNumeric = {
  total: number
  fertilizers: {
    total: number
    mineral: number
    manure: number
    compost: number
    other: number
  }
  residues: number
  soil: number
  grazing: number
  co2eq: number
}

// Numeric version of NitrogenEmission
export type NitrogenEmissionNumeric = {
  total: number
  ammonia: NitrogenEmissionAmmoniaNumeric
  nitrate: { total: number }
  nitrous_oxide: NitrogenEmissionNitrousOxideNumeric
}

// Numeric version of NitrogenBalanceField
export type NitrogenBalanceFieldNumeric = {
  b_id: string
  balance: number
  supply: NitrogenSupplyNumeric
  removal: NitrogenRemovalNumeric
  target: number
  emission: NitrogenEmissionNumeric
  grazing?: NitrogenGrazingInfo
}

/**
 * Represents the numeric version of NitrogenBalanceFieldResult.
 */
export type NitrogenBalanceFieldResultNumeric = {
  b_id: string
  b_area: number
  b_bufferstrip: boolean
  balance?: NitrogenBalanceFieldNumeric
  errorMessage?: string
}

// Numeric version of NitrogenBalance
export type NitrogenBalanceNumeric = {
  balance: number
  supply: {
    total: number
    deposition: number
    fixation: number
    mineralisation: number
    fertilizers: {
      total: number
      mineral: number
      manure: number
      compost: number
      other: number
    }
    grazing: number
  }
  removal: {
    total: number
    harvests: number
    residues: number
    grazing: number
  }
  emission: {
    total: number
    ammonia: {
      total: number
      fertilizers: {
        total: number
        mineral: number
        manure: number
        compost: number
        other: number
      }
      residues: number
      grazing: number
    }
    nitrate: number
    nitrous_oxide: NitrogenEmissionNitrousOxideFarmNumeric
  }
  target: number
  fields: NitrogenBalanceFieldResultNumeric[]
  hasErrors: boolean
  fieldErrorMessages: string[]
  errorMessage?: string
}
