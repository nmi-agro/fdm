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
})
