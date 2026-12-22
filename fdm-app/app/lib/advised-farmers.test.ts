import { describe, expect, it } from "vitest"
import type { AdvisedFarmerRow, AdvisorInvitationResult } from "./portal-advice.server"
import {
  getDailyLimitUntil,
  getOpenInvitations,
  searchAdvisedFarmers,
  toAdvisedFarmerViews,
} from "./advised-farmers"

function farmer(overrides: Partial<AdvisedFarmerRow> = {}): AdvisedFarmerRow {
  return {
    name: "Jan Testboer",
    b_name_farm: "Proefbedrijf",
    status: "not_invited",
    farm: null,
    invited_at: null,
    lookup_reference: "ref-1",
    blocked: null,
    invite_limit: null,
    next_invite_at: null,
    ...overrides,
  }
}

const result = (
  lookup_reference: string,
  overrides: Partial<AdvisorInvitationResult> = {},
): Record<string, AdvisorInvitationResult> => ({
  [lookup_reference]: { lookup_reference, outcome: "sent", ...overrides },
})

describe("toAdvisedFarmerViews", () => {
  it("groups the farmers by status", () => {
    const views = toAdvisedFarmerViews(
      [
        farmer({ name: "A" }),
        farmer({ name: "B", lookup_reference: "ref-2", status: "invited" }),
        farmer({ name: "C", lookup_reference: null, status: "imported", blocked: "imported" }),
      ],
      {},
    )
    expect(views.map((view) => view.group)).toEqual(["open", "invited", "imported"])
  })

  it("moves a farmer to the invited ones once the invitation was sent", () => {
    const [view] = toAdvisedFarmerViews([farmer()], result("ref-1"))
    expect(view).toMatchObject({ group: "invited", reference: null })
  })

  it("keeps a failed invitation open, so it can be tried again", () => {
    const [view] = toAdvisedFarmerViews([farmer()], result("ref-1", { outcome: "failed" }))
    expect(view).toMatchObject({ group: "open", reference: "ref-1" })
  })

  it.each([
    { outcome: "undeliverable" as const },
    { outcome: "refused" as const, invite_limit: "farm_week" as const },
  ])("doesn't offer to invite again after $outcome", (outcome) => {
    const [view] = toAdvisedFarmerViews([farmer()], result("ref-1", outcome))
    expect(view).toMatchObject({ group: "open", reference: null })
  })

  it("offers nobody once the daily limit of the user was reached", () => {
    const views = toAdvisedFarmerViews(
      [farmer(), farmer({ lookup_reference: "ref-2" })],
      result("ref-1", {
        outcome: "refused",
        invite_limit: "advisor_day",
        next_invite_at: "2026-01-02T00:00:00Z",
      }),
    )
    expect(getOpenInvitations(views)).toEqual([])
    expect(getDailyLimitUntil(views)).toBe("2026-01-02T00:00:00Z")
  })

  it("puts a farmer whose invitation was not sent on top", () => {
    const views = toAdvisedFarmerViews(
      [farmer({ name: "Anna", lookup_reference: "ref-2" }), farmer({ name: "Zeger" })],
      result("ref-1", { outcome: "undeliverable" }),
    )
    expect(views.map(({ farmer: { name } }) => name)).toEqual(["Zeger", "Anna"])
  })

  it("puts the farmers who can be invited first, then sorts by name", () => {
    const views = toAdvisedFarmerViews(
      [
        farmer({ name: "Anna", lookup_reference: null, blocked: "no_address" }),
        farmer({ name: "Zeger", lookup_reference: "ref-2" }),
        farmer({ name: null, b_name_farm: "Beekhoeve", lookup_reference: "ref-3" }),
      ],
      {},
    )
    expect(views.map(({ farmer: { name } }) => name)).toEqual([null, "Zeger", "Anna"])
  })
})

describe("getOpenInvitations", () => {
  it("leaves out the farmers who were invited before", () => {
    const views = toAdvisedFarmerViews(
      [farmer(), farmer({ lookup_reference: "ref-2", status: "invited" })],
      {},
    )
    expect(getOpenInvitations(views)).toEqual(["ref-1"])
  })
})

describe("getDailyLimitUntil", () => {
  it("is undefined without a daily limit", () => {
    expect(getDailyLimitUntil(toAdvisedFarmerViews([farmer()], {}))).toBeUndefined()
  })
})

describe("searchAdvisedFarmers", () => {
  const views = toAdvisedFarmerViews(
    [
      farmer({ name: "Jan Testboer", b_name_farm: null }),
      farmer({ name: null, b_name_farm: "Hoeve Oost", lookup_reference: "ref-2" }),
    ],
    {},
  )

  it("matches the name and the farm name, ignoring case and spaces around it", () => {
    expect(searchAdvisedFarmers(views, " JAN ")).toHaveLength(1)
    expect(searchAdvisedFarmers(views, "oost")).toHaveLength(1)
    expect(searchAdvisedFarmers(views, "west")).toHaveLength(0)
  })

  it("gives everyone without a search text", () => {
    expect(searchAdvisedFarmers(views, "  ")).toHaveLength(2)
  })
})
