import type {
  Cultivation,
  CurrentSoilData,
  FdmType,
  FertilizerApplication,
  Field,
  fdmSchema,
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
} from "@nmi-agro/fdm-core"
import type { FieldInput, OrganicMatterBalanceInput } from "./types"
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

/**
 * Collects all necessary input data from an FDM instance to calculate the organic matter balance of a single farm.
 *
 * This function acts as a data-gathering layer, interacting with the FDM core to fetch
 * all records required for the organic matter balance calculation. It retrieves data for a given farm
 * and timeframe, including field details, cultivation history, soil analyses, and fertilizer applications.
 * It also fetches the complete fertilizer and cultivation catalogues for the farm to provide necessary details
 * for the calculations (e.g., EOM values).
 * A complete OrganicMatterBalanceInput object can be built by collecting the cultivationDetails and
 * fertilizerDetails separately, then combining them in a new object along with the array
 * returned from this function, ending up with a `OrganicMatterBalanceInput` object.
 *
 * Soil data is not limited to the timeframe: for each soil parameter the most recent value sampled
 * up to `timeframe.end` is used, also when it was sampled before `timeframe.start`.
 *
 * @param fdm - The FDM instance, used for all database interactions.
 * @param principal_id - The ID of the user or service principal requesting the data, for authorization purposes.
 * @param b_id_farm - The unique identifier for the farm.
 * @param timeframe - The time period (start and end dates) for which to collect the data.
 * @param b_id - Optional. If provided, the data collection will be limited to this specific field ID. Otherwise, data for all fields in the farm will be collected.
 * @param sharedGrazing - Optional grazing input collected by `collectGrazingInputForBalances`; without it, the grazing input is collected here.
 * @returns A promise that resolves with a single `OrganicMatterBalanceInput` object containing all the structured data for the calculation.
 * @throws {Error} Throws an error if any of the database queries fail or if a specified field is not found.
 *
 * @alpha
 */
async function collectInputForOrganicMatterBalanceForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"],
  timeframe: Timeframe,
  b_id?: fdmSchema.fieldsTypeSelect["b_id"],
  sharedGrazing?: FarmGrazingInput,
): Promise<FieldInput[]> {
  try {
    // All data fetching is wrapped in a single database transaction to ensure consistency.
    return await fdm.transaction(async (tx: FdmType) => {
      // 1. Determine which fields to process: a single field or all fields for the farm.
      let farmFields: Awaited<ReturnType<typeof getFields>>
      if (b_id) {
        // Fetch a single specified field.
        const field = await getField(tx, principal_id, b_id)
        if (!field) {
          throw new Error(`Field not found: ${String(b_id)}`)
        }
        farmFields = [field]
      } else {
        // Fetch all fields associated with the farm within the given timeframe.
        farmFields = await getFields(tx, principal_id, b_id_farm, timeframe)
      }

      // 2. For each field, collect all related data.
      if (b_id) {
        // Single-field path: use the existing per-field functions (only 1 field, no optimisation needed)
        const field = farmFields[0]
        const cultivations = await getCultivations(tx, principal_id, field.b_id, timeframe)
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
        return [
          {
            field,
            cultivations,
            fertilizerApplications,
            currentSoilData,
            ...(grazing ? { grazing } : {}),
          },
        ]
      }

      // Farm-level path: fetch all data per farm in parallel
      const [cultivationsByField, soilByField, fertAppsByField, grazing] = await Promise.all([
        getCultivationsForFarm(tx, principal_id, b_id_farm, timeframe),
        getCurrentSoilDataForFarm(tx, principal_id, b_id_farm, timeframe),
        getFertilizerApplicationsForFarm(tx, principal_id, b_id_farm, timeframe),
        sharedGrazing ?? collectGrazingInputForFarm(tx, principal_id, b_id_farm, timeframe),
      ])

      return assembleFieldInputs(farmFields, timeframe, {
        cultivationsByField,
        soilByField,
        fertAppsByField,
        grazing,
      })
    })
  } catch (error) {
    throw handleOrganicMatterBalanceInputCollectionError(error, b_id_farm)
  }
}

/** The records of the fields of one farm, as the farm-level fdm-core getters return them. */
interface FarmRecords {
  cultivationsByField: Map<string, Cultivation[]>
  soilByField: Map<string, CurrentSoilData>
  fertAppsByField: Map<string, FertilizerApplication[]>
  grazing: FarmGrazingInput
}

/**
 * Builds the input of each field of a farm from the records of the farm (pure, no queries).
 */
function assembleFieldInputs(
  farmFields: Field[],
  timeframe: Timeframe,
  records: FarmRecords,
): FieldInput[] {
  return farmFields.map((field) => {
    const grazing = selectGrazingInputForField(records.grazing, field.b_id, grazingFrame(timeframe))
    return {
      field,
      cultivations: records.cultivationsByField.get(field.b_id) ?? [],
      fertilizerApplications: records.fertAppsByField.get(field.b_id) ?? [],
      currentSoilData: records.soilByField.get(field.b_id) ?? [],
      ...(grazing ? { grazing } : {}),
    }
  })
}

/**
 * Collects all necessary input data from an FDM instance to calculate the organic matter balance for multiple farms.
 *
 * This function acts as a data-gathering layer, interacting with the FDM core to fetch
 * all records required for the organic matter balance calculation. It retrieves data for the given farms
 * and timeframe, including field details, cultivation history, soil analyses, and fertilizer applications.
 * It fetches the complete fertilizer and cultivation catalogues for all farms in batch to minimise
 * database queries.
 *
 * Soil data is not limited to the timeframe: for each soil parameter the most recent value sampled
 * up to `timeframe.end` is used, also when it was sampled before `timeframe.start`.
 *
 * @param fdm - The FDM instance, used for all database interactions.
 * @param principal_id - The ID of the user or service principal requesting the data, for authorization purposes.
 * @param farmIds - The unique identifiers for the farms.
 * @param timeframe - The time period (start and end dates) for which to collect the data.
 * @returns A promise that resolves with an array of `OrganicMatterBalanceInput` objects with b_id_farm containing all the structured data.
 *   A farm whose input cannot be collected is logged and left out.
 * @throws {Error} When the principal may not read one of the farms, or no farm can be collected.
 *
 * @alpha
 */
export async function collectInputForOrganicMatterBalanceForFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  farmIds: fdmSchema.farmsTypeSelect["b_id_farm"][],
  timeframe: Timeframe,
): Promise<(OrganicMatterBalanceInput & { b_id_farm: string })[]> {
  try {
    // A farm that cannot be collected is logged and left out, and does not stop the others
    return await collectPerFarmOnFailure(
      [...new Set(farmIds)],
      (ids) => collectOrganicMatterInputOfFarms(fdm, principal_id, ids, timeframe),
      (error, b_id_farm) =>
        console.error(handleOrganicMatterBalanceInputCollectionError(error, b_id_farm).message),
    )
  } catch (error) {
    throw handleOrganicMatterBalanceInputCollectionError(error)
  }
}

/** Collects the organic matter balance input of several farms in one batch. */
async function collectOrganicMatterInputOfFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  uniqueFarmIds: string[],
  timeframe: Timeframe,
): Promise<(OrganicMatterBalanceInput & { b_id_farm: string })[]> {
  // Read the catalogues and the records of all farms together, a few queries in total.
  // No transaction: the reads run in parallel on separate pooled connections. The fields come
  // first, so the records read after them include those of every field that was read.
  const fieldsByFarm = await getFieldsForFarms(fdm, principal_id, uniqueFarmIds, timeframe)
  const [catalogues, cultivationsByFarm, soilByFarm, fertAppsByFarm, grazingByFarm] =
    await Promise.all([
      collectCataloguesForFarms(fdm, principal_id, uniqueFarmIds),
      getCultivationsForFarms(fdm, principal_id, uniqueFarmIds, timeframe),
      getCurrentSoilDataForFarms(fdm, principal_id, uniqueFarmIds, timeframe),
      getFertilizerApplicationsForFarms(fdm, principal_id, uniqueFarmIds, timeframe),
      collectGrazingInputForFarms(fdm, principal_id, uniqueFarmIds, timeframe),
    ])

  // Build the input of each farm (pure, no queries)
  return uniqueFarmIds.map((b_id_farm) => {
    const fields = assembleFieldInputs(fieldsByFarm.get(b_id_farm) ?? [], timeframe, {
      cultivationsByField: cultivationsByFarm.get(b_id_farm) ?? new Map(),
      soilByField: soilByFarm.get(b_id_farm) ?? new Map(),
      fertAppsByField: fertAppsByFarm.get(b_id_farm) ?? new Map(),
      grazing: grazingByFarm.get(b_id_farm) ?? { grazings: [], herds: [] },
    })

    // Only the catalogue items referenced by this farm's fields
    const { cultivationDetails, fertilizerDetails } = selectCatalogueDetailsForFarm(
      catalogues,
      b_id_farm,
      new Set(
        fields.flatMap((input) =>
          input.cultivations.map((cultivation) => cultivation.b_lu_catalogue),
        ),
      ),
      new Set(
        fields.flatMap((input) => input.fertilizerApplications.map((app) => app.p_id_catalogue)),
      ),
    )

    return {
      b_id_farm: b_id_farm,
      fields,
      fertilizerDetails,
      cultivationDetails,
      timeFrame: timeframe,
    } as OrganicMatterBalanceInput & { b_id_farm: string }
  })
}

/**
 * Collects all necessary input data from an FDM instance to calculate the organic matter balance for a farm or a specific field.
 *
 * This function acts as a data-gathering layer, interacting with the FDM core to fetch
 * all records required for the organic matter balance calculation. It retrieves data for a given farm
 * and timeframe, including field details, cultivation history, soil analyses, and fertilizer applications.
 * It also fetches the complete fertilizer and cultivation catalogues for the farm to provide necessary details
 * for the calculations (e.g., EOM values).
 *
 * The collected data is then structured into an `OrganicMatterBalanceInput` object, which can be directly
 * passed to the main `calculateOrganicMatterBalance` function.
 *
 * Soil data is not limited to the timeframe: for each soil parameter the most recent value sampled
 * up to `timeframe.end` is used, also when it was sampled before `timeframe.start`.
 *
 * @param fdm - The FDM instance, used for all database interactions.
 * @param principal_id - The ID of the user or service principal requesting the data, for authorization purposes.
 * @param b_id_farm - The unique identifier for the farm.
 * @param timeframe - The time period (start and end dates) for which to collect the data.
 * @param b_id - Optional. If provided, the data collection will be limited to this specific field ID. Otherwise, data for all fields in the farm will be collected.
 * @param options - `grazing`: the grazing input from `collectGrazingInputForBalances`, when the
 *   request also calculates another balance; without it, the grazing input is collected here.
 * @returns A promise that resolves with a single `OrganicMatterBalanceInput` object containing all the structured data for the calculation.
 * @throws {Error} Throws an error if any of the database queries fail or if a specified field is not found.
 *
 * @alpha
 */
export async function collectInputForOrganicMatterBalance(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"],
  timeframe: Timeframe,
  b_id?: fdmSchema.fieldsTypeSelect["b_id"],
  options: GrazingInputOptions = {},
) {
  try {
    return await fdm.transaction(async (tx: FdmType) => {
      const cultivationDetails = await getCultivationsFromCatalogue(tx, principal_id, b_id_farm)
      const fertilizerDetails = await getFertilizersFromCatalogue(tx, principal_id, b_id_farm)
      const fields = await collectInputForOrganicMatterBalanceForFarm(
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
        timeFrame: timeframe,
      }
    })
  } catch (error) {
    throw handleOrganicMatterBalanceInputCollectionError(error)
  }
}

export const handleOrganicMatterBalanceInputCollectionError = handleInputCollectionError(
  "Failed to collect organic matter balance input for farm",
  "Failed to collect organic matter balance input",
)
