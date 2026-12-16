/**
 * The drainage page of a field (`farm.$b_id_farm.$calendar.field.$b_id.drainage`): the loader
 * picks the drainage of the selected year, and the actions record, change and delete drainage,
 * level settings, flushings and onderbemaling.
 */
import { addDrainage, getDrainages, getSubpolderStatuses, removeDrainage } from "@nmi-agro/fdm-core"
import { beforeAll, describe, expect, it } from "vitest"
import { fdm } from "~/lib/fdm.server"
import { action, loader } from "~/routes/farm.$b_id_farm.$calendar.field.$b_id.drainage"
import { actionArgs, loaderArgs, runRoute, type SeededUser, seedUserWithFarm } from "../helpers"
import { signInAs } from "../session"

let owner: SeededUser
let calendar: string
let b_id: string

beforeAll(async () => {
  owner = await seedUserWithFarm("drainage")
  calendar = String(owner.ids.year)
  const first = Object.values(owner.ids.fields).find((id): id is string => !!id)
  if (!first) throw new Error("The seed has no fields")
  b_id = first
})

function params() {
  return { b_id_farm: owner.ids.farm, calendar, b_id }
}

function path() {
  return `/farm/${owner.ids.farm}/${calendar}/field/${b_id}/drainage`
}

function submit(form: Record<string, string>) {
  return runRoute(() => action(actionArgs(path(), params(), form)))
}

async function load() {
  const { status, data } = await runRoute(() => loader(loaderArgs(path(), params())))
  expect(status).toBe(200)
  return data as Awaited<ReturnType<typeof loader>>
}

describe("field drainage page", () => {
  it("shows an unknown drainage and records a controlled drainage with levels", async () => {
    signInAs(owner.user)
    const empty = await load()
    expect(empty.current).toBeNull()
    expect(empty.hasRecords).toBe(false)

    const added = await submit({
      intent: "add",
      submission: "add-controlled",
      b_drainage_type: "controlled",
      b_drainage_start: `${Number(calendar) - 2}-04-01`,
      b_drainage_depth: "110",
      b_drainage_spacing: "8",
      b_drainage_envelope: "coconut",
      b_drainage_layout: "onbekend",
      b_drainage_diameter: "",
      b_drainage_slope: "",
      b_drainage_komo: "",
    })
    expect(added.status).toBe(200)
    // The dialog closes when the action returns the id of its submission
    expect(added.data).toEqual({ submission: "add-controlled" })

    const loaded = await load()
    const current = loaded.current
    expect(current).toMatchObject({
      b_drainage_type: "controlled",
      b_drainage_depth: 110,
      b_drainage_spacing: 8,
      b_drainage_envelope: "coconut",
      b_drainage_layout: null,
      b_drainage_komo: null,
    })
    if (!current) throw new Error("No drainage")

    expect(
      (
        await submit({
          intent: "level-add",
          b_id_drainage: current.b_id_drainage,
          b_drainage_level_date: `${calendar}-03-15`,
          b_drainage_level: "60",
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await submit({
          intent: "flushing-add",
          b_id_drainage: current.b_id_drainage,
          b_drainage_flushing_date: `${calendar}-02-01`,
        })
      ).status,
    ).toBe(200)

    const [drainage] = await getDrainages(fdm, owner.user.id, b_id)
    expect(drainage.levels.map((level) => level.b_drainage_level)).toEqual([60])
    expect(drainage.flushings).toHaveLength(1)
  })

  it("refuses a level below the drains with a warning", async () => {
    signInAs(owner.user)
    const [drainage] = await getDrainages(fdm, owner.user.id, b_id)
    const { status, data } = await submit({
      intent: "level-add",
      b_id_drainage: drainage.b_id_drainage,
      b_drainage_level_date: `${calendar}-05-01`,
      b_drainage_level: "150",
    })
    expect(status).toBe(400)
    expect(data).toEqual({ warning: "Het peil kan niet onder de draindiepte liggen." })
  })

  it("replaces the drainage and keeps the earlier one", async () => {
    signInAs(owner.user)
    const [drainage] = await getDrainages(fdm, owner.user.id, b_id)
    // Levels only belong to controlled drainage, so remove them before the type changes
    for (const level of drainage.levels) {
      await submit({ intent: "level-delete", b_id_drainage_level: level.b_id_drainage_level })
    }
    expect(
      (
        await submit({
          intent: "replace",
          b_id_drainage: drainage.b_id_drainage,
          b_drainage_type: "conventional",
          b_drainage_start: `${calendar}-06-01`,
          b_drainage_depth: "90",
        })
      ).status,
    ).toBe(200)

    const loaded = await load()
    expect(loaded.current?.b_drainage_type).toBe("conventional")
    expect(loaded.earlier?.map((earlier) => earlier.b_id_drainage)).toEqual([
      drainage.b_id_drainage,
    ])
  })

  it("ends the drainage, corrects the end date and puts it back in use", async () => {
    signInAs(owner.user)
    const { current } = await load()
    if (!current) throw new Error("No drainage")
    const endOf = async () =>
      (await getDrainages(fdm, owner.user.id, b_id)).find(
        (drainage) => drainage.b_id_drainage === current.b_id_drainage,
      )?.b_drainage_end

    // A day that doesn't exist is refused instead of moving to the next month
    const invalid = await submit({
      intent: "end",
      b_id_drainage: current.b_id_drainage,
      b_drainage_end: `${calendar}-02-30`,
    })
    expect(invalid.status).not.toBe(200)
    expect(await endOf()).toBeNull()

    for (const day of [`${calendar}-10-31`, `${calendar}-11-30`]) {
      const ended = await submit({
        intent: "end",
        b_id_drainage: current.b_id_drainage,
        b_drainage_end: day,
      })
      expect(ended.status).toBe(200)
      expect(await endOf()).toEqual(new Date(day))
    }

    const reopened = await submit({ intent: "reopen", b_id_drainage: current.b_id_drainage })
    expect(reopened.status).toBe(200)
    expect(await endOf()).toBeNull()
  })

  it("records, changes and deletes the onderbemaling status", async () => {
    signInAs(owner.user)
    expect(
      (
        await submit({
          intent: "subpolder-add",
          b_subpolder: "true",
          b_subpolder_date: `${calendar}-01-01`,
        })
      ).status,
    ).toBe(200)
    const [status] = await getSubpolderStatuses(fdm, owner.user.id, b_id)
    expect(status.b_subpolder).toBe(true)

    await submit({
      intent: "subpolder-update",
      b_id_subpolder: status.b_id_subpolder,
      b_subpolder: "false",
      b_subpolder_date: `${calendar}-01-01`,
    })
    expect((await getSubpolderStatuses(fdm, owner.user.id, b_id))[0].b_subpolder).toBe(false)

    await submit({ intent: "subpolder-delete", b_id_subpolder: status.b_id_subpolder })
    expect(await getSubpolderStatuses(fdm, owner.user.id, b_id)).toHaveLength(0)
  })

  it("records a field without drainage in one step and deletes it", async () => {
    signInAs(owner.user)
    const other = Object.values(owner.ids.fields).find((id): id is string => !!id && id !== b_id)
    if (!other) throw new Error("The seed has one field")
    const otherParams = { ...params(), b_id: other }
    const otherPath = `/farm/${owner.ids.farm}/${calendar}/field/${other}/drainage`

    const added = await runRoute(() =>
      action(actionArgs(otherPath, otherParams, { intent: "add-none" })),
    )
    expect(added.status).toBe(200)
    const [none] = await getDrainages(fdm, owner.user.id, other)
    expect(none.b_drainage_type).toBe("none")

    const removed = await runRoute(() =>
      action(
        actionArgs(otherPath, otherParams, { intent: "delete", b_id_drainage: none.b_id_drainage }),
      ),
    )
    expect(removed.status).toBe(200)
    expect(await getDrainages(fdm, owner.user.id, other)).toHaveLength(0)
  })
})

describe("field drainage page, for several fields at once", () => {
  let user: SeededUser
  let first: string
  let second: string

  beforeAll(async () => {
    user = await seedUserWithFarm("drainagemulti")
    const ids = Object.values(user.ids.fields).filter((id): id is string => !!id)
    if (ids.length < 2) throw new Error("The seed has fewer than two fields")
    ;[first, second] = ids
  })

  function submitFor(form: Record<string, string>) {
    const params = { b_id_farm: user.ids.farm, calendar: String(user.ids.year), b_id: first }
    const path = `/farm/${user.ids.farm}/${params.calendar}/field/${first}/drainage`
    return runRoute(() => action(actionArgs(path, params, form)))
  }

  it("lists the other fields of the farm", async () => {
    signInAs(user.user)
    const params = { b_id_farm: user.ids.farm, calendar: String(user.ids.year), b_id: first }
    const path = `/farm/${user.ids.farm}/${params.calendar}/field/${first}/drainage`
    const { data } = await runRoute(() => loader(loaderArgs(path, params)))
    const loaded = data as Awaited<ReturnType<typeof loader>>
    expect(loaded.otherFields?.map((field) => field.b_id)).toEqual([second])
  })

  it("adds a drainage to the chosen fields and skips one that already has a drainage", async () => {
    signInAs(user.user)
    const form = {
      intent: "add",
      submission: "multi",
      b_drainage_type: "conventional",
      b_drainage_start: `${user.ids.year - 1}-05-01`,
      b_ids: second,
    }
    const added = await submitFor(form)
    expect(added.status).toBe(200)
    expect(added.data).toEqual({ submission: "multi" })
    expect(await getDrainages(fdm, user.user.id, first)).toHaveLength(1)
    expect(await getDrainages(fdm, user.user.id, second)).toHaveLength(1)

    // The first field gets its drainage removed, so only the second one conflicts and is skipped
    const [own] = await getDrainages(fdm, user.user.id, first)
    await submitFor({ intent: "delete", b_id_drainage: own.b_id_drainage })
    const again = await submitFor({ ...form, submission: "again" })
    expect(again.status).toBe(200)
    expect(again.data).toEqual({ submission: "again" })
    expect(await getDrainages(fdm, user.user.id, first)).toHaveLength(1)
    expect(await getDrainages(fdm, user.user.id, second)).toHaveLength(1)
  })

  it("saves nothing when the field itself conflicts", async () => {
    signInAs(user.user)
    await submitFor({
      intent: "subpolder-add",
      b_subpolder: "true",
      b_subpolder_date: `${user.ids.year}-01-01`,
    })
    const refused = await submitFor({
      intent: "subpolder-add",
      b_subpolder: "false",
      b_subpolder_date: `${user.ids.year}-01-01`,
      b_ids: second,
    })
    expect(refused.status).toBe(400)
    // Rolled back: the second field got no status either
    expect(await getSubpolderStatuses(fdm, user.user.id, second)).toHaveLength(0)

    const both = await submitFor({
      intent: "subpolder-add",
      b_subpolder: "true",
      b_subpolder_date: `${user.ids.year}-06-01`,
      b_ids: second,
    })
    expect(both.status).toBe(200)
    expect(await getSubpolderStatuses(fdm, user.user.id, second)).toHaveLength(1)
  })

  it("treats every field of a selection on the fields list the same", async () => {
    signInAs(user.user)
    // The first field keeps its drainage; the second one is cleared
    const [ofSecond] = await getDrainages(fdm, user.user.id, second)
    await submitFor({ intent: "delete", b_id_drainage: ofSecond.b_id_drainage })

    const form = {
      intent: "add",
      scope: "selection",
      submission: "selection",
      b_drainage_type: "conventional",
      b_drainage_start: `${user.ids.year - 1}-05-01`,
      b_ids: second,
    }
    // The first field, whose page receives the form, is skipped like any other
    const added = await submitFor(form)
    expect(added.status).toBe(200)
    expect(added.data).toEqual({ submission: "selection" })
    expect(await getDrainages(fdm, user.user.id, first)).toHaveLength(1)
    expect(await getDrainages(fdm, user.user.id, second)).toHaveLength(1)

    // Every field skipped: nothing is saved and the dialog stays open with the reason
    const none = await submitFor({ ...form, submission: "none" })
    expect(none.status).toBe(400)
    expect(none.data).toEqual({
      warning:
        "Geen drainage toegevoegd. Overgeslagen: 2 percelen met al drainage in deze periode.",
    })
  })

  it("needs the start date after an earlier drainage, except for 'no drainage'", async () => {
    signInAs(user.user)
    const year = user.ids.year
    // The second field only had a drainage years ago
    for (const drainage of await getDrainages(fdm, user.user.id, second)) {
      await removeDrainage(fdm, user.user.id, drainage.b_id_drainage)
    }
    await addDrainage(fdm, user.user.id, second, "conventional", {
      b_drainage_start: new Date(year - 10, 0, 1),
      b_drainage_end: new Date(year - 3, 11, 31),
    })

    const form = {
      intent: "add",
      scope: "selection",
      submission: "gap",
      b_drainage_type: "mole",
      b_drainage_start: "",
      b_ids: second,
    }
    // The first field has a drainage in this period; the second one needs the date
    const refused = await submitFor(form)
    expect(refused.status).toBe(400)
    expect(refused.data).toEqual({
      warning:
        "Geen drainage toegevoegd. Overgeslagen: 1 perceel met al drainage in deze periode en 1 perceel met eerdere drainage, waarvoor de datum nodig is.",
    })
    expect(await getDrainages(fdm, user.user.id, second)).toHaveLength(1)

    // "No drainage" starts the day after the earlier drainage ended
    const none = await submitFor({ ...form, b_drainage_type: "none" })
    expect(none.status).toBe(200)
    const [newest] = await getDrainages(fdm, user.user.id, second)
    expect(newest.b_drainage_type).toBe("none")
    expect(newest.b_drainage_start).toEqual(new Date(year - 2, 0, 1))
    expect(newest.b_drainage_end).toBeNull()
  })

  it("skips a field whose drainage lasts until the end of the year", async () => {
    signInAs(user.user)
    const year = user.ids.year
    for (const b_id of [first, second]) {
      for (const drainage of await getDrainages(fdm, user.user.id, b_id)) {
        await removeDrainage(fdm, user.user.id, drainage.b_id_drainage)
      }
    }
    // The second field is drained until 31 December and gets a new drainage on 1 January
    await addDrainage(fdm, user.user.id, second, "conventional", {
      b_drainage_start: new Date(year - 10, 0, 1),
      b_drainage_end: new Date(year, 11, 31),
    })
    await addDrainage(fdm, user.user.id, second, "mole", {
      b_drainage_start: new Date(year + 1, 0, 1),
    })

    const added = await submitFor({
      intent: "add",
      scope: "selection",
      submission: "occupied",
      b_drainage_type: "none",
      b_drainage_start: "",
      b_ids: second,
    })
    expect(added.status).toBe(200)
    const [own] = await getDrainages(fdm, user.user.id, first)
    expect(own.b_drainage_type).toBe("none")
    expect(
      (await getDrainages(fdm, user.user.id, second)).map((drainage) => drainage.b_drainage_type),
    ).toEqual(["mole", "conventional"])
  })
})
