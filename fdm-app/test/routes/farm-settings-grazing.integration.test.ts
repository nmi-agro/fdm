/**
 * The grazing intention page (`farm.$b_id_farm.settings.grazing-intention`) records "yes" or "no"
 * per year. "No" must be stored as an answer, not as an empty year: the dashboard asks for the
 * grazing intention until the year is filled in.
 */
import { getGrazingIntentions } from "@nmi-agro/fdm-core"
import { beforeAll, describe, expect, it } from "vitest"
import { fdm } from "~/lib/fdm.server"
import { action } from "~/routes/farm.$b_id_farm.settings.grazing-intention"
import { actionArgs, runRoute, type SeededUser, seedUserWithFarm } from "../helpers"
import { signInAs } from "../session"

let owner: SeededUser

beforeAll(async () => {
  owner = await seedUserWithFarm("grazingowner")
})

const submit = (form: Record<string, string>) =>
  runRoute(() =>
    action(
      actionArgs(
        `/farm/${owner.ids.farm}/settings/grazing-intention`,
        { b_id_farm: owner.ids.farm },
        form,
      ),
    ),
  )

describe("grazing intention action", () => {
  it("stores a plain no for a year that was not filled in", async () => {
    signInAs(owner.user)
    const year = owner.ids.year - 3
    const { status } = await submit({ year: String(year), b_grazing_intention: "false" })
    expect(status).toBe(200)
    const intentions = await getGrazingIntentions(fdm, owner.user.id, owner.ids.farm)
    expect(intentions).toContainEqual(
      expect.objectContaining({ b_grazing_intention_year: year, b_grazing_intention: false }),
    )
  })

  it("rejects a request without a value", async () => {
    signInAs(owner.user)
    const { status } = await submit({ year: String(owner.ids.year - 3) })
    expect(status).toBe(400)
  })
})
