import { describe, expect, it } from "vitest"
import { assertCoatColorMatchesSpecies, getAnimalCoatColorOptions } from "./animal-coat-color"

const values = (l_specie: string, date: Date) =>
  getAnimalCoatColorOptions(l_specie, date).map((option) => option.value)

describe("getAnimalCoatColorOptions", () => {
  it("offers the coat colours of the species", () => {
    const cattle = values("cattle", new Date("2026-06-01T12:00:00Z"))
    expect(cattle).toContain("rvo_ZB")
    expect(cattle).not.toContain("rvo_VOS")
    expect(values("pony", new Date("2026-06-01T12:00:00Z"))).toContain("rvo_VOS")
  })

  it("offers only the coat colours valid on the day", () => {
    const before = values("horse", new Date("2018-05-24T12:00:00Z"))
    const after = values("horse", new Date("2018-05-25T12:00:00Z"))
    // Ended on 25 May 2018
    expect(before).toContain("rvo_GRS")
    expect(after).not.toContain("rvo_GRS")
    // Started on 25 May 2018
    expect(before).not.toContain("rvo_ACP")
    expect(after).toContain("rvo_ACP")
  })

  it("offers none for a species without coat colours", () => {
    expect(values("sheep", new Date("2026-06-01T12:00:00Z"))).toEqual([])
  })
})

describe("assertCoatColorMatchesSpecies", () => {
  it("accepts a coat colour of the species, also one that ended", () => {
    expect(() => assertCoatColorMatchesSpecies("rvo_ZB", "cattle")).not.toThrow()
    expect(() => assertCoatColorMatchesSpecies("rvo_GRS", "horse")).not.toThrow()
  })

  it("rejects a coat colour of another species or an unknown one", () => {
    expect(() => assertCoatColorMatchesSpecies("rvo_VOS", "cattle")).toThrow()
    expect(() => assertCoatColorMatchesSpecies("rvo_ZB", "sheep")).toThrow()
    expect(() => assertCoatColorMatchesSpecies("Zwartbont", "cattle")).toThrow()
  })
})
