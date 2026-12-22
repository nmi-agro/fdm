/**
 * Generating a BedrijfsBodemWaterPlan on the reports page (`farm.$b_id_farm.reports`), from the
 * farm in the database to the stored PDF and the JSON download.
 *
 * The NMI API and the file storage are replaced by stubs; everything else is the real code.
 */
import {
  addMeasure,
  addSoilAnalysis,
  enableMeasureCatalogue,
  getFields,
  getReports,
  syncMeasuresCatalogueArray,
} from "@nmi-agro/fdm-core"
import { BBWP_INDICATOR_IDS, bbwpReportSchema } from "@nmi-agro/fdm-reports"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { gcsStorage } from "~/integrations/gcs.server"
import { fdm } from "~/lib/fdm.server"
import { loader as jsonLoader } from "~/routes/api.report.download.$b_id_report[.]json"
import { action } from "~/routes/farm.$b_id_farm.reports"
import {
  actionArgs,
  loaderArgs,
  runRoute,
  type SeededUser,
  seedUserWithFarm,
  setNmiApiKey,
  withNmiApiKey,
} from "../helpers"
import { signInAs } from "../session"

withNmiApiKey()

/**
 * An organic matter content (%) that only the fields of this file have. It is in the input of
 * every score this file requests, so they never share a cache entry with the same seeded fields
 * in `farm-warmup.integration.test.ts`, which leaves these entries out of its count.
 */
const OWN_A_SOM_LOI = 4.3217

/** Synthetic measures. */
const MEASURE_A = "bln_TEST_BBWP_REPORT_A"
const MEASURE_B = "bln_TEST_BBWP_REPORT_B"

const realFetch = globalThis.fetch

/**
 * Scores every indicator 20 without measures, and 70 with both measures or 30 with one. As the
 * NMI API does, it gives the BBWP score only for the measures of the request.
 */
const fetchStub: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  if (url.origin !== "https://api.nmi-agro.nl") return realFetch(input, init)
  if (url.pathname !== "/maatwerk/bln3/score/field") {
    return new Response("Not stubbed", { status: 404, statusText: "Not Found" })
  }
  const { measures = [] } = JSON.parse(init?.body as string) as { measures?: unknown[] }
  const score = [0.2, 0.3, 0.7][measures.length]
  return Response.json({
    success: true,
    data: {
      indicator: BBWP_INDICATOR_IDS.map((indicator_id) => ({
        indicator_id,
        status: 0,
        target: 0,
        index: 0.2,
        impact: 0,
        score,
      })),
      aggregations: [{ aggregation_id: "S_BBWP", score }],
    },
  })
}

let owner: SeededUser
let year: number
/** The two fields of the farm, largest first. */
let fields: Awaited<ReturnType<typeof getFields>>
const upload = vi.fn<typeof gcsStorage.upload>(async () => {})

beforeAll(async () => {
  vi.stubGlobal("fetch", fetchStub)
  vi.stubEnv("GCS_BUCKET_NAME", "test-bucket")
  vi.spyOn(gcsStorage, "upload").mockImplementation(upload)

  owner = await seedUserWithFarm("bbwp")
  year = owner.ids.year
  fields = await getFields(fdm, owner.user.id, owner.ids.farm)
  await syncMeasuresCatalogueArray(
    fdm,
    [MEASURE_A, MEASURE_B].map((m_id) => ({
      m_id,
      m_source: "bln",
      m_name: `Testmaatregel ${m_id}`,
      m_description: null,
      m_summary: null,
      m_source_url: null,
      m_conflicts: null,
    })),
  )
  try {
    await enableMeasureCatalogue(fdm, owner.user.id, owner.ids.farm, "bln")
  } catch {
    // Already enabled by the seed
  }
  for (const { b_id } of fields) {
    const sampled = new Date(year, 0, 15)
    await addSoilAnalysis(fdm, owner.user.id, sampled, "other", b_id, 25, sampled, {
      a_som_loi: OWN_A_SOM_LOI,
    })
  }
  const add = (b_id: string, m_id: string, start: Date, end?: Date) =>
    addMeasure(fdm, owner.user.id, b_id, m_id, start, end)
  for (const { b_id } of fields) await add(b_id, MEASURE_A, new Date(year, 2, 1))
  await add(fields[0].b_id, MEASURE_B, new Date(year, 3, 1), new Date(year, 8, 30))
})

afterAll(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const generate = () =>
  runRoute(() =>
    action(
      actionArgs(
        `/farm/${owner.ids.farm}/reports`,
        { b_id_farm: owner.ids.farm },
        { intent: "establish_report", b_report_type: "bbwp", year: String(year) },
      ) as never,
    ),
  )

describe("generating a BedrijfsBodemWaterPlan", () => {
  it("stores nothing when the scores are unavailable", async () => {
    signInAs(owner.user)
    setNmiApiKey(undefined)
    try {
      const { location } = await generate()
      expect(location).toBeUndefined()
    } finally {
      setNmiApiKey("test-key")
    }
    expect(upload).not.toHaveBeenCalled()
    expect(await getReports(fdm, owner.user.id, owner.ids.farm)).toEqual([])
  })

  it("stores the PDF, and gives the measures and fields that need attention as JSON", async () => {
    signInAs(owner.user)
    const { location } = await generate()

    const b_id_report = location?.split("/").at(-1) ?? ""
    expect(location).toBe(`/farm/${owner.ids.farm}/reports/${b_id_report}`)
    const [key, pdf] = upload.mock.calls[0]
    expect(key).toMatch(/^bbwp\/.+\.pdf$/)
    expect(Buffer.from(pdf).subarray(0, 5).toString()).toBe("%PDF-")

    const response = (await jsonLoader(
      loaderArgs(`/api/report/download/${b_id_report}.json`, { b_id_report }) as never,
    )) as Response
    const report = bbwpReportSchema.parse(await response.json())
    const [largest, smallest] = fields

    expect(report.totalFields).toBe(fields.length)
    expect(report.scoredFields).toBe(fields.length)
    expect(report.scores.fields.map((field) => field.b_id)).toEqual(fields.map((f) => f.b_id))

    // The BBWP score with and without measures
    expect(report.scores.fields.map((field) => [field.bbwp, field.bbwpIndex])).toEqual([
      [0.7, 0.2],
      [0.3, 0.2],
    ])
    expect(report.scores.farm.bbwpIndex).toBeCloseTo(0.2)

    // The farm: every measure with the number and area of its fields
    expect(report.totalMeasures).toBe(fields.length + 1)
    expect(report.measures).toEqual([
      expect.objectContaining({ m_id: MEASURE_A, fieldCount: fields.length }),
      expect.objectContaining({ m_id: MEASURE_B, fieldCount: 1 }),
    ])
    expect(report.measures[0].b_area).toBeCloseTo(report.totalArea)
    expect(report.measures[1].b_area).toBeCloseTo(largest.b_area ?? 0)

    // The field: every measure with its dates
    expect(report.scores.fields[0].measures).toEqual([
      expect.objectContaining({ m_id: MEASURE_A, m_start: `${year}-03-01`, m_end: null }),
      expect.objectContaining({
        m_id: MEASURE_B,
        m_start: `${year}-04-01`,
        m_end: `${year}-09-30`,
      }),
    ])

    // Both fields score 20 without measures, also the one that its measures lift to 70
    expect(report.fieldsAttention.map((f) => [f.b_id, f.bbwp, f.measureCount])).toEqual([
      [smallest.b_id, 0.3, 1],
      [largest.b_id, 0.7, 2],
    ])
  })
})
