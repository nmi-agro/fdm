import { RvoVerwerkingsresultaatError, type RvoClient } from "@nmi-agro/rvo-connector"
import { describe, expect, it, vi } from "vitest"
import {
  fetchRvoAnimals,
  formatIenrDate,
  getRvoAnimalPeriod,
  parseIenrDate,
  RvoUbnNotFoundError,
  suggestAnimalCategory,
  toCoatColor,
  type RvoAnimalRecord,
  type RvoAnimalsProgress,
} from "./animals"

// Synthetic data only: made-up UBNs, KvK number and relatienummer; life numbers with a valid
// check digit that belong to no real animal.
const KVK = "12345678"
const UBN_A = "1111111"
const UBN_B = "2222222"
const REL = "900001"
const COW = "100000016"
const HEIFER = "100000023"
const CALF = "100000030"
const BULL = "100000047"
const MOTHER = "100000054"
/** A calendar day as FDM stores it: midnight UTC. Months count from 0, as in `Date`. */
function day(year: number, month: number, date: number): Date {
  return new Date(Date.UTC(year, month, date))
}

const TODAY = day(2026, 11, 15)

type Options = Record<string, unknown>

interface Animal {
  levensnummer: string
  landcode?: string
  soort?: string
  geslacht?: string
  geboorte?: string
  werknummer?: string
  haarkleur?: string
  moeder?: string
  /** Stays as [ubn, aanvoer, afvoer]. */
  stays: [string, string, string | null][]
  importDatum?: string
  einddatum?: string
  redenEinde?: string
  nakomelingen?: string[]
}

function listRecord(animal: Animal, ubn: string) {
  const stay = animal.stays.find(([stayUbn]) => stayUbn === ubn)
  return {
    dierLandcode: animal.landcode ?? "NL",
    dierLevensnummer: animal.levensnummer,
    dierWerknummer: animal.werknummer ?? null,
    moederLandcode: animal.moeder ? "NL" : null,
    moederLevensnummer: animal.moeder ?? null,
    dierSoort: animal.soort ?? "1",
    geboorteDatum: animal.geboorte ?? null,
    dierHaarkleur: animal.haarkleur ?? null,
    dierGeslacht: animal.geslacht ?? "V",
    dierVerblijfplaats: stay ? { datumIngang: stay[1], datumEinde: stay[2] } : null,
    opmerkingenExportwaardigheid: [],
  }
}

function detailsRecord(animal: Animal) {
  return {
    verwerkingsresultaat: { succesIndicator: "J", overigeControleResultaten: [], opmerkingen: [] },
    dierDetails: {
      importDatum: animal.importDatum ?? null,
      dierEinddatum: animal.einddatum ?? null,
      dierRedenEinde: animal.redenEinde ?? null,
    },
    dierDetailsVerblijfplaatsen: animal.stays.map(([ubn, aanvoer, afvoer]) => ({
      meldingeenheid: ubn,
      aanvoerDatumME: aanvoer,
      afvoerDatumME: afvoer,
      // Personal data that the import must not keep
      naam: "Synthetic houder",
      adresOmsME: "Synthetic street 1",
    })),
    dierNakomelingen: (animal.nakomelingen ?? []).map((geboorteDatum) => ({ geboorteDatum })),
    dierBuitenlandseVerblijven: [],
    dierVlaggen: [],
    opmerkingenExportwaardigheid: [],
    paspoortGegevens: [],
    merkGegevens: [],
    registratiesEnInstanties: [],
    overigeDieren: [],
  }
}

/**
 * A fake RVO client. `ubns` are returned for the KvK number; `animals` are listed on each UBN
 * they stayed on, for their species. `truncateWhen` makes the list return IRD-01545.
 */
function fakeClient(
  animals: Animal[],
  {
    ubns = [{ ubn: UBN_A, species: ["1"] }],
    truncateWhen,
    detailsError,
  }: {
    ubns?: { ubn: string; species: string[]; ended?: string; speciesEnded?: string }[]
    truncateWhen?: (from: string, to: string) => boolean
    detailsError?: (levensnummer: string) => Error | undefined
  } = {},
) {
  const client = {
    rdplgnMEUBNWaarvoorGemachtigd: vi.fn(async () => ({
      verwerkingsresultaat: {
        succesIndicator: "J",
        overigeControleResultaten: [],
        opmerkingen: [],
      },
      meldingeenheidgegevens: ubns.map((me) => ({
        MEnummer: me.ubn,
        datumEindeME: me.ended ?? null,
        relatienummerHouder: REL,
        naamHouder: "Synthetic houder",
        diersoortgegevens: me.species.map((dierSoort) => ({
          dierSoort,
          datumEinde: me.speciesEnded ?? null,
        })),
        stalgegevens: [],
        beheerdergegevens: [],
        betrokkenHouderGegevens: [],
      })),
    })),
    rdplnHoudersWaarvoorGemachtigd: vi.fn(async (options: Options) => ({
      houdergegevens:
        options.selHouderIdAlternatief === UBN_A
          ? [{ relatienummerHouder: REL, naam: "Synthetic houder", machtigingen: [] }]
          : [],
    })),
    raadplegenDieren: vi.fn(async (options: Options) => {
      const from = options.selPeilDatum as string
      const to = options.selPeilDatumHoog as string
      const truncated = truncateWhen?.(from, to) ?? false
      const fromDate = parseIenrDate(from) as Date
      const toDate = parseIenrDate(to) as Date
      const dieren = animals
        .filter((animal) => (animal.soort ?? "1") === options.selDierSoort)
        .filter((animal) =>
          animal.stays.some(([ubn, aanvoer, afvoer]) => {
            if (ubn !== options.selMeldingeenheid) return false
            const arrival = parseIenrDate(aanvoer) as Date
            const departure = parseIenrDate(afvoer)
            return arrival <= toDate && (departure === null || departure >= fromDate)
          }),
        )
        .map((animal) => listRecord(animal, options.selMeldingeenheid as string))
      return {
        verwerkingsresultaat: truncated
          ? {
              foutcode: "IRD-01545",
              soortFoutIndicator: "W",
              succesIndicator: "J",
              overigeControleResultaten: [],
              opmerkingen: [],
            }
          : { succesIndicator: "J", overigeControleResultaten: [], opmerkingen: [] },
        dieren,
      }
    }),
    raadplegenDierDetails: vi.fn(async (options: Options) => {
      const error = detailsError?.(options.selDierLevensnummer as string)
      if (error) throw error
      const animal = animals.find((a) => a.levensnummer === options.selDierLevensnummer)
      if (!animal) throw new Error("unknown animal")
      return detailsRecord(animal)
    }),
  }
  return { client, rvoClient: client as unknown as RvoClient }
}

function byEartag(animals: RvoAnimalRecord[], eartag: string): RvoAnimalRecord {
  const animal = animals.find((a) => a.l_id_eartag === eartag)
  if (!animal) throw new Error(`animal ${eartag} not found`)
  return animal
}

describe("parseIenrDate and formatIenrDate", () => {
  it("parses a DD-MM-YYYY date to local midnight and back", () => {
    const date = parseIenrDate("05-03-2026")
    expect(date).toEqual(day(2026, 2, 5))
    expect(formatIenrDate(date as Date)).toBe("05-03-2026")
  })

  it("returns null for empty or invalid dates", () => {
    expect(parseIenrDate(null)).toBeNull()
    expect(parseIenrDate("")).toBeNull()
    expect(parseIenrDate("2026-03-05")).toBeNull()
    expect(parseIenrDate("31-02-2026")).toBeNull()
  })
})

describe("toCoatColor", () => {
  it("prefixes a code of the RVO reference list", () => {
    expect(toCoatColor("ZB")).toBe("rvo_ZB")
    expect(toCoatColor(" vos ")).toBe("rvo_VOS")
  })

  it("leaves out an empty or unknown code", () => {
    expect(toCoatColor(null)).toBeNull()
    expect(toCoatColor("")).toBeNull()
    expect(toCoatColor("XYZ")).toBeNull()
  })
})

describe("getRvoAnimalPeriod", () => {
  it("runs to 31 December for a past year", () => {
    expect(getRvoAnimalPeriod(2025, TODAY)).toEqual({
      from: day(2025, 0, 1),
      to: day(2025, 11, 31),
    })
  })

  it("runs to today for the current year", () => {
    expect(getRvoAnimalPeriod(2026, TODAY).to).toEqual(day(2026, 11, 15))
  })
})

describe("fetchRvoAnimals", () => {
  it("returns the animals of a KvK number with one UBN, mapped to the FDM shape", async () => {
    const { client, rvoClient } = fakeClient([
      {
        levensnummer: COW,
        geboorte: "01-03-2020",
        werknummer: "0001",
        haarkleur: "ZB",
        moeder: MOTHER,
        stays: [[UBN_A, "01-03-2020", null]],
        nakomelingen: ["02-04-2024", "10-05-2025"],
      },
      {
        levensnummer: BULL,
        geslacht: "O",
        geboorte: "01-02-2025",
        stays: [[UBN_A, "15-02-2025", null]],
      },
    ])

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: TODAY },
    )

    expect(client.rdplgnMEUBNWaarvoorGemachtigd).toHaveBeenCalledWith(
      expect.objectContaining({
        selHouderIdAlternatief: KVK,
        selHouderIdAlternatiefType: "KVK",
        selPeildatum: "01-01-2026",
        selPeildatumHoog: "15-12-2026",
        outputFormat: "json",
      }),
    )
    expect(result.ubns).toEqual([{ ubn: UBN_A, speciesCodes: ["1"] }])
    expect(result.warnings).toEqual([])

    const cow = byEartag(result.animals, `NL${COW}`)
    expect(cow).toEqual({
      l_id_eartag: `NL${COW}`,
      l_id_worknumber: "0001",
      speciesCode: "1",
      l_specie: "cattle",
      l_sex: "female",
      l_birth_date: day(2020, 2, 1),
      l_coatcolor: "rvo_ZB",
      l_id_eartag_mother: `NL${MOTHER}`,
      stays: [{ arrival: day(2020, 2, 1), departure: null }],
      importDate: null,
      endDate: null,
      endReasonCode: null,
      offspringBirthDates: [day(2024, 3, 2), day(2025, 4, 10)],
      detailsRequested: true,
    })
    // Sex O is unknown; the offspring are only requested for female cattle
    expect(byEartag(result.animals, `NL${BULL}`).l_sex).toBeNull()
    expect(client.raadplegenDierDetails).toHaveBeenCalledWith(
      expect.objectContaining({ selDierLevensnummer: BULL, indNakomelingen: "N" }),
    )
    expect(client.raadplegenDierDetails).toHaveBeenCalledWith(
      expect.objectContaining({
        selDierLevensnummer: COW,
        selRelatienummerHouder: REL,
        indVerblijfplaatsen: "J",
        indNakomelingen: "J",
      }),
    )
    // No personal data of the houder in the result
    expect(JSON.stringify(result)).not.toMatch(/Synthetic houder|Synthetic street|900001/)
  })

  it("skips ended UBNs and species, and requests each species of a UBN", async () => {
    const { client, rvoClient } = fakeClient(
      [
        { levensnummer: COW, stays: [[UBN_A, "01-01-2024", null]] },
        {
          levensnummer: "123456789012",
          landcode: "NL",
          soort: "3",
          stays: [[UBN_A, "01-01-2024", null]],
        },
      ],
      {
        ubns: [
          { ubn: UBN_A, species: ["1", "3", "5"] },
          { ubn: UBN_B, species: ["1"], ended: "31-12-2025" },
          { ubn: "3333333", species: ["4"], speciesEnded: "01-06-2025" },
        ],
      },
    )

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: TODAY },
    )

    expect(result.ubns).toEqual([{ ubn: UBN_A, speciesCodes: ["1", "3"] }])
    expect(client.raadplegenDieren).toHaveBeenCalledTimes(2)
    const sheep = byEartag(result.animals, "NL123456789012")
    expect(sheep.l_specie).toBe("sheep")
  })

  it("reports its progress per step, list and animal", async () => {
    const { rvoClient } = fakeClient(
      [
        { levensnummer: COW, stays: [[UBN_A, "01-01-2024", null]] },
        {
          levensnummer: "123456789012",
          landcode: "NL",
          soort: "3",
          stays: [[UBN_A, "01-01-2024", null]],
        },
      ],
      { ubns: [{ ubn: UBN_A, species: ["1", "3"] }] },
    )
    const progress: RvoAnimalsProgress[] = []

    await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: TODAY, onProgress: (p) => progress.push(p) },
    )

    expect(progress).toEqual([
      { step: "ubns", done: 0, total: 0 },
      { step: "ubns", done: 1, total: 1 },
      { step: "lists", done: 0, total: 2 },
      { step: "lists", done: 1, total: 2 },
      { step: "lists", done: 2, total: 2 },
      { step: "details", done: 0, total: 2 },
      { step: "details", done: 1, total: 2 },
      { step: "details", done: 2, total: 2 },
    ])
  })

  it("keeps going when the progress callback throws", async () => {
    const { rvoClient } = fakeClient([{ levensnummer: COW, stays: [[UBN_A, "01-01-2024", null]] }])
    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      {
        today: TODAY,
        onProgress: () => {
          throw new Error("display failed")
        },
      },
    )
    expect(result.animals).toHaveLength(1)
  })

  it("starts no new request once it is aborted", async () => {
    const { client, rvoClient } = fakeClient([
      { levensnummer: COW, stays: [[UBN_A, "01-01-2024", null]] },
    ])
    const controller = new AbortController()
    const fetching = fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      {
        today: TODAY,
        onProgress: (p) => {
          if (p.step === "lists" && p.done === 0) controller.abort(new Error("left the page"))
        },
        signal: controller.signal,
      },
    )

    await expect(fetching).rejects.toThrow("left the page")
    expect(client.raadplegenDieren).not.toHaveBeenCalled()
    expect(client.raadplegenDierDetails).not.toHaveBeenCalled()
  })

  it("joins stays that follow each other on two UBNs of the farm, and requests the animal once", async () => {
    const { client, rvoClient } = fakeClient(
      [
        {
          levensnummer: COW,
          stays: [
            ["9999999", "01-01-2023", "01-02-2026"],
            [UBN_A, "01-02-2026", "01-06-2026"],
            [UBN_B, "01-06-2026", null],
          ],
        },
      ],
      {
        ubns: [
          { ubn: UBN_A, species: ["1"] },
          { ubn: UBN_B, species: ["1"] },
        ],
      },
    )

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: TODAY },
    )

    expect(result.animals).toHaveLength(1)
    expect(result.animals[0].stays).toEqual([{ arrival: day(2026, 1, 1), departure: null }])
    expect(client.raadplegenDierDetails).toHaveBeenCalledTimes(1)
  })

  it("returns two stays for an animal that left and came back", async () => {
    const { rvoClient } = fakeClient([
      {
        levensnummer: HEIFER,
        stays: [
          [UBN_A, "01-01-2025", "01-03-2026"],
          ["9999999", "01-03-2026", "01-05-2026"],
          [UBN_A, "01-05-2026", null],
        ],
      },
    ])

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: TODAY },
    )

    expect(result.animals[0].stays).toEqual([
      { arrival: day(2025, 0, 1), departure: day(2026, 2, 1) },
      { arrival: day(2026, 4, 1), departure: null },
    ])
  })

  it("keeps the end, its reason and the import date of the details", async () => {
    const { rvoClient } = fakeClient([
      {
        levensnummer: "DE0123456789",
        landcode: "DE",
        importDatum: "10-01-2026",
        einddatum: "20-10-2026",
        redenEinde: "SL",
        stays: [[UBN_A, "10-01-2026", "20-10-2026"]],
      },
    ])

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: TODAY },
    )

    expect(result.animals[0]).toMatchObject({
      l_id_eartag: "DE0123456789",
      importDate: day(2026, 0, 10),
      endDate: day(2026, 9, 20),
      endReasonCode: "SL",
      stays: [{ arrival: day(2026, 0, 10), departure: day(2026, 9, 20) }],
    })
  })

  it("leaves out an animal whose registration was withdrawn, with a warning", async () => {
    const { rvoClient } = fakeClient([
      {
        levensnummer: CALF,
        einddatum: "05-02-2026",
        redenEinde: "GI",
        stays: [[UBN_A, "01-02-2026", "05-02-2026"]],
      },
      { levensnummer: COW, stays: [[UBN_A, "01-03-2020", null]] },
    ])

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: TODAY },
    )

    expect(result.animals.map((a) => a.l_id_eartag)).toEqual([`NL${COW}`])
    expect(result.warnings).toContainEqual({
      code: "withdrawn",
      ienrCode: "GI",
      l_id_eartag: `NL${CALF}`,
      speciesCode: "1",
    })
  })

  it("splits the period until no list is cut off, and returns each animal once", async () => {
    const { client, rvoClient } = fakeClient(
      [
        { levensnummer: COW, stays: [[UBN_A, "01-01-2020", null]] },
        { levensnummer: HEIFER, stays: [[UBN_A, "01-01-2026", "01-02-2026"]] },
        { levensnummer: CALF, stays: [[UBN_A, "01-11-2026", null]] },
      ],
      // Only the whole year is cut off
      { truncateWhen: (from, to) => from === "01-01-2026" && to === "31-12-2026" },
    )

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: day(2027, 0, 5) },
    )

    expect(client.raadplegenDieren).toHaveBeenCalledTimes(3)
    expect(client.raadplegenDieren).toHaveBeenCalledWith(
      expect.objectContaining({ selPeilDatum: "01-01-2026", selPeilDatumHoog: "02-07-2026" }),
    )
    expect(client.raadplegenDieren).toHaveBeenCalledWith(
      expect.objectContaining({ selPeilDatum: "03-07-2026", selPeilDatumHoog: "31-12-2026" }),
    )
    expect(result.animals.map((a) => a.l_id_eartag).sort()).toEqual(
      [`NL${COW}`, `NL${HEIFER}`, `NL${CALF}`].sort(),
    )
    expect(result.warnings).toEqual([])
  })

  it("warns when the list of a single day is cut off", async () => {
    const { rvoClient } = fakeClient(
      [{ levensnummer: COW, stays: [[UBN_A, "01-01-2020", null]] }],
      {
        truncateWhen: () => true,
      },
    )

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: day(2026, 0, 2) },
    )

    expect(result.warnings).toContainEqual({ code: "truncated", ubn: UBN_A, speciesCode: "1" })
    expect(result.animals).toHaveLength(1)
  })

  it("uses entered UBNs and looks up a missing relatienummer", async () => {
    const { client, rvoClient } = fakeClient([
      { levensnummer: COW, stays: [[UBN_A, "01-01-2020", null]] },
    ])

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK, ubns: [{ ubn: UBN_A }] },
      { today: TODAY },
    )

    expect(client.rdplgnMEUBNWaarvoorGemachtigd).not.toHaveBeenCalled()
    expect(client.rdplnHoudersWaarvoorGemachtigd).toHaveBeenCalledWith(
      expect.objectContaining({ selHouderIdAlternatief: UBN_A, selHouderIdAlternatiefType: "UBN" }),
    )
    expect(result.ubns).toEqual([{ ubn: UBN_A, speciesCodes: ["1", "3", "4", "7"] }])
    expect(result.animals).toHaveLength(1)
  })

  it("uses an entered relatienummer without looking it up", async () => {
    const { client, rvoClient } = fakeClient([])
    await fetchRvoAnimals(
      rvoClient,
      { year: 2026, ubns: [{ ubn: UBN_B, relatienummer: REL }] },
      { today: TODAY },
    )
    expect(client.rdplnHoudersWaarvoorGemachtigd).not.toHaveBeenCalled()
  })

  it("throws RvoUbnNotFoundError when no houder is found for an entered UBN", async () => {
    const { rvoClient } = fakeClient([])
    await expect(
      fetchRvoAnimals(rvoClient, { year: 2026, ubns: [{ ubn: UBN_B }] }, { today: TODAY }),
    ).rejects.toBeInstanceOf(RvoUbnNotFoundError)
  })

  it("does not request details of known animals with the same stay and filled methods", async () => {
    const { client, rvoClient } = fakeClient([
      { levensnummer: COW, stays: [[UBN_A, "01-03-2020", null]] },
      { levensnummer: HEIFER, stays: [[UBN_A, "01-03-2021", "01-04-2026"]] },
    ])

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      {
        today: TODAY,
        knownAnimals: [
          {
            l_id_eartag: `NL ${COW}`,
            l_arriving_date: day(2020, 2, 1),
            l_arriving_method: "born",
            l_leaving_date: null,
            l_leaving_method: null,
          },
          // Departure not yet known locally: the details are requested
          {
            l_id_eartag: `NL${HEIFER}`,
            l_arriving_date: day(2021, 2, 1),
            l_arriving_method: "born",
            l_leaving_date: null,
            l_leaving_method: null,
          },
        ],
      },
    )

    expect(client.raadplegenDierDetails).toHaveBeenCalledTimes(1)
    expect(client.raadplegenDierDetails).toHaveBeenCalledWith(
      expect.objectContaining({ selDierLevensnummer: HEIFER }),
    )
    expect(byEartag(result.animals, `NL${COW}`)).toMatchObject({
      detailsRequested: false,
      stays: [{ arrival: day(2020, 2, 1), departure: null }],
    })
  })

  it("keeps the list data with a warning when the details of one animal fail", async () => {
    const { rvoClient } = fakeClient(
      [{ levensnummer: COW, stays: [[UBN_A, "01-03-2020", null]] }],
      {
        detailsError: () =>
          new RvoVerwerkingsresultaatError({ foutcode: "IRD-01368", soortFoutIndicator: "F" }),
      },
    )

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: TODAY },
    )

    expect(result.animals[0]).toMatchObject({ detailsRequested: false })
    expect(result.warnings).toContainEqual({
      code: "details_failed",
      ienrCode: "IRD-01368",
      l_id_eartag: `NL${COW}`,
      speciesCode: "1",
    })
  })

  it("throws when the details are refused for lack of a machtiging", async () => {
    const { rvoClient } = fakeClient(
      [{ levensnummer: COW, stays: [[UBN_A, "01-03-2020", null]] }],
      {
        detailsError: () =>
          new RvoVerwerkingsresultaatError({ foutcode: "IRD-00213", soortFoutIndicator: "F" }),
      },
    )

    await expect(
      fetchRvoAnimals(rvoClient, { year: 2026, kvkNumber: KVK }, { today: TODAY }),
    ).rejects.toBeInstanceOf(RvoVerwerkingsresultaatError)
  })

  it("warns about a cattle life number that fdm-core would refuse", async () => {
    const { rvoClient } = fakeClient([
      { levensnummer: "100000017", stays: [[UBN_A, "01-03-2020", null]] },
    ])

    const result = await fetchRvoAnimals(
      rvoClient,
      { year: 2026, kvkNumber: KVK },
      { today: TODAY },
    )

    expect(result.warnings).toContainEqual({
      code: "invalid_life_number",
      l_id_eartag: "NL100000017",
      speciesCode: "1",
    })
  })
})

describe("suggestAnimalCategory", () => {
  const ref = day(2026, 5, 1)
  const animal = (
    l_specie: RvoAnimalRecord["l_specie"],
    l_sex: RvoAnimalRecord["l_sex"],
    l_birth_date: Date | null,
    offspringBirthDates: Date[] = [],
  ) => ({ l_specie, l_sex, l_birth_date, l_id_eartag: `NL${COW}`, offspringBirthDates })

  it("suggests rvo_101 for cattle younger than 1 year", () => {
    expect(suggestAnimalCategory(animal("cattle", "female", day(2025, 6, 1)), ref)).toBe("rvo_101")
    expect(suggestAnimalCategory(animal("cattle", "male", day(2025, 6, 1)), ref)).toBe("rvo_101")
  })

  it("suggests rvo_102 for female cattle of 1 year or older that has not calved", () => {
    expect(suggestAnimalCategory(animal("cattle", "female", day(2025, 5, 1)), ref)).toBe("rvo_102")
    // A calf born after the reference date does not count
    expect(
      suggestAnimalCategory(animal("cattle", "female", day(2024, 0, 1), [day(2026, 6, 1)]), ref),
    ).toBe("rvo_102")
  })

  it("suggests rvo_100 for female cattle that has calved", () => {
    expect(
      suggestAnimalCategory(animal("cattle", "female", day(2023, 0, 1), [day(2025, 2, 1)]), ref),
    ).toBe("rvo_100")
    expect(
      suggestAnimalCategory(
        animal("cattle", "female", day(2023, 0, 1)),
        ref,
        new Set([`NL${COW}`]),
      ),
    ).toBe("rvo_100")
  })

  it("suggests rvo_104 for male cattle of 1 year or older", () => {
    expect(suggestAnimalCategory(animal("cattle", "male", day(2024, 0, 1)), ref)).toBe("rvo_104")
  })

  it("suggests rvo_550 for sheep", () => {
    expect(suggestAnimalCategory(animal("sheep", null, null), ref)).toBe("rvo_550")
  })

  it("suggests rvo_600 for female goats of 1 year or older and male goats, rvo_602 for younger female goats", () => {
    expect(suggestAnimalCategory(animal("goat", "female", day(2025, 0, 1)), ref)).toBe("rvo_600")
    expect(suggestAnimalCategory(animal("goat", "male", day(2026, 0, 1)), ref)).toBe("rvo_600")
    expect(suggestAnimalCategory(animal("goat", "female", day(2026, 0, 1)), ref)).toBe("rvo_602")
  })

  it("suggests rvo_943 for horses", () => {
    expect(suggestAnimalCategory(animal("horse", "male", null), ref)).toBe("rvo_943")
  })

  it("suggests nothing when the sex or birth date is needed but unknown", () => {
    expect(suggestAnimalCategory(animal("cattle", null, day(2020, 0, 1)), ref)).toBeNull()
    expect(suggestAnimalCategory(animal("cattle", "female", null), ref)).toBeNull()
    expect(suggestAnimalCategory(animal("goat", null, day(2020, 0, 1)), ref)).toBeNull()
  })
})
