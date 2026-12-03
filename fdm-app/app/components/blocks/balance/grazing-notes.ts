import type { GrazingBalanceInfo } from "@nmi-agro/fdm-calculator"
import { formatGrazingPeriod } from "./grazing-period"

/** A grazing of the field input, for its period and herd. */
type GrazingPeriod = {
  l_id_grazing: string
  l_id_herd?: string
  l_grazing_start: Date
  l_grazing_end?: Date | null
}

/** A herd of the field input, for its animal category. */
type GrazingHerd = { l_id_herd: string; l_id_category?: string | null }

/** The balances that show grazing notes; each shows only what matters for it. */
export type GrazingNotesBalance = "nitrogen" | "phosphate" | "organic-matter"

/**
 * Where a note can be resolved: the grazing, the soil analyses, the cultivations or the settings of
 * the field, or the herds of the farm.
 */
export type GrazingNoteTarget = "grazing" | "soil" | "cultivation" | "field" | "livestock"

/** A note on the grazing terms, with the page where it can be resolved, if any. */
export interface GrazingNote {
  text: string
  target?: GrazingNoteTarget
  /** The grazing of the note; absent for a note of the field. */
  l_id_grazing?: string
}

/**
 * Notes on how the grazing terms of a field were calculated, as short Dutch text: what to check or
 * complete (skipped grazings, missing data, grass check) and the basis of the values (national
 * defaults).
 */
export interface GrazingNotes {
  /** Things the user can check or complete: notes of the field first, then per grazing. */
  attention: GrazingNote[]
  /** Number of grazings that are left out of the balance. */
  skipped: number
  /** The pages where the notes can be resolved, each once, in the order of the notes. */
  targets: GrazingNoteTarget[]
  /** The basis of the values, always shown for a field with grazing. */
  basis: string
}

/** Why a grazing is left out, as the end of "Beweiding … telt niet mee: …". */
const SKIP_REASONS: Record<string, GrazingNote> = {
  no_field: { text: "de beweiding is niet aan dit perceel gekoppeld", target: "grazing" },
  no_area: { text: "het perceel heeft geen oppervlakte", target: "field" },
  no_hours: { text: "er zijn geen uren buiten ingevuld", target: "grazing" },
  no_grassland: { text: "er staat geen grasland op het perceel", target: "cultivation" },
  no_herd: {
    text: "er is geen koppel gekozen, of de koppel bestaat niet meer",
    target: "grazing",
  },
  no_defaults: {
    text: "voor deze diercategorie zijn geen landelijke kengetallen beschikbaar",
    target: "livestock",
  },
}

/** Shown instead of `no_defaults` when the herd has no animal category at all. */
const NO_CATEGORY: GrazingNote = {
  text: "de koppel heeft geen diercategorie, vul die in bij de koppel",
  target: "livestock",
}

/**
 * The flags per grazing. Flags of the field (`field: true`, from its soil analysis) are the same for
 * every grazing and are shown once as a whole sentence, without a grazing.
 */
const FLAGS: Record<
  string,
  { text: string; target?: GrazingNoteTarget; balances: GrazingNotesBalance[]; field?: boolean }
> = {
  cec_missing: {
    text: "Geen CEC in de bodemanalyse: de ammoniakemissie uit beweiding is berekend met de landelijke emissiefactor. Vul de CEC aan bij de bodemanalyse.",
    target: "soil",
    balances: ["nitrogen"],
    field: true,
  },
  cec_above_zero_point: {
    text: "De CEC is zeer hoog (boven ca. 556 mmol+/kg), daarom is de ammoniakemissie uit beweiding op 0 gezet. Controleer of de CEC klopt.",
    target: "soil",
    balances: ["nitrogen"],
    field: true,
  },
  n_content_missing: {
    text: "het stikstofgehalte van het gras is niet bekend, dus de grasopname telt niet mee. Vul het gehalte aan bij een oogst van het grasland",
    target: "cultivation",
    balances: ["nitrogen"],
  },
  p_content_missing: {
    text: "het fosfaatgehalte van het gras is niet bekend, dus de grasopname telt niet mee. Vul het gehalte aan bij een oogst van het grasland",
    target: "cultivation",
    balances: ["phosphate"],
  },
  removal_skipped_harvest: {
    text: "op een dag van deze beweiding is ook een maaisnede van dit grasland geregistreerd. Om dubbeltelling te voorkomen telt op die dag alleen de maaisnede mee, niet de grasopname",
    balances: ["nitrogen", "phosphate"],
  },
}

const formatKg = (value: number) =>
  new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 0 }).format(value)

/**
 * Builds the grazing notes of a field from the grazing information of its balance.
 *
 * @param info - The grazing information of the field balance (`balance.grazing`).
 * @param grazings - The grazings of the field input, for their periods and herds.
 * @param balance - The balance the notes are for.
 * @param herds - The herds of the field input, to tell a herd without animal category from a
 *   category without defaults.
 * @returns The notes, or `null` for a field without grazing information.
 */
export function getGrazingNotes(
  info: GrazingBalanceInfo | undefined,
  grazings: GrazingPeriod[],
  balance: GrazingNotesBalance,
  herds: GrazingHerd[] = [],
): GrazingNotes | null {
  if (!info) return null
  const byId = new Map(grazings.map((grazing) => [grazing.l_id_grazing, grazing]))
  const herdsById = new Map(herds.map((herd) => [herd.l_id_herd, herd]))
  const label = (id: string) => {
    const grazing = byId.get(id)
    return grazing ? `Beweiding ${formatGrazingPeriod(grazing)}` : "Een beweiding"
  }
  const skipReason = (record: GrazingBalanceInfo["incompleteRecords"][number]): GrazingNote => {
    const herdId = byId.get(record.l_id_grazing)?.l_id_herd
    const herd = herdId ? herdsById.get(herdId) : undefined
    if (record.reason === "no_defaults" && herd && !herd.l_id_category) return NO_CATEGORY
    return SKIP_REASONS[record.reason] ?? { text: "de gegevens zijn onvolledig", target: "grazing" }
  }

  const fieldNotes: GrazingNote[] = []
  const grazingNotes: GrazingNote[] = []
  for (const record of info.incompleteRecords) {
    const reason = skipReason(record)
    grazingNotes.push({
      text: `${label(record.l_id_grazing)} telt niet mee: ${reason.text}.`,
      target: reason.target,
      l_id_grazing: record.l_id_grazing,
    })
  }
  for (const flag of info.flags) {
    const known = FLAGS[flag.code]
    if (!known || !known.balances.includes(balance)) continue
    if (known.field) {
      fieldNotes.push({ text: known.text, target: known.target })
    } else {
      grazingNotes.push({
        text: `${label(flag.l_id_grazing)}: ${known.text}.`,
        target: known.target,
        l_id_grazing: flag.l_id_grazing,
      })
    }
  }
  // The grass check is about the grass eaten: not relevant for the organic matter balance
  if (balance !== "organic-matter") {
    for (const warning of info.grassCheckWarnings) {
      grazingNotes.push({
        text: `${label(warning.l_id_grazing)}: de dieren aten meer gras (${formatKg(warning.grassIntakeKgDm)} kg ds) dan er naar schatting stond (${formatKg(warning.grassOnOfferKgDm)} kg ds). Controleer het aantal dieren, de uren buiten en de beweide oppervlakte.`,
        target: "grazing",
        l_id_grazing: warning.l_id_grazing,
      })
    }
  }

  // A note of the field is flagged for every grazing: show it once. Notes of grazings are kept per
  // grazing, also when two grazings share a period and so get the same text
  const seen = new Set<string>()
  const attention = [...fieldNotes, ...grazingNotes].filter((note) => {
    const key = `${note.l_id_grazing ?? ""}|${note.text}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const targets = [...new Set(attention.flatMap((note) => (note.target ? [note.target] : [])))]

  const years = [...info.defaultsUsed.years].sort((a, b) => a - b)
  const basis =
    balance === "organic-matter"
      ? "De mest bij beweiding is berekend met landelijke kengetallen per diercategorie van het CBS"
      : "De mest en de grasopname bij beweiding zijn berekend met landelijke kengetallen per diercategorie van het CBS"
  return {
    attention,
    skipped: new Set(info.incompleteRecords.map((record) => record.l_id_grazing)).size,
    targets,
    basis: years.length > 0 ? `${basis} (${years.join(", ")}).` : `${basis}.`,
  }
}
