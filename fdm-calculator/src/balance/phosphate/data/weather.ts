// Generated from the OBIC package data (Open Bodem Index Calculator, NMI,
// version 4.4.2, https://github.com/nmi-agro/Open-Bodem-Index-Calculator).
// Values copied unchanged: change them in OBIC and copy them again for a new OBIC version.

/**
 * National monthly means of precipitation and Makkink reference evapotranspiration in the
 * Netherlands, 1990–2020 (mm per month, January–December). From OBIC 4.4.2, data `weather.obic`.
 * One series for the whole country: no regional differences.
 * @packageDocumentation
 */
export const nationalMonthlyWeather = {
  /** Precipitation (mm / month) */
  precipitation: [70.8, 63.1, 57.8, 41.6, 59.3, 70.5, 85.2, 83.6, 77.9, 81.1, 80, 83.8],
  /** Makkink reference evapotranspiration (mm / month) */
  evapotranspiration: [8.5, 15.5, 35.3, 62.4, 87.3, 93.3, 98.3, 82.7, 51.7, 28, 11.3, 6.5],
} as const
