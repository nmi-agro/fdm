import { describe, expect, it } from "vitest"
import type { CtgbAuthorisation, CtgbLabelGroup } from "./ctgb-api.types"
import { getExclusionReason, getUseUpEnd, selectUses, toDutchDate } from "./ctgb-map"
import { loadFixture } from "./fixtures/load"
import { fixtureProducts, fixturesDate } from "./fixtures/products"

/** A synthetic product that is in the catalogue, unless the given fields change that. */
function makeProduct(
  authorisation: CtgbAuthorisation["authorisation"],
  rest: Partial<CtgbAuthorisation> = {},
): CtgbAuthorisation {
  return {
    id: "1",
    name: "Testmiddel",
    userType: { type: "Professional" },
    authorisationType: { type: "Regulier" },
    authorisation,
    uses: [{ nameOfUse: { name: "WG 01" }, targetLocations: [{ id: 2 }] }],
    ...rest,
  }
}

const label = (graceUsageDate?: string, type = "Professional"): CtgbLabelGroup => ({
  userType: { type },
  wCodings: [{ graceUsageDate }],
})

describe("toDutchDate", () => {
  it.each([
    ["2028-10-30T23:00:00Z", "2028-10-31"], // winter time
    ["2019-05-02T22:00:00Z", "2019-05-03"], // summer time
    ["2026-12-31T23:00:00Z", "2027-01-01"], // next year
  ])("converts %s to %s", (timestamp, date) => {
    expect(toDutchDate(timestamp)).toBe(date)
  })

  it.each([undefined, "7777-07-06T22:00:00Z", "9999-12-30T23:00:00Z"])(
    "gives null for %s",
    (timestamp) => {
      expect(toDutchDate(timestamp)).toBeNull()
    },
  )

  it("throws on a text that is not a date", () => {
    expect(() => toDutchDate("onbekend")).toThrow(RangeError)
  })
})

describe("getUseUpEnd", () => {
  it.each([
    ["luna-sensation", "2027-01-30"], // expired, stocks may still be used
    ["fontelis", "2026-05-31"],
    ["dagonis", null], // authorised; an earlier label has a later date
    ["rosan", null], // authorised, no current label, the date is before the expiry
    ["natuurazijn", null], // no end date
    ["tachigaren-ls", null], // no labels
  ])("%s: %s", (file, date) => {
    expect(getUseUpEnd(loadFixture(file))).toBe(date)
  })

  it("takes the latest date of the professional labels", () => {
    const product = makeProduct({
      expirationDate: "2025-01-30T23:00:00Z",
      previous: [
        label("2025-06-29T22:00:00Z"),
        label("2026-01-30T23:00:00Z"),
        label(),
        label("2026-07-30T22:00:00Z", "NonProfessional"),
      ],
    })
    expect(getUseUpEnd(product)).toBe("2026-01-31")
  })
})

describe("selectUses", () => {
  const names = (file: string) => selectUses(loadFixture(file)).map((use) => use.nameOfUse.name)

  it("leaves out uses that are only indoors", () => {
    expect(names("dagonis")).toEqual(["WG 01", "WG 03", "WG 08b"])
  })

  it("leaves out uses for non-professional users", () => {
    expect(names("thiovit-jet")).toEqual(["# WG 01"])
  })

  it("gives an empty list for a product without uses", () => {
    expect(selectUses(makeProduct({}, { uses: undefined }))).toEqual([])
  })
})

describe("getExclusionReason", () => {
  const excluded: Record<string, string> = {
    clonex: "non-professional",
    "freshline-fruteen": "no open-field use",
    "thiovit-jet-expired": "expired",
  }

  it.each(fixtureProducts)("$file", ({ file }) => {
    expect(getExclusionReason(loadFixture(file), fixturesDate)).toBe(excluded[file] ?? null)
  })

  it("leaves out a product that has only non-professional uses in the open field", () => {
    const uses = [
      {
        nameOfUse: { name: "WG 01" },
        userType: { type: "NonProfessional" },
        targetLocations: [{ id: 2 }],
      },
    ]
    expect(getExclusionReason(makeProduct({}, { uses }), "2026-12-24")).toBe("no open-field use")
  })

  it("keeps a product until 18 months after it expired", () => {
    const product = makeProduct({ expirationDate: "2025-06-23T22:00:00Z" }) // 24 June
    expect(getExclusionReason(product, "2026-12-24")).toBeNull()
    expect(getExclusionReason(product, "2026-12-25")).toBe("expired")
  })

  it("keeps a product until 18 months after the last day stocks could be used", () => {
    const product = makeProduct({
      expirationDate: "2024-06-23T22:00:00Z",
      previous: [label("2025-06-23T22:00:00Z")],
    })
    expect(getExclusionReason(product, "2026-12-24")).toBeNull()
    expect(getExclusionReason(product, "2026-12-25")).toBe("expired")
  })

  it("uses the last day of the month when the day does not exist", () => {
    const product = makeProduct({ expirationDate: "2025-02-27T23:00:00Z" }) // 28 February
    expect(getExclusionReason(product, "2026-08-31")).toBeNull()
    expect(getExclusionReason(product, "2026-09-01")).toBe("expired")
  })
})
