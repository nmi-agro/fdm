import { describe, expect, it } from "vitest"
import type { CtgbRestriction } from "./ctgb-api.types"
import { mapRestrictions } from "./ctgb-restrictions"

const AREAS = "in grondwaterbeschermingsgebieden"
const NETHERLANDS = "in Nederland"
const BAN = `Om het grondwater te beschermen mag dit middel niet worden gebruikt ${AREAS}.`
const AUTUMN =
  "Om het grondwater te beschermen mag dit middel niet worden gebruikt in de periode van 1 september tot 1 maart."

const place = (value: string) => ({ code: "{locatie}", value })
const start = (value: string) => ({ code: "{start}", value })
const end = (value: string) => ({ code: "{eind}", value })
const sentence = (value: string) => ({ code: "{zin}", value })

const map = (...parameters: NonNullable<CtgbRestriction["parameters"]>) =>
  mapRestrictions([{ category: "Grondwater", parameters }])

describe("mapRestrictions", () => {
  it("gives an empty list without restrictions", () => {
    expect(mapRestrictions(undefined)).toEqual({ restrictions: [], warnings: [] })
  })

  it("translates a ban for the whole year", () => {
    expect(map(place(AREAS), start("01/jan."), end("31/dec."), sentence(` ${BAN}\n`))).toEqual({
      restrictions: [
        {
          category: "Grondwater",
          location: AREAS,
          type: "ban",
          start: "01-01",
          end: "12-31",
          sentence: BAN,
        },
      ],
      warnings: [],
    })
  })

  it.each([
    `Om het grondwater te beschermen mag dit product niet toegepast worden ${AREAS}`,
    `Om het grondwater te beschermen mag dit middel in de onbedekte teelt niet worden gebruikt ${AREAS}.`,
    `Om het grondwater te beschermen mag dit middel niet worden gebruikt ${AREAS} in onbedekte teelten en walk-in tunnels.`,
    "Om het grondwater te beschermen mag dit middel niet worden gebruikt in grondwater- beschermingsgebieden.",
  ])("sees a ban in: %s", (text) => {
    const { restrictions } = map(place(AREAS), start("01/jan."), end("31/dec."), sentence(text))
    expect(restrictions[0].type).toBe("ban")
  })

  it.each([
    `Om het grondwater te beschermen mag dit middel in de teelt van bloembollen niet worden gebruikt ${AREAS}.`,
    `Om het grondwater te beschermen mag dit middel niet worden gebruikt ${AREAS}, tenzij de grond veel organische stof bevat.`,
    `Om het grondwater te beschermen mag dit middel slechts eens per 2 jaar worden toegepast ${AREAS}.`,
    `Om het grondwater te beschermen mag dit middel in grondgebonden, bedekte teelten niet worden gebruikt ${AREAS}.`,
  ])("sees a condition in: %s", (text) => {
    const { restrictions } = map(place(AREAS), start("01/jan."), end("31/dec."), sentence(text))
    expect(restrictions[0].type).toBe("condition")
  })

  it("sees a ban for the whole year when only the period from Ctgb is shorter", () => {
    const { restrictions, warnings } = map(
      place(AREAS),
      start("01/dec."),
      end("31/dec."),
      sentence(BAN),
    )
    expect(restrictions[0]).toMatchObject({ type: "ban", start: null, end: null })
    expect(warnings).toHaveLength(1)
  })

  it.each([
    [
      "31/aug.",
      "01/mei",
      "Om het grondwater te beschermen mag dit middel op zijn vroegst in het 2e kalenderjaar na de laatste toepassing op hetzelfde perceel worden toegepast.",
    ],
    [
      "31/aug.",
      "01/okt.",
      `Om het grondwater te beschermen mag dit product in september niet worden gebruikt ${AREAS}`,
    ],
    [
      "01/sep.",
      "15/sep.",
      `Om het grondwater te beschermen mag dit product in september niet worden gebruikt ${AREAS}`,
    ],
    [
      "01/sep.",
      "31/mrt.",
      `Om het grondwater te beschermen mag dit middel in de onbedekte teelt van aardappelen niet worden gebruikt ${AREAS} van 1 september tot 1 maart.`,
    ],
  ])("leaves out the period %s to %s that is not in: %s", (from, to, text) => {
    const { restrictions, warnings } = map(place(AREAS), start(from), end(to), sentence(text))
    expect(restrictions[0]).toMatchObject({ type: "condition", start: null, end: null })
    expect(warnings.some((warning) => warning.includes("unclear period"))).toBe(true)
  })

  it("keeps the period of one month that the sentence names", () => {
    const text = `Om het grondwater te beschermen mag dit product in september niet worden gebruikt ${AREAS}`
    const { restrictions } = map(place(AREAS), start("01/sep."), end("30/sep."), sentence(text))
    expect(restrictions[0]).toMatchObject({ type: "condition", start: "09-01", end: "09-30" })
  })

  it("reads a month without a full stop", () => {
    const { restrictions } = map(
      place(NETHERLANDS),
      start("01/mei"),
      end("31/jul."),
      sentence("Niet spuiten van mei tot en met juli."),
    )
    expect(restrictions[0]).toMatchObject({ start: "05-01", end: "07-31" })
  })

  it.each([
    ["1 september tot 1 maart", "01/mrt.", "02-29"],
    ["1 september tot en met 1 maart", "01/mrt.", "03-01"],
    ["1 maart tot 1 september", "01/sep.", "08-31"],
    ["1 maart tot 15 september", "15/sep.", "09-14"],
  ])("stores the last day of the period %s", (period, to, last) => {
    const from = period.startsWith("1 maart") ? "01/mrt." : "01/sep."
    const { restrictions, warnings } = map(
      place(NETHERLANDS),
      start(from),
      end(to),
      sentence(`Niet gebruiken van ${period}.`),
    )
    expect(restrictions[0].end).toBe(last)
    expect(warnings).toEqual([])
  })

  it("splits several restrictions in one item", () => {
    const { restrictions, warnings } = map(
      place(NETHERLANDS),
      start("01/sep."),
      end("01/mrt."),
      sentence(AUTUMN),
      place(AREAS),
      start("01/jan."),
      end("31/dec."),
      sentence(BAN),
    )
    expect(restrictions).toMatchObject([
      { location: NETHERLANDS, type: "condition", start: "09-01", end: "02-29", sentence: AUTUMN },
      { location: AREAS, type: "ban", start: "01-01", end: "12-31", sentence: BAN },
    ])
    expect(warnings).toEqual([])
  })

  it.each([
    [
      "the codes come in another order",
      [
        start("01/jan."),
        end("31/dec."),
        place(NETHERLANDS),
        start("01/sep."),
        end("01/mrt."),
        sentence(AUTUMN),
        place(AREAS),
        sentence(BAN),
      ],
    ],
    [
      "the parts do not agree with their sentence",
      [
        end("01/mrt."),
        sentence(AUTUMN),
        place(AREAS),
        start("01/jan."),
        end("31/dec."),
        sentence(BAN),
        place(NETHERLANDS),
        start("01/sep."),
      ],
    ],
  ])("follows the sentences when %s", (_, parameters) => {
    const { restrictions, warnings } = map(...parameters)
    expect(restrictions).toMatchObject([
      { location: NETHERLANDS, type: "condition", start: null, end: null, sentence: AUTUMN },
      { location: AREAS, type: "ban", start: null, end: null, sentence: BAN },
    ])
    expect(warnings.filter((warning) => warning.includes("unclear period"))).toHaveLength(2)
  })

  it("follows a sentence about groundwater areas when the location is the Netherlands", () => {
    const { restrictions, warnings } = map(
      place(NETHERLANDS),
      start("01/jan."),
      end("31/dec."),
      sentence(BAN),
    )
    expect(restrictions[0]).toMatchObject({ location: AREAS, type: "ban", start: "01-01" })
    expect(warnings).toHaveLength(1)
  })

  it("leaves out a period that differs from the one in the sentence", () => {
    const { restrictions, warnings } = map(
      place(NETHERLANDS),
      start("01/mrt."),
      end("01/sep."),
      sentence(AUTUMN),
    )
    expect(restrictions[0]).toMatchObject({ type: "condition", start: null, end: null })
    expect(warnings).toHaveLength(1)
  })

  it("reports an unknown month", () => {
    const { restrictions, warnings } = map(
      place(NETHERLANDS),
      start("01/xyz"),
      end("31/dec."),
      sentence("Niet spuiten."),
    )
    expect(restrictions[0]).toMatchObject({ type: "condition", start: null, end: null })
    expect(warnings).toHaveLength(1)
  })

  it("leaves out a period with another end than the one in the sentence", () => {
    const { restrictions, warnings } = map(
      place(NETHERLANDS),
      start("01/sep."),
      end("01/dec."),
      sentence(AUTUMN),
    )
    expect(restrictions[0]).toMatchObject({ type: "condition", start: null, end: null })
    expect(warnings).toHaveLength(1)
  })

  it.each(["32/jan.", "00/jan.", "31/apr.", "30/feb."])("reports the day %s", (date) => {
    const { restrictions, warnings } = map(
      place(NETHERLANDS),
      start(date),
      end("31/dec."),
      sentence("Niet spuiten."),
    )
    expect(restrictions[0]).toMatchObject({ start: null, end: null })
    expect(warnings).toHaveLength(1)
  })

  it("reads 29 February", () => {
    const { restrictions } = map(
      place(NETHERLANDS),
      start("01/jan."),
      end("29/feb."),
      sentence("Niet spuiten in januari en februari."),
    )
    expect(restrictions[0]).toMatchObject({ start: "01-01", end: "02-29" })
  })

  it("reports a restriction without parameters", () => {
    const expected = { restrictions: [], warnings: ["restriction without parameters"] }
    expect(map()).toEqual(expected)
    expect(mapRestrictions([{ category: "Grondwater" }])).toEqual(expected)
  })

  it("reports a restriction without a sentence", () => {
    const { restrictions, warnings } = map(place(AREAS), start("01/jan."), end("31/dec."))
    expect(restrictions).toEqual([])
    expect(warnings).toEqual(["restriction without a sentence"])
  })
})
