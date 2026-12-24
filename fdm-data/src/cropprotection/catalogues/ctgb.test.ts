import { afterEach, describe, expect, it, vi } from "vitest"
import type { CtgbAuthorisation } from "./ctgb-api.types"
import { fetchCtgbAuthorisation, fetchCtgbAuthorisations, reduceAuthorisation } from "./ctgb"

// Synthetic product in the shape of the Ctgb API, with some of the fields that FDM does not read
const apiProduct = {
  id: "1",
  name: "Testmiddel",
  lowRisk: false,
  userType: { type: "Professional", descriptionNL: "Professioneel" },
  authorisationHolder: { companyName: "Voorbeeld B.V." },
  authorisationType: { type: "Regulier", descriptionNL: "Regulier" },
  outcomeTypes: [{ id: 9, descriptionNL: "Schimmelbestrijdingsmiddel" }],
  decisions: [{ document: { link: "https://example.com/besluit.pdf" } }],
  authorisation: {
    registrationNumber: { nl: "12345", authorisationStartDate: "2019-05-02T22:00:00Z" },
    expirationDate: "2028-10-30T23:00:00Z",
    actual: [
      {
        userType: { type: "Professional" },
        wCodings: [
          {
            wCode: "W1",
            authorisationStartDate: "2024-07-16T22:00:00Z",
            instructionOfUse: { document: { docId: "x", link: "https://example.com/wg.pdf" } },
          },
          { authorisationStartDate: "2023-07-16T22:00:00Z", instructionOfUse: {} },
        ],
      },
    ],
  },
  compositions: {
    substances: [
      {
        substance: { id: 7, nameNL: "teststof", casNumber: "1-2-3", lowRisk: false },
        function: { code: "WS", isActiveSubstance: true },
        concentration: "4,59",
        concentrationUnit: { code: "CU9", unitNL: "G/L" },
      },
    ],
  },
  uses: [
    {
      nameOfUse: { name: "WG 01", usesSummaryNL: "Aardappelen", usesSummaryEN: "Potatoes" },
      targetLocations: [{ id: 2, descriptionNL: "Onbedekt", descriptionEN: "Field" }],
      targetCrops: [
        {
          groupNL: "Akkerbouwgewassen",
          selected: false,
          items: [
            { cropNL: "Pootaardappel", cropEN: "Seed potato", eppo: ["SOLTU"], selected: true },
            { cropNL: "Suikerbiet", eppo: ["BEAVA"], selected: false },
          ],
        },
        { groupNL: "Fruitgewassen", selected: false, items: [{ cropNL: "Appel" }] },
      ],
      targetOrganisms: [
        {
          groupNL: "Schimmels",
          selected: false,
          items: [
            { organismScientific: "Alternaria solani", eppo: "ALTESO", selected: true },
            { organismScientific: "Botrytis cinerea", eppo: "BOTRCI", selected: false },
          ],
        },
        { groupNL: "Onkruiden", selected: false },
      ],
      growthStage: { from: "0", to: "89" },
      phiDays: 0,
      restrictions: [
        {
          category: "Grondwater",
          sentenceNL: "zin",
          parameters: [{ code: "{locatie}", value: "in Nederland", order: 1 }],
        },
      ],
    },
  ],
}

function mockResponse(body: unknown, init?: ResponseInit) {
  const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify(body), init))
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

/** Skips the waiting time before another attempt. */
function skipWaits() {
  const waits: number[] = []
  vi.stubGlobal("setTimeout", (callback: () => void, wait: number) => {
    waits.push(wait)
    queueMicrotask(callback)
  })
  return waits
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("reduceAuthorisation", () => {
  const product = reduceAuthorisation(apiProduct as CtgbAuthorisation)
  const text = JSON.stringify(product)

  it("leaves out the fields that FDM does not read", () => {
    for (const absent of ["companyName", "decisions", "lowRisk", "wCode", "usesSummaryEN"]) {
      expect(text).not.toContain(absent)
    }
  })

  it("keeps the values as they are, also 0", () => {
    expect(product.compositions?.substances?.[0]).toEqual({
      substance: { id: 7, nameNL: "teststof", casNumber: "1-2-3" },
      function: { isActiveSubstance: true },
      concentration: "4,59",
      concentrationUnit: { unitNL: "G/L" },
    })
    expect(product.uses?.[0].phiDays).toBe(0)
    expect(product.uses?.[0].growthStage).toEqual({ from: "0", to: "89" })
  })

  it("keeps only selected crops and targets, with their groups", () => {
    expect(product.uses?.[0].targetCrops).toEqual([
      {
        groupNL: "Akkerbouwgewassen",
        selected: false,
        items: [{ cropNL: "Pootaardappel", eppo: ["SOLTU"], selected: true }],
      },
    ])
    expect(product.uses?.[0].targetOrganisms).toEqual([
      {
        groupNL: "Schimmels",
        selected: false,
        items: [{ organismScientific: "Alternaria solani", eppo: "ALTESO", selected: true }],
      },
    ])
  })

  it("keeps a label without a PDF", () => {
    expect(product.authorisation.actual?.[0].wCodings).toEqual([
      {
        authorisationStartDate: "2024-07-16T22:00:00Z",
        instructionOfUse: { document: { link: "https://example.com/wg.pdf" } },
      },
      { authorisationStartDate: "2023-07-16T22:00:00Z" },
    ])
  })

  it("accepts a product without optional fields", () => {
    const minimal = { id: "2", name: "Leeg", authorisationType: { type: "x" }, authorisation: {} }
    expect(reduceAuthorisation(minimal)).toEqual(minimal)
  })
})

describe("fetchCtgbAuthorisation", () => {
  it("fetches one product by its Ctgb id", async () => {
    const fetchMock = mockResponse({ data: apiProduct })
    const product = await fetchCtgbAuthorisation("1")
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/authorisations\/1$/)
    expect(product).toEqual(reduceAuthorisation(apiProduct as CtgbAuthorisation))
  })

  it("throws when the server still gives an error at the third attempt", async () => {
    const waits = skipWaits()
    const fetchMock = mockResponse({}, { status: 500, statusText: "Server Error" })
    await expect(fetchCtgbAuthorisation("1")).rejects.toThrow("product 1: 500 Server Error")
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(waits).toEqual([1000, 5000])
  })

  it("tries again after a temporary error", async () => {
    skipWaits()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockRejectedValueOnce(new TypeError("no network"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: apiProduct })))
    vi.stubGlobal("fetch", fetchMock)
    expect((await fetchCtgbAuthorisation("1")).id).toBe("1")
  })

  it("does not try again when the product does not exist", async () => {
    const fetchMock = mockResponse({}, { status: 404, statusText: "Not Found" })
    await expect(fetchCtgbAuthorisation("1")).rejects.toThrow("product 1: 404 Not Found")
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([{}, { data: { ...apiProduct, id: "2" } }, { data: { ...apiProduct, uses: undefined } }])(
    "throws on an unexpected response",
    async (body) => {
      mockResponse(body)
      await expect(fetchCtgbAuthorisation("1")).rejects.toThrow("Unexpected response")
    },
  )

  it("gives a clear error on a timeout and passes other errors on", async () => {
    skipWaits()
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("late", "TimeoutError")))
    await expect(fetchCtgbAuthorisation("1")).rejects.toThrow("timed out after 30000ms")
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("no network")))
    await expect(fetchCtgbAuthorisation("1")).rejects.toThrow("no network")
  })
})

describe("fetchCtgbAuthorisations", () => {
  /** Mocks an API with these products; `total` is the number of products it says it has. */
  function mockApi(list: { id: string; expirationDate?: string }[], total = list.length) {
    const urls: URL[] = []
    vi.stubGlobal("fetch", async (address: string) => {
      const url = new URL(address)
      urls.push(url)
      const id = url.pathname.split("/authorisations/")[1]
      if (id === "broken") return new Response("", { status: 404 })
      if (id) return new Response(JSON.stringify({ data: { ...apiProduct, id } }))
      const offset = Number(url.searchParams.get("page[offset]"))
      const data = list.slice(offset, offset + Number(url.searchParams.get("page[limit]")))
      return new Response(JSON.stringify({ meta: { total }, data }))
    })
    return urls
  }

  it("fetches the products on all pages, in the order of the list", async () => {
    const list = Array.from({ length: 1001 }, (_, index) => ({ id: String(index) }))
    const urls = mockApi(list)
    const products = await fetchCtgbAuthorisations("2024-01-01")
    expect(products.map(({ id }) => id)).toEqual(list.map(({ id }) => id))
    expect(urls.filter(({ search }) => search)).toHaveLength(3)
    expect(urls[0].searchParams.get("filter[categoryType]")).toBe("PPP")
  })

  it("leaves out products that expired too long ago", async () => {
    mockApi([
      { id: "too-old", expirationDate: "2023-12-30T23:00:00Z" }, // 31 December
      { id: "first-day", expirationDate: "2023-12-31T23:00:00Z" }, // 1 January
      { id: "no-end", expirationDate: "7777-07-06T22:00:00Z" },
      { id: "no-date" },
    ])
    const products = await fetchCtgbAuthorisations("2024-01-01")
    expect(products.map(({ id }) => id)).toEqual(["first-day", "no-end", "no-date"])
  })

  it("throws when one product cannot be fetched", async () => {
    mockApi([{ id: "1" }, { id: "broken" }, { id: "3" }])
    await expect(fetchCtgbAuthorisations("2024-01-01")).rejects.toThrow("product broken: 404")
  })

  it("throws when the list is not complete", async () => {
    mockApi([{ id: "1" }, { id: "1" }])
    await expect(fetchCtgbAuthorisations("2024-01-01")).rejects.toThrow("1 products instead of 2")
  })

  it("throws on an unexpected list", async () => {
    mockResponse({ data: [] })
    await expect(fetchCtgbAuthorisations("2024-01-01")).rejects.toThrow("Unexpected response")
  })
})
