import type {
  CatalogueCropProtectionItem,
  CatalogueCropProtectionName,
  CatalogueCropProtectionUse,
} from "@nmi-agro/fdm-data"
import type { Polygon } from "geojson"
import type { FdmType } from "./fdm.types"
import { addField } from "./field"
import { createId } from "./id"

const withHash = <T extends object>(content: T) => ({ ...content, hash: JSON.stringify(content) })

/** A made-up use on a label; the hash leaves out the key and the start of the label, as in fdm-data. */
export function createTestUse(
  g_use_key: string,
  g_use_valid_from: string | null,
  changes: Partial<CatalogueCropProtectionUse> = {},
): CatalogueCropProtectionUse {
  return {
    ...withHash({
      g_use_crops: [{ name: "Testgewas", groups: ["Testgroep"], eppo: ["TESTX"] }],
      g_use_crop_purpose: null,
      g_use_targets: [{ name: "Testschimmel", eppo: null }],
      g_use_bbch_min: 0,
      g_use_bbch_max: 89,
      g_use_months: [11, 12, 1],
      g_use_dose_max: 0.75,
      g_use_dose_unit: "L/ha",
      g_use_applications_max_cultivation: 4,
      g_use_applications_max_12_months: null,
      g_use_dose_max_season: null,
      g_use_dose_max_season_unit: null,
      g_use_interval_min: 7,
      g_use_water_min: 187.5,
      g_use_water_max: 500,
      g_use_pre_harvest_interval: 3,
      g_use_remarks: null,
      g_use_restrictions: [],
      g_use_substance_max: null,
      ...changes,
    }),
    g_use_key,
    g_use_valid_from,
  }
}

/** A made-up product with one active substance. */
export function createTestProduct(
  g_id_catalogue: string,
  g_source: CatalogueCropProtectionName,
  uses: CatalogueCropProtectionUse[],
  changes: Partial<CatalogueCropProtectionItem> = {},
): CatalogueCropProtectionItem {
  return {
    ...withHash({
      g_id_catalogue,
      g_source,
      g_name: "Testmiddel",
      g_auth_number: "1",
      g_auth_type: "Regulier",
      g_outcome_types: ["Schimmelbestrijdingsmiddel"],
      g_auth_start: "2020-01-01",
      g_auth_expiry: "2030-12-31",
      g_auth_use_up_end: null,
      g_label_url: null,
      g_organic: null,
      substances: [
        {
          g_id_substance: "1",
          g_substance_name: "Teststof",
          g_substance_cas: null,
          g_substance_content: 75,
          g_substance_content_text: null,
          g_substance_content_unit: "G/L",
          g_substance_priority_hazardous: null,
          g_substance_organic: null,
        },
      ],
      ...changes,
    }),
    uses,
  }
}

/** Runs a test in a transaction that is undone, so the real catalogue in the database stays. */
export async function runUndone(fdm: FdmType, test: (tx: FdmType) => Promise<void>): Promise<void> {
  const undo = new Error("undo")
  await fdm
    .transaction(async (tx) => {
      await test(tx)
      throw undo
    })
    .catch((error: unknown) => {
      if (error !== undo) throw error
    })
}

/** Adds a square field of about 3 ha at 5.3° E, 52° N. */
export async function addSquareField(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
): Promise<string> {
  return await addField(
    fdm,
    principal_id,
    b_id_farm,
    "Field",
    createId(),
    createSquare(5.3, 0.002),
    new Date("2020-01-01"),
    "nl_01",
  )
}

/** A square from this longitude to the east, in degrees. */
export function createSquare(x: number, size: number): Polygon {
  const y = 52
  return {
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
  }
}
