/**
 * Action of the timeline (`farm.$b_id_farm.$calendar.timeline`): adding a crop that the field
 * already has with the same sowing date gives an error for the crop field of the form.
 */
import { getCultivations } from "@nmi-agro/fdm-core"
import { beforeAll, describe, expect, it } from "vitest"
import { fdm } from "~/lib/fdm.server"
import { action } from "~/routes/farm.$b_id_farm.$calendar.timeline"
import { actionArgs, runRoute, type SeededUser, seedUserWithFarm } from "../helpers"
import { signInAs } from "../session"

let owner: SeededUser

beforeAll(async () => {
  owner = await seedUserWithFarm("timeline")
})

describe("add_cultivation", () => {
  it("returns an error for the crop field when the cultivation already exists", async () => {
    signInAs(owner.user)
    const calendar = String(owner.ids.year)
    const b_id = Object.values(owner.ids.fields).find((id) => !!id)
    if (!b_id) throw new Error("The seeded farm has no field")

    const submit = () =>
      runRoute(() =>
        action(
          actionArgs(
            `/farm/${owner.ids.farm}/${calendar}/timeline`,
            { b_id_farm: owner.ids.farm, calendar },
            {
              intent: "add_cultivation",
              b_id,
              b_lu_catalogue: "nl_265",
              b_lu_start: `${calendar}-11-17`,
            },
          ) as unknown as Parameters<typeof action>[0],
        ),
      )

    const added = await submit()
    expect(added.status).toBe(200)
    expect(added.data).toEqual({ closeSheet: true })
    const cultivations = await getCultivations(fdm, owner.user.id, b_id)

    const { status, data } = await submit()
    expect(status).toBe(400)
    expect(data).toMatchObject({
      errors: { b_lu_catalogue: { message: "Dit gewas is al toegevoegd met deze zaaidatum." } },
    })
    expect(await getCultivations(fdm, owner.user.id, b_id)).toHaveLength(cultivations.length)
  })
})
