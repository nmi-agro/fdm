/**
 * The overview step of the NMI Portal import: a main cultivation that is missing in a year is added
 * from a dialog in the overview, which submits to the field's cultivation route.
 */
import { addCultivation, addFarm, addField, enableCultivationCatalogue } from "@nmi-agro/fdm-core"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { serverConfig } from "~/lib/config.server"
import { fdm } from "~/lib/fdm.server"
import { action } from "~/routes/farm.$b_id_farm.$calendar.field.$b_id.cultivation"
import { loader } from "~/routes/farm.create.$b_id_farm.$calendar.import-overview"
import {
  actionArgs,
  loaderArgs,
  randomSquare,
  runRoute,
  type SeededUser,
  seedUserWithFarm,
} from "../helpers"
import { signInAs } from "../session"

let owner: SeededUser
let b_id_farm: string
let b_id: string

/** The loader data of the overview, for the year in the address. */
const overview = async (year?: string) => {
  const path = `/farm/create/${b_id_farm}/2024/import-overview${year ? `?year=${year}` : ""}`
  const result = await runRoute(() =>
    loader(loaderArgs(path, { b_id_farm, calendar: "2024" }) as Parameters<typeof loader>[0]),
  )
  expect(result.status).toBe(200)
  return result.data as Awaited<ReturnType<typeof loader>>
}

beforeAll(async () => {
  owner = await seedUserWithFarm("overview")
  const principal_id = owner.user.id
  b_id_farm = await addFarm(fdm, principal_id, "Proefbedrijf", undefined, undefined, undefined)
  await enableCultivationCatalogue(fdm, principal_id, b_id_farm, "brp")
  b_id = await addField(
    fdm,
    principal_id,
    b_id_farm,
    "Perceel 1",
    undefined,
    randomSquare(),
    new Date("2022-01-01"),
    "nl_01",
  )
  // Maize in 2022 and 2024, nothing in 2023
  for (const year of [2022, 2024]) {
    await addCultivation(
      fdm,
      principal_id,
      "nl_259",
      b_id,
      new Date(`${year}-04-15`),
      new Date(`${year}-10-14`),
    )
  }
})

// The session is reset after every test
beforeEach(() => signInAs(owner.user))

// The step only exists when the import is configured
const { portal_import } = serverConfig.integrations
beforeEach(() => {
  serverConfig.integrations.portal_import = { base_url: "http://localhost:8080" }
})
afterAll(() => {
  serverConfig.integrations.portal_import = portal_import
})

it("is not found when the import is not configured", async () => {
  serverConfig.integrations.portal_import = undefined
  const params = { b_id_farm, calendar: "2024" }
  const { status } = await runRoute(() =>
    loader(
      loaderArgs(`/farm/create/${b_id_farm}/2024/import-overview`, params) as Parameters<
        typeof loader
      >[0],
    ),
  )
  expect(status).toBe(404)
})

describe("missing main cultivation", () => {
  it("gives the crops of the year with default dates and the room on the field", async () => {
    const { year, fields, mainCultivationOptions } = await overview()
    expect(year).toBe("2023")
    expect(fields[0].freePeriod).toEqual({
      previousEnd: new Date("2022-10-14"),
      nextStart: new Date("2024-04-15"),
    })

    const dates = (code: string) =>
      mainCultivationOptions?.options.find((option) => option.value === code)?.defaultDates
    // Winter wheat is sown in the year before, maize in the year itself
    expect(dates("nl_233")?.b_lu_start.getUTCFullYear()).toBe(2022)
    expect(dates("nl_233")?.b_lu_end?.getUTCFullYear()).toBe(2023)
    expect(dates("nl_259")?.b_lu_start.getUTCFullYear()).toBe(2023)
  })

  it("gives no crops for a year without missing main cultivations", async () => {
    const { fields, mainCultivationOptions } = await overview("2022")
    expect(fields[0].freePeriod).toBeNull()
    expect(mainCultivationOptions).toBeNull()
  })

  it("saves without leaving the overview", async () => {
    const path = `/farm/${b_id_farm}/2023/field/${b_id}/cultivation`
    const result = await runRoute(() =>
      action(
        actionArgs(
          path,
          { b_id_farm, calendar: "2023", b_id },
          { b_lu_catalogue: "nl_259", b_lu_start: "2023-04-15", b_lu_end: "2023-10-14" },
        ),
      ),
    )
    // Data and no redirect: the dialog closes on `result`
    expect(result.location).toBeUndefined()
    expect(result.data).toMatchObject({ result: expect.any(String) })

    const { years, fields } = await overview("2023")
    expect(years.every((entry) => entry.missing === 0)).toBe(true)
    expect(fields[0].cultivations).toMatchObject([{ b_lu_catalogue: "nl_259", isMain: true }])
  })
})
