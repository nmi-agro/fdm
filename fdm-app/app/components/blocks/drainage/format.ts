import { addDays, format } from "date-fns"
import { nl } from "date-fns/locale"

/** A coded value with the Dutch label the app shows. */
export type DrainageOption = { value: string; label: string }

/** A drainage type with its label, a one-line explanation and whether its level can be set. */
export type DrainageTypeOption = DrainageOption & {
  description: string
  levelControl: boolean
}

/** The coded values of the drainage form, provided by the loader. */
export type DrainageOptions = {
  types: DrainageTypeOption[]
  envelopes: DrainageOption[]
  layouts: DrainageOption[]
}

/** One-line explanation per drainage type, shown in the type select. */
export const DRAINAGE_TYPE_DESCRIPTIONS: Record<string, string> = {
  none: "Het perceel is niet gedraineerd.",
  conventional: "Drains die elk met een eigen uitmonding op de sloot lozen.",
  controlled: "Drains op een regelput, zodat je het peil kunt instellen.",
  controlled_subirrigation:
    "Peilgestuurde drainage die in droge perioden ook water aanvoert via de drains.",
  submerged:
    "Drains onder het slootpeil die het veen nat houden, ook als drukdrainage met een pomp.",
  mole: "Ongeleide kanalen die een molploeg door de grond trekt, vooral op veen.",
  other: "Een ander systeem.",
}

/** The value of a select that leaves a property unknown. */
export const UNKNOWN = "onbekend"

/**
 * A calendar date as text, for example "1 april 2025".
 *
 * @param date - The date.
 * @returns The formatted date.
 */
export function formatDrainageDate(date: Date | string): string {
  return format(new Date(date), "d MMMM yyyy", { locale: nl })
}

/**
 * The period of a drainage, for example "Sinds 1 mei 2020" or "Datum onbekend".
 *
 * @param drainage - The start and end of the drainage.
 * @returns The period as text.
 */
export function describeDrainagePeriod(drainage: {
  b_drainage_start: Date | string | null
  b_drainage_end: Date | string | null
}): string {
  const start = drainage.b_drainage_start
    ? formatDrainageDate(drainage.b_drainage_start)
    : "Datum onbekend"
  if (drainage.b_drainage_end) return `${start} – ${formatDrainageDate(drainage.b_drainage_end)}`
  return drainage.b_drainage_start ? `Sinds ${start}` : start
}

/**
 * A date as the `YYYY-MM-DD` value of a date field.
 *
 * @param date - The date, or nothing.
 * @returns The value, or an empty string.
 */
export function toDateValue(date: Date | string | null | undefined): string {
  return date ? format(new Date(date), "yyyy-MM-dd") : ""
}

/**
 * The `YYYY-MM-DD` value of a date field, a number of days after a date.
 *
 * @param date - The date, or nothing.
 * @param days - The number of days to add; negative to go back.
 * @returns The value, or `undefined` without a date.
 */
export function shiftDateValue(
  date: Date | string | null | undefined,
  days: number,
): string | undefined {
  return date ? format(addDays(new Date(date), days), "yyyy-MM-dd") : undefined
}

/**
 * A number in Dutch notation, for example "2,5".
 *
 * @param value - The number.
 * @returns The formatted number.
 */
export function formatDrainageNumber(value: number): string {
  return value.toLocaleString("nl-NL", { maximumFractionDigits: 1 })
}

/**
 * The label of a coded value.
 *
 * @param options - The options.
 * @param value - The code.
 * @returns The label, or the code when it is not in the list.
 */
export function optionLabel(options: DrainageOption[], value: string | null): string | null {
  if (value === null) return null
  return options.find((option) => option.value === value)?.label ?? value
}
