import { describe, expect, it } from "vitest"
import { PortalImportFarmDetailsSchema } from "./farm-details"

describe("PortalImportFarmDetailsSchema", () => {
  it("trims the details and turns empty optional values into null", () => {
    expect(
      PortalImportFarmDetailsSchema.parse({
        b_name_farm: "  Proefbedrijf ",
        b_businessid_farm: "",
        b_address_farm: " ",
      }),
    ).toEqual({
      b_name_farm: "Proefbedrijf",
      b_businessid_farm: null,
      b_address_farm: null,
      b_postalcode_farm: null,
    })
  })

  it("accepts a KvK number, an address and a Dutch postcode", () => {
    expect(
      PortalImportFarmDetailsSchema.parse({
        b_name_farm: "Proefbedrijf",
        b_businessid_farm: "12345678",
        b_address_farm: "Proefweg 1, Ergens",
        b_postalcode_farm: "1234 AB",
      }),
    ).toEqual({
      b_name_farm: "Proefbedrijf",
      b_businessid_farm: "12345678",
      b_address_farm: "Proefweg 1, Ergens",
      b_postalcode_farm: "1234 AB",
    })
  })

  it.each([
    [{ b_name_farm: "AB" }, "b_name_farm"],
    [{ b_name_farm: "Proefbedrijf", b_businessid_farm: "1234" }, "b_businessid_farm"],
    [{ b_name_farm: "Proefbedrijf", b_address_farm: "x".repeat(301) }, "b_address_farm"],
    [{ b_name_farm: "Proefbedrijf", b_postalcode_farm: "12345" }, "b_postalcode_farm"],
  ])("refuses %j", (input, path) => {
    const result = PortalImportFarmDetailsSchema.safeParse(input)
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual([path])
  })
})
