/**
 * The season planning wizard ("Plan volgend seizoen"): the entry route and the layout open a year
 * the farm can plan, and the steps Percelen, Gewassen and Vanggewas/groenbemester save per field.
 *
 * The seed has data in the current year, so the Percelen and Gewassen tests plan the year after it
 * and the Vanggewas/groenbemester tests the current year, each only while that year has norms.
 */
import { isNormsYear } from "@nmi-agro/fdm-calculator"
import {
  addMeasure,
  getCultivations,
  getField,
  getMeasures,
  startOfDayInFdmTimeZone,
  syncMeasuresCatalogueArray,
  toFdmDateString,
} from "@nmi-agro/fdm-core"
import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  RouterContextProvider,
} from "react-router"
import { beforeAll, describe, expect, it } from "vitest"
import { getPlanNextPath } from "~/components/blocks/plan-next/steps"
import { fdm } from "~/lib/fdm.server"
import { loader as layoutLoader } from "~/routes/farm.$b_id_farm.$calendar.plan-next"
import { action as catchCropsAction } from "~/routes/farm.$b_id_farm.$calendar.plan-next.catch-crops"
import { action as cultivationsAction } from "~/routes/farm.$b_id_farm.$calendar.plan-next.cultivations"
import { action as fieldsAction } from "~/routes/farm.$b_id_farm.$calendar.plan-next.fields"
import { loader as entryLoader } from "~/routes/farm.$b_id_farm.plan-next"
import { demoYear } from "../../e2e/seed/demo-farm"
import { actionArgs, loaderArgs, runRoute, type SeededUser, seedUserWithFarm } from "../helpers"
import { signInAs } from "../session"

/** The year of the seeded data. */
const SEED_YEAR = demoYear()
/** The year planned from the seeded data. */
const PLAN_YEAR = SEED_YEAR + 1
/** A synthetic measure, so the tests do not depend on the real catalogue. */
const PLAN_MEASURE = "bln_TEST_PLAN_NEXT_A"

/**
 * Adds a router context, as React Router passes it to loaders and actions. The wizard keeps its
 * per-request cache there.
 */
function withContext<T extends LoaderFunctionArgs | ActionFunctionArgs>(args: T): T {
  return { ...args, context: new RouterContextProvider() }
}

/** The arguments of a wizard step action for a submitted form. */
function stepArgs(
  user: SeededUser,
  year: number,
  step: string,
  form: Record<string, string>,
): ActionFunctionArgs {
  const b_id_farm = user.ids.farm
  return withContext(
    actionArgs(
      `/farm/${b_id_farm}/${year}/plan-next/${step}`,
      { b_id_farm, calendar: String(year) },
      form,
    ),
  )
}

/** The id of a seeded field of the `minimal` farm. */
function fieldId(user: SeededUser, key: "tarwe" | "grasland-huiskavel"): string {
  const b_id = user.ids.fields[key]
  if (!b_id) throw new Error(`The seed has no field ${key}`)
  return b_id
}

/** The cultivations of a field with the given catalogue id. */
async function cultivationsOf(user: SeededUser, b_id: string, b_lu_catalogue: string) {
  const cultivations = await getCultivations(fdm, user.user.id, b_id)
  return cultivations.filter((cultivation) => cultivation.b_lu_catalogue === b_lu_catalogue)
}

describe("entry and layout", () => {
  let owner: SeededUser
  let wizardPath: string

  beforeAll(async () => {
    owner = await seedUserWithFarm("planentry")
  })

  it("opens the wizard in a year the farm can plan", async () => {
    signInAs(owner.user)
    const b_id_farm = owner.ids.farm
    const { status, location } = await runRoute(() =>
      entryLoader(
        withContext(loaderArgs(`/farm/${b_id_farm}/plan-next`, { b_id_farm })) as Parameters<
          typeof entryLoader
        >[0],
      ),
    )
    expect(status).toBe(302)
    const match = new RegExp(`^/farm/${b_id_farm}/(\\d{4})/plan-next$`).exec(location ?? "")
    expect(match).not.toBeNull()
    expect([SEED_YEAR, PLAN_YEAR]).toContain(Number(match?.[1]))
    wizardPath = location ?? ""
  })

  it("shows the wizard of that year to the owner", async () => {
    signInAs(owner.user)
    const b_id_farm = owner.ids.farm
    const calendar = wizardPath.split("/")[3]
    const { status, data } = await runRoute(() =>
      layoutLoader(withContext(loaderArgs(wizardPath, { b_id_farm, calendar }))),
    )
    expect(status).toBe(200)
    expect(data).toMatchObject({ b_id_farm, year: Number(calendar), canWrite: true })
  })

  it("sends a year that cannot be planned to the year the farm can plan", async () => {
    signInAs(owner.user)
    const b_id_farm = owner.ids.farm
    const { status, location } = await runRoute(() =>
      layoutLoader(
        withContext(loaderArgs(getPlanNextPath(b_id_farm, 2020), { b_id_farm, calendar: "2020" })),
      ),
    )
    expect(status).toBe(302)
    expect(location).toBe(wizardPath)
  })

  it("refuses another user's farm", async () => {
    const stranger = await seedUserWithFarm("planstranger")
    signInAs(stranger.user)
    const b_id_farm = owner.ids.farm
    const { status } = await runRoute(() =>
      entryLoader(
        withContext(loaderArgs(`/farm/${b_id_farm}/plan-next`, { b_id_farm })) as Parameters<
          typeof entryLoader
        >[0],
      ),
    )
    expect(status).toBe(403)
  })
})

describe.skipIf(!isNormsYear(String(PLAN_YEAR)))("Percelen", () => {
  let owner: SeededUser
  let b_id: string

  beforeAll(async () => {
    owner = await seedUserWithFarm("planfields")
    b_id = fieldId(owner, "tarwe")
    // An ongoing measure, which ends together with the field. The test database has no measures
    // catalogue (it needs an external API), so the measure is a synthetic one.
    await syncMeasuresCatalogueArray(fdm, [
      {
        m_id: PLAN_MEASURE,
        m_source: "bln",
        m_name: `Testmaatregel ${PLAN_MEASURE}`,
        m_description: null,
        m_summary: null,
        m_source_url: null,
        m_conflicts: null,
      },
    ])
    await addMeasure(
      fdm,
      owner.user.id,
      b_id,
      PLAN_MEASURE,
      startOfDayInFdmTimeZone(SEED_YEAR - 3, 1, 1),
    )
  })

  it("ends a field and its ongoing measures on 31 December, and Toch behouden reopens only the field", async () => {
    signInAs(owner.user)
    const endOfSeedYear = `${SEED_YEAR}-12-31`

    const dropped = await runRoute(() =>
      fieldsAction(
        stepArgs(owner, PLAN_YEAR, "fields", {
          intent: "set_field_choice",
          b_id,
          choice: "drop",
        }),
      ),
    )
    expect(dropped.status).toBe(200)
    const field = await getField(fdm, owner.user.id, b_id)
    expect(field.b_end ? toFdmDateString(field.b_end) : null).toBe(endOfSeedYear)
    const measures = await getMeasures(fdm, owner.user.id, b_id)
    expect(measures.length).toBeGreaterThan(0)
    for (const measure of measures) {
      expect(measure.m_end ? toFdmDateString(measure.m_end) : null).toBe(endOfSeedYear)
    }

    const kept = await runRoute(() =>
      fieldsAction(
        stepArgs(owner, PLAN_YEAR, "fields", {
          intent: "set_field_choice",
          b_id,
          choice: "keep",
        }),
      ),
    )
    expect(kept.status).toBe(200)
    expect((await getField(fdm, owner.user.id, b_id)).b_end).toBeNull()
    // A measure may have ended on 31 December on purpose, so it is renewed at Maatregelen
    for (const measure of await getMeasures(fdm, owner.user.id, b_id)) {
      expect(measure.m_end ? toFdmDateString(measure.m_end) : null).toBe(endOfSeedYear)
    }
  })

  it("refuses a user without access to the farm", async () => {
    const stranger = await seedUserWithFarm("planfieldsstranger")
    signInAs(stranger.user)
    const { status } = await runRoute(() =>
      fieldsAction(
        stepArgs(owner, PLAN_YEAR, "fields", {
          intent: "set_field_choice",
          b_id,
          choice: "drop",
        }),
      ),
    )
    expect(status).toBe(403)
    expect((await getField(fdm, owner.user.id, b_id)).b_end).toBeNull()
  })
})

describe.skipIf(!isNormsYear(String(PLAN_YEAR)))("Gewassen", () => {
  let owner: SeededUser

  beforeAll(async () => {
    owner = await seedUserWithFarm("plancrops")
  })

  it("adds the chosen main crop to a field without one and goes on to the next step", async () => {
    signInAs(owner.user)
    const b_id = fieldId(owner, "tarwe")
    const before = await cultivationsOf(owner, b_id, "nl_233")

    const { status, location } = await runRoute(() =>
      cultivationsAction(
        stepArgs(owner, PLAN_YEAR, "cultivations", {
          intent: "save_cultivations",
          [`crop.${b_id}`]: "nl_233",
        }),
      ),
    )
    expect(status).toBe(302)
    expect(location).toBe(getPlanNextPath(owner.ids.farm, PLAN_YEAR, "catch_crops"))
    expect(await cultivationsOf(owner, b_id, "nl_233")).toHaveLength(before.length + 1)
  })

  it("leaves a continuing cultivation alone unless it is replaced", async () => {
    signInAs(owner.user)
    const b_id = fieldId(owner, "grasland-huiskavel")
    const before = await getCultivations(fdm, owner.user.id, b_id)
    const current = before[0]
    if (!current) throw new Error("The seed has no cultivation on the grassland")

    const { status } = await runRoute(() =>
      cultivationsAction(
        stepArgs(owner, PLAN_YEAR, "cultivations", {
          intent: "save_cultivations",
          [`crop.${b_id}`]: current.b_lu_catalogue,
        }),
      ),
    )
    expect(status).toBe(302)
    expect(await getCultivations(fdm, owner.user.id, b_id)).toHaveLength(before.length)
  })

  it("does not end a continuing cultivation in an earlier season", async () => {
    signInAs(owner.user)
    const b_id = fieldId(owner, "grasland-huiskavel")
    const before = await getCultivations(fdm, owner.user.id, b_id)

    const { status } = await runRoute(() =>
      cultivationsAction(
        stepArgs(owner, PLAN_YEAR, "cultivations", {
          intent: "save_cultivations",
          [`crop.${b_id}`]: "nl_259",
          [`mode.${b_id}`]: "replace",
          [`end.${b_id}`]: `${SEED_YEAR}-06-01`,
        }),
      ),
    )
    expect(status).toBe(200)
    const after = await getCultivations(fdm, owner.user.id, b_id)
    expect(after).toHaveLength(before.length)
    expect(after.map((cultivation) => cultivation.b_lu_end)).toEqual(
      before.map((cultivation) => cultivation.b_lu_end),
    )
  })
})

describe.skipIf(!isNormsYear(String(SEED_YEAR)))("Vanggewas/groenbemester", () => {
  let owner: SeededUser
  let b_id: string

  beforeAll(async () => {
    owner = await seedUserWithFarm("plancatch")
    b_id = fieldId(owner, "tarwe")
  })

  it("removes the crop that follows the main crop and adds a catch crop", async () => {
    signInAs(owner.user)
    const [seeded] = await cultivationsOf(owner, b_id, "nl_428")
    if (!seeded) throw new Error("The seed has no catch crop after the wheat")

    const removed = await runRoute(() =>
      catchCropsAction(
        stepArgs(owner, SEED_YEAR, "catch-crops", {
          intent: "remove_follow_crop",
          b_id,
          b_lu: seeded.b_lu,
        }),
      ),
    )
    expect(removed.status).toBe(200)
    expect(await cultivationsOf(owner, b_id, "nl_428")).toHaveLength(0)

    const added = await runRoute(() =>
      catchCropsAction(
        stepArgs(owner, SEED_YEAR, "catch-crops", {
          intent: "add_catch_crop",
          b_id,
          crop: "nl_428",
          start: `${SEED_YEAR}-09-01`,
          end: `${SEED_YEAR + 1}-02-01`,
        }),
      ),
    )
    expect(added.status).toBe(200)
    const [catchCrop] = await cultivationsOf(owner, b_id, "nl_428")
    expect(catchCrop?.b_lu_start ? toFdmDateString(catchCrop.b_lu_start) : null).toBe(
      `${SEED_YEAR}-09-01`,
    )
  })

  it("does not add a catch crop sown outside the planned year or on a date that does not exist", async () => {
    signInAs(owner.user)
    const before = await cultivationsOf(owner, b_id, "nl_428")
    for (const start of [`${SEED_YEAR + 1}-01-10`, `${SEED_YEAR}-02-31`]) {
      const { status } = await runRoute(() =>
        catchCropsAction(
          stepArgs(owner, SEED_YEAR, "catch-crops", {
            intent: "add_catch_crop",
            b_id,
            crop: "nl_428",
            start,
            end: `${SEED_YEAR + 1}-03-01`,
          }),
        ),
      )
      expect(status).toBe(200)
    }
    expect(await cultivationsOf(owner, b_id, "nl_428")).toHaveLength(before.length)
  })

  it("does not remove the main crop", async () => {
    signInAs(owner.user)
    const [wheat] = await cultivationsOf(owner, b_id, "nl_233")
    if (!wheat) throw new Error("The seed has no wheat")
    const { status } = await runRoute(() =>
      catchCropsAction(
        stepArgs(owner, SEED_YEAR, "catch-crops", {
          intent: "remove_follow_crop",
          b_id,
          b_lu: wheat.b_lu,
        }),
      ),
    )
    expect(status).toBe(404)
    expect(await cultivationsOf(owner, b_id, "nl_233")).toHaveLength(1)
  })
})
