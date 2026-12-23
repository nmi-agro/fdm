import { getAnimalCategoriesCatalogue } from "@nmi-agro/fdm-data"
import { beforeAll, describe, expect, inject, it } from "vitest"
import type * as schema from "./db/schema"
import type { FdmServerType } from "./fdm-server.types"
import { addAnimal, getAnimalAssignmentsForFarm, getAnimalAssignmentsForFarms } from "./animal"
import {
  enableAnimalCategoryCatalogue,
  enableCultivationCatalogue,
  syncAnimalCategoryCatalogueArray,
} from "./catalogues"
import {
  addCultivation,
  addCultivationToCatalogue,
  getCultivationsForFarm,
  getCultivationsForFarms,
} from "./cultivation"
import { addFarm } from "./farm"
import { createFdmServer } from "./fdm-server"
import {
  addFertilizer,
  addFertilizerApplication,
  addFertilizerToCatalogue,
  getFertilizerApplicationsForFarm,
  getFertilizerApplicationsForFarms,
} from "./fertilizer"
import { addField } from "./field"
import { addGrazing, getGrazingForFarm, getGrazingForFarms } from "./grazing"
import { addHarvest, getHarvestsForFarm, getHarvestsForFarms } from "./harvest"
import { addHerd, getHerdsForFarmInPeriod, getHerdsForFarmsInPeriod } from "./herd"
import { createId } from "./id"
import {
  addSoilAnalysis,
  getCurrentSoilDataForFarm,
  getCurrentSoilDataForFarms,
  getSoilAnalysesForFarm,
  getSoilAnalysesForFarms,
} from "./soil"

type Polygon = schema.fieldsTypeInsert["b_geometry"]

// A synthetic square field with sides of `size` degrees
const square = (x: number, y: number, size = 0.002): Polygon => ({
  type: "Polygon",
  coordinates: [
    [
      [x, y],
      [x + size, y],
      [x + size, y + size],
      [x, y + size],
      [x, y],
    ],
  ],
})

/**
 * The multi-farm getters (`get...ForFarms`) must give each farm exactly what the single-farm
 * getter gives for that farm, and must check read access to every farm.
 */
describe("multi-farm getters", () => {
  let fdm: FdmServerType
  let principal_id: string
  let farms: string[]
  let otherFarm: string
  const timeframe = { start: new Date("2025-01-01"), end: new Date("2025-12-31") }

  beforeAll(async () => {
    fdm = createFdmServer(
      inject("host"),
      inject("port"),
      inject("user"),
      inject("password"),
      inject("database"),
    )
    principal_id = createId()
    await syncAnimalCategoryCatalogueArray(fdm, await getAnimalCategoriesCatalogue("rvo"))

    const b_lu_source = `test-${createId()}`
    const grass = createId()
    await addCultivationToCatalogue(fdm, {
      b_lu_catalogue: grass,
      b_lu_source,
      b_lu_name: "Grass",
      b_lu_name_en: "Grass",
      b_lu_harvestable: "multiple",
      b_lu_hcat3: "test-hcat3",
      b_lu_hcat3_name: "test-hcat3-name",
      b_lu_croprotation: "grass",
      b_lu_harvestcat: "HC010",
      b_lu_dm: 500,
      b_lu_eom: null,
      b_lu_eom_residue: null,
      b_lu_yield: 6000,
      b_lu_hi: 0.4,
      b_lu_n_harvestable: 4,
      b_lu_n_residue: 2,
      b_lu_p_harvestable: 1.6,
      b_lu_p_residue: 0.8,
      b_n_fixation: 0,
      b_lu_rest_oravib: false,
      // Null, so that this entry does not count as a synced catalogue item with variety options
      b_lu_variety_options: null,
      b_lu_start_default: "03-15",
      b_date_harvest_default: "10-15",
      b_lu_ya: null,
    })

    // Three farms with records, one without any, and one the principal cannot read
    farms = []
    for (let i = 0; i < 4; i++) {
      const b_id_farm = await addFarm(
        fdm,
        principal_id,
        `Farm ${i}`,
        createId(),
        "Street",
        "1234AB",
      )
      farms.push(b_id_farm)
      if (i === 3) continue
      await enableCultivationCatalogue(fdm, principal_id, b_id_farm, b_lu_source)
      await enableAnimalCategoryCatalogue(fdm, principal_id, b_id_farm, "rvo")
      const p_id_catalogue = await addFertilizerToCatalogue(fdm, principal_id, b_id_farm, {
        p_name_nl: "Drijfmest",
        p_name_en: "Slurry",
        p_description: "Synthetic test fertilizer",
        p_app_method_options: ["injection"],
        p_app_amount_unit: undefined,
        p_dm: 10,
        p_density: 1,
        p_om: 5,
        p_a: 1,
        p_hc: 1,
        p_eom: 2,
        p_eoc: 1,
        p_c_rt: 1,
        p_c_of: 1,
        p_c_if: 1,
        p_c_fr: 1,
        p_cn_of: 1,
        p_n_rt: 4,
        p_n_if: 2,
        p_n_of: 2,
        p_n_wc: 1,
        p_no3_rt: 1,
        p_nh4_rt: 1,
        p_p_rt: 1.5,
        p_k_rt: 5,
        p_mg_rt: 1,
        p_ca_rt: 1,
        p_ne: 1,
        p_s_rt: 1,
        p_s_wc: 1,
        p_cu_rt: 1,
        p_zn_rt: 1,
        p_na_rt: 1,
        p_si_rt: 1,
        p_b_rt: 1,
        p_mn_rt: 1,
        p_ni_rt: 1,
        p_fe_rt: 1,
        p_mo_rt: 1,
        p_co_rt: 1,
        p_as_rt: 1,
        p_cd_rt: 1,
        p_cr_rt: 1,
        p_cr_vi: 1,
        p_pb_rt: 1,
        p_hg_rt: 1,
        p_cl_rt: 1,
        p_ef_nh3: null,
        p_type: "manure",
        p_type_rvo: "14",
      })
      const p_id = await addFertilizer(
        fdm,
        principal_id,
        p_id_catalogue,
        b_id_farm,
        10000,
        new Date("2025-01-01"),
      )
      const l_id_herd = await addHerd(fdm, principal_id, b_id_farm, {
        l_herd_name: "Melkkoeien",
        l_id_category: "rvo_100",
      })
      await addAnimal(fdm, principal_id, b_id_farm, l_id_herd, {
        l_sex: "female",
        l_birth_date: new Date("2021-01-01"),
      })

      for (let j = 0; j <= i; j++) {
        const b_id = await addField(
          fdm,
          principal_id,
          b_id_farm,
          `Field ${j}`,
          createId(),
          square(5 + i * 0.01, 52 + j * 0.01, 0.002 + j * 0.001),
          new Date("2024-01-01"),
          "nl_01",
        )
        const b_lu = await addCultivation(fdm, principal_id, grass, b_id, new Date("2025-03-01"))
        await addHarvest(fdm, principal_id, b_lu, new Date("2025-06-01"), {
          b_lu_yield_fresh: 5000,
          b_lu_dm: 500,
          b_lu_n_harvestable: 20,
        })
        await addSoilAnalysis(
          fdm,
          principal_id,
          null,
          "other",
          b_id,
          30,
          new Date("2024-02-01"),
          { a_som_loi: 3 + j, a_p_al: 30 },
          0,
        )
        await addFertilizerApplication(
          fdm,
          principal_id,
          b_id,
          p_id,
          20,
          "injection",
          new Date("2025-04-01"),
        )
        if (j === 0) {
          await addGrazing(fdm, principal_id, l_id_herd, new Date("2025-05-01"), {
            b_id,
            l_grazing_end: new Date("2025-05-05"),
          })
        }
      }
    }
    otherFarm = await addFarm(fdm, createId(), "Other farm", createId(), "Street", "1234AB")
  })

  it("should return per farm what the single-farm getters return", async () => {
    const getters = [
      [getCultivationsForFarms, getCultivationsForFarm],
      [getFertilizerApplicationsForFarms, getFertilizerApplicationsForFarm],
      [getHarvestsForFarms, getHarvestsForFarm],
      [getSoilAnalysesForFarms, getSoilAnalysesForFarm],
      [getCurrentSoilDataForFarms, getCurrentSoilDataForFarm],
      [getGrazingForFarms, getGrazingForFarm],
      [getHerdsForFarmsInPeriod, getHerdsForFarmInPeriod],
      [getAnimalAssignmentsForFarms, getAnimalAssignmentsForFarm],
    ] as const
    for (const [forFarms, forFarm] of getters) {
      const result = await (forFarms as any)(fdm, principal_id, farms, timeframe)
      expect([...result.keys()].sort()).toEqual([...farms].sort())
      for (const b_id_farm of farms) {
        const single = await (forFarm as any)(fdm, principal_id, b_id_farm, timeframe)
        expect(result.get(b_id_farm), `${forFarms.name} for ${b_id_farm}`).toEqual(single)
      }
    }
  })

  it("should return records of the farms themselves only", async () => {
    const cultivations = await getCultivationsForFarms(fdm, principal_id, farms, timeframe)
    // Farm i has i + 1 fields, the last farm has none
    expect(farms.map((b_id_farm) => cultivations.get(b_id_farm)?.size)).toEqual([1, 2, 3, 0])
    const grazings = await getGrazingForFarms(fdm, principal_id, farms, timeframe)
    expect(farms.map((b_id_farm) => grazings.get(b_id_farm)?.length)).toEqual([1, 1, 1, 0])
  })

  it("should return an empty map for no farms", async () => {
    expect((await getCultivationsForFarms(fdm, principal_id, [], timeframe)).size).toBe(0)
    expect((await getGrazingForFarms(fdm, principal_id, [])).size).toBe(0)
  })

  it("should deny access when the principal cannot read one of the farms", async () => {
    const getters = [
      getCultivationsForFarms,
      getFertilizerApplicationsForFarms,
      getHarvestsForFarms,
      getSoilAnalysesForFarms,
      getCurrentSoilDataForFarms,
      getGrazingForFarms,
      getHerdsForFarmsInPeriod,
      getAnimalAssignmentsForFarms,
    ]
    for (const forFarms of getters) {
      await expect(
        (forFarms as any)(fdm, principal_id, [farms[0], otherFarm], timeframe),
        forFarms.name,
      ).rejects.toThrow("Principal does not have permission to perform this action")
    }
  })
})
