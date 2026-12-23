import { describe, expect, it } from "vitest"
import { getDuplicateCultivationResponse, toFieldErrors } from "./error"

/** An error as fdm-core throws it: a general message with the reason as its cause. */
function coreError(reason: string) {
  return new Error("Exception for addCultivation", { cause: new Error(reason) })
}

describe("getDuplicateCultivationResponse", () => {
  it("returns a 400 with an error for the crop field", () => {
    const response = getDuplicateCultivationResponse(coreError("Cultivation already exists"))
    expect(response?.init?.status).toBe(400)
    expect(response?.data.errors.b_lu_catalogue.message).toBe(
      "Dit gewas is al toegevoegd met deze zaaidatum.",
    )
  })

  it("ignores other errors", () => {
    expect(
      getDuplicateCultivationResponse(coreError("Cultivation already exists in catalogue")),
    ).toBeUndefined()
    expect(
      getDuplicateCultivationResponse(coreError("Terminate date must be after sowing date")),
    ).toBeUndefined()
    expect(getDuplicateCultivationResponse(null)).toBeUndefined()
  })
})

describe("toFieldErrors", () => {
  it("nests issues by path in the shape react-hook-form shows", () => {
    expect(
      toFieldErrors([
        { path: "b_name_farm", message: "Te kort" },
        { path: "b_name_farm", message: "Tweede melding" },
        { path: "items.0.name", message: "Verplicht" },
        { path: "", message: "Hele formulier" },
      ]),
    ).toEqual({
      b_name_farm: { type: "server", message: "Te kort" },
      items: { "0": { name: { type: "server", message: "Verplicht" } } },
    })
  })

  it("adds issues with the same parent path to the same nested object", () => {
    expect(
      toFieldErrors([
        { path: "items.0.name", message: "Verplicht" },
        { path: "items.0.amount", message: "Te hoog" },
        { path: "items.1.name", message: "Te kort" },
      ]),
    ).toEqual({
      items: {
        "0": {
          name: { type: "server", message: "Verplicht" },
          amount: { type: "server", message: "Te hoog" },
        },
        "1": { name: { type: "server", message: "Te kort" } },
      },
    })
  })

  it("reuses its own __proto__ node for a second issue under it", () => {
    const errors = toFieldErrors([
      { path: "__proto__.x", message: "Eerste" },
      { path: "__proto__.y", message: "Tweede" },
    ])
    expect(Object.hasOwn(Object.prototype, "x")).toBe(false)
    expect(Object.hasOwn(Object.prototype, "y")).toBe(false)
    expect(Object.getOwnPropertyDescriptor(errors, "__proto__")?.value).toEqual({
      x: { type: "server", message: "Eerste" },
      y: { type: "server", message: "Tweede" },
    })
  })

  it("keeps an error at a key that objects inherit, such as constructor", () => {
    const errors = toFieldErrors([{ path: "constructor", message: "Verplicht" }])
    expect(Object.hasOwn(errors, "constructor")).toBe(true)
    expect(errors.constructor).toEqual({ type: "server", message: "Verplicht" })
  })

  it("keeps __proto__ paths inside the result and leaves Object.prototype alone", () => {
    const errors = toFieldErrors([{ path: "__proto__.x", message: "Verplicht" }])
    expect(Object.hasOwn(Object.prototype, "x")).toBe(false)
    expect(({} as Record<string, unknown>).x).toBeUndefined()
    expect(Object.getPrototypeOf(errors)).toBe(Object.prototype)
    expect(Object.hasOwn(errors, "__proto__")).toBe(true)
    const nested = Object.getOwnPropertyDescriptor(errors, "__proto__")?.value
    expect(nested).toEqual({ x: { type: "server", message: "Verplicht" } })
  })
})
