import type { CatalogueCropProtectionUseRestriction } from "../cropprotection.types"
import type { CtgbRestriction } from "./ctgb-api.types"

/** Location that Ctgb uses for groundwater protection areas */
const GROUNDWATER_PROTECTION_AREAS = "in grondwaterbeschermingsgebieden"

const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"]

const MONTH_NAME =
  "(?:januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)"
/** "1 september tot 1 maart"; the last day is only in the period with "tot en met" */
const PERIOD = new RegExp(`(\\d{1,2} ${MONTH_NAME}) tot (en met )?(\\d{1,2} ${MONTH_NAME})`)
/** "in september niet" */
const MONTH_WITHOUT_USE = new RegExp(`in (${MONTH_NAME}) niet`)
const ANY_MONTH = new RegExp(`\\b${MONTH_NAME}\\b`)

/**
 * Sentences that forbid the use in groundwater protection areas without any exception, after
 * `simplify`. "In de onbedekte teelt" is no exception, because the catalogue has only open-field uses.
 */
const BAN_SENTENCE = new RegExp(
  [
    "^om het grondwater te beschermen mag dit (middel|product) ",
    "(in (de )?onbedekte teelt(en)? )?",
    "(niet worden (gebruikt|toegepast)|niet (gebruikt|toegepast) worden) ",
    "in grondwaterbeschermingsgebieden",
    "( in (de )?onbedekte teelt(en)?( en walkin tunnels)?)?$",
  ].join(""),
)

/** One place, period and sentence, as Ctgb gives them. */
interface RestrictionParts {
  "{locatie}"?: string
  "{start}"?: string
  "{eind}"?: string
  "{zin}"?: string
}

/**
 * Translates the restrictions of a use.
 *
 * Every restriction has a place, a period and a sentence. The sentence is the text on the label, so
 * it wins when the other parts do not agree with it:
 * - a sentence about groundwater protection areas gets that location;
 * - when Ctgb mixed up the parts of several restrictions, or when the period is not the one in the
 *   sentence, the period is left out and the case is reported.
 *
 * @param restrictions - Restrictions of one use from the Ctgb API
 * @returns The restrictions, and a warning for each one that needs a check
 */
export function mapRestrictions(restrictions: CtgbRestriction[] = []): {
  restrictions: CatalogueCropProtectionUseRestriction[]
  warnings: string[]
} {
  const warnings: string[] = []
  const mapped = restrictions.flatMap((restriction) => {
    const { sets, mixed } = splitParameters(restriction)
    if (!sets.length) warnings.push("restriction without parameters")
    return sets.flatMap((parts) => {
      const sentence = parts["{zin}"]?.replace(/\s+/g, " ").trim()
      if (!sentence) {
        warnings.push("restriction without a sentence")
        return []
      }

      const text = simplify(sentence)
      let location = parts["{locatie}"]?.trim() ?? ""
      if (text.includes(GROUNDWATER_PROTECTION_AREAS)) {
        if (location !== GROUNDWATER_PROTECTION_AREAS) {
          warnings.push(`restriction with location "${location}" is about groundwater areas`)
        }
        location = GROUNDWATER_PROTECTION_AREAS
      } else if (mixed) {
        location = "in Nederland"
      }

      let start = toMonthDay(parts["{start}"])
      let end = toMonthDay(parts["{eind}"])
      if (mixed || !start || !end || hasOtherPeriod(text, start, end)) {
        warnings.push(`restriction with an unclear period: ${sentence}`)
        start = null
        end = null
      } else if (isEndExcluded(text)) {
        end = getDayBefore(end)
      }

      // A ban sentence names no period, so it applies all year
      const type = BAN_SENTENCE.test(text) ? ("ban" as const) : ("condition" as const)
      return [{ category: restriction.category ?? "", location, type, start, end, sentence }]
    })
  })
  return { restrictions: mapped, warnings }
}

/**
 * Splits the parameters into one set per restriction: the first of each code belong together, then
 * the second of each code.
 *
 * With several restrictions this only works when Ctgb gives the parts of each one together. `mixed`
 * is true when it did not: the codes come in another order each time, or a sentence does not agree
 * with its own location or period. The parts may then belong to another sentence.
 */
function splitParameters({ parameters = [] }: CtgbRestriction): {
  sets: RestrictionParts[]
  mixed: boolean
} {
  const sets: RestrictionParts[] = []
  const counts = new Map<string, number>()
  for (const { code, value } of parameters) {
    const index = counts.get(code) ?? 0
    counts.set(code, index + 1)
    sets[index] = { ...sets[index], [code]: value }
  }

  const size = parameters.length / sets.length
  const mixed =
    parameters.some(({ code }, index) => code !== parameters[index % size]?.code) ||
    sets.some((parts) => {
      const text = simplify(parts["{zin}"] ?? "")
      return (
        (text.includes(GROUNDWATER_PROTECTION_AREAS) &&
          parts["{locatie}"]?.trim() !== GROUNDWATER_PROTECTION_AREAS) ||
        hasOtherPeriod(text, toMonthDay(parts["{start}"]), toMonthDay(parts["{eind}"]))
      )
    })
  return { sets, mixed: sets.length > 1 && mixed }
}

/** Lower case, without hyphens and without the full stop at the end. */
function simplify(sentence: string): string {
  return sentence
    .toLowerCase()
    .replace(/-\s*/g, "")
    .replace(/[\s.]+$/, "")
}

/**
 * Whether a period is not the one in the sentence. Without a month in the sentence, the restriction
 * applies all year. Ctgb sometimes gives the period in which the product may be used instead.
 */
function hasOtherPeriod(text: string, start: string | null, end: string | null): boolean {
  const [, first, , last] = PERIOD.exec(text) ?? []
  if (first && last) return toSentenceDay(first) !== start || toSentenceDay(last) !== end

  const [, month] = MONTH_WITHOUT_USE.exec(text) ?? []
  if (month) {
    // The sentence is about the whole month
    const firstDay = toSentenceDay(`1 ${month}`)
    return !firstDay || start !== firstDay || end !== getLastDayOfMonth(firstDay)
  }
  return !ANY_MONTH.test(text) && !(start === "01-01" && end === "12-31")
}

/** Whether the sentence has "tot" without "en met": the day it names is then not in the period. */
function isEndExcluded(text: string): boolean {
  const period = PERIOD.exec(text)
  return period !== null && !period[2]
}

/** Gives the day before, in a leap year: "03-01" becomes "02-29". */
function getDayBefore(monthDay: string): string {
  const [month, day] = monthDay.split("-").map(Number)
  return new Date(Date.UTC(2000, month - 1, day - 1)).toISOString().slice(5, 10)
}

/** Gives the last day of the month, in a leap year: "02-01" becomes "02-29". */
function getLastDayOfMonth(monthDay: string): string {
  return new Date(Date.UTC(2000, Number(monthDay.slice(0, 2)), 0)).toISOString().slice(5, 10)
}

/** Converts "1 september" to "09-01". */
function toSentenceDay(date: string): string | null {
  const [day, month] = date.split(" ")
  // "maart" is the only month whose first three letters differ from the abbreviation
  return toMonthDay(`${day}/${month === "maart" ? "mrt" : month.slice(0, 3)}`)
}

/** Converts "01/sep." to "09-01"; `null` when it is not a day and a Dutch month. */
function toMonthDay(text: string | undefined): string | null {
  const [, day, name] = /^(\d{1,2})\/([a-z]{3})\.?$/.exec(text?.trim() ?? "") ?? []
  const month = MONTHS.indexOf(name) + 1
  // 2000 is a leap year, so 29 February counts as a day
  const daysInMonth = new Date(Date.UTC(2000, month, 0)).getUTCDate()
  if (!month || Number(day) < 1 || Number(day) > daysInMonth) return null
  return `${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`
}
