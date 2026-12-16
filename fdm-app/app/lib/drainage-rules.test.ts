import { describe, expect, it } from "vitest"
import { getDrainageRuleMessage } from "./drainage-rules"

describe("getDrainageRuleMessage", () => {
  it("translates the rules of the drainage data model", () => {
    expect(
      getDrainageRuleMessage(
        "The field already has a drainage in this period; replace or end that drainage first",
      ),
    ).toBe("Dit perceel heeft in deze periode al drainage. Vervang die, of stel die eerst buiten gebruik.")
    expect(getDrainageRuleMessage("The level cannot lie below the drain depth")).toBe(
      "Het peil kan niet onder de draindiepte liggen.",
    )
    expect(
      getDrainageRuleMessage(
        "The drainage has level settings, which only controlled drainage has; delete them first",
      ),
    ).toBe("Alleen peilgestuurde drainage heeft peilen. Verwijder eerst de peilen.")
  })

  it("tells apart a level setting that a change would move out of the period", () => {
    expect(getDrainageRuleMessage("A level setting lies outside the period of the drainage")).toBe(
      "Een peil valt dan buiten de periode van de drainage. Pas eerst de peilen aan.",
    )
    expect(
      getDrainageRuleMessage("The level setting lies outside the period of the drainage"),
    ).toBe("Deze datum valt buiten de periode van de drainage.")
  })

  it("falls back to a general message for an unknown rule", () => {
    expect(getDrainageRuleMessage("Something new")).toBe(
      "Deze wijziging past niet bij de andere gegevens van de drainage.",
    )
  })
})
