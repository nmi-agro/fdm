import { describe, expect, it } from "vitest"
import { getSafeFarmPath } from "./farm"

describe("getSafeFarmPath", () => {
  it("keeps the data request when switching farms", () => {
    expect(getSafeFarmPath("/farm/a/requests/r1", "b")).toBe("/farm/b/requests/r1")
  })

  it("drops a farm-specific item below a module", () => {
    expect(getSafeFarmPath("/farm/a/2026/field/f1/overview", "b")).toBe("/farm/b/2026/field")
  })
})
