import { describe, expect, it } from "vitest"
import { getGrazingNotes } from "./grazing-notes"

describe("getGrazingNotes", () => {
  const grazings = [
    {
      l_id_grazing: "g1",
      l_grazing_start: new Date(2025, 4, 1),
      l_grazing_end: new Date(2025, 4, 10),
    },
    { l_id_grazing: "g2", l_grazing_start: new Date(2025, 5, 1), l_grazing_end: null },
  ]
  const info = {
    incompleteRecords: [{ l_id_grazing: "g2", reason: "no_hours" as const }],
    flags: [
      { l_id_grazing: "g1", b_id: "f1", code: "cec_missing" as const },
      { l_id_grazing: "g1", b_id: "f1", code: "p_content_missing" as const },
      { l_id_grazing: "g1", b_id: "f1", code: "removal_skipped_harvest" as const },
    ],
    grassCheckWarnings: [
      { l_id_grazing: "g1", b_id: "f1", grassIntakeKgDm: 3200.4, grassOnOfferKgDm: 2100 },
    ],
    defaultsUsed: { years: [2025], herds: ["herd1"] },
  }
  const texts = (notes: ReturnType<typeof getGrazingNotes>) =>
    notes?.attention.map((note) => note.text)

  it("should list the skipped grazings, the flags of the balance and the grass check", () => {
    const notes = getGrazingNotes(info, grazings, "nitrogen")
    expect(texts(notes)).toEqual([
      // A note of the field (its soil analysis) comes first, without a grazing
      "Geen CEC in de bodemanalyse: de ammoniakemissie uit beweiding is berekend met de landelijke emissiefactor. Vul de CEC aan bij de bodemanalyse.",
      "Beweiding vanaf 1 jun. 2025 telt niet mee: er zijn geen uren buiten ingevuld.",
      "Beweiding 1 – 10 mei 2025: op een dag van deze beweiding is ook een maaisnede van dit grasland geregistreerd. Om dubbeltelling te voorkomen telt op die dag alleen de maaisnede mee, niet de grasopname.",
      "Beweiding 1 – 10 mei 2025: de dieren aten meer gras (3.200 kg ds) dan er naar schatting stond (2.100 kg ds). Controleer het aantal dieren, de uren buiten en de beweide oppervlakte.",
    ])
    expect(notes?.skipped).toBe(1)
    // The pages to resolve them, each once in the order of the notes
    expect(notes?.targets).toEqual(["soil", "grazing"])
    expect(notes?.basis).toBe(
      "De mest en de grasopname bij beweiding zijn berekend met landelijke kengetallen per diercategorie van het CBS (2025).",
    )
  })

  it("should only show the flags and checks that matter for the balance", () => {
    const phosphate = getGrazingNotes(info, grazings, "phosphate")
    expect(texts(phosphate)?.some((note) => note.includes("CEC"))).toBe(false)
    expect(texts(phosphate)?.some((note) => note.includes("fosfaatgehalte"))).toBe(true)
    expect(phosphate?.targets).toEqual(["grazing", "cultivation"])
    const organicMatter = getGrazingNotes(info, grazings, "organic-matter")
    expect(texts(organicMatter)).toEqual([
      "Beweiding vanaf 1 jun. 2025 telt niet mee: er zijn geen uren buiten ingevuld.",
    ])
    expect(organicMatter?.basis).toBe(
      "De mest bij beweiding is berekend met landelijke kengetallen per diercategorie van het CBS (2025).",
    )
  })

  it("should show a note of the field once, also with several grazings", () => {
    const notes = getGrazingNotes(
      {
        ...info,
        incompleteRecords: [],
        grassCheckWarnings: [],
        flags: ["g1", "g2"].map((id) => ({
          l_id_grazing: id,
          b_id: "f1",
          code: "cec_missing" as const,
        })),
      },
      grazings,
      "nitrogen",
    )
    expect(notes?.attention).toHaveLength(1)
    expect(notes?.skipped).toBe(0)
  })

  it("should keep one note per grazing, also when two grazings have the same period", () => {
    const samePeriod = [grazings[1], { ...grazings[1], l_id_grazing: "g3" }]
    const notes = getGrazingNotes(
      {
        ...info,
        flags: [],
        grassCheckWarnings: [],
        incompleteRecords: [
          { l_id_grazing: "g2", reason: "no_hours" },
          { l_id_grazing: "g3", reason: "no_hours" },
        ],
      },
      samePeriod,
      "nitrogen",
    )
    expect(notes?.attention).toHaveLength(2)
    expect(notes?.skipped).toBe(2)
  })

  it("should tell a herd without animal category from a category without defaults", () => {
    const grazingsWithHerds = [
      { ...grazings[0], l_id_herd: "no-category" },
      { ...grazings[1], l_id_herd: "goats" },
    ]
    const notes = getGrazingNotes(
      {
        ...info,
        flags: [],
        grassCheckWarnings: [],
        incompleteRecords: [
          { l_id_grazing: "g1", reason: "no_defaults" },
          { l_id_grazing: "g2", reason: "no_defaults" },
        ],
      },
      grazingsWithHerds,
      "nitrogen",
      [
        { l_id_herd: "no-category", l_id_category: null },
        { l_id_herd: "goats", l_id_category: "rvo_975" },
      ],
    )
    expect(texts(notes)).toEqual([
      "Beweiding 1 – 10 mei 2025 telt niet mee: de koppel heeft geen diercategorie, vul die in bij de koppel.",
      "Beweiding vanaf 1 jun. 2025 telt niet mee: voor deze diercategorie zijn geen landelijke kengetallen beschikbaar.",
    ])
    expect(notes?.skipped).toBe(2)
    expect(notes?.targets).toEqual(["livestock"])
  })

  it("should give no notes for a field without grazing information", () => {
    expect(getGrazingNotes(undefined, grazings, "nitrogen")).toBeNull()
  })
})
