/**
 * Classes and factors of the Dutch livestock-unit (GVE) method.
 *
 * Sources, in order of precedence:
 * 1. RVO, "Omrekentabel grootvee-eenheid". This is the table Dutch schemes for grazing animals
 *    use. It follows the simplified table of Commission Implementing Regulation (EU) 2021/2290,
 *    annex point 12(b), and adds rabbit does (allowed by point 12(d)). The page has no date or
 *    version; it was read on 30 November 2026.
 * 2. Regulation (EU) 2021/2290, annex point 12(b), for an animal class RVO's table does not list.
 *    It has the same values as RVO's table, so no current category falls back to it.
 * 3. Subsidieregeling extensivering melkveehouderij (Stcrt. 2026, 15245), bijlage 1, for deer,
 *    which neither table lists.
 *
 * Categories in none of these sources count 0 livestock units.
 *
 * @see https://www.rvo.nl/form/omrekentabel-grootvee-eenheid
 * @see https://eur-lex.europa.eu/eli/reg_impl/2021/2290/oj/eng
 * @see https://zoek.officielebekendmakingen.nl/stcrt-2026-15245.html
 */
import type { LivestockUnitSource } from "../types"

/** The sources of the Dutch method, in order of precedence. */
export const NL_RVO_SOURCES = [
  {
    id: "rvo",
    title: "RVO, Omrekentabel grootvee-eenheid",
    url: "https://www.rvo.nl/form/omrekentabel-grootvee-eenheid",
    read: "2026-11-30",
  },
  {
    id: "cap",
    title: "Commission Implementing Regulation (EU) 2021/2290, annex point 12(b)",
    url: "https://eur-lex.europa.eu/eli/reg_impl/2021/2290/oj/eng",
  },
  {
    id: "sem",
    title: "Subsidieregeling extensivering melkveehouderij, Stcrt. 2026, 15245, bijlage 1",
    url: "https://zoek.officielebekendmakingen.nl/stcrt-2026-15245.html",
  },
] as const satisfies readonly LivestockUnitSource[]

/** Identifier of a source of the Dutch method. */
export type NlRvoSourceId = (typeof NL_RVO_SOURCES)[number]["id"]

/** A class of animals with one livestock-unit factor. */
export interface NlRvoClass {
  /** Livestock units (GVE) per animal. */
  factor: number
  source: NlRvoSourceId
}

/** The classes of the Dutch method with their livestock units (GVE) per animal. */
export const NL_RVO_CLASSES = {
  /** Bovine animals under 6 months, including water buffalo. */
  cattle_under_6_months: { factor: 0.4, source: "rvo" },
  /** Bovine animals from 6 months up to their 2nd birthday ("jonger dan 2 jaar"). */
  cattle_6_months_to_2_years: { factor: 0.6, source: "rvo" },
  /** Bovine animals from their 2nd birthday. */
  cattle_2_years_and_over: { factor: 1, source: "rvo" },
  /** Horses, ponies and donkeys. */
  equidae: { factor: 1, source: "rvo" },
  sheep_and_goats: { factor: 0.15, source: "rvo" },
  /** Breeding sows over 50 kg. */
  breeding_sows: { factor: 0.5, source: "rvo" },
  other_pigs: { factor: 0.3, source: "rvo" },
  laying_hens: { factor: 0.014, source: "rvo" },
  other_poultry: { factor: 0.03, source: "rvo" },
  rabbit_does: { factor: 0.02, source: "rvo" },
  deer: { factor: 0.15, source: "sem" },
} as const satisfies Record<string, NlRvoClass>

/** Identifier of a class of the Dutch method. */
export type NlRvoClassId = keyof typeof NL_RVO_CLASSES
