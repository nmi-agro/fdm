import type {
  Cultivation,
  CurrentSoilData,
  FdmType,
  FertilizerApplication,
  Field,
  fdmSchema,
  Harvest,
  PrincipalId,
  Timeframe,
} from "@nmi-agro/fdm-core"
import {
  getCultivations,
  getCultivationsForFarm,
  getCultivationsForFarms,
  getCultivationsFromCatalogue,
  getCurrentSoilData,
  getCurrentSoilDataForFarm,
  getCurrentSoilDataForFarms,
  getFertilizerApplications,
  getFertilizerApplicationsForFarm,
  getFertilizerApplicationsForFarms,
  getFertilizersFromCatalogue,
  getField,
  getFields,
  getFieldsForFarms,
  getHarvestsForFarm,
  getHarvestsForFarms,
} from "@nmi-agro/fdm-core"
import Decimal from "decimal.js"
import type { FieldInput, NitrogenBalanceInput } from "./types"
import { getFdmPublicDataUrl } from "../../shared/public-data-url"
import { collectCataloguesForFarms, selectCatalogueDetailsForFarm } from "../shared/catalogues"
import { handleInputCollectionError } from "../shared/errors"
import {
  collectGrazingInputForFarm,
  collectGrazingInputForFarms,
  type FarmGrazingInput,
  type GrazingInputOptions,
  grazingFrame,
  selectGrazingInputForField,
} from "../shared/grazing/input"
import { collectPerFarmOnFailure } from "../shared/per-farm"
import { calculateAllFieldsNitrogenSupplyByDeposition } from "./supply/deposition"

type FieldInputWithoutDeposition = Omit<FieldInput, "depositionSupply">

/**
 * Collects field-specific input data from a FDM instance for calculating the nitrogen balance.
 *
 * This function orchestrates the retrieval of data related to fields, cultivations,
 * harvests, soil analyses, fertilizer applications within a specified farm and timeframe. It
 * fetches data from the FDM database and structures it into an array of `FieldInput` objects.
 * A complete NitrogenBalanceInput object can be built by collecting the cultivationDetails and
 * fertilizerDetails separately, then combining them in a new object along with the array
 * returned from this function, ending up with a `NitrogenBalanceInput` object.
 *
 * Soil data is not limited to the timeframe: for each soil parameter the most recent value sampled
 * up to `timeframe.end` is used, also when it was sampled before `timeframe.start`.
 *
 * The grazings of the farm that overlap the timeframe are collected with their herds and number of
 * animals over time, and added as `grazing` to the input of each field that was grazed.
 *
 * @param fdm - The FDM instance for database interaction.
 * @param principal_id - The ID of the principal (user or service) initiating the data collection.
 * @param b_id_farm - The ID of the farm for which to collect the nitrogen balance input.
 * @param timeframe - The timeframe for which to collect the data.
 * @param b_id - Optional. If provided, the data collection will be limited to this specific field ID. Otherwise, data for all fields in the farm will be collected.
 * @param sharedGrazing - Optional grazing input collected by `collectGrazingInputForBalances`; without it, the grazing input is collected here.
 * @returns A promise that resolves with an array of `FieldInput` objects containing only the field-specific input data.
 * @throws {Error} - Throws an error if data collection or processing fails.
 *
 * @alpha
 */
async function collectInputForNitrogenBalanceForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"],
  timeframe: Timeframe,
  b_id?: fdmSchema.fieldsTypeSelect["b_id"],
  sharedGrazing?: FarmGrazingInput,
): Promise<FieldInput[]> {
  try {
    // Step 1: Fetch all DB data in a single transaction
    const dbResult: {
      farmFields: Awaited<ReturnType<typeof getFields>>
      fieldData: FieldInputWithoutDeposition[]
    } = await fdm.transaction(async (tx: typeof fdm) => {
      let farmFields: Awaited<ReturnType<typeof getFields>>
      if (b_id) {
        const field = await getField(tx, principal_id, b_id)
        if (!field) {
          throw new Error(`Field not found: ${String(b_id)}`)
        }
        farmFields = [field]
      } else {
        farmFields = await getFields(tx, principal_id, b_id_farm, timeframe)
      }

      if (b_id) {
        // Single-field path
        const field = farmFields[0]
        const cultivations = await getCultivations(tx, principal_id, field.b_id, timeframe)

        // One read for the harvests of all cultivations, instead of one per cultivation
        const harvestsByCultivation = await getHarvestsForFarm(
          tx,
          principal_id,
          field.b_id_farm,
          timeframe,
        )
        const harvests = cultivations.flatMap(
          (cultivation) => harvestsByCultivation.get(cultivation.b_lu) ?? [],
        )
        const harvestsFiltered = harvests.filter((harvest) => harvest.b_lu !== undefined)

        const currentSoilData = await getCurrentSoilData(tx, principal_id, field.b_id, timeframe)

        const fertilizerApplications = await getFertilizerApplications(
          tx,
          principal_id,
          field.b_id,
          timeframe,
        )

        const grazing = selectGrazingInputForField(
          sharedGrazing ??
            (await collectGrazingInputForFarm(tx, principal_id, b_id_farm, timeframe, field.b_id)),
          field.b_id,
          grazingFrame(timeframe),
        )

        return {
          farmFields,
          fieldData: [
            {
              field,
              cultivations,
              harvests: harvestsFiltered,
              fertilizerApplications,
              currentSoilData,
              ...(grazing ? { grazing } : {}),
            },
          ],
        }
      }

      // Farm-level path: fetch all data per farm in parallel
      const [cultivationsByField, soilByField, fertAppsByField, harvestsByCultivation, grazing] =
        await Promise.all([
          getCultivationsForFarm(tx, principal_id, b_id_farm, timeframe),
          getCurrentSoilDataForFarm(tx, principal_id, b_id_farm, timeframe),
          getFertilizerApplicationsForFarm(tx, principal_id, b_id_farm, timeframe),
          getHarvestsForFarm(tx, principal_id, b_id_farm, timeframe),
          sharedGrazing ?? collectGrazingInputForFarm(tx, principal_id, b_id_farm, timeframe),
        ])

      return {
        farmFields,
        fieldData: assembleFieldInputs(farmFields, timeframe, {
          cultivationsByField,
          soilByField,
          fertAppsByField,
          harvestsByCultivation,
          grazing,
        }),
      }
    })

    // Step 2: Fetch deposition data OUTSIDE the transaction.
    // This is pure HTTP + in-memory raster reads (no DB needed),
    // so holding a DB connection idle during this phase is wasteful.
    return await addDepositionSupply(dbResult.fieldData, dbResult.farmFields, timeframe)
  } catch (error) {
    throw handleNitrogenBalanceInputCollectionError(error, b_id_farm)
  }
}

/** The records of the fields of one farm, as the farm-level fdm-core getters return them. */
interface FarmRecords {
  cultivationsByField: Map<string, Cultivation[]>
  soilByField: Map<string, CurrentSoilData>
  fertAppsByField: Map<string, FertilizerApplication[]>
  harvestsByCultivation: Map<string, Harvest[]>
  grazing: FarmGrazingInput
}

/**
 * Builds the input of each field of a farm from the records of the farm (pure, no queries).
 */
function assembleFieldInputs(
  farmFields: Field[],
  timeframe: Timeframe,
  records: FarmRecords,
): FieldInputWithoutDeposition[] {
  return farmFields.map((field) => {
    const cultivations = records.cultivationsByField.get(field.b_id) ?? []
    const harvests = cultivations.flatMap((c) => records.harvestsByCultivation.get(c.b_lu) ?? [])
    const grazing = selectGrazingInputForField(records.grazing, field.b_id, grazingFrame(timeframe))
    return {
      field,
      cultivations,
      harvests,
      fertilizerApplications: records.fertAppsByField.get(field.b_id) ?? [],
      currentSoilData: records.soilByField.get(field.b_id) ?? [],
      ...(grazing ? { grazing } : {}),
    }
  })
}

/**
 * Adds the nitrogen supply by deposition to the input of each field. This reads a raster over HTTP
 * and needs no database connection.
 */
async function addDepositionSupply(
  fieldData: FieldInputWithoutDeposition[],
  farmFields: Field[],
  timeframe: Timeframe,
): Promise<FieldInput[]> {
  const depositionByField = await calculateAllFieldsNitrogenSupplyByDeposition(
    farmFields,
    timeframe,
    getFdmPublicDataUrl(),
  )
  return fieldData.map((entry): FieldInput => ({
    ...entry,
    depositionSupply: depositionByField.get(entry.field.b_id) ?? {
      total: new Decimal(0),
    },
  }))
}

/**
 * Collects necessary input data from a FDM instance for calculating the nitrogen balance while minimizing
 * the data lookups.
 *
 * This function orchestrates the retrieval of data related to fields, cultivations,
 * harvests, soil analyses, fertilizer applications, fertilizer details, and cultivation details
 * across multiple farms and a timeframe. It fetches data from the FDM database and structures
 * it into an array of `NitrogenBalanceInput` objects.
 *
 * Soil data is not limited to the timeframe: for each soil parameter the most recent value sampled
 * up to `timeframe.end` is used, also when it was sampled before `timeframe.start`.
 *
 * @param fdm - The FDM instance for database interaction.
 * @param principal_id - The ID of the principal (user or service) initiating the data collection.
 * @param farmIds - The IDs of the farms for which to collect the nitrogen balance input.
 * @param timeframe - The timeframe for which to collect the data.
 * @returns A promise that resolves with an array of `NitrogenBalanceInput` objects with b_id_farm containing all the necessary data.
 *   A farm whose input cannot be collected is logged and left out.
 * @throws {Error} - When the principal may not read one of the farms, or no farm can be collected.
 *
 * @alpha
 */
export async function collectInputForNitrogenBalanceForFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  farmIds: fdmSchema.farmsTypeSelect["b_id_farm"][],
  timeframe: Timeframe,
): Promise<(NitrogenBalanceInput & { b_id_farm: string })[]> {
  try {
    // A farm that cannot be collected is logged and left out, and does not stop the others
    return await collectPerFarmOnFailure(
      [...new Set(farmIds)],
      (ids) => collectNitrogenInputOfFarms(fdm, principal_id, ids, timeframe),
      (error, b_id_farm) =>
        console.error(handleNitrogenBalanceInputCollectionError(error, b_id_farm).message),
    )
  } catch (error) {
    throw handleNitrogenBalanceInputCollectionError(error)
  }
}

/** Collects the nitrogen balance input of several farms in one batch. */
async function collectNitrogenInputOfFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  uniqueFarmIds: string[],
  timeframe: Timeframe,
): Promise<(NitrogenBalanceInput & { b_id_farm: string })[]> {
  // Step 1: Read the catalogues and the records of all farms together, a few queries in total.
  // No transaction: the reads run in parallel on separate pooled connections. The fields come
  // first, so the records read after them include those of every field that was read.
  const fieldsByFarm = await getFieldsForFarms(fdm, principal_id, uniqueFarmIds, timeframe)
  const [
    catalogues,
    cultivationsByFarm,
    soilByFarm,
    fertAppsByFarm,
    harvestsByFarm,
    grazingByFarm,
  ] = await Promise.all([
    collectCataloguesForFarms(fdm, principal_id, uniqueFarmIds),
    getCultivationsForFarms(fdm, principal_id, uniqueFarmIds, timeframe),
    getCurrentSoilDataForFarms(fdm, principal_id, uniqueFarmIds, timeframe),
    getFertilizerApplicationsForFarms(fdm, principal_id, uniqueFarmIds, timeframe),
    getHarvestsForFarms(fdm, principal_id, uniqueFarmIds, timeframe),
    collectGrazingInputForFarms(fdm, principal_id, uniqueFarmIds, timeframe),
  ])

  // Step 2: Build the input of each farm and add the deposition (no database needed)
  const farmSettled = await Promise.allSettled(
    uniqueFarmIds.map(async (b_id_farm) => {
      try {
        const farmFields = fieldsByFarm.get(b_id_farm) ?? []
        const fieldData = assembleFieldInputs(farmFields, timeframe, {
          cultivationsByField: cultivationsByFarm.get(b_id_farm) ?? new Map(),
          soilByField: soilByFarm.get(b_id_farm) ?? new Map(),
          fertAppsByField: fertAppsByFarm.get(b_id_farm) ?? new Map(),
          harvestsByCultivation: harvestsByFarm.get(b_id_farm) ?? new Map(),
          grazing: grazingByFarm.get(b_id_farm) ?? { grazings: [], herds: [] },
        })
        const onlyFieldInput = await addDepositionSupply(fieldData, farmFields, timeframe)

        // Only the catalogue items referenced by this farm's fields
        const { cultivationDetails, fertilizerDetails } = selectCatalogueDetailsForFarm(
          catalogues,
          b_id_farm,
          new Set(
            onlyFieldInput.flatMap((input) =>
              input.cultivations.map((cultivation) => cultivation.b_lu_catalogue),
            ),
          ),
          new Set(
            onlyFieldInput.flatMap((input) =>
              input.fertilizerApplications.map((app) => app.p_id_catalogue),
            ),
          ),
        )

        return {
          b_id_farm: b_id_farm,
          fields: onlyFieldInput,
          fertilizerDetails,
          cultivationDetails,
          timeFrame: timeframe,
        }
      } catch (error) {
        throw handleNitrogenBalanceInputCollectionError(error, b_id_farm)
      }
    }),
  )
  return farmSettled
    .filter((result) => {
      if (result.status === "rejected") {
        console.error(handleNitrogenBalanceInputCollectionError(result.reason).message)
        return false
      }
      return true
    })
    .map(
      (result) =>
        (result as PromiseFulfilledResult<NitrogenBalanceInput & { b_id_farm: string }>).value,
    )
}

/**
 * Collects necessary input data from a FDM instance for calculating the nitrogen balance.
 *
 * This function orchestrates the retrieval of data related to fields, cultivations,
 * harvests, soil analyses, fertilizer applications, fertilizer details, and cultivation details
 * within a specified farm and timeframe. It fetches data from the FDM database and structures
 * it into a `NitrogenBalanceInput` object.
 *
 * Soil data is not limited to the timeframe: for each soil parameter the most recent value sampled
 * up to `timeframe.end` is used, also when it was sampled before `timeframe.start`.
 *
 * @param fdm - The FDM instance for database interaction.
 * @param principal_id - The ID of the principal (user or service) initiating the data collection.
 * @param b_id_farm - The ID of the farm for which to collect the nitrogen balance input.
 * @param timeframe - The timeframe for which to collect the data.
 * @param b_id - Optional. If provided, the data collection will be limited to this specific field ID. Otherwise, data for all fields in the farm will be collected.
 * @param options - `grazing`: the grazing input from `collectGrazingInputForBalances`, when the
 *   request also calculates another balance; without it, the grazing input is collected here.
 * @returns A promise that resolves with a `NitrogenBalanceInput` object containing all the necessary data.
 * @throws {Error} - Throws an error if data collection or processing fails.
 *
 * @alpha
 */
export async function collectInputForNitrogenBalance(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"],
  timeframe: Timeframe,
  b_id?: fdmSchema.fieldsTypeSelect["b_id"],
  options: GrazingInputOptions = {},
): Promise<NitrogenBalanceInput> {
  try {
    return await fdm.transaction(async (tx) => {
      if (!timeframe.start || !timeframe.end) {
        throw new Error("Timeframe start and end must be provided for nitrogen balance calculation")
      }
      const cultivationDetails = await getCultivationsFromCatalogue(tx, principal_id, b_id_farm)
      const fertilizerDetails = await getFertilizersFromCatalogue(tx, principal_id, b_id_farm)
      const fields = await collectInputForNitrogenBalanceForFarm(
        tx,
        principal_id,
        b_id_farm,
        timeframe,
        b_id,
        options.grazing,
      )
      return {
        b_id_farm,
        fields,
        fertilizerDetails,
        cultivationDetails,
        timeFrame: {
          start: timeframe.start,
          end: timeframe.end,
        },
      }
    })
  } catch (error) {
    throw handleNitrogenBalanceInputCollectionError(error)
  }
}

export const handleNitrogenBalanceInputCollectionError = handleInputCollectionError(
  "Failed to collect nitrogen balance input for farm",
  "Failed to collect nitrogen balance input",
)
