import type { GrazingBalanceInfo, GrazingSkipReason } from "@nmi-agro/fdm-calculator"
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

/** Where a note can be resolved: the grazing of the field, or the herds of the farm. */
export type GrazingNoteTarget = "grazing" | "livestock"

/** A note on the grazing terms, with the page where it can be resolved, if any. */
export interface GrazingNote {
  text: string
  target?: GrazingNoteTarget
  /** The grazing of the note. */
  l_id_grazing: string
}

/**
 * Notes on how the grazing terms of a field were calculated, as short Dutch text: what to check or
 * complete (skipped grazings, grass check).
 */
export interface GrazingNotes {
  /** Things the user can check or complete, per grazing. */
  attention: GrazingNote[]
  /** Number of grazings that are left out of the balance. */
  skipped: number
  /** The pages where the notes can be resolved, each once, in the order of the notes. */
  targets: GrazingNoteTarget[]
}

/** The text and page of a reason why a grazing is left out. */
type SkipReasonNote = Omit<GrazingNote, "l_id_grazing">

/** Why a grazing is left out, as the end of "Beweiding … telt niet mee: …". */
const SKIP_REASONS: Record<GrazingSkipReason, SkipReasonNote> = {
  no_field: { text: "de beweiding is niet aan dit perceel gekoppeld", target: "grazing" },
  // No link: the outline of a field cannot be changed after it was added
  no_area: { text: "het perceel heeft geen oppervlakte" },
  no_hours: { text: "er zijn geen uren buiten ingevuld", target: "grazing" },
  no_herd: {
    text: "er is geen koppel gekozen, of de koppel bestaat niet meer",
    target: "grazing",
  },
  no_defaults: {
    text: "voor deze diercategorie zijn geen kengetallen beschikbaar",
    target: "livestock",
  },
}

/** Shown instead of `no_defaults` when the herd has no animal category at all. */
const NO_CATEGORY: SkipReasonNote = {
  text: "de koppel heeft geen diercategorie, vul die in bij de koppel",
  target: "livestock",
}

const formatKg = (value: number) =>
  new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 0 }).format(value)

/**
 * Builds the grazing notes of a field from the grazing information of its balance.
 *
 * @param info - The grazing information of the field balance (`balance.grazing`).
 * @param grazings - The grazings of the field input, for their periods and herds.
 * @param herds - The herds of the field input, to tell a herd without animal category from a
 *   category without defaults.
 * @returns The notes, or `null` for a field without grazing information.
 */
export function getGrazingNotes(
  info: GrazingBalanceInfo | undefined,
  grazings: GrazingPeriod[],
  herds: GrazingHerd[] = [],
): GrazingNotes | null {
  if (!info) return null
  const byId = new Map(grazings.map((grazing) => [grazing.l_id_grazing, grazing]))
  const herdsById = new Map(herds.map((herd) => [herd.l_id_herd, herd]))
  const label = (id: string) => {
    const grazing = byId.get(id)
    return grazing ? `Beweiding ${formatGrazingPeriod(grazing)}` : "Een beweiding"
  }
  const skipReason = (record: GrazingBalanceInfo["incompleteRecords"][number]): SkipReasonNote => {
    const herdId = byId.get(record.l_id_grazing)?.l_id_herd
    const herd = herdId ? herdsById.get(herdId) : undefined
    if (record.reason === "no_defaults" && herd && !herd.l_id_category) return NO_CATEGORY
    // A cached result can hold a reason that is no longer used
    return (
      (SKIP_REASONS as Partial<Record<string, SkipReasonNote>>)[record.reason] ?? {
        text: "de gegevens zijn onvolledig",
        target: "grazing",
      }
    )
  }

  const attention: GrazingNote[] = []
  for (const record of info.incompleteRecords) {
    const reason = skipReason(record)
    attention.push({
      text: `${label(record.l_id_grazing)} telt niet mee: ${reason.text}.`,
      target: reason.target,
      l_id_grazing: record.l_id_grazing,
    })
  }
  // The grass check matters for every balance: too many animals or hours, or too small an area,
  // also overestimates the excreta
  for (const warning of info.grassCheckWarnings) {
    attention.push({
      text: `${label(warning.l_id_grazing)}: de dieren aten meer gras (${formatKg(warning.grassIntakeKgDm)} kg ds) dan er naar schatting stond (${formatKg(warning.grassOnOfferKgDm)} kg ds). Controleer het aantal dieren, de uren buiten en de beweide oppervlakte.`,
      target: "grazing",
      l_id_grazing: warning.l_id_grazing,
    })
  }

  const targets = [...new Set(attention.flatMap((note) => (note.target ? [note.target] : [])))]
  return {
    attention,
    skipped: new Set(info.incompleteRecords.map((record) => record.l_id_grazing)).size,
    targets,
  }
}
