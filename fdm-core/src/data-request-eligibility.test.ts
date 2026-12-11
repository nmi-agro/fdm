import { beforeAll, describe, expect, it } from "vitest"
import type { FdmType } from "./fdm.types"
import { enableAnimalCategoryCatalogue } from "./catalogues"
import { addCultivation } from "./cultivation"
import { createDataRequest, getDataRequestForFarm, listDataRequestsForFarm } from "./data-request"
import { checkEligibility, getMatchingFieldIds } from "./data-request-eligibility"
import {
  approveDataRequest,
  createSeeder,
  createTestFdm,
  expectMessage,
  region,
  square,
} from "./data-request.test-helpers"
import { addHerd } from "./herd"

const base = {
  b_request_title: "Doelgroep",
  b_request_purpose: "Testing the target group",
  b_report_type: "fertilizer_plan",
  b_request_years: [2026],
}
const noCriteria = {
  b_request_years: [2026],
  b_request_region: null,
  b_request_cultivations: null,
  b_request_croprotations: null,
  b_request_species: null,
  b_request_businessids: null,
}

describe("eligibility for a data request", () => {
  let fdm: FdmType
  let seed: ReturnType<typeof createSeeder>
  let farmer: string
  let other: string
  let organization: string
  let fitting: string
  let notFitting: string

  beforeAll(async () => {
    fdm = createTestFdm()
    seed = createSeeder(fdm)
    farmer = await seed.createUser("farmer")
    other = await seed.createUser("otherfarmer")
    const admin = await seed.createUser("orgadmin")
    organization = await seed.createOrganization(admin)

    // A farm with one field inside the region and one outside, grassland and cattle in 2026
    const farm = await seed.createFarm(
      farmer,
      [square(5.61, 51.91), square(6.5, 52.5)],
      "1234 5678",
    )
    fitting = farm.b_id_farm
    await addCultivation(fdm, farmer, "nl_265", farm.b_ids[0], new Date("2026-03-01"))
    await enableAnimalCategoryCatalogue(fdm, farmer, fitting, "rvo")
    await addHerd(fdm, farmer, fitting, {
      l_id_category: "rvo_100",
      l_start: new Date("2026-01-01"),
    })
    // A farm far away, without crops or animals
    notFitting = (await seed.createFarm(other, [square(6.5, 52.5)], "87654321")).b_id_farm

    const b_id_request = await createDataRequest(fdm, admin, organization, {
      ...base,
      b_request_title: `For the region ${organization}`,
      b_request_region: region(5.6, 51.9),
      b_request_croprotations: ["grass"],
      b_request_species: ["cattle"],
    })
    await approveDataRequest(fdm, b_id_request)
  })

  it("counts the fields of the farm in the region", async () => {
    const result = await checkEligibility(fdm, farmer, fitting, {
      ...noCriteria,
      b_request_region: region(5.6, 51.9),
    })
    expect(result).toEqual({
      fits: true,
      region: { fits: true, matchingFields: 1, totalFields: 2 },
    })
    const far = await checkEligibility(fdm, other, notFitting, {
      ...noCriteria,
      b_request_region: region(5.6, 51.9),
    })
    expect(far.fits).toBe(false)
  })

  it("checks crops, crop groups, species and the KvK list in the requested years", async () => {
    const result = await checkEligibility(fdm, farmer, fitting, {
      ...noCriteria,
      b_request_cultivations: ["nl_265"],
      b_request_croprotations: ["grass"],
      b_request_species: ["cattle"],
      b_request_businessids: ["12345678"],
    })
    expect(result).toEqual({
      fits: true,
      cultivations: { fits: true },
      croprotations: { fits: true },
      species: { fits: true },
      businessids: { fits: true },
    })

    const otherYear = await checkEligibility(fdm, farmer, fitting, {
      ...noCriteria,
      b_request_years: [2024],
      b_request_cultivations: ["nl_265"],
    })
    expect(otherYear.fits).toBe(false)

    const none = await checkEligibility(fdm, other, notFitting, {
      ...noCriteria,
      b_request_species: ["cattle"],
      b_request_businessids: ["12345678"],
    })
    expect(none).toMatchObject({
      fits: false,
      species: { fits: false },
      businessids: { fits: false },
    })
  })

  it("lists the fields that meet the region and crop criteria in a year", async () => {
    const farm = await seed.createFarm(farmer, [
      square(5.61, 51.91),
      square(5.63, 51.93),
      square(6.5, 52.5),
    ])
    const [inRegionWithGrass, inRegion, outside] = farm.b_ids
    await addCultivation(fdm, farmer, "nl_265", inRegionWithGrass, new Date("2026-03-01"))
    await addCultivation(fdm, farmer, "nl_265", outside, new Date("2026-03-01"))
    const criteria = {
      b_request_region: null,
      b_request_cultivations: null,
      b_request_croprotations: null,
    }

    const inTheRegion = await getMatchingFieldIds(
      fdm,
      farmer,
      farm.b_id_farm,
      { ...criteria, b_request_region: region(5.6, 51.9) },
      2026,
    )
    expect(inTheRegion.sort()).toEqual([inRegionWithGrass, inRegion].sort())

    const withGrass = await getMatchingFieldIds(
      fdm,
      farmer,
      farm.b_id_farm,
      { ...criteria, b_request_croprotations: ["grass"] },
      2026,
    )
    expect(withGrass.sort()).toEqual([inRegionWithGrass, outside].sort())

    // Every criterion that is set counts
    await expect(
      getMatchingFieldIds(
        fdm,
        farmer,
        farm.b_id_farm,
        { ...criteria, b_request_region: region(5.6, 51.9), b_request_cultivations: ["nl_265"] },
        2026,
      ),
    ).resolves.toEqual([inRegionWithGrass])
    // Only for users who may read the farm
    await expect(getMatchingFieldIds(fdm, other, farm.b_id_farm, criteria, 2026)).rejects.toThrow()
  })

  it("lets every farm fit a request without criteria", async () => {
    await expect(checkEligibility(fdm, other, notFitting, noCriteria)).resolves.toEqual({
      fits: true,
    })
  })

  it("only shows a request to farms that fit, and never the KvK list", async () => {
    const forFitting = await listDataRequestsForFarm(fdm, farmer, fitting)
    const offered = forFitting.open.find(
      (entry) => entry.request.b_id_organization === organization,
    )
    expect(offered).toBeDefined()
    expect(offered?.organization.isVerified).toBe(true)
    expect(offered?.request.b_request_businessids).toBeNull()

    const forOther = await listDataRequestsForFarm(fdm, other, notFitting)
    expect(forOther.open.some((entry) => entry.request.b_id_organization === organization)).toBe(
      false,
    )
    await expectMessage(
      getDataRequestForFarm(fdm, other, offered?.request.b_id_request ?? "", notFitting),
      "Data request not found",
    )
  })

  it("is only for users who may read the farm", async () => {
    await expect(
      checkEligibility(fdm, other, fitting, { ...noCriteria, b_request_species: ["cattle"] }),
    ).rejects.toThrow()
    await expect(listDataRequestsForFarm(fdm, other, fitting)).rejects.toThrow()
  })
})
