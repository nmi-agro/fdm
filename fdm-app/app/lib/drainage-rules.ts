import { addDays, startOfDay, subDays } from "date-fns"

/**
 * Dutch messages for the rules of the drainage data model. fdm-core refuses a change that breaks
 * one with a `DrainageRuleError`; its message is English, so the app shows these instead.
 *
 * Each entry is a part of the fdm-core message and the message for the user. The first entry whose
 * part occurs in the message wins, so a more specific part goes first.
 */
const DRAINAGE_RULE_MESSAGES: [part: string, message: string][] = [
  [
    "already has a drainage in this period",
    "Dit perceel heeft in deze periode al drainage. Vervang die, of stel die eerst buiten gebruik.",
  ],
  [
    "has no drainage properties",
    "Bij Geen drainage horen geen gegevens over de drains. Maak die eerst leeg.",
  ],
  ["Mole drains have no", "Molgangen hebben geen omhulling, diameter of KOMO-keurmerk."],
  ["must be greater than 0", "Diepte, drainafstand, diameter en afschot moeten groter zijn dan 0."],
  ["cannot be earlier than", "De einddatum ligt vóór de datum van aanleg."],
  [
    "must start after the start of the drainage it replaces",
    "De nieuwe drainage moet later beginnen dan de huidige.",
  ],
  [
    "has already ended before this date",
    "De drainage was op deze datum al buiten gebruik. Voeg een nieuwe drainage toe.",
  ],
  [
    "which only controlled drainage has",
    "Alleen peilgestuurde drainage heeft peilen. Verwijder eerst de peilen.",
  ],
  [
    "The drainage has flushings",
    "Bij Geen drainage hoort geen doorspuiten. Verwijder eerst het doorspuiten.",
  ],
  [
    "A level setting lies outside the period",
    "Een peil valt dan buiten de periode van de drainage. Pas eerst de peilen aan.",
  ],
  [
    "A level setting lies below the drain depth",
    "Een peil ligt dan onder de draindiepte. Pas eerst de peilen aan.",
  ],
  [
    "A flushing lies outside the period",
    "Doorspuiten valt dan buiten de periode van de drainage. Pas eerst de datums aan.",
  ],
  [
    "Only controlled drainage has level settings",
    "Alleen bij peilgestuurde drainage kun je een peil instellen.",
  ],
  [
    "The level setting lies outside the period",
    "Deze datum valt buiten de periode van de drainage.",
  ],
  ["cannot lie above the surface", "Het peil kan niet boven maaiveld liggen."],
  ["cannot lie below the drain depth", "Het peil kan niet onder de draindiepte liggen."],
  ["A field without drainage has no flushings", "Bij Geen drainage hoort geen doorspuiten."],
  ["The flushing lies outside the period", "Deze datum valt buiten de periode van de drainage."],
  ["already has a level setting on this date", "Op deze datum is al een peil ingesteld."],
  ["already flushed on this date", "Op deze datum is doorspuiten al vastgelegd."],
  [
    "Only the first drainage of a field can have an unknown start",
    "Dit perceel had al eerder drainage. Vul in vanaf wanneer deze drainage er ligt.",
  ],
  [
    "already has an onderbemaling status on this date",
    "Op deze datum is al een status voor onderbemaling vastgelegd.",
  ],
]

/**
 * Returns the Dutch message for a rule of the drainage data model that a change broke.
 *
 * @param message - The message of the `DrainageRuleError` from fdm-core.
 * @returns The message for the user; a general message for an unknown rule.
 */
export function getDrainageRuleMessage(message: string): string {
  for (const [part, userMessage] of DRAINAGE_RULE_MESSAGES) {
    if (message.includes(part)) return userMessage
  }
  return "Deze wijziging past niet bij de andere gegevens van de drainage."
}

/** The start of the message for a drainage that needs a start date (see `periodForUnknownStart`). */
export const UNKNOWN_START_NOT_FIRST =
  "Only the first drainage of a field can have an unknown start"

/**
 * The period of a drainage that is added without a start date, as seen from `year`.
 *
 * An unknown start is only possible for the first drainage of a field: a field that had an earlier
 * drainage needs the date. "No drainage" (`none`) is the exception: without drains, it starts the
 * day after the earlier drainage ended. When a later drainage exists, the new one ends the day
 * before it starts.
 *
 * @param drainages - The drainages of the field.
 * @param year - The calendar year the drainage is added for.
 * @param type - The type of the new drainage.
 * @returns The start and end to save, `null` when the start date is needed, or `"occupied"` when
 *   the earlier drainage lasts until the end of the year, so no day is left for the new one.
 */
export function periodForUnknownStart(
  drainages: { b_drainage_start: Date | null; b_drainage_end: Date | null }[],
  year: number,
  type: string,
): { b_drainage_start: Date | null; b_drainage_end: Date | null } | null | "occupied" {
  const nextYearStart = new Date(year + 1, 0, 1)
  let start: Date | null = null
  let end: Date | null = null
  for (const drainage of drainages) {
    // An earlier drainage that ended before or during the year
    if (drainage.b_drainage_end && drainage.b_drainage_end < nextYearStart) {
      const dayAfter = startOfDay(addDays(drainage.b_drainage_end, 1))
      if (!start || dayAfter > start) start = dayAfter
    }
    if (drainage.b_drainage_start && drainage.b_drainage_start >= nextYearStart) {
      const dayBefore = subDays(startOfDay(drainage.b_drainage_start), 1)
      if (!end || dayBefore < end) end = dayBefore
    }
  }
  if (start && (start >= nextYearStart || (end && end < start))) return "occupied"
  if (start && type !== "none") return null
  return { b_drainage_start: start, b_drainage_end: end }
}
