import { describe, expect, it } from "vitest"
import type { AppLookupResult } from "~/lib/portal-import.server"
import {
  buildPortalAdviceSupportMessage,
  buildPortalImportSupportMessage,
} from "./portal-import-support"

const found: AppLookupResult = {
  result: "found",
  farm: {
    b_name_farm: "Proefbedrijf Zonneveld",
    b_years_farm: [2025, 2026],
    counts: { fields: 3, cultivations: 4, measures: 0, fertilizer_applications: 2, advisors: 0 },
  },
}

const alreadyImported = {
  result: "already_imported",
  farm: { b_id_farm: "farm_test_1", b_name_farm: "Proefbedrijf Zonneveld" },
} as AppLookupResult

describe("buildPortalImportSupportMessage", () => {
  it("explains that no farm was found", () => {
    const message = buildPortalImportSupportMessage("support_none", { result: "none" })
    expect(message.message).toContain("geen bedrijf gevonden")
    expect(message.message).toContain("Mijn vraag:")
    expect(message.context_farm_id).toBeUndefined()
  })

  it("mentions the farm when a new lookup does find it", () => {
    const message = buildPortalImportSupportMessage("support_none", found)
    expect(message.message).toContain("Proefbedrijf Zonneveld wel gevonden")
  })

  it("includes the error message of a failed lookup", () => {
    const message = buildPortalImportSupportMessage("support_error", {
      result: "error",
      error: "Verzoek duurde te lang.",
    })
    expect(message.message).toContain("ging iets mis")
    expect(message.message).toContain("Foutmelding: Verzoek duurde te lang.")
  })

  it("names the farm when the lookup succeeds after an error", () => {
    const message = buildPortalImportSupportMessage("support_error", found)
    expect(message.message).toContain("Het gaat om het bedrijf Proefbedrijf Zonneveld.")
    expect(message.message).not.toContain("Foutmelding")
  })

  it("names the imported farm and links it as ticket context", () => {
    const message = buildPortalImportSupportMessage("support_already_imported", alreadyImported)
    expect(message.message).toContain("Mijn bedrijf Proefbedrijf Zonneveld uit NMI Portal")
    expect(message.context_farm_id).toBe("farm_test_1")
  })

  it("leaves out the name and context when the imported farm is not accessible", () => {
    const message = buildPortalImportSupportMessage("support_already_imported", {
      result: "already_imported",
      farm: null,
    })
    expect(message.message).toContain("Mijn bedrijf uit NMI Portal is al geïmporteerd.")
    expect(message.context_farm_id).toBeUndefined()
  })
})

describe("buildPortalAdviceSupportMessage", () => {
  it("names the farmer and the farm and asks for the address when none is known", () => {
    const message = buildPortalAdviceSupportMessage(
      "no_address",
      "Jan Testboer",
      "Proefbedrijf Zonneveld",
    )
    expect(message).toContain("de teler Jan Testboer, bedrijf Proefbedrijf Zonneveld")
    expect(message).toContain("geen e-mailadres bekend")
    expect(message).toContain("Het juiste e-mailadres van de teler is:")
  })

  it("says that the invitation doesn't arrive for a wrong address", () => {
    const message = buildPortalAdviceSupportMessage("wrong_address", "Jan Testboer", null)
    expect(message).toContain("de teler Jan Testboer.")
    expect(message).toContain("komt niet aan")
  })

  it("asks to allow another invitation after the invitation limit, without asking for an address", () => {
    const message = buildPortalAdviceSupportMessage("invite_limit", "Jan Testboer", null)
    expect(message).toContain("al 3 keer uitgenodigd")
    expect(message).toContain("Kunt u nog een uitnodiging toestaan?")
    expect(message).not.toContain("e-mailadres")
  })

  it("still reads without names", () => {
    expect(buildPortalAdviceSupportMessage("no_address", null, null)).toContain(
      "adviseur van een teler.",
    )
  })
})
