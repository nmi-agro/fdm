import type { AppLookupResult } from "~/lib/portal-import.server"

/** The reasons a user can ask for help from the NMI Portal import lookup screen. */
export const PORTAL_IMPORT_SUPPORT_INTENTS = [
  "support_error",
  "support_none",
  "support_already_imported",
] as const

export type PortalImportSupportIntent = (typeof PORTAL_IMPORT_SUPPORT_INTENTS)[number]

/** A pre-filled support ticket: the message and, if known, the farm it is about. */
export interface PortalImportSupportMessage {
  message: string
  context_farm_id?: string
}

/**
 * Builds the pre-filled support message for the NMI Portal import.
 *
 * The text follows the reason the user chose on the lookup screen. A fresh lookup adds details,
 * such as the farm name or the error message, when it has them. The message never contains
 * identifiers of the legacy portal or the email address: the ticket is linked to the user anyway.
 *
 * @param intent - The reason the user asks for help.
 * @param lookup - The result of a fresh lookup of the user's legacy farm.
 * @returns The message to be pre-filled and, for a farm that was imported before, its id as ticket
 * context.
 */
export function buildPortalImportSupportMessage(
  intent: PortalImportSupportIntent,
  lookup: AppLookupResult,
): PortalImportSupportMessage {
  const lines: string[] = []
  let context_farm_id: string | undefined

  const foundFarmName = lookup.result === "found" ? lookup.farm.b_name_farm : null

  if (intent === "support_none") {
    lines.push(
      "Ik wil mijn bedrijf importeren uit NMI Portal, maar er is geen bedrijf gevonden bij het e-mailadres waarmee ik ben ingelogd.",
    )
    if (lookup.result === "found") {
      lines.push(
        foundFarmName
          ? `Bij een nieuwe poging werd het bedrijf ${foundFarmName} wel gevonden.`
          : "Bij een nieuwe poging werd wel een bedrijf gevonden.",
      )
    }
  } else if (intent === "support_error") {
    lines.push("Bij het opzoeken van mijn bedrijf in NMI Portal ging iets mis.")
    if (lookup.result === "error") {
      lines.push(`Foutmelding: ${lookup.error}`)
    } else if (lookup.result === "found" && foundFarmName) {
      lines.push(`Het gaat om het bedrijf ${foundFarmName}.`)
    }
  } else {
    const farm = lookup.result === "already_imported" ? lookup.farm : null
    lines.push(
      farm?.b_name_farm
        ? `Mijn bedrijf ${farm.b_name_farm} uit NMI Portal is al geïmporteerd.`
        : "Mijn bedrijf uit NMI Portal is al geïmporteerd.",
    )
    if (farm) {
      context_farm_id = farm.b_id_farm
    }
  }

  lines.push("", "Mijn vraag:", "")

  return { message: lines.join("\n"), ...(context_farm_id ? { context_farm_id } : {}) }
}
