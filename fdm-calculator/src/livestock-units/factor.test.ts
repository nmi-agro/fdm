import { describe, expect, it } from "vitest"
import { getLivestockUnitFactor } from "./factor"
import { getLivestockUnitMethod } from "./methods"

describe("getLivestockUnitFactor", () => {
  it("uses the Dutch method by default", () => {
    expect(getLivestockUnitFactor({ l_id_category: "rvo_102" }).factor).toBe(0.6)
    expect(getLivestockUnitMethod().id).toBe("nl-rvo")
  })

  it("follows the age on the calendar day in the Netherlands", () => {
    // Born at midnight on 1 March 2024 in the Netherlands (23:00 UTC the day before)
    const l_birth_date = new Date("2024-02-29T23:00:00Z")
    const before = getLivestockUnitFactor({
      l_id_category: "rvo_102",
      l_birth_date,
      date: new Date("2026-02-28T12:00:00Z"),
    })
    const on = getLivestockUnitFactor({
      l_id_category: "rvo_102",
      l_birth_date,
      date: new Date("2026-03-01T12:00:00Z"),
    })
    expect(before).toMatchObject({ factor: 0.6, class: "cattle_6_months_to_2_years" })
    expect(on).toMatchObject({ factor: 1, class: "cattle_2_years_and_over", source: "rvo" })
  })

  it("rejects an unknown method", () => {
    expect(() =>
      // @ts-expect-error Testing runtime validation.
      getLivestockUnitFactor({ method: "unknown", l_id_category: "rvo_100" }),
    ).toThrowError("Livestock-unit method unknown is not recognized")
  })
})
