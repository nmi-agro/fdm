import Decimal from "decimal.js"
import type { MakkinkCategory } from "./data/makkink"
import type { PhosphateFieldInput } from "./types"
import { brpToMakkink, makkinkByCropRotation, makkinkFactors } from "./data/makkink"
import { nationalMonthlyWeather } from "./data/weather"

/**
 * One year of the rotation for the precipitation surplus: its main cultivation and whether a green
 * manure (catch crop) followed it in autumn and winter (pandex `m_green`).
 */
export type PrecipitationSurplusYear = {
  /** Catalogue code of the main cultivation, such as `nl_265` */
  b_lu_catalogue: string
  /** Crop rotation group of the main cultivation, used when the code has no Makkink category */
  b_lu_croprotation: PhosphateFieldInput["cultivations"][number]["b_lu_croprotation"]
  /** Whether a green manure grew after the main cultivation */
  m_green: boolean
}

/**
 * Months with a green manure: October up to and including March, the default sowing and
 * termination months of `calc_psp` in the Open Bodem Index Calculator.
 */
const GREEN_MANURE_MONTHS = new Set([10, 11, 12, 1, 2, 3])

/**
 * Lowest Makkink crop factor (-) in a month with a green manure, as in `calc_psp` of the Open Bodem
 * Index Calculator.
 */
const GREEN_MANURE_CROP_FACTOR = new Decimal(0.6)

/**
 * Makkink crop category of a cultivation: from its BRP crop code, else from its crop rotation group.
 */
function getMakkinkCategory(year: PrecipitationSurplusYear): MakkinkCategory {
  return (
    brpToMakkink[year.b_lu_catalogue] ?? makkinkByCropRotation[year.b_lu_croprotation ?? "other"]
  )
}

/**
 * Precipitation surplus of one year of the rotation, in mm / year.
 *
 * d_psp = Σ_month (P_month − ET_ref,month · f_month)
 *
 * with P the precipitation and ET_ref the Makkink reference evapotranspiration (national monthly
 * means 1990–2020, mm / month) and f the Makkink crop factor of the main cultivation (-). In the
 * months of a green manure (October–March) f is at least 0.6.
 */
function calculatePrecipitationSurplusOfYear(year: PrecipitationSurplusYear): Decimal {
  const factors = makkinkFactors[getMakkinkCategory(year)]
  let d_psp = new Decimal(0)
  for (let month = 1; month <= 12; month++) {
    const cropFactor = new Decimal(factors[month - 1])
    const f =
      year.m_green && GREEN_MANURE_MONTHS.has(month)
        ? Decimal.max(cropFactor, GREEN_MANURE_CROP_FACTOR)
        : cropFactor
    const precipitation = new Decimal(nationalMonthlyWeather.precipitation[month - 1])
    const evapotranspiration = new Decimal(nationalMonthlyWeather.evapotranspiration[month - 1])
    d_psp = d_psp.add(precipitation.sub(evapotranspiration.times(f)))
  }
  return d_psp
}

/**
 * Precipitation surplus of a field (pandex `d_psp`), in mm / year: the water that leaves the root
 * zone by percolation or runoff, averaged over the years of the rotation.
 *
 * d_psp = (1 / n) · Σ_year Σ_month (P_month − ET_ref,month · f_month)
 *
 * - P, ET_ref: national monthly means 1990–2020 of precipitation and Makkink reference
 *   evapotranspiration (mm / month), one series for the Netherlands.
 * - f: Makkink crop factor (-) of the main cultivation of the year, by its BRP crop code, or else by
 *   its crop rotation group. In months with a green manure (October–March) f is at least 0.6.
 *
 * A port of `calc_psp` of the Open Bodem Index Calculator (OBIC 4.4.2, NMI), with its data and its
 * default green-manure months; OBIC returns the surplus per year, and this function also takes
 * the mean over the years. Regional weather is not taken into account.
 *
 * @param years - The years of the rotation, each with its main cultivation.
 * @returns The mean precipitation surplus in mm / year; 0 for an empty rotation.
 * @alpha
 */
export function calculatePrecipitationSurplus(years: PrecipitationSurplusYear[]): Decimal {
  if (years.length === 0) return new Decimal(0)
  return years
    .reduce((sum, year) => sum.add(calculatePrecipitationSurplusOfYear(year)), new Decimal(0))
    .dividedBy(years.length)
}

/**
 * The year of a field for the precipitation surplus: its main cultivation (see
 * `getMainCultivation`) and whether a catch crop was sown after it in that year, for the autumn and
 * winter (pandex `m_green`).
 *
 * @param fieldInput - The cultivations of the field in the year.
 * @param main - The main cultivation of the year (see `getMainCultivationOfField`).
 * @param year - The calendar year.
 * @returns The year for `calculatePrecipitationSurplus`.
 * @alpha
 */
export function toPrecipitationSurplusYear(
  fieldInput: Pick<PhosphateFieldInput, "cultivations">,
  main: PhosphateFieldInput["cultivations"][number],
  year: number,
): PrecipitationSurplusYear {
  const mainStart = main.b_lu_start ? new Date(main.b_lu_start).getTime() : Number.NEGATIVE_INFINITY
  return {
    b_lu_catalogue: main.b_lu_catalogue,
    b_lu_croprotation: main.b_lu_croprotation,
    // A catch crop counts for the year in which it is sown, after the main cultivation: one sown in
    // the autumn before belongs to the previous year, also when it grows into this one
    m_green: fieldInput.cultivations.some((c) => {
      if (c.b_lu === main.b_lu || c.b_lu_croprotation !== "catchcrop" || !c.b_lu_start) return false
      const start = new Date(c.b_lu_start)
      return start.getFullYear() === year && start.getTime() >= mainStart
    }),
  }
}
