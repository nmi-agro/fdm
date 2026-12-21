/**
 * The nine indicators of the BedrijfsBodemWaterPlan (BBWP), in the order the report shows them:
 * groundwater, water for the crop, nutrient use and surface water.
 */
export const BBWP_INDICATOR_IDS = [
  "GW_GWR",
  "GW_NLEA",
  "GW_WHC",
  "P_DS",
  "P_WS",
  "NUT_N",
  "NUT_P",
  "SW_NLEA",
  "SW_PLEA",
] as const

/** One of the nine BBWP indicators. */
export type BbwpIndicatorId = (typeof BBWP_INDICATOR_IDS)[number]

/** ID of the BBWP score: the NMI API's aggregation of the nine indicators, with measures. */
export const BBWP_AGGREGATION_ID = "S_BBWP"

/** Dutch names of the BBWP indicators, as fdm-app shows them. */
export const BBWP_INDICATOR_LABELS: Record<BbwpIndicatorId, string> = {
  GW_GWR: "Grondwateraanvulling",
  GW_NLEA: "Weerstand tegen stikstofuitspoeling",
  GW_WHC: "Waterbergend vermogen",
  P_DS: "Weerstand tegen droogte",
  P_WS: "Weerstand tegen wateroverlast",
  NUT_N: "Stikstofbenutting",
  NUT_P: "Fosfaatbenutting",
  SW_NLEA: "Weerstand tegen stikstofafspoeling",
  SW_PLEA: "Weerstand tegen fosfaatafspoeling",
}

/** Whether an indicator ID is one of the nine BBWP indicators. */
export function isBbwpIndicatorId(indicator_id: string): indicator_id is BbwpIndicatorId {
  return (BBWP_INDICATOR_IDS as readonly string[]).includes(indicator_id)
}
