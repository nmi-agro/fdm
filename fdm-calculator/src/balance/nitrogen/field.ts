import Decimal from "decimal.js"
import type {
  FertilizerDetail,
  NitrogenBalanceFieldInput,
  NitrogenBalanceFieldNumeric,
  NitrogenBalanceFieldResultNumeric,
  NitrogenBalanceNumeric,
  NitrogenEmissionNitrousOxideFarmNumeric,
  NitrogenEmissionNitrousOxideNumeric,
  SoilAnalysisPicked,
} from "./types"
import { convertDecimalToNumberRecursive } from "../shared/conversion"
import { farmDay } from "../shared/grazing/index"
import { resolveSoilParameters } from "../shared/soil"
import { calculateNitrogenEmission } from "./emission"
import { calculateNitrogenEmissionViaNitrate } from "./emission/nitrate"
import { createEmptyNitrousOxideEmission } from "./emission/nitrous-oxide"
import { convertNitrousOxideToCo2Equivalent } from "./emission/nitrous-oxide/conversion"
import { calculateNitrogenGrazing } from "./grazing"
import { calculateNitrogenRemoval } from "./removal"
import { calculateNitrogenSupply } from "./supply"
import { calculateTargetForNitrogenBalance } from "./target"

// Number of decimals of the N₂O emission in the farm results
const NITROUS_OXIDE_DECIMALS = 1
// The field results keep more decimals, so that the farm average is not built from rounded values
const NITROUS_OXIDE_DECIMALS_FIELD = 3

/**
 * Sums the ammonia, nitrate and N₂O emission as they appear in the results, so that the total
 * emission equals the sum of its parts: ammonia and nitrate as whole numbers, N₂O rounded to one
 * decimal.
 *
 * @param ammonia - The ammonia emission, rounded to a whole number (kg N / ha).
 * @param nitrate - The nitrate leaching, rounded to a whole number (kg N / ha).
 * @param nitrousOxide - The N₂O emission (kg N / ha, as N₂O-N).
 * @returns The total emission (kg N / ha), with at most one decimal.
 */
function sumRoundedEmission(ammonia: number, nitrate: number, nitrousOxide: number): number {
  return new Decimal(ammonia)
    .add(nitrate)
    .add(new Decimal(nitrousOxide).toDecimalPlaces(NITROUS_OXIDE_DECIMALS))
    .toNumber()
}

/**
 * Calculates the nitrogen balance for a single field, considering nitrogen supply, removal, and emission.
 *
 * This function performs a detailed calculation of the nitrogen balance for a single field,
 * taking into account various sources of nitrogen supply (e.g., fertilizers, mineralization),
 * nitrogen removal (e.g., harvest, crop residues), and nitrogen losses through emission.
 *
 * The calculation relies on detailed input parameters, including:
 *   - field characteristics
 *   - cultivation details
 *   - harvest yields and nitrogen content
 *   - fertilizer applications and their nitrogen contributions
 *   - soil analysis data
 *
 * The calculation is pure and has no dependencies on the database, so it can also be used in the
 * browser through `@nmi-agro/fdm-calculator/browser`, for example to preview the effect of an
 * application that has not been saved yet.
 *
 * @param nitrogenBalanceInput - The input data for the nitrogen balance calculation for a single field.
 * @returns The calculated nitrogen balance for the field.
 */
export function calculateNitrogenBalanceField(
  nitrogenBalanceInput: NitrogenBalanceFieldInput,
): NitrogenBalanceFieldNumeric {
  const { fieldInput, fertilizerDetails, cultivationDetails, timeFrame, useEffectiveNitrogen } =
    nitrogenBalanceInput

  // Get the details of the field
  const {
    field,
    harvests,
    cultivations,
    currentSoilData,
    fertilizerApplications,
    depositionSupply,
  } = fieldInput

  if (!timeFrame.start || !timeFrame.end) {
    throw new Error("Timeframe start and end dates must be provided.")
  }

  if (field.b_bufferstrip) {
    return {
      b_id: field.b_id,
      balance: 0,
      supply: {
        total: 0,
        fertilizers: {
          total: 0,
          mineral: { total: 0, applications: [] },
          manure: { total: 0, applications: [] },
          compost: { total: 0, applications: [] },
          other: { total: 0, applications: [] },
        },
        fixation: { total: 0, cultivations: [] },
        deposition: { total: 0 },
        mineralisation: { total: 0 },
        grazing: { total: 0, planned: 0, grazings: [] },
      },
      removal: {
        total: 0,
        harvests: { total: 0, harvests: [] },
        residues: { total: 0, cultivations: [] },
        grazing: { total: 0, planned: 0, grazings: [] },
      },
      emission: {
        total: 0,
        ammonia: {
          total: 0,
          fertilizers: {
            total: 0,
            mineral: { total: 0, applications: [] },
            manure: { total: 0, applications: [] },
            compost: { total: 0, applications: [] },
            other: { total: 0, applications: [] },
          },
          residues: { total: 0, cultivations: [] },
          grazing: { total: 0, planned: 0, grazings: [] },
        },
        nitrate: { total: 0 },
        nitrous_oxide: convertDecimalToNumberRecursive(
          createEmptyNitrousOxideEmission(),
          NITROUS_OXIDE_DECIMALS_FIELD,
        ) as NitrogenEmissionNitrousOxideNumeric,
      },
      target: 0,
    }
  }

  const fertilizerDetailsMap = new Map<string, FertilizerDetail>(
    fertilizerDetails.map((detail) => [detail.p_id_catalogue, detail]),
  )
  const cultivationDetailsMap = new Map(
    cultivationDetails.map((detail) => [detail.b_lu_catalogue, detail]),
  )

  // Read the soil parameters from the current soil data
  const soilAnalysis = resolveSoilParameters<SoilAnalysisPicked>(
    currentSoilData,
    ["b_soiltype_agr", "a_n_rt", "a_c_of", "a_cn_fr", "a_density_sa", "a_som_loi", "b_gwl_class"],
    true,
  )

  // Use a field-local timeframe (intersection with input timeframe)
  const timeFrameStartTime = timeFrame.start.getTime()
  const timeFrameEndTime = timeFrame.end.getTime()

  const fieldStartTime = field.b_start ? field.b_start.getTime() : Number.NEGATIVE_INFINITY
  const fieldEndTime = field.b_end ? field.b_end.getTime() : Number.POSITIVE_INFINITY

  const timeFrameField = {
    start: new Date(Math.max(fieldStartTime, timeFrameStartTime)),
    end: new Date(Math.min(fieldEndTime, timeFrameEndTime)),
  }
  // Keep the field period before normalization, so that the N₂O emission of organic soils can
  // tell a period without overlap (end before start) from a one-day period
  const fieldPeriod = { start: timeFrameField.start, end: timeFrameField.end }
  // Normalize: ensure start <= end
  if (timeFrameField.end.getTime() < timeFrameField.start.getTime()) {
    // Clamp to an empty interval at the boundary to signal “no overlap”
    timeFrameField.end = timeFrameField.start
  }

  // Calculate the amount of Nitrogen supplied
  const supply = calculateNitrogenSupply(
    cultivations,
    fertilizerApplications,
    soilAnalysis,
    cultivationDetailsMap,
    fertilizerDetailsMap,
    depositionSupply,
    timeFrameField,
    useEffectiveNitrogen,
  )

  // Calculate the amount of Nitrogen removed
  const removal = calculateNitrogenRemoval(cultivations, harvests, cultivationDetailsMap)

  // Calculate the amount of Nitrogen that is emitted as ammonia and as nitrous oxide (N₂O)
  const emission = calculateNitrogenEmission(
    cultivations,
    harvests,
    fertilizerApplications,
    cultivationDetailsMap,
    fertilizerDetailsMap,
    soilAnalysis,
    fieldPeriod,
  )

  // Add the grazing terms: N excreted on the field, N removed with the grass eaten, and the NH₃ and
  // N₂O emission from urine and dung on pasture. A field without overlap with the timeframe gets
  // none: its clamped period would still count as one grazing day. The overlap is checked per Dutch
  // calendar day, as the grazing calculation counts these days: bounds on the same day overlap
  const fieldOverlapsTimeFrame = farmDay(fieldPeriod.end) >= farmDay(fieldPeriod.start)
  const grazing = fieldOverlapsTimeFrame
    ? calculateNitrogenGrazing(
        fieldInput,
        cultivationDetailsMap,
        timeFrameField,
        useEffectiveNitrogen,
      )
    : null
  if (grazing) {
    supply.grazing = grazing.supply
    supply.total = supply.total.add(grazing.supply.total)
    removal.grazing = grazing.removal
    removal.total = removal.total.add(grazing.removal.total)
    emission.ammonia.grazing = grazing.ammonia
    emission.ammonia.total = emission.ammonia.total.add(grazing.ammonia.total)
    emission.nitrous_oxide.grazing = grazing.nitrousOxide
    emission.nitrous_oxide.total = emission.nitrous_oxide.total.add(grazing.nitrousOxide.total)
    emission.nitrous_oxide.co2eq = convertNitrousOxideToCo2Equivalent(emission.nitrous_oxide.total)
    emission.total = emission.total.add(grazing.ammonia.total).add(grazing.nitrousOxide.total)
  }

  // Calculate the balance: supply, removal and the emission as ammonia and N₂O
  const gaseousEmission = emission.ammonia.total.add(emission.nitrous_oxide.total)
  const balance = supply.total.add(removal.total).add(gaseousEmission)

  // Nitrate leaching is always based on the surplus of the balance with total nitrogen, so that it
  // is the same for the balance with total and with effective nitrogen (same applied products)
  const balanceTotalNitrogen = useEffectiveNitrogen
    ? calculateNitrogenSupply(
        cultivations,
        fertilizerApplications,
        soilAnalysis,
        cultivationDetailsMap,
        fertilizerDetailsMap,
        depositionSupply,
        timeFrameField,
        false,
      )
        // The supply by grazing as total nitrogen
        .total.add(grazing?.supplyTotalNitrogen ?? 0)
        .add(removal.total)
        .add(gaseousEmission)
    : balance

  // Calculate the Nitrogen Emssion via Nitrate as the surplus of nitrogen balance that is leached out
  const nitrateEmission = calculateNitrogenEmissionViaNitrate(
    balanceTotalNitrogen,
    cultivations,
    soilAnalysis,
    cultivationDetailsMap,
  )
  emission.nitrate = nitrateEmission
  emission.total = emission.total.add(nitrateEmission.total)

  // Calculate the target for the Nitrogen balance
  const target = calculateTargetForNitrogenBalance(
    cultivations,
    soilAnalysis,
    cultivationDetailsMap,
    timeFrameField,
  )

  const balanceNumeric = convertDecimalToNumberRecursive({
    b_id: field.b_id,
    balance: balance,
    supply: supply,
    removal: removal,
    emission: emission,
    target: target,
    ...(grazing ? { grazing: grazing.info } : {}),
  }) as NitrogenBalanceFieldNumeric
  // The N₂O emission is small, so it keeps decimals instead of being rounded to a whole number
  balanceNumeric.emission.nitrous_oxide = convertDecimalToNumberRecursive(
    emission.nitrous_oxide,
    NITROUS_OXIDE_DECIMALS_FIELD,
  ) as NitrogenEmissionNitrousOxideNumeric
  balanceNumeric.emission.total = sumRoundedEmission(
    balanceNumeric.emission.ammonia.total,
    balanceNumeric.emission.nitrate.total,
    balanceNumeric.emission.nitrous_oxide.total,
  )

  return balanceNumeric
}

/**
 * Aggregates nitrogen balances from individual fields to the farm level.
 *
 * This function takes an array of nitrogen balance results for individual fields and aggregates
 * them to provide an overall nitrogen balance for the entire farm. It calculates weighted
 * averages of nitrogen supply, removal, and emission based on the area of each field.
 *
 * The function returns a comprehensive nitrogen balance for the farm, including total supply,
 * removal, emission, and the overall balance.
 * @param fieldsWithBalanceResults - An array of nitrogen balance results for individual fields, potentially including errors.
 * @param hasErrors - Indicates if any field calculations failed.
 * @param fieldErrorMessages - A list of error messages for fields that failed to calculate.
 * @returns The aggregated nitrogen balance for the farm.
 */
export function calculateNitrogenBalancesFieldToFarm(
  fieldsWithBalanceResults: NitrogenBalanceFieldResultNumeric[],
  hasErrors: boolean,
  fieldErrorMessages: string[],
): NitrogenBalanceNumeric {
  // Filter out fields that have errors for aggregation
  // Also filter out buffer strips as they should be ignored in the farm-level aggregation
  const successfulFieldBalances = fieldsWithBalanceResults.filter(
    (result) => result.balance !== undefined && !result.b_bufferstrip,
  ) as (NitrogenBalanceFieldResultNumeric & {
    balance: NitrogenBalanceFieldNumeric
  })[]

  // Calculate total weighted supply, removal, and emission across the farm
  const fertilizerTypes = ["mineral", "manure", "compost", "other"] as const
  let totalFarmSupply = new Decimal(0)
  let totalFarmSupplyDeposition = new Decimal(0)
  let totalFarmSupplyFixation = new Decimal(0)
  let totalFarmSupplyMineralization = new Decimal(0)
  const totalFarmSupplyFertilizers = Object.fromEntries(
    fertilizerTypes.reduce(
      (arr, key) => {
        arr.push([key, new Decimal(0)])
        return arr
      },
      [] as [(typeof fertilizerTypes)[number], Decimal][],
    ),
  ) as Record<(typeof fertilizerTypes)[number], Decimal>
  let totalFarmRemoval = new Decimal(0)
  let totalFarmRemovalHarvest = new Decimal(0)
  let totalFarmRemovalResidue = new Decimal(0)
  let totalFarmSupplyGrazing = new Decimal(0)
  let totalFarmRemovalGrazing = new Decimal(0)
  let totalFarmEmissionAmmoniaGrazing = new Decimal(0)
  let totalFarmEmissionNitrousOxideGrazing = new Decimal(0)

  let totalFarmEmissionAmmonia = new Decimal(0)
  let totalFarmEmissionAmmoniaFertilizer = new Decimal(0)
  const ammoniaByFertilizerType = Object.fromEntries(
    fertilizerTypes.reduce(
      (arr, key) => {
        arr.push([key, new Decimal(0)])
        return arr
      },
      [] as [(typeof fertilizerTypes)[number], Decimal][],
    ),
  ) as Record<(typeof fertilizerTypes)[number], Decimal>
  let totalFarmEmissionAmmoniaResidue = new Decimal(0)
  let totalFarmEmissionNitrate = new Decimal(0)
  let totalFarmEmissionNitrousOxide = new Decimal(0)
  let totalFarmEmissionNitrousOxideFertilizer = new Decimal(0)
  const nitrousOxideByFertilizerType = Object.fromEntries(
    fertilizerTypes.map((key) => [key, new Decimal(0)]),
  ) as Record<(typeof fertilizerTypes)[number], Decimal>
  let totalFarmEmissionNitrousOxideResidue = new Decimal(0)
  let totalFarmEmissionNitrousOxideSoil = new Decimal(0)
  let totalFarmEmissionNitrousOxideCo2eq = new Decimal(0)
  let totalFarmTarget = new Decimal(0)
  let totalFarmArea = new Decimal(0)

  for (const fieldResult of successfulFieldBalances) {
    const fieldArea = new Decimal(fieldResult.b_area ?? 0)
    totalFarmArea = totalFarmArea.add(fieldArea)

    totalFarmSupply = totalFarmSupply.add(
      new Decimal(fieldResult.balance.supply.total).times(fieldArea),
    )
    totalFarmSupplyDeposition = totalFarmSupplyDeposition.add(
      new Decimal(fieldResult.balance.supply.deposition.total).times(fieldArea),
    )
    totalFarmSupplyFixation = totalFarmSupplyFixation.add(
      new Decimal(fieldResult.balance.supply.fixation.total).times(fieldArea),
    )
    totalFarmSupplyMineralization = totalFarmSupplyMineralization.add(
      new Decimal(fieldResult.balance.supply.mineralisation.total).times(fieldArea),
    )
    for (const fertilizerType of fertilizerTypes) {
      totalFarmSupplyFertilizers[fertilizerType] = totalFarmSupplyFertilizers[fertilizerType].add(
        new Decimal(fieldResult.balance.supply.fertilizers[fertilizerType].total).times(fieldArea),
      )
    }

    // Field results that were built without grazing terms count as 0
    totalFarmSupplyGrazing = totalFarmSupplyGrazing.add(
      new Decimal(fieldResult.balance.supply.grazing?.total ?? 0).times(fieldArea),
    )
    totalFarmRemoval = totalFarmRemoval.add(
      new Decimal(fieldResult.balance.removal.total).times(fieldArea),
    )
    totalFarmRemovalGrazing = totalFarmRemovalGrazing.add(
      new Decimal(fieldResult.balance.removal.grazing?.total ?? 0).times(fieldArea),
    )
    totalFarmEmissionAmmoniaGrazing = totalFarmEmissionAmmoniaGrazing.add(
      new Decimal(fieldResult.balance.emission.ammonia.grazing?.total ?? 0).times(fieldArea),
    )
    totalFarmRemovalHarvest = totalFarmRemovalHarvest.add(
      new Decimal(fieldResult.balance.removal.harvests.total).times(fieldArea),
    )
    totalFarmRemovalResidue = totalFarmRemovalResidue.add(
      new Decimal(fieldResult.balance.removal.residues.total).times(fieldArea),
    )
    totalFarmEmissionAmmonia = totalFarmEmissionAmmonia.add(
      new Decimal(fieldResult.balance.emission.ammonia.total).times(fieldArea),
    )

    for (const fertilizerType of fertilizerTypes) {
      const fieldTotal = new Decimal(
        fieldResult.balance.emission.ammonia.fertilizers[fertilizerType].total,
      ).times(fieldArea)
      ammoniaByFertilizerType[fertilizerType] =
        ammoniaByFertilizerType[fertilizerType].add(fieldTotal)
      totalFarmEmissionAmmoniaFertilizer = totalFarmEmissionAmmoniaFertilizer.add(fieldTotal)
    }

    totalFarmEmissionAmmoniaResidue = totalFarmEmissionAmmoniaResidue.add(
      new Decimal(fieldResult.balance.emission.ammonia.residues.total).times(fieldArea),
    )

    totalFarmEmissionNitrate = totalFarmEmissionNitrate.add(
      new Decimal(fieldResult.balance.emission.nitrate.total).times(fieldArea),
    )

    const nitrousOxide = fieldResult.balance.emission.nitrous_oxide
    totalFarmEmissionNitrousOxide = totalFarmEmissionNitrousOxide.add(
      new Decimal(nitrousOxide.total).times(fieldArea),
    )
    for (const fertilizerType of fertilizerTypes) {
      const fieldTotal = new Decimal(nitrousOxide.fertilizers[fertilizerType].total).times(
        fieldArea,
      )
      nitrousOxideByFertilizerType[fertilizerType] =
        nitrousOxideByFertilizerType[fertilizerType].add(fieldTotal)
      totalFarmEmissionNitrousOxideFertilizer =
        totalFarmEmissionNitrousOxideFertilizer.add(fieldTotal)
    }
    totalFarmEmissionNitrousOxideResidue = totalFarmEmissionNitrousOxideResidue.add(
      new Decimal(nitrousOxide.residues.total).times(fieldArea),
    )
    totalFarmEmissionNitrousOxideSoil = totalFarmEmissionNitrousOxideSoil.add(
      new Decimal(nitrousOxide.soil.total).times(fieldArea),
    )
    totalFarmEmissionNitrousOxideGrazing = totalFarmEmissionNitrousOxideGrazing.add(
      new Decimal(nitrousOxide.grazing?.total ?? 0).times(fieldArea),
    )
    // The CO₂-equivalents of the fields are averaged, so that small field emissions still count
    totalFarmEmissionNitrousOxideCo2eq = totalFarmEmissionNitrousOxideCo2eq.add(
      new Decimal(nitrousOxide.co2eq).times(fieldArea),
    )

    totalFarmTarget = totalFarmTarget.add(new Decimal(fieldResult.balance.target).times(fieldArea))
  }

  // Calculate average values per hectare for the farm, only considering the area of successfully calculated fields
  const avgFarmSupply = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmSupply.dividedBy(totalFarmArea)
  const avgFarmSupplyDeposition = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmSupplyDeposition.dividedBy(totalFarmArea)
  const avgFarmSupplyFixation = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmSupplyFixation.dividedBy(totalFarmArea)
  const avgFarmSupplyMineralization = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmSupplyMineralization.dividedBy(totalFarmArea)
  let totalFarmSupplyFertilizersTotal = new Decimal(0)
  for (const fertilizerType of fertilizerTypes) {
    const value = totalFarmSupplyFertilizers[fertilizerType]
    totalFarmSupplyFertilizers[fertilizerType] = totalFarmArea.isZero()
      ? new Decimal(0)
      : value.dividedBy(totalFarmArea)
    totalFarmSupplyFertilizersTotal = totalFarmSupplyFertilizersTotal.add(value)
  }
  totalFarmSupplyFertilizersTotal = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmSupplyFertilizersTotal.dividedBy(totalFarmArea)
  const avgFarmRemoval = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmRemoval.dividedBy(totalFarmArea)
  const avgFarmRemovalHarvest = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmRemovalHarvest.dividedBy(totalFarmArea)
  const avgFarmRemovalResidue = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmRemovalResidue.dividedBy(totalFarmArea)
  const avgFarmEmissionAmmonia = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmEmissionAmmonia.dividedBy(totalFarmArea)
  const avgFarmEmissionAmmoniaFertilizer = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmEmissionAmmoniaFertilizer.dividedBy(totalFarmArea)
  const avgFarmEmissionAmmoniaResidue = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmEmissionAmmoniaResidue.dividedBy(totalFarmArea)
  const avgFarmEmissionNitrate = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmEmissionNitrate.dividedBy(totalFarmArea)
  const avgFarmTarget = totalFarmArea.isZero()
    ? new Decimal(0)
    : totalFarmTarget.dividedBy(totalFarmArea)
  for (const fertilizerType of fertilizerTypes) {
    ammoniaByFertilizerType[fertilizerType] = totalFarmArea.isZero()
      ? new Decimal(0)
      : ammoniaByFertilizerType[fertilizerType].dividedBy(totalFarmArea)
    nitrousOxideByFertilizerType[fertilizerType] = totalFarmArea.isZero()
      ? new Decimal(0)
      : nitrousOxideByFertilizerType[fertilizerType].dividedBy(totalFarmArea)
  }
  const average = (value: Decimal) =>
    totalFarmArea.isZero() ? new Decimal(0) : value.dividedBy(totalFarmArea)
  const avgFarmEmissionNitrousOxide = {
    total: average(totalFarmEmissionNitrousOxide),
    fertilizers: {
      total: average(totalFarmEmissionNitrousOxideFertilizer),
      ...nitrousOxideByFertilizerType,
    },
    residues: average(totalFarmEmissionNitrousOxideResidue),
    soil: average(totalFarmEmissionNitrousOxideSoil),
    grazing: average(totalFarmEmissionNitrousOxideGrazing),
    co2eq: average(totalFarmEmissionNitrousOxideCo2eq),
  }

  // Calculate the average balance at farm level (Supply + Removal + Ammonia and N₂O Emission)
  const avgFarmBalance = avgFarmSupply
    .add(avgFarmRemoval)
    .add(avgFarmEmissionAmmonia)
    .add(avgFarmEmissionNitrousOxide.total)

  // Return the farm with average balances per hectare. The total emission is added after
  // rounding, as the sum of its rounded parts.
  const farmWithBalance = {
    balance: avgFarmBalance,
    supply: {
      total: avgFarmSupply,
      deposition: avgFarmSupplyDeposition,
      fixation: avgFarmSupplyFixation,
      mineralisation: avgFarmSupplyMineralization,
      fertilizers: {
        ...totalFarmSupplyFertilizers,
        total: totalFarmSupplyFertilizersTotal,
      },
      grazing: average(totalFarmSupplyGrazing),
    },
    removal: {
      total: avgFarmRemoval,
      harvests: avgFarmRemovalHarvest,
      residues: avgFarmRemovalResidue,
      grazing: average(totalFarmRemovalGrazing),
    },
    emission: {
      ammonia: {
        total: avgFarmEmissionAmmonia,
        residues: avgFarmEmissionAmmoniaResidue,
        grazing: average(totalFarmEmissionAmmoniaGrazing),
        fertilizers: {
          total: avgFarmEmissionAmmoniaFertilizer,
          ...ammoniaByFertilizerType,
        },
      },
      nitrate: avgFarmEmissionNitrate,
      nitrous_oxide: avgFarmEmissionNitrousOxide,
    },
    target: avgFarmTarget,
    fields: fieldsWithBalanceResults,
    hasErrors:
      hasErrors ||
      fieldsWithBalanceResults.filter((result) => !result.b_bufferstrip).length !==
        successfulFieldBalances.length,
    fieldErrorMessages: fieldErrorMessages,
  }

  const farmWithBalanceNumeric = convertDecimalToNumberRecursive(
    farmWithBalance,
  ) as NitrogenBalanceNumeric
  // The N₂O emission is small, so it is rounded to one decimal instead of a whole number
  farmWithBalanceNumeric.emission.nitrous_oxide = convertDecimalToNumberRecursive(
    avgFarmEmissionNitrousOxide,
    NITROUS_OXIDE_DECIMALS,
  ) as NitrogenEmissionNitrousOxideFarmNumeric
  farmWithBalanceNumeric.emission.total = sumRoundedEmission(
    farmWithBalanceNumeric.emission.ammonia.total,
    farmWithBalanceNumeric.emission.nitrate,
    farmWithBalanceNumeric.emission.nitrous_oxide.total,
  )
  return farmWithBalanceNumeric
}
