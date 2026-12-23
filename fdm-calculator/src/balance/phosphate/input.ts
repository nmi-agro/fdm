import type {
  Cultivation,
  Drainage,
  FdmType,
  FertilizerApplication,
  Field,
  fdmSchema,
  Harvest,
  PrincipalId,
  SoilAnalysis,
  Timeframe,
} from "@nmi-agro/fdm-core"
import {
  getCultivations,
  getCultivationsForFarm,
  getCultivationsForFarms,
  getCultivationsFromCatalogue,
  getDrainages,
  getDrainagesForFarm,
  getDrainagesForFarms,
  getFertilizerApplications,
  getFertilizerApplicationsForFarm,
  getFertilizerApplicationsForFarms,
  getFertilizersFromCatalogue,
  getField,
  getFields,
  getFieldsForFarms,
  getHarvestsForFarm,
  getHarvestsForFarms,
  getSoilAnalyses,
  getSoilAnalysesForFarm,
  getSoilAnalysesForFarms,
} from "@nmi-agro/fdm-core"
import { subYears } from "date-fns"
import type {
  PhosphateBalanceHistoryYear,
  PhosphateBalanceInput,
  PhosphateFieldInput,
} from "./types"
import { getSoilParameterEstimates } from "../../estimates"
import { collectGrazingInputForBalances } from "../grazing-input"
import { collectCataloguesForFarms, selectCatalogueDetailsForFarm } from "../shared/catalogues"
import {
  collectGrazingInputForFarms,
  type FarmGrazingInput,
  type GrazingInputOptions,
  selectGrazingInputForField,
} from "../shared/grazing/input"
import { tryCollectPerFarm } from "../shared/per-farm"
import { PHOSPHATE_HISTORY_YEARS } from "./long-term"
import { topsoilAnalyses } from "./saturation"

/** Maximum number of simultaneous requests to the NMI API for the soil estimates. */
const NMI_ESTIMATES_CONCURRENCY = 10

/** Options for the input collection. */
export type PhosphateInputOptions = {
  /** Number of earlier years to collect for the long-term average (0: none). Default 4. */
  historyYears?: number
  /**
   * NMI API key. When given, the NMI soil estimates of each field are added (see
   * `addSoilEstimates`): the crop history and, without measured oxalate data, the estimated
   * phosphorus saturation. Without a key the input has only the registered data.
   */
  nmiApiKey?: string
}

/**
 * Adds the NMI soil estimates (BodemSchat) to the fields of the inputs, with one cache lookup and
 * at most `NMI_ESTIMATES_CONCURRENCY` NMI requests at the same time:
 * - the crop history of the earlier years (BRP), so the long-term average also covers years without
 *   registered cultivations;
 * - for a field without a soil analysis that has P-ox, Fe-ox and Al-ox, the estimated oxalate
 *   values, P-CaCl₂ and PSD, and for a field with oxalate data but without P-CaCl₂ the estimated
 *   P-CaCl₂, as an undated analysis, so measured analyses still come first;
 * - the mean highest and lowest groundwater level of the field (`groundwater`), for the
 *   environmental PSD threshold and the leaching.
 *
 * Buffer strips and fields without a centroid are left as they are, and so is a field whose
 * estimates cannot be retrieved.
 */
async function addSoilEstimates(
  fdm: FdmType,
  inputs: { fields: PhosphateFieldInput[]; timeFrame: { start: Date; end: Date } }[],
  nmiApiKey: string,
  historyYears: number,
): Promise<void> {
  const targets = inputs.flatMap((input) => {
    const year = new Date(
      (input.timeFrame.start.getTime() + input.timeFrame.end.getTime()) / 2,
    ).getFullYear()
    return input.fields.flatMap((fieldInput, index) => {
      const centroid = fieldInput.field.b_centroid
      if (fieldInput.field.b_bufferstrip || !centroid) return []
      return [{ input, index, year, centroid }]
    })
  })
  const estimates = await Promise.allSettled(
    getSoilParameterEstimates.many(
      fdm,
      targets.map(({ centroid: [a_lon, a_lat] }) => ({ a_lat, a_lon, nmiApiKey })),
      { concurrency: NMI_ESTIMATES_CONCURRENCY },
    ),
  )
  targets.forEach(({ input, index, year }, i) => {
    const result = estimates[i]
    if (result.status !== "fulfilled") return
    const estimate = result.value
    const fieldInput = input.fields[index]
    const cultivation_history = estimate.cultivations
      .filter((c) => c.year < year && c.year >= year - historyYears)
      .map((c) => ({ year: c.year, b_lu_catalogue: `nl_${c.b_lu_brp}` }))
    // Only topsoil samples count: a 20–50 cm sample does not give the topsoil P status
    const topsoil = topsoilAnalyses(fieldInput.soilAnalyses)
    const hasOxalate = topsoil.some(
      (a) => a.a_p_ox != null && a.a_fe_ox != null && a.a_al_ox != null,
    )
    const hasPcc = topsoil.some((a) => a.a_p_cc != null)
    // Only the values the field lacks: estimated oxalate data without measured oxalate data, and
    // the estimated P-CaCl2 also when only the P-CaCl2 is missing
    const estimateAnalysis = {
      a_source: estimate.a_source,
      ...(hasOxalate
        ? {}
        : {
            a_p_ox: estimate.a_p_ox,
            a_fe_ox: estimate.a_fe_ox,
            a_al_ox: estimate.a_al_ox,
            a_p_sg: estimate.a_p_sg,
          }),
      ...(hasOxalate && hasPcc ? {} : { a_p_cc: estimate.a_p_cc }),
    }
    const addsValues = Object.keys(estimateAnalysis).length > 1
    input.fields[index] = {
      ...fieldInput,
      soilAnalyses: addsValues
        ? [...fieldInput.soilAnalyses, estimateAnalysis]
        : fieldInput.soilAnalyses,
      groundwater: {
        b_gwl_ghg: estimate.b_gwl_ghg,
        b_gwl_glg: estimate.b_gwl_glg,
        a_source: estimate.a_source,
      },
      ...(cultivation_history.length > 0 ? { cultivation_history } : {}),
    }
  })
}

/**
 * Default timeframe when the timeframe has no start or end: the current calendar year, ending at the
 * last millisecond of 31 December so events later that day are included. When only one bound is
 * given and the default would come after it (a start after this year, or an end before it), the
 * calendar year of that bound is used instead, so the timeframe is always ordered. The bounds stay
 * finite because supply terms such as deposition scale with the length of the timeframe.
 */
function toTimeFrame(timeframe: Timeframe): { start: Date; end: Date } {
  const startOfYear = (year: number) => new Date(year, 0, 1)
  const endOfYear = (year: number) => new Date(year, 11, 31, 23, 59, 59, 999)
  const year = new Date().getFullYear()
  const start =
    timeframe.start ??
    (timeframe.end && timeframe.end < startOfYear(year)
      ? startOfYear(timeframe.end.getFullYear())
      : startOfYear(year))
  const end =
    timeframe.end ??
    (timeframe.start && timeframe.start > endOfYear(year)
      ? endOfYear(timeframe.start.getFullYear())
      : endOfYear(year))
  return { start, end }
}

/** The records of a single field that are the same for the current year and its history. */
type SingleField = Pick<PhosphateFieldInput, "field" | "soilAnalyses">

/**
 * Reads a single field and its soil analyses (without timeframe), once for both the current year
 * and the history.
 *
 * @throws When the field does not belong to the farm.
 */
async function readSingleField(
  tx: FdmType,
  principal_id: PrincipalId,
  b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"],
  b_id: fdmSchema.fieldsTypeSelect["b_id"],
): Promise<SingleField> {
  const field = await getField(tx, principal_id, b_id)
  if (field.b_id_farm !== b_id_farm) {
    throw new Error(`Field ${b_id} does not belong to farm ${b_id_farm}`)
  }
  const soilAnalyses = await getSoilAnalyses(tx, principal_id, field.b_id)
  return { field, soilAnalyses }
}

/**
 * Collects the field inputs of a farm, or of one of its fields.
 *
 * One field: the per-field fdm-core functions, with the field and its soil analyses read once by
 * `readSingleField`. All fields: the farm-level functions, so the number of queries does not grow
 * with the number of fields. Soil analyses are collected without the timeframe: the most recent
 * ones describe the soil, and older ones show its history.
 */
async function collectFieldInputs(
  tx: FdmType,
  principal_id: PrincipalId,
  b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"],
  timeframe: Timeframe,
  single?: SingleField,
): Promise<PhosphateFieldInput[]> {
  if (single) {
    const { field, soilAnalyses } = single
    const cultivations = await getCultivations(tx, principal_id, field.b_id, timeframe)
    // One read for the harvests of all cultivations, instead of one per cultivation
    // readSingleField has checked that the field belongs to this farm
    const harvestsByCultivation = await getHarvestsForFarm(tx, principal_id, b_id_farm, timeframe)
    const harvests = cultivations.flatMap((c) => harvestsByCultivation.get(c.b_lu) ?? [])
    const fertilizerApplications = await getFertilizerApplications(
      tx,
      principal_id,
      field.b_id,
      timeframe,
    )
    return [{ field, cultivations, harvests, soilAnalyses, fertilizerApplications }]
  }

  const fields = await getFields(tx, principal_id, b_id_farm, timeframe)
  const [cultivationsByField, harvestsByCultivation, soilByField, applicationsByField] =
    await Promise.all([
      getCultivationsForFarm(tx, principal_id, b_id_farm, timeframe),
      getHarvestsForFarm(tx, principal_id, b_id_farm, timeframe),
      getSoilAnalysesForFarm(tx, principal_id, b_id_farm),
      getFertilizerApplicationsForFarm(tx, principal_id, b_id_farm, timeframe),
    ])
  return assembleFieldInputs(fields, {
    cultivationsByField,
    harvestsByCultivation,
    soilByField,
    applicationsByField,
  })
}

/**
 * Collects the field inputs of several farms at once, as {@link collectFieldInputs} does for all
 * fields of one farm: each kind of record is read for all farms in one query.
 *
 * @returns The field inputs per farm. Every farm is in the map.
 */
async function collectFieldInputsForFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  farmIds: fdmSchema.farmsTypeSelect["b_id_farm"][],
  timeframe: Timeframe,
): Promise<Map<string, PhosphateFieldInput[]>> {
  // The fields come first, so the records read after them include those of every field that was read
  const fieldsByFarm = await getFieldsForFarms(fdm, principal_id, farmIds, timeframe)
  const [cultivationsByFarm, harvestsByFarm, soilByFarm, applicationsByFarm] = await Promise.all([
    getCultivationsForFarms(fdm, principal_id, farmIds, timeframe),
    getHarvestsForFarms(fdm, principal_id, farmIds, timeframe),
    getSoilAnalysesForFarms(fdm, principal_id, farmIds),
    getFertilizerApplicationsForFarms(fdm, principal_id, farmIds, timeframe),
  ])
  return new Map(
    farmIds.map((b_id_farm) => [
      b_id_farm,
      assembleFieldInputs(fieldsByFarm.get(b_id_farm) ?? [], {
        cultivationsByField: cultivationsByFarm.get(b_id_farm) ?? new Map(),
        harvestsByCultivation: harvestsByFarm.get(b_id_farm) ?? new Map(),
        soilByField: soilByFarm.get(b_id_farm) ?? new Map(),
        applicationsByField: applicationsByFarm.get(b_id_farm) ?? new Map(),
      }),
    ]),
  )
}

/** The records of the fields of one farm, as the farm-level fdm-core getters return them. */
interface FarmRecords {
  cultivationsByField: Map<string, Cultivation[]>
  harvestsByCultivation: Map<string, Harvest[]>
  soilByField: Map<string, SoilAnalysis[]>
  applicationsByField: Map<string, FertilizerApplication[]>
}

/** Builds the input of each field of a farm from the records of the farm (pure, no queries). */
function assembleFieldInputs(fields: Field[], records: FarmRecords): PhosphateFieldInput[] {
  return fields.map((field) => {
    const cultivations = records.cultivationsByField.get(field.b_id) ?? []
    return {
      field,
      cultivations,
      harvests: cultivations.flatMap((c) => records.harvestsByCultivation.get(c.b_lu) ?? []),
      soilAnalyses: records.soilByField.get(field.b_id) ?? [],
      fertilizerApplications: records.applicationsByField.get(field.b_id) ?? [],
    }
  })
}

/**
 * Reads the drainages of the timeframe, per field: of the single field, or of all fields of the
 * farm. Only for the selected year: the leaching is not calculated for earlier years.
 */
async function collectDrainages(
  tx: FdmType,
  principal_id: PrincipalId,
  b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"],
  timeframe: Timeframe,
  single?: SingleField,
): Promise<Map<string, Drainage[]>> {
  if (single) {
    const drainages = await getDrainages(tx, principal_id, single.field.b_id, timeframe)
    return new Map([[single.field.b_id, drainages]])
  }
  return getDrainagesForFarm(tx, principal_id, b_id_farm, timeframe)
}

/** Adds the drainages of each field to its input (pure, no queries). */
function withDrainages(
  fields: PhosphateFieldInput[],
  drainagesByField: Map<string, Drainage[]>,
): PhosphateFieldInput[] {
  return fields.map((field) => ({
    ...field,
    drainages: drainagesByField.get(field.field.b_id) ?? [],
  }))
}

/** Whether a date lies in the timeframe (inclusive). */
function inFrame(date: Date | null | undefined, frame: { start: Date; end: Date }): boolean {
  if (!date) return false
  const t = new Date(date).getTime()
  return t >= frame.start.getTime() && t <= frame.end.getTime()
}

/**
 * Collects the earlier years in one query set (the whole period before the timeframe) and splits
 * them per year: fertilizer applications and harvests by their date, cultivations that overlap the
 * year. Soil analyses are the same for every year.
 */
async function collectHistory(
  tx: FdmType,
  principal_id: PrincipalId,
  b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"],
  timeFrame: { start: Date; end: Date },
  historyYears: number,
  single?: SingleField,
): Promise<PhosphateBalanceHistoryYear[]> {
  if (historyYears <= 0) return []
  const fields = await collectFieldInputs(
    tx,
    principal_id,
    b_id_farm,
    historyPeriod(timeFrame, historyYears),
    single,
  )
  return splitHistory(fields, timeFrame, historyYears)
}

/** The period of the earlier years: the years before the timeframe, up to its start. */
function historyPeriod(
  timeFrame: { start: Date; end: Date },
  historyYears: number,
): { start: Date; end: Date } {
  return {
    start: subYears(timeFrame.start, historyYears),
    end: new Date(timeFrame.start.getTime() - 1),
  }
}

/**
 * Splits the field inputs of the history period per earlier year: fertilizer applications and
 * harvests by their date, cultivations that overlap the year (pure, no queries).
 */
function splitHistory(
  fields: PhosphateFieldInput[],
  timeFrame: { start: Date; end: Date },
  historyYears: number,
): PhosphateBalanceHistoryYear[] {
  return Array.from({ length: historyYears }, (_, i) => {
    const frame = { start: subYears(timeFrame.start, i + 1), end: subYears(timeFrame.end, i + 1) }
    return {
      timeFrame: frame,
      fields: fields.map((f) => ({
        ...f,
        cultivations: f.cultivations.filter(
          (c) =>
            (!c.b_lu_start || new Date(c.b_lu_start).getTime() <= frame.end.getTime()) &&
            (!c.b_lu_end || new Date(c.b_lu_end).getTime() >= frame.start.getTime()),
        ),
        harvests: f.harvests.filter((h) => inFrame(h.b_lu_harvest_date, frame)),
        fertilizerApplications: f.fertilizerApplications.filter((a) =>
          inFrame(a.p_app_date, frame),
        ),
      })),
    }
  })
}

/**
 * Collects the grazings of a farm (or one field) over the timeframe and its earlier years, and adds
 * to each field of each year the grazings that overlap that year. A field without grazing keeps its
 * input as it was. With `sharedGrazing` (from `collectGrazingInputForBalances`) nothing is read.
 */
async function addGrazing(
  tx: FdmType,
  principal_id: PrincipalId,
  b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"],
  timeFrame: { start: Date; end: Date },
  historyYears: number,
  fields: PhosphateFieldInput[],
  history: PhosphateBalanceHistoryYear[],
  b_id?: fdmSchema.fieldsTypeSelect["b_id"],
  sharedGrazing?: FarmGrazingInput,
): Promise<{ fields: PhosphateFieldInput[]; history: PhosphateBalanceHistoryYear[] }> {
  const farmGrazing =
    sharedGrazing ??
    (await collectGrazingInputForBalances(
      tx,
      principal_id,
      b_id_farm,
      timeFrame,
      b_id,
      historyYears,
    ))
  if (farmGrazing.grazings.length === 0) return { fields, history }
  const withGrazing = (fieldInputs: PhosphateFieldInput[], frame: { start: Date; end: Date }) =>
    fieldInputs.map((fieldInput) => {
      const grazing = selectGrazingInputForField(farmGrazing, fieldInput.field.b_id, frame)
      return grazing ? { ...fieldInput, grazing } : fieldInput
    })
  return {
    fields: withGrazing(fields, timeFrame),
    history: history.map((year) => ({
      ...year,
      fields: withGrazing(year.fields, year.timeFrame),
    })),
  }
}

/**
 * Collects the input for the phosphate balance of a farm, or of one of its fields.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the data.
 * @param b_id_farm - The farm.
 * @param timeframe - The period of the balance.
 * @param b_id - Optional field; when given, only this field is collected.
 * @param options - `historyYears`: earlier years for the long-term average (default 4);
 *   `nmiApiKey`: adds the NMI soil estimates and crop history; `grazing`: the grazing input from
 *   `collectGrazingInputForBalances` (with at least as many history years), when the request also
 *   calculates another balance.
 * @returns The input for `calculatePhosphateBalance`.
 * @alpha
 */
export async function collectInputForPhosphateBalance(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"],
  timeframe: Timeframe,
  b_id?: fdmSchema.fieldsTypeSelect["b_id"],
  options: PhosphateInputOptions & GrazingInputOptions = {},
): Promise<PhosphateBalanceInput> {
  const timeFrame = toTimeFrame(timeframe)
  const historyYears = options.historyYears ?? PHOSPHATE_HISTORY_YEARS
  const input = await fdm.transaction(async (tx: FdmType) => {
    // A single field and its soil analyses are the same for the current year and the history
    const single = b_id ? await readSingleField(tx, principal_id, b_id_farm, b_id) : undefined
    const [
      fieldsWithoutGrazing,
      historyWithoutGrazing,
      cultivationDetails,
      fertilizerDetails,
      drainagesByField,
    ] = await Promise.all([
      collectFieldInputs(tx, principal_id, b_id_farm, timeFrame, single),
      collectHistory(tx, principal_id, b_id_farm, timeFrame, historyYears, single),
      getCultivationsFromCatalogue(tx, principal_id, b_id_farm),
      getFertilizersFromCatalogue(tx, principal_id, b_id_farm),
      collectDrainages(tx, principal_id, b_id_farm, timeFrame, single),
    ])
    const { fields, history } = await addGrazing(
      tx,
      principal_id,
      b_id_farm,
      timeFrame,
      historyYears,
      withDrainages(fieldsWithoutGrazing, drainagesByField),
      historyWithoutGrazing,
      b_id,
      options.grazing,
    )
    return { fields, cultivationDetails, fertilizerDetails, timeFrame, history }
  })
  // Outside the transaction: the NMI requests should not hold a database connection
  if (options.nmiApiKey) {
    await addSoilEstimates(fdm, [input], options.nmiApiKey, historyYears)
  }
  return input
}

/**
 * Collects the input for the phosphate balance of several farms (e.g. of an organisation). Each
 * kind of record, and each catalogue, is read once for all farms together, so the number of
 * queries does not grow with the number of farms.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the data. Needs read access to every farm.
 * @param farmIds - The farms.
 * @param timeframe - The period of the balance.
 * @param options - `historyYears`: earlier years for the long-term average (default 4);
 *   `nmiApiKey`: adds the NMI soil estimates and crop history.
 * @returns The input per farm, with its `b_id_farm`. A farm whose input cannot be collected is
 *   logged and left out.
 * @throws When the principal may not read one of the farms.
 * @alpha
 */
export async function collectInputForPhosphateBalanceForFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  farmIds: fdmSchema.farmsTypeSelect["b_id_farm"][],
  timeframe: Timeframe,
  options: PhosphateInputOptions = {},
): Promise<(PhosphateBalanceInput & { b_id_farm: string })[]> {
  // A farm that cannot be collected is logged and left out, and does not stop the others
  return tryCollectPerFarm(
    [...new Set(farmIds)],
    (ids) => collectPhosphateInputOfFarms(fdm, principal_id, ids, timeframe, options),
    (error, b_id_farm) =>
      console.error(`Failed to collect phosphate balance input for farm ${b_id_farm}:`, error),
  )
}

/** Collects the phosphate balance input of several farms in one batch. */
async function collectPhosphateInputOfFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  uniqueFarmIds: string[],
  timeframe: Timeframe,
  options: PhosphateInputOptions,
): Promise<(PhosphateBalanceInput & { b_id_farm: string })[]> {
  const timeFrame = toTimeFrame(timeframe)
  const historyYears = options.historyYears ?? PHOSPHATE_HISTORY_YEARS

  // Read the catalogues and the records of all farms together, a few queries per kind of record
  // in total. No transaction: the reads run in parallel on separate pooled connections.
  const [catalogues, fieldsByFarm, historyFieldsByFarm, drainagesByFarm] = await Promise.all([
    collectCataloguesForFarms(fdm, principal_id, uniqueFarmIds),
    collectFieldInputsForFarms(fdm, principal_id, uniqueFarmIds, timeFrame),
    historyYears > 0
      ? collectFieldInputsForFarms(
          fdm,
          principal_id,
          uniqueFarmIds,
          historyPeriod(timeFrame, historyYears),
        )
      : new Map<string, PhosphateFieldInput[]>(),
    // Only for the selected year: the leaching is not calculated for earlier years
    getDrainagesForFarms(fdm, principal_id, uniqueFarmIds, timeFrame),
  ])
  // The grazings of the timeframe and its earlier years, as collectGrazingInputForBalances. Read
  // after the fields, so they include the grazings of every field that was read.
  const grazingByFarm = await collectGrazingInputForFarms(fdm, principal_id, uniqueFarmIds, {
    start: subYears(timeFrame.start, Math.max(historyYears, 0)),
    end: timeFrame.end,
  })

  const farms = await Promise.all(
    uniqueFarmIds.map(async (b_id_farm) => {
      const { fields, history } = await addGrazing(
        fdm,
        principal_id,
        b_id_farm,
        timeFrame,
        historyYears,
        withDrainages(
          fieldsByFarm.get(b_id_farm) ?? [],
          drainagesByFarm.get(b_id_farm) ?? new Map(),
        ),
        historyYears > 0
          ? splitHistory(historyFieldsByFarm.get(b_id_farm) ?? [], timeFrame, historyYears)
          : [],
        undefined,
        grazingByFarm.get(b_id_farm),
      )
      return { b_id_farm, fields, timeFrame, history }
    }),
  )

  // No database connection is held during the NMI requests
  if (options.nmiApiKey) {
    await addSoilEstimates(fdm, farms, options.nmiApiKey, historyYears)
  }

  // The catalogue details of the crops and fertilizers each farm uses, also in earlier years and in
  // its crop history
  return farms.map((farm) => {
    const allFields = [...farm.fields, ...farm.history.flatMap((year) => year.fields)]
    return {
      ...farm,
      ...selectCatalogueDetailsForFarm(
        catalogues,
        farm.b_id_farm,
        new Set([
          ...allFields.flatMap((f) => f.cultivations.map((c) => c.b_lu_catalogue)),
          ...farm.fields.flatMap((f) => (f.cultivation_history ?? []).map((c) => c.b_lu_catalogue)),
        ]),
        new Set(allFields.flatMap((f) => f.fertilizerApplications.map((a) => a.p_id_catalogue))),
      ),
    }
  })
}
