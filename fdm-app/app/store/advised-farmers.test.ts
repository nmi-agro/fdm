import { beforeEach, describe, expect, it } from "vitest"
import type { AdvisedFarmerRow } from "~/lib/portal-advice.server"
import { needsLookup, useAdvisedFarmersStore } from "./advised-farmers"

const farmer: AdvisedFarmerRow = {
  name: "Jan Testboer",
  b_name_farm: "Proefbedrijf",
  status: "not_invited",
  farm: null,
  invited_at: null,
  lookup_reference: "ref-1",
  blocked: null,
  invite_limit: null,
  next_invite_at: null,
}

const store = () => useAdvisedFarmersStore.getState()
const MINUTE = 60_000

describe("useAdvisedFarmersStore", () => {
  beforeEach(() => {
    useAdvisedFarmersStore.setState(useAdvisedFarmersStore.getInitialState(), true)
  })

  it("needs a lookup at first, for another user and when the list is too old", () => {
    expect(needsLookup(store(), "user-a", Date.now())).toBe(true)
    store().setLookup("user-a", { result: "found", farmers: [farmer] })
    expect(needsLookup(store(), "user-a", Date.now())).toBe(false)
    expect(needsLookup(store(), "user-b", Date.now())).toBe(true)
    expect(needsLookup(store(), "user-a", Date.now() + 11 * MINUTE)).toBe(true)
  })

  it("keeps the farmers when a later lookup of the same user fails", () => {
    store().setLookup("user-a", { result: "found", farmers: [farmer] })
    store().setLookup("user-a", { result: "error", error: "x" })
    expect(store()).toMatchObject({ farmers: [farmer], hasError: true })
  })

  it("never shows the farmers of another user, also when the lookup fails", () => {
    store().setLookup("user-a", { result: "found", farmers: [farmer] })
    store().setLookup("user-b", { result: "error", error: "x" })
    expect(store()).toMatchObject({ principal_id: "user-b", farmers: [], hasError: true })
    expect(needsLookup(store(), "user-b", Date.now())).toBe(true)
  })

  it("drops the outcomes of invitations with a new lookup", () => {
    store().setLookup("user-a", { result: "found", farmers: [farmer] })
    store().addResults([{ lookup_reference: "ref-1", outcome: "sent" }])
    expect(store().results["ref-1"].outcome).toBe("sent")
    store().setLookup("user-a", { result: "found", farmers: [farmer] })
    expect(store().results).toEqual({})
  })

  it("looks up again when the user left before the outcome of invitations arrived", () => {
    store().setLookup("user-a", { result: "found", farmers: [farmer] })
    store().startInviting()
    expect(needsLookup(store(), "user-a", Date.now())).toBe(true)
    store().addResults([{ lookup_reference: "ref-1", outcome: "sent" }])
    expect(needsLookup(store(), "user-a", Date.now())).toBe(false)
  })
})
