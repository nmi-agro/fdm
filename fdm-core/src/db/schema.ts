import type {
  ApplicationMethods,
  CatalogueCropProtectionName,
  CatalogueCropProtectionUseRestriction,
  CatalogueMeasureCondition,
  CatalogueMeasureEffectSize,
  CropProtectionAreaRuleItem,
  CropProtectionAreaType,
  CropProtectionCropPurpose,
  CropProtectionUsePurpose,
} from "@nmi-agro/fdm-data"
import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import { APP_AMOUNT_UNITS } from "../fertilizer-application-unit-conversion"
import { geometry, numericCasted } from "./schema-custom-types"

// Define postgres schema
export const fdmSchema = pgSchema("fdm")
export type fdmSchemaTypeSelect = typeof fdmSchema

// Define farms table
export const farms = fdmSchema.table(
  "farms",
  {
    b_id_farm: text().primaryKey(),
    b_name_farm: text(),
    b_businessid_farm: text(),
    b_address_farm: text(),
    b_postalcode_farm: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("b_id_farm_idx").on(table.b_id_farm)],
)

export type farmsTypeSelect = typeof farms.$inferSelect
export type farmsTypeInsert = typeof farms.$inferInsert

// Define farm_managing table
export const acquiringMethodOptions = [
  { value: "nl_01", label: "Eigendom" },
  { value: "nl_02", label: "Reguliere pacht" },
  {
    value: "nl_03",
    label: "In gebruik van een terreinbeherende organisatie",
  },
  {
    value: "nl_04",
    label: "Tijdelijk gebruik in het kader van landinrichting",
  },
  { value: "nl_07", label: "Overige exploitatievormen" },
  { value: "nl_09", label: "Erfpacht" },
  { value: "nl_10", label: "Pacht van geringe oppervlakten" },
  { value: "nl_11", label: "Natuurpacht" },
  { value: "nl_12", label: "Geliberaliseerde pacht, langer dan 6 jaar" },
  { value: "nl_13", label: "Geliberaliseerde pacht, 6 jaar of korter" },
  { value: "nl_61", label: "Reguliere pacht kortlopend" },
  { value: "nl_63", label: "Teeltpacht" },
  { value: "unknown", label: "Onbekend" },
]
export const acquiringMethodEnum = fdmSchema.enum(
  "b_acquiring_method",
  acquiringMethodOptions.map((x) => x.value) as [string, ...string[]],
)

export const fieldAcquiring = fdmSchema.table(
  "field_acquiring",
  {
    b_id: text()
      .notNull()
      .references(() => fields.b_id),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    b_start: timestamp({ withTimezone: true }),
    b_acquiring_method: acquiringMethodEnum().notNull().default("unknown"),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [
      primaryKey({ columns: [table.b_id, table.b_id_farm] }),
      index("field_acquiring_b_id_farm_idx").on(table.b_id_farm),
    ]
  },
)

export type fieldAcquiringTypeSelect = typeof fieldAcquiring.$inferSelect
export type fieldAcquiringTypeInsert = typeof fieldAcquiring.$inferInsert

// Define fields table
export const fields = fdmSchema.table(
  "fields",
  {
    b_id: text().primaryKey(),
    b_name: text().notNull(),
    b_geometry: geometry<"Polygon" | "MultiPolygon">("b_geometry", {
      type: "Polygon",
    }), // PGLite does not support PostGIS yet; I expect to be supported in Q4 2024: https://github.com/electric-sql/pglite/issues/11
    b_id_source: text(),
    b_bufferstrip: boolean().notNull().default(false),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_id_idx").on(table.b_id),
    index("b_geom_idx").using("gist", table.b_geometry),
  ],
)

export type fieldsTypeSelect = typeof fields.$inferSelect
export type fieldsTypeInsert = typeof fields.$inferInsert

export const fieldDiscarding = fdmSchema.table("field_discarding", {
  b_id: text()
    .primaryKey()
    .notNull()
    .references(() => fields.b_id),
  b_end: timestamp({ withTimezone: true }),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type fieldDiscardingTypeSelect = typeof fieldDiscarding.$inferSelect
export type fieldDiscardingTypeInsert = typeof fieldDiscarding.$inferInsert

// Define farm_groups table: organization-scoped groupings of farms.
// `b_id_organization` holds the organization principal id as plain text,
// without a foreign key into the better-auth schema.
export const farmGroups = fdmSchema.table(
  "farm_groups",
  {
    b_id_group: text().primaryKey(),
    b_id_organization: text().notNull(),
    b_name_group: text().notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_id_group_idx").on(table.b_id_group),
    index("b_id_organization_group_idx").on(table.b_id_organization),
  ],
)

export type farmGroupsTypeSelect = typeof farmGroups.$inferSelect
export type farmGroupsTypeInsert = typeof farmGroups.$inferInsert

// A farm joining a group, with the date from which the farm is part of the group.
// This date is chosen by the user and is not the moment the record was made. It is
// part of the key so that a farm can rejoin a group after it has left.
export const farmGroupJoining = fdmSchema.table(
  "farm_group_joining",
  {
    b_id_group: text()
      .notNull()
      .references(() => farmGroups.b_id_group),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    b_group_joined: timestamp({ withTimezone: true }).notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.b_id_group, table.b_id_farm, table.b_group_joined] })],
)

export type farmGroupJoiningTypeSelect = typeof farmGroupJoining.$inferSelect
export type farmGroupJoiningTypeInsert = typeof farmGroupJoining.$inferInsert

// A farm leaving a group, with the date until which the farm is part of the group.
// This date is chosen by the user and is not the moment the record was made. Ending a
// membership records this event; the joining row is never deleted.
export const farmGroupLeaving = fdmSchema.table(
  "farm_group_leaving",
  {
    b_id_group: text()
      .notNull()
      .references(() => farmGroups.b_id_group),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    b_group_leaved: timestamp({ withTimezone: true }).notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.b_id_group, table.b_id_farm, table.b_group_leaved] })],
)

export type farmGroupLeavingTypeSelect = typeof farmGroupLeaving.$inferSelect
export type farmGroupLeavingTypeInsert = typeof farmGroupLeaving.$inferInsert

// Define fertilizers table
export const fertilizers = fdmSchema.table(
  "fertilizers",
  {
    p_id: text().primaryKey(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("p_id_idx").on(table.p_id)],
)

export type fertilizersTypeSelect = typeof fertilizers.$inferSelect
export type fertilizersTypeInsert = typeof fertilizers.$inferInsert

// Define fertilizers acquiring table
export const fertilizerAcquiring = fdmSchema.table("fertilizer_acquiring", {
  b_id_farm: text()
    .notNull()
    .references(() => farms.b_id_farm),
  p_id: text()
    .notNull()
    .references(() => fertilizers.p_id),
  p_acquiring_amount: numericCasted(), //kg
  p_acquiring_date: timestamp({ withTimezone: true }),
  b_id_manurepit: text().references(() => manurePits.b_id_manurepit),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type fertilizerAcquiringTypeSelect = typeof fertilizerAcquiring.$inferSelect
export type fertilizerAcquiringTypeInsert = typeof fertilizerAcquiring.$inferInsert

// Define fertilizers application table
export const applicationMethodOptions = [
  { value: "slotted coulter", label: "Zodenbemester / Sleepvoet" },
  { value: "incorporation", label: "Onderwerken in 1 werkgang" },
  { value: "incorporation 2 tracks", label: "Onderwerken in 2 werkgangen" },
  { value: "injection", label: "Mestinjectie" },
  { value: "shallow injection", label: "In sleufjes in de grond" },
  { value: "spraying", label: "Spuiten" },
  { value: "broadcasting", label: "Breedwerpig uitstrooien" },
  { value: "spoke wheel", label: "Spaakwiel" },
  { value: "pocket placement", label: "Plantgat" },
  { value: "narrowband", label: "In strookjes op de grond" },
] satisfies { value: ApplicationMethods; label: string }[]
export const applicationMethodEnum = fdmSchema.enum(
  "p_app_method",
  applicationMethodOptions.map((x) => x.value) as [string, ...string[]],
)

export const fertilizerApplication = fdmSchema.table(
  "fertilizer_applying",
  {
    p_app_id: text().primaryKey(),
    b_id: text()
      .notNull()
      .references(() => fields.b_id),
    p_id: text()
      .notNull()
      .references(() => fertilizers.p_id),
    p_app_amount: numericCasted(), // kg / ha
    p_app_method: applicationMethodEnum(),
    p_app_date: timestamp({ withTimezone: true }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("p_app_idx").on(table.p_app_id)],
)

export type fertilizerApplicationTypeSelect = typeof fertilizerApplication.$inferSelect
export type fertilizerApplicationTypeInsert = typeof fertilizerApplication.$inferInsert

// Define farm_managing table
export const typeRvoOptions = [
  { value: "10", label: "Rundvee - Vaste mest" },
  { value: "11", label: "Rundvee - Filtraat na mestscheiding" },
  { value: "12", label: "Rundvee - Gier" },
  { value: "13", label: "Rundvee - Koek na mestscheiding" },
  { value: "14", label: "Rundvee - Drijfmest behalve van vleeskalveren" },
  { value: "17", label: "Rundvee - Bewerkte kalvergier" },
  { value: "18", label: "Rundvee - Vleeskalveren, witvlees" },
  { value: "19", label: "Rundvee - Vleeskalveren, rosevlees" },
  { value: "23", label: "Kalkoenen - Mest, alle systemen" },
  { value: "30", label: "Kippen - Drijfmest" },
  { value: "31", label: "Kippen - Deeppitstal, kanalenstal" },
  { value: "32", label: "Kippen - Mestband" },
  { value: "33", label: "Kippen - Mestband + nadroog" },
  {
    value: "35",
    label: "Kippen - Geheel of gedeeltelijk strooiselstal (incl. volièrestal/scharrelstal)",
  },
  {
    value: "39",
    label: "Vleeskuikens en parelhoenders - Mest, alle systemen",
  },
  { value: "40", label: "Varkens - Vaste mest" },
  { value: "41", label: "Varkens - Filtraat na mestscheiding" },
  { value: "42", label: "Varkens - Gier" },
  { value: "43", label: "Varkens - Koek na mestscheiding" },
  {
    value: "46",
    label: "Varkens - Drijfmest fokzeugen, incl. biggen, opfokzeugen/-beren, dekberen",
  },
  { value: "50", label: "Varkens - Drijfmest vleesvarkens" },
  { value: "56", label: "Schapen - Mest, alle systemen" },
  { value: "60", label: "Geiten - Drijfmest" },
  { value: "61", label: "Geiten - Vaste mest" },
  { value: "75", label: "Nertsen - Vaste mest" },
  { value: "76", label: "Nertsen - Drijfmest" },
  { value: "80", label: "Eenden - Vaste mest" },
  { value: "81", label: "Eenden - Drijfmest" },
  { value: "90", label: "Konijnen - Vaste mest" },
  {
    value: "91",
    label: "Konijnen - Drijfmest met percentage droge stof < 2,5%",
  },
  { value: "92", label: "Konijnen - Drijfmest" },
  { value: "25", label: "Paarden - Vaste mest" },
  { value: "26", label: "Ezels - Vaste mest" },
  { value: "27", label: "Pony’s - Vaste mest" },
  { value: "95", label: "Herten - Vaste mest" },
  { value: "96", label: "Waterbuffels - Mest, alle systemen" },
  { value: "97", label: "Knobbelgans - Vaste mest" },
  { value: "98", label: "Grauwe gans - Vaste mest" },
  { value: "99", label: "Fazanten en patrijzen - Vaste mest" },
  { value: "100", label: "Struisvogels, emoes en nandoes - Vaste mest" },
  { value: "101", label: "Vleesduif - Vaste mest" },
  { value: "102", label: "Bruine rat - Vaste mest" },
  { value: "103", label: "Tamme muis - Vaste mest" },
  { value: "104", label: "Cavia - Vaste mest" },
  { value: "105", label: "Goudhamster - Vaste mest" },
  { value: "106", label: "Gerbil - Vaste mest" },
  { value: "107", label: "Fase 1 substraat" },
  { value: "108", label: "Fase 2 substraat" },
  { value: "109", label: "Fase 3 substraat" },
  { value: "110", label: "Champost" },
  { value: "111", label: "Compost" },
  { value: "112", label: "Zeer schone compost" },
  { value: "113", label: "Zuiveringsslib vloeibaar" },
  { value: "114", label: "Zuiveringsslib steekvast" },
  { value: "115", label: "Kunstmest" },
  { value: "116", label: "Overige mestsoorten" },
  { value: "117", label: "Gescheiden champost" },
  {
    value: "120",
    label:
      "Mineralenconcentraat (alleen geldig voor 2025 en eerder; Kies Renure-variant voor 2026 en later)",
  },
  { value: "130", label: "Ammoniumsulfaat (Renure)" },
  { value: "131", label: "Ammoniumnitraat (Renure)" },
  { value: "132", label: "Mineralenconcentraat (Renure)" },
  { value: "133", label: "Struviet (Renure)" },
  { value: "134", label: "Ander ammoniumzout (Renure)" },
]
export const typeRvoEnum = fdmSchema.enum(
  "p_type_rvo",
  typeRvoOptions.map((x) => x.value) as [string, ...string[]],
)
export const typeApplicationAmountUnitsEnum = fdmSchema.enum(
  "p_app_amount_unit",
  APP_AMOUNT_UNITS.map((x) => x.value) as [string, ...string[]],
)

// Define fertilizers_catalogue table
export const fertilizersCatalogue = fdmSchema.table(
  "fertilizers_catalogue",
  {
    p_id_catalogue: text().primaryKey(),
    p_source: text().notNull(),
    p_name_nl: text().notNull(),
    p_name_en: text(),
    p_description: text(),
    p_app_method_options: applicationMethodEnum().array(),
    p_app_amount_unit: typeApplicationAmountUnitsEnum().notNull().default("kg/ha"),
    p_dm: numericCasted(),
    p_density: numericCasted(),
    p_om: numericCasted(),
    p_a: numericCasted(),
    p_hc: numericCasted(),
    p_eom: numericCasted(),
    p_eoc: numericCasted(),
    p_c_rt: numericCasted(),
    p_c_of: numericCasted(),
    p_c_if: numericCasted(),
    p_c_fr: numericCasted(),
    p_cn_of: numericCasted(),
    p_n_rt: numericCasted(),
    p_n_if: numericCasted(),
    p_n_of: numericCasted(),
    p_n_wc: numericCasted(),
    p_no3_rt: numericCasted(),
    p_nh4_rt: numericCasted(),
    p_p_rt: numericCasted(),
    p_k_rt: numericCasted(),
    p_mg_rt: numericCasted(),
    p_ca_rt: numericCasted(),
    p_ne: numericCasted(),
    p_s_rt: numericCasted(),
    p_s_wc: numericCasted(),
    p_cu_rt: numericCasted(),
    p_zn_rt: numericCasted(),
    p_na_rt: numericCasted(),
    p_si_rt: numericCasted(),
    p_b_rt: numericCasted(),
    p_mn_rt: numericCasted(),
    p_ni_rt: numericCasted(),
    p_fe_rt: numericCasted(),
    p_mo_rt: numericCasted(),
    p_co_rt: numericCasted(),
    p_as_rt: numericCasted(),
    p_cd_rt: numericCasted(),
    p_cr_rt: numericCasted(),
    p_cr_vi: numericCasted(),
    p_pb_rt: numericCasted(),
    p_hg_rt: numericCasted(),
    p_cl_rt: numericCasted(),
    p_ef_nh3: numericCasted(),
    p_type_manure: boolean(),
    p_type_mineral: boolean(),
    p_type_compost: boolean(),
    p_type_rvo: typeRvoEnum(),
    hash: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("p_id_catalogue_idx").on(table.p_id_catalogue)],
)

export type fertilizersCatalogueTypeSelect = typeof fertilizersCatalogue.$inferSelect
export type fertilizersCatalogueTypeInsert = typeof fertilizersCatalogue.$inferInsert

export const feedsCatalogue = fdmSchema.table(
  "feeds_catalogue",
  {
    f_id_catalogue: text().primaryKey(),
    f_source: text().notNull(),
    f_name_nl: text().notNull(),
    f_type_rvo: text().notNull(),
    f_dm: numericCasted(), // g DM / kg fresh product
    f_n_dm: numericCasted(), // g N / kg DM
    f_p_dm: numericCasted(), // g P2O5 / kg DM
    hash: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("f_id_catalogue_idx").on(table.f_id_catalogue)],
)

export type feedsCatalogueTypeSelect = typeof feedsCatalogue.$inferSelect
export type feedsCatalogueTypeInsert = typeof feedsCatalogue.$inferInsert

// Define fertilizer_picking table
export const fertilizerPicking = fdmSchema.table("fertilizer_picking", {
  p_id: text()
    .notNull()
    .references(() => fertilizers.p_id),
  p_id_catalogue: text()
    .notNull()
    .references(() => fertilizersCatalogue.p_id_catalogue),
  p_picking_date: timestamp({ withTimezone: true }),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type fertilizerPickingTypeSelect = typeof fertilizerPicking.$inferSelect
export type fertilizerPickingTypeInsert = typeof fertilizerPicking.$inferInsert

// Define reports table: an immutable snapshot of one report type for one farm and year
export const reports = fdmSchema.table(
  "reports",
  {
    b_id_report: text().primaryKey(),
    b_report_type: text().notNull(), // Report type id from the registry in fdm-reports, e.g. "fertilizer_plan"
    b_report_year: integer().notNull(), // Calendar year, e.g. 2025, 2026
    b_report_parameters: jsonb().$type<Record<string, unknown>>().notNull().default({}), // Parameters of the report type, e.g. { detail: "field" }
    b_report_hash: text().notNull(), // SHA-256 hash of the collected input at generation time
    b_report_input: jsonb().$type<unknown>(), // Collected input, never shown to recipients; null for plans made before reports were generalized
    b_report_output: jsonb().$type<unknown>(), // Content of the report, the JSON rendition; null for plans made before reports were generalized
    b_report_schema_version: text(), // Version of the JSON schema of b_report_output, e.g. "1.0.0"
    b_report_file_path: text().notNull(), // Storage object key of the PDF, e.g. "bemestingsplan/{uuid}.pdf"
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("b_id_report_idx").on(table.b_id_report)],
)

export type reportsTypeSelect = typeof reports.$inferSelect
export type reportsTypeInsert = typeof reports.$inferInsert

// Define report_establishing table: a farm generated a report
export const reportEstablishing = fdmSchema.table(
  "report_establishing",
  {
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm, { onDelete: "cascade" }),
    b_id_report: text()
      .notNull()
      .references(() => reports.b_id_report, { onDelete: "cascade" }),
    b_report_date: timestamp({ withTimezone: true }).notNull().defaultNow(), // Date when the report was generated
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.b_id_farm, table.b_id_report] }),
    index("report_establishing_farm_date_idx").on(table.b_id_farm, table.b_report_date),
  ],
)

export type reportEstablishingTypeSelect = typeof reportEstablishing.$inferSelect
export type reportEstablishingTypeInsert = typeof reportEstablishing.$inferInsert

// Define report_sharing table: a farm shared a report with an organization.
// The farm, report type, year and generation date are copied from the report, so the
// organization keeps an entry ("ingetrokken", "vervangen") after the report is deleted.
// `b_id_organization` holds the organization principal id as plain text, as in farm_groups.
export const reportSharing = fdmSchema.table(
  "report_sharing",
  {
    b_id_sharing: text().primaryKey(),
    b_id_report: text().references(() => reports.b_id_report, { onDelete: "set null" }), // null once the report is deleted
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm, { onDelete: "cascade" }),
    b_id_organization: text().notNull(),
    b_report_type: text().notNull(), // Report type id, copied from the report
    b_report_year: integer().notNull(), // Calendar year, copied from the report
    b_report_date: timestamp({ withTimezone: true }).notNull(), // Date the report was generated, copied from the report
    b_shared_by: text().notNull(), // Principal id of the user who shared the report
    b_id_request: text().references(() => dataRequests.b_id_request), // The data request the report was submitted for; null once that request is deleted
    b_sharing_date: timestamp({ withTimezone: true }).notNull().defaultNow(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_id_sharing_idx").on(table.b_id_sharing),
    index("report_sharing_organization_idx").on(table.b_id_organization),
    index("report_sharing_report_idx").on(table.b_id_report),
    index("report_sharing_farm_idx").on(table.b_id_farm),
  ],
)

export type reportSharingTypeSelect = typeof reportSharing.$inferSelect
export type reportSharingTypeInsert = typeof reportSharing.$inferInsert

export const reportUnsharingReasonOptions = [
  { value: "withdrawn", label: "Ingetrokken" },
  { value: "replaced", label: "Vervangen" },
  { value: "expired", label: "Verlopen" },
  { value: "request_removed", label: "Uitvraag verwijderd" },
]
export const reportUnsharingReasonEnum = fdmSchema.enum(
  "b_unsharing_reason",
  reportUnsharingReasonOptions.map((x) => x.value) as [string, ...string[]],
)

// Define report_unsharing table: a shared report is no longer shared, because the farm
// withdrew it, replaced it with a newer report of the same type and year, because the end
// date of access of the data request it was submitted for passed, or because the organization
// deleted that data request.
export const reportUnsharing = fdmSchema.table("report_unsharing", {
  b_id_sharing: text()
    .primaryKey()
    .references(() => reportSharing.b_id_sharing, { onDelete: "cascade" }),
  b_unsharing_reason: reportUnsharingReasonEnum().notNull(),
  b_unshared_by: text().notNull(), // Principal id of the user who withdrew or replaced the report
  b_unsharing_date: timestamp({ withTimezone: true }).notNull().defaultNow(),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type reportUnsharingTypeSelect = typeof reportUnsharing.$inferSelect
export type reportUnsharingTypeInsert = typeof reportUnsharing.$inferInsert

/**
 * The status of a data request, derived from its actions: `ended` once it was ended
 * (`data_request_ending`), `approved` once the platform operator approved it
 * (`data_request_approving`), `rejected` when the operator rejected it after it was last placed
 * (`data_request_rejecting`, `data_request_placing`), and `pending` otherwise. Not a column.
 */
export const dataRequestStatusOptions = [
  { value: "pending", label: "In afwachting van goedkeuring" },
  { value: "approved", label: "Goedgekeurd" },
  { value: "rejected", label: "Afgewezen" },
  { value: "ended", label: "Beëindigd" },
]

// Define data_requests table: an organization asks farms for a report ("uitvraag"). The platform
// operator approves or rejects a request before farms see it, by recording an approving or
// rejecting action in the database. Until then the organization changes it freely; once approved,
// only its title and whether it is listed change, and the organization can end it. The target
// group criteria are optional; a farm fits when it meets all criteria that are set.
export const dataRequests = fdmSchema.table(
  "data_requests",
  {
    b_id_request: text().primaryKey(),
    b_id_organization: text().notNull(),
    b_request_title: text().notNull(),
    b_request_purpose: text().notNull(), // What the organization uses the reports for
    b_report_type: text().notNull(), // Report type id from the registry in fdm-reports
    b_request_years: integer().array().notNull(), // Calendar years of the requested reports
    b_request_deadline: timestamp({ withTimezone: true }), // Reports submitted later are marked "na de deadline"
    b_request_access_end: timestamp({ withTimezone: true }), // After this moment the organization can no longer open the reports
    b_request_region: geometry("b_request_region", { type: "MultiPolygon" }), // A farm fits when one of its fields intersects it
    b_request_cultivations: text().array(), // b_lu_catalogue codes; a farm fits when it grows one of them
    b_request_croprotations: text().array(), // b_lu_croprotation groups; a farm fits when it grows one of them
    b_request_species: text().array(), // l_specie values; a farm fits when it has a herd of one of them
    b_request_businessids: text().array(), // KvK numbers of 8 digits; only for admins of the organization
    b_request_matching_fields_only: boolean().notNull().default(false), // The report holds only the fields that meet the region and crop criteria, not the whole farm
    b_request_link_only: boolean().notNull().default(false), // Not listed for farms; reachable only through the invitation link
    b_created_by: text().notNull(), // Principal id of the admin who placed it
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_id_request_idx").on(table.b_id_request),
    index("data_requests_organization_idx").on(table.b_id_organization),
    index("b_request_region_idx").using("gist", table.b_request_region),
  ],
)

export type dataRequestsTypeSelect = typeof dataRequests.$inferSelect
export type dataRequestsTypeInsert = typeof dataRequests.$inferInsert

// Define data_request_placing table: an organization offers a data request for approval, when it
// places the request and each time it changes the request before approval. A rejection counts
// until the request is placed again.
export const dataRequestPlacing = fdmSchema.table(
  "data_request_placing",
  {
    b_id_placing: text().primaryKey(),
    b_id_request: text()
      .notNull()
      .references(() => dataRequests.b_id_request, { onDelete: "cascade" }),
    b_request_placed: timestamp({ withTimezone: true }).notNull().defaultNow(),
    b_placed_by: text().notNull(), // Principal id of the admin who placed or changed it
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_id_placing_idx").on(table.b_id_placing),
    index("data_request_placing_request_idx").on(table.b_id_request),
  ],
)

export type dataRequestPlacingTypeSelect = typeof dataRequestPlacing.$inferSelect
export type dataRequestPlacingTypeInsert = typeof dataRequestPlacing.$inferInsert

// Define data_request_approving table: the platform operator approves a data request, after which
// farms can see it and take part. Recorded by the operator in the database; there is no screen.
export const dataRequestApproving = fdmSchema.table("data_request_approving", {
  b_id_request: text()
    .primaryKey()
    .references(() => dataRequests.b_id_request, { onDelete: "cascade" }),
  b_request_approved: timestamp({ withTimezone: true }).notNull().defaultNow(),
  b_approved_by: text().notNull(), // Principal id of the platform operator who approved it
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type dataRequestApprovingTypeSelect = typeof dataRequestApproving.$inferSelect
export type dataRequestApprovingTypeInsert = typeof dataRequestApproving.$inferInsert

// Define data_request_rejecting table: the platform operator rejects a data request, with a reason
// that the organization sees. The organization can change the request and place it again.
export const dataRequestRejecting = fdmSchema.table(
  "data_request_rejecting",
  {
    b_id_rejecting: text().primaryKey(),
    b_id_request: text()
      .notNull()
      .references(() => dataRequests.b_id_request, { onDelete: "cascade" }),
    b_request_rejected: timestamp({ withTimezone: true }).notNull().defaultNow(),
    b_rejected_by: text().notNull(), // Principal id of the platform operator who rejected it
    b_request_rejecting_reason: text().notNull(), // Why the request was rejected; shown to the organization
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_id_rejecting_idx").on(table.b_id_rejecting),
    index("data_request_rejecting_request_idx").on(table.b_id_request),
  ],
)

export type dataRequestRejectingTypeSelect = typeof dataRequestRejecting.$inferSelect
export type dataRequestRejectingTypeInsert = typeof dataRequestRejecting.$inferInsert

// Define data_request_ending table: the organization ends an approved data request ("Beëindigen").
// Farms can no longer take part or submit; reports already submitted stay shared.
export const dataRequestEnding = fdmSchema.table("data_request_ending", {
  b_id_request: text()
    .primaryKey()
    .references(() => dataRequests.b_id_request, { onDelete: "cascade" }),
  b_request_ended: timestamp({ withTimezone: true }).notNull().defaultNow(),
  b_ended_by: text().notNull(), // Principal id of the admin who ended it
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type dataRequestEndingTypeSelect = typeof dataRequestEnding.$inferSelect
export type dataRequestEndingTypeInsert = typeof dataRequestEnding.$inferInsert

// Define data_request_joining table: a farm takes part in a data request when its owner accepts
// it. A farm that left can join again, which is another joining event.
export const dataRequestJoining = fdmSchema.table(
  "data_request_joining",
  {
    b_id_request: text()
      .notNull()
      .references(() => dataRequests.b_id_request, { onDelete: "cascade" }),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm, { onDelete: "cascade" }),
    b_request_joined: timestamp({ withTimezone: true }).notNull().defaultNow(),
    b_joined_by: text().notNull(), // Principal id of the farm owner who accepted
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.b_id_request, table.b_id_farm, table.b_request_joined] }),
  ],
)

export type dataRequestJoiningTypeSelect = typeof dataRequestJoining.$inferSelect
export type dataRequestJoiningTypeInsert = typeof dataRequestJoining.$inferInsert

// Define data_request_leaving table: a farm stops taking part in a data request, ended by the farm
// or by the organization. Reports already submitted stay shared until they are withdrawn.
export const dataRequestLeaving = fdmSchema.table(
  "data_request_leaving",
  {
    b_id_request: text()
      .notNull()
      .references(() => dataRequests.b_id_request, { onDelete: "cascade" }),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm, { onDelete: "cascade" }),
    b_request_leaved: timestamp({ withTimezone: true }).notNull().defaultNow(),
    b_leaved_by: text().notNull(), // Principal id of the user who ended the participation
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.b_id_request, table.b_id_farm, table.b_request_leaved] }),
  ],
)

export type dataRequestLeavingTypeSelect = typeof dataRequestLeaving.$inferSelect
export type dataRequestLeavingTypeInsert = typeof dataRequestLeaving.$inferInsert

// A farm that says it does not take part in an open data request ("Niet deelnemen"), so the
// request no longer asks for its attention. The organization does not see it, and the farm can
// still take part later.
export const dataRequestDeclining = fdmSchema.table(
  "data_request_declining",
  {
    b_id_request: text()
      .notNull()
      .references(() => dataRequests.b_id_request, { onDelete: "cascade" }),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm, { onDelete: "cascade" }),
    b_request_declined: timestamp({ withTimezone: true }).notNull().defaultNow(),
    b_declined_by: text().notNull(), // Principal id of the farm owner who declined
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.b_id_request, table.b_id_farm] })],
)

export type dataRequestDecliningTypeSelect = typeof dataRequestDeclining.$inferSelect
export type dataRequestDecliningTypeInsert = typeof dataRequestDeclining.$inferInsert

// Define cultivations table
export const cultivations = fdmSchema.table(
  "cultivations",
  {
    b_lu: text().primaryKey(),
    b_lu_catalogue: text()
      .notNull()
      .references(() => cultivationsCatalogue.b_lu_catalogue),
    b_lu_variety: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("b_lu_idx").on(table.b_lu)],
)

export type cultivationsTypeSelect = typeof cultivations.$inferSelect
export type cultivationsTypeInsert = typeof cultivations.$inferInsert

// Define cultivation_starting table
export const cultivationStarting = fdmSchema.table(
  "cultivation_starting",
  {
    b_id: text()
      .notNull()
      .references(() => fields.b_id),
    b_lu: text()
      .notNull()
      .references(() => cultivations.b_lu),
    b_lu_start: timestamp({ withTimezone: true }),
    b_sowing_amount: numericCasted(),
    b_sowing_method: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [
      primaryKey({ columns: [table.b_id, table.b_lu] }),
      index("cultivation_starting_b_lu_idx").on(table.b_lu),
    ]
  },
)

export type cultivationStartingTypeSelect = typeof cultivationStarting.$inferSelect
export type cultivationStartingTypeInsert = typeof cultivationStarting.$inferInsert

// Define cultivations_catalogue table
export const harvestableEnum = fdmSchema.enum("b_lu_harvestable", ["none", "once", "multiple"])
export const harvestCatEnum = fdmSchema.enum("b_lu_harvestcat", [
  "HC010", // Standard
  "HC020", // Grass
  "HC031", // Maize
  "HC040", // Root crops
  "HC041", // Sugar beets
  "HC042", // Potatoes
  "HC050", // Cereals
])
export const rotationEnum = fdmSchema.enum("b_lu_croprotation", [
  "other",
  "clover",
  "nature",
  "potato",
  "grass",
  "rapeseed",
  "starch",
  "maize",
  "cereal",
  "sugarbeet",
  "alfalfa",
  "catchcrop",
])
export const cultivationsCatalogue = fdmSchema.table(
  "cultivations_catalogue",
  {
    b_lu_catalogue: text().primaryKey(),
    b_lu_source: text().notNull(),
    b_lu_name: text().notNull(),
    b_lu_name_en: text(),
    b_lu_ya: integer().array(),
    b_lu_harvestable: harvestableEnum().notNull(),
    b_lu_harvestcat: harvestCatEnum(),
    b_lu_hcat3: text(),
    b_lu_hcat3_name: text(),
    b_lu_croprotation: rotationEnum(),
    b_lu_yield: numericCasted(),
    b_lu_dm: numericCasted(),
    b_lu_hi: numericCasted(),
    b_lu_n_harvestable: numericCasted(),
    b_lu_n_residue: numericCasted(),
    b_lu_p_harvestable: numericCasted(), // g P2O5 / kg DM
    b_lu_p_residue: numericCasted(), // g P2O5 / kg DM
    b_n_fixation: numericCasted(),
    b_lu_eom: numericCasted(),
    b_lu_eom_residue: numericCasted(),
    b_lu_rest_oravib: boolean(),
    b_lu_variety_options: text().array(),
    b_lu_start_default: text(), // MM-dd
    b_date_harvest_default: text(), // MM-dd
    hash: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_lu_catalogue_idx").on(table.b_lu_catalogue),
    index("b_lu_ya_idx").using("gin", table.b_lu_ya),
    check(
      "b_lu_start_default_format",
      sql`b_lu_start_default IS NULL OR b_lu_start_default ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'`,
    ),
    check(
      "b_date_harvest_default_format",
      sql`b_date_harvest_default IS NULL OR b_date_harvest_default ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'`,
    ),
  ],
)

export type cultivationsCatalogueTypeSelect = typeof cultivationsCatalogue.$inferSelect
export type cultivationsCatalogueTypeInsert = typeof cultivationsCatalogue.$inferInsert

// Define harvestables able
export const harvestables = fdmSchema.table(
  "harvestables",
  {
    b_id_harvestable: text().primaryKey(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("b_id_harvestable_idx").on(table.b_id_harvestable)],
)

export type harvestablesTypeSelect = typeof harvestables.$inferSelect
export type harvestablesTypeInsert = typeof harvestables.$inferInsert

// Define harvestable sampling table
export const harvestableSampling = fdmSchema.table(
  "harvestable_sampling",
  {
    b_id_harvestable: text()
      .notNull()
      .references(() => harvestables.b_id_harvestable),
    b_id_harvestable_analysis: text()
      .notNull()
      .references(() => harvestableAnalyses.b_id_harvestable_analysis),
    b_sampling_date: timestamp({ withTimezone: true }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [
      primaryKey({
        name: "harvestable_sampling_pk",
        columns: [table.b_id_harvestable, table.b_id_harvestable_analysis],
      }),
      index("harvestable_sampling_b_id_harvestable_analysis_idx").on(
        table.b_id_harvestable_analysis,
      ),
    ]
  },
)

export type harvestableSamplingTypeSelect = typeof harvestableSampling.$inferSelect
export type harvestableSamplingTypeInsert = typeof harvestableSampling.$inferInsert

// Define harvestable analysis table
export const harvestableAnalyses = fdmSchema.table(
  "harvestable_analyses",
  {
    b_id_harvestable_analysis: text().primaryKey(),
    b_lu_yield: numericCasted(),
    b_lu_yield_fresh: numericCasted(),
    b_lu_yield_bruto: numericCasted(),
    b_lu_tarra: numericCasted(),
    b_lu_dm: numericCasted(),
    b_lu_moist: numericCasted(),
    b_lu_uww: numericCasted(),
    b_lu_cp: numericCasted(),
    b_lu_n_harvestable: numericCasted(),
    b_lu_n_residue: numericCasted(),
    b_lu_p_harvestable: numericCasted(),
    b_lu_p_residue: numericCasted(),
    b_lu_k_harvestable: numericCasted(),
    b_lu_k_residue: numericCasted(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("b_id_harvestable_analyses_idx").on(table.b_id_harvestable_analysis)],
)

export type harvestableAnalysesTypeSelect = typeof harvestableAnalyses.$inferSelect
export type harvestableAnalysesTypeInsert = typeof harvestableAnalyses.$inferInsert

// Define cultivation harvesting able
export const cultivationHarvesting = fdmSchema.table(
  "cultivation_harvesting",
  {
    b_id_harvesting: text().primaryKey(),
    b_id_harvestable: text()
      .notNull()
      .references(() => harvestables.b_id_harvestable),
    b_lu: text()
      .notNull()
      .references(() => cultivations.b_lu),
    b_lu_harvest_date: timestamp({ withTimezone: true }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    index("cultivation_harvesting_b_lu_idx").on(table.b_lu),
    index("cultivation_harvesting_b_id_harvestable_idx").on(table.b_id_harvestable),
  ],
)

export type cultivationHarvestingTypeSelect = typeof cultivationHarvesting.$inferSelect
export type cultivationHarvestingTypeInsert = typeof cultivationHarvesting.$inferInsert

// Define cultivation ending table
export const cultivationEnding = fdmSchema.table("cultivation_ending", {
  b_lu: text()
    .primaryKey()
    .notNull()
    .references(() => cultivations.b_lu),
  b_lu_end: timestamp({ withTimezone: true }),
  m_cropresidue: boolean(),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type cultivationEndingTypeSelect = typeof cultivationEnding.$inferSelect
export type cultivationEndingTypeInsert = typeof cultivationEnding.$inferInsert

// Define soil_analyis table
export const soilTypesOptions = [
  { value: "moerige_klei", label: "Moerige klei" },
  { value: "rivierklei", label: "Rivierklei" },
  { value: "dekzand", label: "Dekzand" },
  { value: "zeeklei", label: "Zeeklei" },
  { value: "dalgrond", label: "Dalgrond" },
  { value: "veen", label: "Veen" },
  { value: "loess", label: "Löss" },
  { value: "duinzand", label: "Duinzand" },
  { value: "maasklei", label: "Maasklei" },
]
export type SoilTypes = (typeof soilTypesOptions)[number]["value"]
export const soiltypeEnum = fdmSchema.enum(
  "b_soiltype_agr",
  soilTypesOptions.map((x) => x.value) as [string, ...string[]],
)

export const gwlClassesOptions = [
  { value: "I", label: "I" },
  { value: "Ia", label: "Ia" },
  { value: "Ic", label: "Ic" },
  { value: "II", label: "II" },
  { value: "IIa", label: "IIa" },
  { value: "IIb", label: "IIb" },
  { value: "IIc", label: "IIc" },
  { value: "III", label: "III" },
  { value: "IIIa", label: "IIIa" },
  { value: "IIIb", label: "IIIb" },
  { value: "IV", label: "IV" },
  { value: "IVu", label: "IVu" },
  { value: "IVc", label: "IVc" },
  { value: "V", label: "V" },
  { value: "Va", label: "Va" },
  { value: "Vao", label: "Vao" },
  { value: "Vad", label: "Vad" },
  { value: "Vb", label: "Vb" },
  { value: "Vbo", label: "Vbo" },
  { value: "Vbd", label: "Vbd" },
  { value: "sV", label: "sV" },
  { value: "sVb", label: "sVb" },
  { value: "VI", label: "VI" },
  { value: "VIo", label: "VIo" },
  { value: "VId", label: "VId" },
  { value: "VII", label: "VII" },
  { value: "VIIo", label: "VIIo" },
  { value: "VIId", label: "VIId" },
  { value: "VIII", label: "VIII" },
  { value: "VIIIo", label: "VIIIo" },
  { value: "VIIId", label: "VIIId" },
]
export type GwlClasses = (typeof gwlClassesOptions)[number]["value"]
export const gwlClassEnum = fdmSchema.enum(
  "b_gwl_class",
  gwlClassesOptions.map((x) => x.value) as [string, ...string[]],
)

export const soilAnalysisSourceOptions = [
  {
    value: "nl-rva-l122",
    label: "Eurofins Agro Testing Wageningen B.V.",
  },
  {
    value: "nl-rva-l136",
    label: "Nutrilab B.V.",
  },
  {
    value: "nl-rva-l264",
    label: "Normec Robalab B.V.",
  },
  {
    value: "nl-rva-l320",
    label: "Agrarisch Laboratorium Noord-Nederland/Alnn B.V.",
  },
  {
    value: "nl-rva-l335",
    label: "Normec Groen Agro Control",
  },
  {
    value: "nl-rva-l610",
    label: "Normec Dumea B.V.",
  },
  {
    value: "nl-rva-l648",
    label: "Fertilab B.V.",
  },
  {
    value: "nl-rva-l697",
    label: "Care4Agro B.V.",
  },
  {
    value: "nl-other-nmi",
    label: "NMI BodemSchat",
  },
  {
    value: "other",
    label: "Ander laboratorium",
  },
]
export const soilAnalysisSourceEnum = fdmSchema.enum(
  "a_source",
  soilAnalysisSourceOptions.map((x) => x.value) as [string, ...string[]],
)

export const soilAnalysis = fdmSchema.table("soil_analysis", {
  a_id: text().primaryKey(),
  a_date: timestamp({ withTimezone: true }),
  a_source: soilAnalysisSourceEnum().default("other"),
  a_file_path: text(),
  a_al_ox: numericCasted(),
  a_c_of: numericCasted(),
  a_ca_co: numericCasted(),
  a_ca_co_po: numericCasted(),
  a_caco3_if: numericCasted(),
  a_cec_co: numericCasted(),
  a_clay_mi: numericCasted(),
  a_cn_fr: numericCasted(),
  a_com_fr: numericCasted(),
  a_cu_cc: numericCasted(),
  a_density_sa: numericCasted(),
  a_fe_ox: numericCasted(),
  a_k_cc: numericCasted(),
  a_k_co: numericCasted(),
  a_k_co_po: numericCasted(),
  a_mg_cc: numericCasted(),
  a_mg_co: numericCasted(),
  a_mg_co_po: numericCasted(),
  a_n_pmn: numericCasted(),
  a_n_rt: numericCasted(),
  a_nh4_cc: numericCasted(),
  a_nmin_cc: numericCasted(),
  a_no3_cc: numericCasted(),
  a_p_al: numericCasted(),
  a_p_cc: numericCasted(),
  a_p_ox: numericCasted(),
  a_p_rt: numericCasted(),
  a_p_sg: numericCasted(),
  a_p_wa: numericCasted(),
  a_ph_cc: numericCasted(),
  a_s_rt: numericCasted(),
  a_sand_mi: numericCasted(),
  a_silt_mi: numericCasted(),
  a_som_loi: numericCasted(),
  a_zn_cc: numericCasted(),
  b_gwl_class: gwlClassEnum(),
  b_soiltype_agr: soiltypeEnum(),
  a_ss_bcs: numericCasted(),
  a_sc_bcs: numericCasted(),
  a_rd_bcs: numericCasted(),
  a_ew_bcs: numericCasted(),
  a_cc_bcs: numericCasted(),
  a_gs_bcs: numericCasted(),
  a_p_bcs: numericCasted(),
  a_c_bcs: numericCasted(),
  a_rt_bcs: numericCasted(),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type soilAnalysisTypeSelect = typeof soilAnalysis.$inferSelect
export type soilAnalysisTypeInsert = typeof soilAnalysis.$inferInsert

// Define soil_sampling table
export const soilSampling = fdmSchema.table(
  "soil_sampling",
  {
    b_id_sampling: text().primaryKey(),
    b_id: text()
      .notNull()
      .references(() => fields.b_id),
    a_id: text()
      .notNull()
      .references(() => soilAnalysis.a_id),
    a_depth_upper: numericCasted().notNull().default(0),
    a_depth_lower: numericCasted(),
    b_sampling_date: timestamp({ withTimezone: true }),
    b_sampling_geometry: geometry("b_sampling_geometry", {
      type: "MultiPoint",
    }),
    // Area the analysis represents: the whole field or a zone within it. Stored as MultiPolygon; null means the whole field
    b_sampling_geometry_zone: geometry("b_sampling_geometry_zone", {
      type: "MultiPolygon",
    }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    // Matches the per-field lookups that return the most recent sampling first
    index("soil_sampling_b_id_date_idx").on(table.b_id, table.b_sampling_date.desc().nullsLast()),
    index("soil_sampling_a_id_idx").on(table.a_id),
    index("soil_sampling_zone_idx").using("gist", table.b_sampling_geometry_zone),
  ],
)

export type soilSamplingTypeSelect = typeof soilSampling.$inferSelect
export type soilSamplingTypeInsert = typeof soilSampling.$inferInsert

// Define derogations table
export const derogations = fdmSchema.table("derogations", {
  b_id_derogation: text().primaryKey(),
  b_derogation_year: integer().notNull(),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type derogationsTypeSelect = typeof derogations.$inferSelect
export type derogationsTypeInsert = typeof derogations.$inferInsert

// Define derogation_applying table
export const derogationApplying = fdmSchema.table(
  "derogation_applying",
  {
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    b_id_derogation: text()
      .notNull()
      .references(() => derogations.b_id_derogation),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [
      primaryKey({
        name: "derogation_applying_pk",
        columns: [table.b_id_farm, table.b_id_derogation],
      }),
      uniqueIndex("derogation_one_per_farm_per").on(table.b_id_derogation),
    ]
  },
)

export type derogationApplyingTypeSelect = typeof derogationApplying.$inferSelect
export type derogationApplyingTypeInsert = typeof derogationApplying.$inferInsert

// Define organics table
export const organicCertifications = fdmSchema.table("organic_certifications", {
  b_id_organic: text().primaryKey(),
  b_organic_traces: text(),
  b_organic_skal: text(),
  b_organic_issued: timestamp({ withTimezone: true }),
  b_organic_expires: timestamp({ withTimezone: true }),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type organicCertificationsTypeSelect = typeof organicCertifications.$inferSelect
export type organicCertificationsTypeInsert = typeof organicCertifications.$inferInsert

// Define organic_certifications_holding table
export const organicCertificationsHolding = fdmSchema.table(
  "organic_certifications_holding",
  {
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    b_id_organic: text()
      .notNull()
      .references(() => organicCertifications.b_id_organic),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [
      primaryKey({
        columns: [table.b_id_farm, table.b_id_organic],
      }),
      uniqueIndex("organic_one_farm_per_cert").on(table.b_id_organic),
    ]
  },
)

export type organicCertificationsHoldingTypeSelect =
  typeof organicCertificationsHolding.$inferSelect
export type organicCertificationsHoldingTypeInsert =
  typeof organicCertificationsHolding.$inferInsert

// Define intending_grazing table
export const intendingGrazing = fdmSchema.table(
  "intending_grazing",
  {
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    b_grazing_intention: boolean(),
    b_grazing_intention_year: integer().notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [
      primaryKey({
        columns: [table.b_id_farm, table.b_grazing_intention_year],
      }),
    ]
  },
)

export type intendingGrazingTypeSelect = typeof intendingGrazing.$inferSelect
export type intendingGrazingTypeInsert = typeof intendingGrazing.$inferInsert

// Define fertilizer_catalogue_enabling table
export const fertilizerCatalogueEnabling = fdmSchema.table(
  "fertilizer_catalogue_enabling",
  {
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    p_source: text().notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [primaryKey({ columns: [table.b_id_farm, table.p_source] })]
  },
)

export type fertilizerCatalogueEnablingTypeSelect = typeof fertilizerCatalogueEnabling.$inferSelect
export type fertilizerCatalogueEnablingTypeInsert = typeof fertilizerCatalogueEnabling.$inferInsert

export const feedCatalogueEnabling = fdmSchema.table(
  "feed_catalogue_enabling",
  {
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    f_source: text().notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [primaryKey({ columns: [table.b_id_farm, table.f_source] })]
  },
)

export type feedCatalogueEnablingTypeSelect = typeof feedCatalogueEnabling.$inferSelect
export type feedCatalogueEnablingTypeInsert = typeof feedCatalogueEnabling.$inferInsert

// Define cultivation_catalogue_selecting table
export const cultivationCatalogueSelecting = fdmSchema.table(
  "cultivation_catalogue_selecting",
  {
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    b_lu_source: text().notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [primaryKey({ columns: [table.b_id_farm, table.b_lu_source] })]
  },
)

export type cultivationCatalogueSelectingTypeSelect =
  typeof cultivationCatalogueSelecting.$inferSelect
export type cultivationCatalogueSelectingTypeInsert =
  typeof cultivationCatalogueSelecting.$inferInsert

// Define animal_category_catalogue_selecting table
export const animalCategoryCatalogueSelecting = fdmSchema.table(
  "animal_category_catalogue_selecting",
  {
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    l_category_source: text().notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [primaryKey({ columns: [table.b_id_farm, table.l_category_source] })]
  },
)

export type animalCategoryCatalogueSelectingTypeSelect =
  typeof animalCategoryCatalogueSelecting.$inferSelect
export type animalCategoryCatalogueSelectingTypeInsert =
  typeof animalCategoryCatalogueSelecting.$inferInsert

// Define measures_catalogue table
export const stageApplicabilityTypeOptions = [
  { value: "farm", label: "Bedrijf" },
  { value: "field", label: "Perceel" },
] as const
export const stageApplicabilityTypeEnum = fdmSchema.enum(
  "m_stage_applicability",
  stageApplicabilityTypeOptions.map((x) => x.value) as [string, ...string[]],
)

export const measuresCatalogue = fdmSchema.table(
  "measures_catalogue",
  {
    m_id: text().primaryKey(), // "bln_BM1", "bln_BM2", etc.
    m_source: text().notNull(), // "bln"; future: "ANLb", etc.
    m_name: text().notNull(),
    m_description: text(),
    m_summary: text(),
    m_source_url: text(),
    m_conflicts: text().array(), // Conflicting m_id values
    m_stage_applicability: stageApplicabilityTypeEnum(), // "field" | "farm"
    m_effect_costs: numericCasted(), // Cost indication: 0 (low), 1 (medium), 2 (high)
    m_effect_type: text(), // "qual" | "classed"
    m_impacts_score: text().array(), // Score variables affected, e.g. "S_NUT_N"
    m_applicability: jsonb().$type<CatalogueMeasureCondition[]>(),
    m_effect_size: jsonb().$type<CatalogueMeasureEffectSize[]>(),
    m_external_ids: jsonb().$type<Record<string, string>>(), // IDs in related schemes
    // Calendar dates (YYYY-MM-DD) without a time zone; null = no limit on that side
    m_available_start: date({ mode: "string" }), // First day the measure is available
    m_available_end: date({ mode: "string" }), // Last day the measure is available (inclusive)
    hash: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("m_id_idx").on(table.m_id), index("m_source_idx").on(table.m_source)],
)

export type measuresCatalogueTypeSelect = typeof measuresCatalogue.$inferSelect
export type measuresCatalogueTypeInsert = typeof measuresCatalogue.$inferInsert

// Define measures table
export const measures = fdmSchema.table(
  "measures",
  {
    b_id_measure: text().primaryKey(),
    m_id: text()
      .notNull()
      .references(() => measuresCatalogue.m_id),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("b_id_measure_idx").on(table.b_id_measure)],
)

export type measuresTypeSelect = typeof measures.$inferSelect
export type measuresTypeInsert = typeof measures.$inferInsert

// Define measure_adopting table
export const measureAdopting = fdmSchema.table(
  "measure_adopting",
  {
    b_id: text()
      .notNull()
      .references(() => fields.b_id, { onDelete: "cascade" }),
    b_id_measure: text()
      .notNull()
      .references(() => measures.b_id_measure),
    m_start: timestamp({ withTimezone: true }),
    m_end: timestamp({ withTimezone: true }), // NULL = ongoing / doorlopend
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.b_id, table.b_id_measure] })],
)

export type measureAdoptingTypeSelect = typeof measureAdopting.$inferSelect
export type measureAdoptingTypeInsert = typeof measureAdopting.$inferInsert

// Define measure_catalogue_enabling table
export const measureCatalogueEnabling = fdmSchema.table(
  "measure_catalogue_enabling",
  {
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm, { onDelete: "cascade" }),
    m_source: text().notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => {
    return [primaryKey({ columns: [table.b_id_farm, table.m_source] })]
  },
)

export type measureCatalogueEnablingTypeSelect = typeof measureCatalogueEnabling.$inferSelect
export type measureCatalogueEnablingTypeInsert = typeof measureCatalogueEnabling.$inferInsert

// ─── Drainage ─────────────────────────────────────────────────────────────────

export const drainageTypeOptions = [
  { value: "none", label: "Geen drainage" },
  { value: "conventional", label: "Conventionele drainage" },
  { value: "controlled", label: "Peilgestuurde drainage" },
  { value: "controlled_subirrigation", label: "Peilgestuurde drainage met subirrigatie" },
  { value: "submerged", label: "Onderwaterdrainage" },
  { value: "mole", label: "Molgangen" },
  { value: "other", label: "Overig" },
] as const
export type DrainageType = (typeof drainageTypeOptions)[number]["value"]
export const drainageTypeEnum = fdmSchema.enum(
  "b_drain_type",
  drainageTypeOptions.map((x) => x.value) as [string, ...string[]],
)

export const drainageEnvelopeOptions = [
  { value: "coconut", label: "Kokosvezel" },
  { value: "synthetic", label: "Polyester of polypropyleen" },
  { value: "pp450", label: "Polypropyleen PP450" },
  { value: "pp700", label: "Polypropyleen PP700" },
  { value: "pp1000", label: "Polypropyleen PP1000" },
  { value: "polystyrene", label: "Polystyreenkorrels in netomhulling" },
  { value: "iron_sand", label: "IJzerzand" },
  { value: "textile_other", label: "Ander textiel" },
  { value: "none", label: "Geen omhulling" },
] as const
export type DrainageEnvelope = (typeof drainageEnvelopeOptions)[number]["value"]
export const drainageEnvelopeEnum = fdmSchema.enum(
  "b_drain_envelope",
  drainageEnvelopeOptions.map((x) => x.value) as [string, ...string[]],
)

export const drainageLayoutOptions = [
  { value: "single", label: "Enkelvoudig" },
  { value: "composite", label: "Samengesteld" },
  { value: "herringbone", label: "Visgraat" },
] as const
export type DrainageLayout = (typeof drainageLayoutOptions)[number]["value"]
export const drainageLayoutEnum = fdmSchema.enum(
  "b_drain_layout",
  drainageLayoutOptions.map((x) => x.value) as [string, ...string[]],
)

// Define drainages table: the drainage system of (part of) a field
export const drainages = fdmSchema.table(
  "drainages",
  {
    b_id_drain: text().primaryKey(),
    b_drain_type: drainageTypeEnum().notNull(),
    b_drain_depth: numericCasted(), // cm below surface
    b_drain_spacing: numericCasted(), // m between drains
    b_drain_envelope: drainageEnvelopeEnum(), // null = unknown
    b_drain_layout: drainageLayoutEnum(), // null = unknown
    b_drain_diameter: numericCasted(), // mm
    b_drain_slope: numericCasted(), // mm / m
    b_drain_komo: boolean(), // installed with a KOMO quality mark; null = unknown
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("b_id_drain_idx").on(table.b_id_drain)],
)

export type drainagesTypeSelect = typeof drainages.$inferSelect
export type drainagesTypeInsert = typeof drainages.$inferInsert

// Define drainage_installing table: the drainage was installed on the field
export const drainageInstalling = fdmSchema.table(
  "drainage_installing",
  {
    b_id_drain: text()
      .primaryKey()
      .references(() => drainages.b_id_drain),
    b_id: text()
      .notNull()
      .references(() => fields.b_id),
    b_drain_start: timestamp({ withTimezone: true }), // null = present since an unknown date
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [index("drainage_installing_b_id_idx").on(table.b_id)],
)

export type drainageInstallingTypeSelect = typeof drainageInstalling.$inferSelect
export type drainageInstallingTypeInsert = typeof drainageInstalling.$inferInsert

// Define drainage_removing table: the drainage was removed or replaced
export const drainageRemoving = fdmSchema.table("drainage_removing", {
  b_id_drain: text()
    .primaryKey()
    .references(() => drainages.b_id_drain),
  b_drain_end: timestamp({ withTimezone: true }), // last day, inclusive (Europe/Amsterdam)
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type drainageRemovingTypeSelect = typeof drainageRemoving.$inferSelect
export type drainageRemovingTypeInsert = typeof drainageRemoving.$inferInsert

// Define drainage_level_setting table: the outlet level of controlled drainage was set
export const drainageLevelSetting = fdmSchema.table(
  "drainage_level_setting",
  {
    b_id_drain_level: text().primaryKey(),
    b_id_drain: text()
      .notNull()
      .references(() => drainages.b_id_drain, { onDelete: "cascade" }),
    b_drain_level_date: timestamp({ withTimezone: true }).notNull(),
    b_drain_level: numericCasted().notNull(), // cm below surface
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_id_drain_level_idx").on(table.b_id_drain_level),
    uniqueIndex("drainage_level_setting_date_idx").on(table.b_id_drain, table.b_drain_level_date),
  ],
)

export type drainageLevelSettingTypeSelect = typeof drainageLevelSetting.$inferSelect
export type drainageLevelSettingTypeInsert = typeof drainageLevelSetting.$inferInsert

// Define drainage_flushing table: the drains were flushed
export const drainageFlushing = fdmSchema.table(
  "drainage_flushing",
  {
    b_id_drain_flushing: text().primaryKey(),
    b_id_drain: text()
      .notNull()
      .references(() => drainages.b_id_drain, { onDelete: "cascade" }),
    b_drain_flushing_date: timestamp({ withTimezone: true }).notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_id_drain_flushing_idx").on(table.b_id_drain_flushing),
    uniqueIndex("drainage_flushing_date_idx").on(table.b_id_drain, table.b_drain_flushing_date),
  ],
)

export type drainageFlushingTypeSelect = typeof drainageFlushing.$inferSelect
export type drainageFlushingTypeInsert = typeof drainageFlushing.$inferInsert

// Define field_subpolder_setting table: from this date on, the field lies (or does not lie) in an
// area with onderbemaling (a pump keeps the water level below the surrounding target level)
export const fieldSubpolderSetting = fdmSchema.table(
  "field_subpolder_setting",
  {
    b_id_subpolder: text().primaryKey(),
    b_id: text()
      .notNull()
      .references(() => fields.b_id, { onDelete: "cascade" }),
    b_subpolder: boolean().notNull(),
    b_subpolder_date: timestamp({ withTimezone: true }).notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_id_subpolder_idx").on(table.b_id_subpolder),
    uniqueIndex("field_subpolder_setting_date_idx").on(table.b_id, table.b_subpolder_date),
  ],
)

export type fieldSubpolderSettingTypeSelect = typeof fieldSubpolderSetting.$inferSelect
export type fieldSubpolderSettingTypeInsert = typeof fieldSubpolderSetting.$inferInsert

// ─── Soil Image ───────────────────────────────────────────────────────────────

export const visualImageTypeOptions = [
  { value: "profile", label: "Bodemprofiel" },
  { value: "surface", label: "Bodemoppervlak" },
  { value: "roots", label: "Beworteling" },
  { value: "earthworms", label: "Regenwormen" },
  { value: "structure", label: "Bodemstructuur" },
  { value: "other", label: "Overig" },
] as const
export const visualImageTypeEnum = fdmSchema.enum(
  "a_image_type",
  visualImageTypeOptions.map((x) => x.value) as [string, ...string[]],
)

export const annotationTypeOptions = [
  { value: "pin", label: "Pin" },
  { value: "circle", label: "Cirkel" },
  { value: "arrow", label: "Pijl" },
  { value: "freehand", label: "Vrije vorm" },
] as const
export const annotationTypeEnum = fdmSchema.enum(
  "a_image_annotation_type",
  annotationTypeOptions.map((x) => x.value) as [string, ...string[]],
)

export const bcsIndicatorOptions = [
  { value: "a_ss_bcs", label: "Bodemstructuur" },
  { value: "a_sc_bcs", label: "Verdichting ondergrond" },
  { value: "a_rd_bcs", label: "Beworteling" },
  { value: "a_ew_bcs", label: "Regenwormen" },
  { value: "a_cc_bcs", label: "Gewasbedekking" },
  { value: "a_gs_bcs", label: "Gekleurde vlekken" },
  { value: "a_p_bcs", label: "Plasvorming" },
  { value: "a_c_bcs", label: "Scheuren" },
  { value: "a_rt_bcs", label: "Spoorvorming/vertrapping" },
] as const
export const bcsIndicatorEnum = fdmSchema.enum(
  "a_image_annotation_bcs",
  bcsIndicatorOptions.map((x) => x.value) as [string, ...string[]],
)

// Define soil_image table — stores GCS references for soil photos linked to a sampling event.
export const soilImage = fdmSchema.table(
  "soil_image",
  {
    a_id_image: text().primaryKey(),
    b_id_sampling: text()
      .notNull()
      .references(() => soilSampling.b_id_sampling, {
        onDelete: "cascade",
      }),
    a_image_path: text().notNull(),
    a_image_type: visualImageTypeEnum(),
    a_image_order: integer().notNull().default(0),
    a_image_caption: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [index("soil_image_b_id_sampling_idx").on(table.b_id_sampling)],
)

export type soilImageTypeSelect = typeof soilImage.$inferSelect
export type soilImageTypeInsert = typeof soilImage.$inferInsert

// Define soil_image_annotating table — action table for annotating soil images.
// data_json holds percentage-based coordinates for device-responsive rendering.
export const soilImageAnnotating = fdmSchema.table(
  "soil_image_annotating",
  {
    a_id_annotation: text().primaryKey(),
    a_id_image: text()
      .notNull()
      .references(() => soilImage.a_id_image, {
        onDelete: "cascade",
      }),
    a_image_annotation_type: annotationTypeEnum().notNull(),
    a_image_annotation_coordinates: jsonb().notNull(),
    a_image_annotation: text(),
    a_image_annotation_bcs: bcsIndicatorEnum(),
    a_image_annotation_order: integer().notNull().default(0),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [index("soil_image_annotating_a_id_image_idx").on(table.a_id_image)],
)

export type soilImageAnnotatingTypeSelect = typeof soilImageAnnotating.$inferSelect
export type soilImageAnnotatingTypeInsert = typeof soilImageAnnotating.$inferInsert

// ─── Livestock Domain ─────────────────────────────────────────────────────────────

// Livestock Enums & Options
export const animalSexOptions = [
  { value: "female", label: "Vrouwelijk" },
  { value: "male", label: "Mannelijk" },
] as const
export const animalSexEnum = fdmSchema.enum(
  "l_sex",
  animalSexOptions.map((x) => x.value) as [string, ...string[]],
)

export const animalSpeciesOptions = [
  { value: "cattle", label: "Rundvee" },
  { value: "pig", label: "Varkens" },
  { value: "poultry", label: "Pluimvee" },
  { value: "turkey", label: "Kalkoenen" },
  { value: "duck", label: "Eenden" },
  { value: "goat", label: "Geiten" },
  { value: "sheep", label: "Schapen" },
  { value: "horse", label: "Paarden" },
  { value: "pony", label: "Pony's" },
  { value: "other", label: "Overige diersoorten" },
] as const
export const animalSpeciesEnum = fdmSchema.enum(
  "l_specie",
  animalSpeciesOptions.map((x) => x.value) as [string, ...string[]],
)

/**
 * Coat colours of the Dutch identification and registration of animals (I&R), from the RVO
 * reference list (`raadplegenHaarkleuren`): the value is `rvo_` followed by the RVO code, the label
 * is RVO's description. `l_specie` is the species the colour is registered for: `cattle`, or
 * `horse` for all equines (horses, ponies, donkeys). `start` and `end` (`YYYY-MM-DD`, end
 * exclusive) bound the period in which RVO accepts the code; without them it has always been
 * valid. Animals registered earlier keep an ended code. See `getAnimalCoatColorOptions`.
 */
export const animalCoatColorOptions = [
  { value: "rvo_ABO", label: "Anders bont", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_ACP", label: "Amber champagne", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_APP", label: "Appaloosa", l_specie: "horse" },
  { value: "rvo_AR", label: "Witrik rood", l_specie: "cattle", start: "2007-01-08" },
  { value: "rvo_ASP", label: "Appelschimmel", l_specie: "horse" },
  { value: "rvo_AZ", label: "Witrik zwart", l_specie: "cattle", start: "2007-01-08" },
  { value: "rvo_BB", label: "Blauwbont", l_specie: "cattle" },
  { value: "rvo_BBP", label: "Blauwbont", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_BLP", label: "Bruinschimmel", l_specie: "horse" },
  { value: "rvo_BMP", label: "Bruin mealy", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_BNP", label: "Bruin roan", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_BOP", label: "Bont", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_BPP", label: "Bruin pearl", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_BR", label: "Blaarkop rood", l_specie: "cattle" },
  { value: "rvo_BRP", label: "Bruin", l_specie: "horse" },
  { value: "rvo_BSP", label: "Blauwschimmel", l_specie: "horse" },
  { value: "rvo_BTP", label: "Blanket (Schabrakbont)", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_BZ", label: "Blaarkop zwart", l_specie: "cattle" },
  { value: "rvo_CCP", label: "Classic champagne", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_CHP", label: "Champagne", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_CRE", label: "Cremello", l_specie: "horse" },
  { value: "rvo_DBP", label: "Donkerbruin", l_specie: "horse" },
  { value: "rvo_DK", label: "Driekleur (zw-br/rd-wit)", l_specie: "cattle" },
  { value: "rvo_EB", label: "Eenkleurig bruin", l_specie: "cattle" },
  { value: "rvo_EG", label: "Eenkleurig grijs", l_specie: "cattle" },
  { value: "rvo_ER", label: "Eenkleurig rood", l_specie: "cattle" },
  { value: "rvo_EW", label: "Eenkleurig wit", l_specie: "cattle" },
  { value: "rvo_EZ", label: "Eenkleurig zwart", l_specie: "cattle" },
  { value: "rvo_FOP", label: "Frame Overo", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_FRP", label: "Frost (Rijp)", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_FSP", label: "Few Spot", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_GBP", label: "Geelbruin", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_GCP", label: "Gold champagne", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_GIP", label: "Creme (Isabel)", l_specie: "horse" },
  { value: "rvo_GNP", label: "Goudbruin", l_specie: "horse" },
  { value: "rvo_GRS", label: "Grijs", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_GVP", label: "Goudvos", l_specie: "horse" },
  { value: "rvo_GZP", label: "Gitzwart", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_ICP", label: "Ivory champagne", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_ISP", label: "Ijzerschimmel", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_KBP", label: "Kastanjebruin", l_specie: "horse" },
  { value: "rvo_KOP", label: "Koffievos", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_KSP", label: "Kopervos", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_KVP", label: "Koolvos", l_specie: "horse" },
  { value: "rvo_KZP", label: "Koolzwart", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_LBP", label: "Lichtbruin", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_LPP", label: "Leopard (Panterbont)", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_LVP", label: "Wildkleur vos (Leemvos)", l_specie: "horse" },
  { value: "rvo_MEP", label: "Mealy (meelsnuit)", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_MKP", label: "Zwart roan (Moorkop)", l_specie: "horse" },
  { value: "rvo_MR", label: "Baggerbont rood", l_specie: "cattle" },
  { value: "rvo_MSP", label: "Muskaatschimmel", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_MVP", label: "Wildkleur zwart(Muisvaal)", l_specie: "horse" },
  { value: "rvo_MZ", label: "Baggerbont zwart", l_specie: "cattle" },
  { value: "rvo_OOP", label: "Overo", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_OV", label: "Overige", l_specie: "cattle", end: "2006-12-10" },
  { value: "rvo_OVP", label: "Overig", l_specie: "horse" },
  { value: "rvo_PAL", label: "Palomino", l_specie: "horse" },
  { value: "rvo_PBP", label: "Tobiano (Platenbont)", l_specie: "horse" },
  { value: "rvo_PLP", label: "Pearl", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_POP", label: "Perlino", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_RB", label: "Roodbont", l_specie: "cattle" },
  { value: "rvo_RBP", label: "Reebruin", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_RNP", label: "Roodbruin", l_specie: "horse" },
  { value: "rvo_ROP", label: "Rood", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_RSP", label: "Roodschimmel", l_specie: "horse" },
  { value: "rvo_RTP", label: "Roodbont", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_RVP", label: "Roodvos", l_specie: "horse" },
  { value: "rvo_RW", label: "Rood-wit", l_specie: "cattle" },
  { value: "rvo_SAP", label: "Sable champagne", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_SBP", label: "Smokey black", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_SCP", label: "Schimmel", l_specie: "horse" },
  { value: "rvo_SFP", label: "Snowflake(Sneeuwvlokbont)", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_SMP", label: "Smokey cream", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_SNP", label: "Snowcap", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_SOP", label: "Sabino", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_SPP", label: "Splashed (Witkopbont)", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_STH", label: "Roan (Stekelharig)", l_specie: "horse" },
  { value: "rvo_SYP", label: "Sooty", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_TBP", label: "Bruin tobiano (bruinbont)", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_TSP", label: "Tijgerschimmel", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_VAP", label: "Valk", l_specie: "horse" },
  { value: "rvo_VB", label: "Vaalbont (bruin/grijs)", l_specie: "cattle" },
  { value: "rvo_VHP", label: "Varnisch (Marmerbont)", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_VMP", label: "Vos mealy", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_VOS", label: "Vos", l_specie: "horse" },
  { value: "rvo_VPP", label: "Vos pearl", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_VRP", label: "Vos roan", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_VSP", label: "Vliegenschimmel", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_VTP", label: "Vos tobiano (vosbont)", l_specie: "horse" },
  { value: "rvo_VZP", label: "Vaalzwart", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_WBP", label: "Wildkleur bruin", l_specie: "horse" },
  { value: "rvo_WIP", label: "Wit", l_specie: "horse" },
  { value: "rvo_WKP", label: "Wildkleur (dun)", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_ZAP", label: "Zilverappel bruin", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_ZB", label: "Zwartbont", l_specie: "cattle" },
  { value: "rvo_ZBP", label: "Zwart tobiano (Zwartbont)", l_specie: "horse" },
  { value: "rvo_ZIP", label: "Zilver", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_ZNP", label: "Zwartbruin", l_specie: "horse" },
  { value: "rvo_ZPP", label: "Zwart pearl", l_specie: "horse", start: "2018-05-25" },
  { value: "rvo_ZVP", label: "Zweetvos", l_specie: "horse" },
  { value: "rvo_ZW", label: "Zwart-wit", l_specie: "cattle" },
  { value: "rvo_ZWP", label: "Zwart", l_specie: "horse" },
  { value: "rvo_ZWW", label: "Zwart-wit", l_specie: "horse", end: "2018-05-25" },
  { value: "rvo_ZZP", label: "Zilverappel zwart", l_specie: "horse", start: "2018-05-25" },
] as const
export const animalCoatColorEnum = fdmSchema.enum(
  "l_coatcolor",
  animalCoatColorOptions.map((x) => x.value) as [string, ...string[]],
)

export const animalCategoriesCatalogue = fdmSchema.table(
  "animal_categories_catalogue",
  {
    l_id_category: text().primaryKey(),
    l_category_source: text().notNull(),
    l_category: text().notNull(),
    l_specie: animalSpeciesEnum().notNull(),
    l_sex_options: animalSexEnum().array().notNull(),
    hash: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("l_id_category_idx").on(table.l_id_category),
    index("l_category_source_idx").on(table.l_category_source),
  ],
)

export type animalCategoriesCatalogueTypeSelect = typeof animalCategoriesCatalogue.$inferSelect
export type animalCategoriesCatalogueTypeInsert = typeof animalCategoriesCatalogue.$inferInsert

/**
 * How an animal arrived on a farm. Each value stands for one way of arrival in the Dutch
 * identification and registration of animals (I&R):
 *
 * | Value | I&R |
 * | --- | --- |
 * | `born` | Geboorte: born on the farm |
 * | `transferred` | Aanvoer: came from another holding (bought, rented, moved) |
 * | `imported` | Import: came from abroad |
 */
export const arrivingMethodOptions = [
  { value: "born", label: "Geboren" },
  { value: "transferred", label: "Aangevoerd" },
  { value: "imported", label: "Geïmporteerd" },
] as const
export const arrivingMethodEnum = fdmSchema.enum(
  "l_arriving_method",
  arrivingMethodOptions.map((x) => x.value) as [string, ...string[]],
)

/**
 * How an animal left a farm. `transferred` is afvoer in I&R: the animal went to another holding.
 * The other values are the reasons an animal's life ends on the farm (I&R domain
 * `IRD_CODE_REDEN_EINDE_DIR`):
 *
 * | Value | I&R code |
 * | --- | --- |
 * | `transferred` | Afvoer |
 * | `slaughtered` | `SL` Slacht |
 * | `died` | `ND` Natuurlijke dood |
 * | `exported` | `EX` Export |
 * | `culled` | `RM` Ruiming |
 * | `missing` | `VM` Vermissing |
 */
export const leavingMethodOptions = [
  { value: "transferred", label: "Afgevoerd" },
  { value: "slaughtered", label: "Geslacht" },
  { value: "died", label: "Overleden" },
  { value: "exported", label: "Geëxporteerd" },
  { value: "culled", label: "Geruimd" },
  { value: "missing", label: "Vermist" },
] as const
export const leavingMethodEnum = fdmSchema.enum(
  "l_leaving_method",
  leavingMethodOptions.map((x) => x.value) as [string, ...string[]],
)

export const feedOriginOptions = [
  { value: "own_land", label: "Eigen land" },
  { value: "purchased", label: "Aangekocht" },
] as const
export const feedOriginEnum = fdmSchema.enum(
  "f_batch_origin",
  feedOriginOptions.map((x) => x.value) as [string, ...string[]],
)

// Herds
export const herds = fdmSchema.table(
  "herds",
  {
    l_id_herd: text().primaryKey(),
    l_herd_name: text(),
    l_id_category: text()
      .notNull()
      .references(() => animalCategoriesCatalogue.l_id_category),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("l_id_herd_idx").on(table.l_id_herd)],
)

export type herdsTypeSelect = typeof herds.$inferSelect
export type herdsTypeInsert = typeof herds.$inferInsert

export const herdStarting = fdmSchema.table(
  "herd_starting",
  {
    l_id_herd: text()
      .notNull()
      .references(() => herds.l_id_herd),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    l_start: timestamp({ withTimezone: true }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.l_id_herd, table.b_id_farm] })],
)

export type herdStartingTypeSelect = typeof herdStarting.$inferSelect
export type herdStartingTypeInsert = typeof herdStarting.$inferInsert

export const herdEnding = fdmSchema.table("herd_ending", {
  l_id_herd: text()
    .primaryKey()
    .notNull()
    .references(() => herds.l_id_herd),
  l_end: timestamp({ withTimezone: true }),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type herdEndingTypeSelect = typeof herdEnding.$inferSelect
export type herdEndingTypeInsert = typeof herdEnding.$inferInsert

// Animals
export const animals = fdmSchema.table(
  "animals",
  {
    l_id_animal: text().primaryKey(),
    l_id_eartag: text(),
    l_id_worknumber: text(),
    l_specie: animalSpeciesEnum().notNull().default("cattle"),
    l_breed: text(),
    l_coatcolor: animalCoatColorEnum(),
    l_birth_date: timestamp({ withTimezone: true }),
    l_sex: animalSexEnum(),
    // Life number of the mother; not a reference, as the mother is often not on the farm
    l_id_eartag_mother: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("l_id_animal_idx").on(table.l_id_animal)],
)

export type animalsTypeSelect = typeof animals.$inferSelect
export type animalsTypeInsert = typeof animals.$inferInsert

export const animalArriving = fdmSchema.table(
  "animal_arriving",
  {
    l_id_animal: text()
      .notNull()
      .references(() => animals.l_id_animal),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    l_arriving_date: timestamp({ withTimezone: true }),
    l_arriving_method: arrivingMethodEnum().notNull().default("born"),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.l_id_animal, table.b_id_farm] })],
)

export type animalArrivingTypeSelect = typeof animalArriving.$inferSelect
export type animalArrivingTypeInsert = typeof animalArriving.$inferInsert

export const animalLeaving = fdmSchema.table("animal_leaving", {
  l_id_animal: text()
    .primaryKey()
    .notNull()
    .references(() => animals.l_id_animal),
  l_leaving_date: timestamp({ withTimezone: true }),
  l_leaving_method: leavingMethodEnum(),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type animalLeavingTypeSelect = typeof animalLeaving.$inferSelect
export type animalLeavingTypeInsert = typeof animalLeaving.$inferInsert

export const animalAssigning = fdmSchema.table(
  "animal_assigning",
  {
    l_id_animal: text()
      .notNull()
      .references(() => animals.l_id_animal),
    l_id_herd: text()
      .notNull()
      .references(() => herds.l_id_herd),
    l_assigning_start: timestamp({ withTimezone: true }).notNull(),
    l_assigning_end: timestamp({ withTimezone: true }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    primaryKey({
      columns: [table.l_id_animal, table.l_id_herd, table.l_assigning_start],
    }),
  ],
)

export type animalAssigningTypeSelect = typeof animalAssigning.$inferSelect
export type animalAssigningTypeInsert = typeof animalAssigning.$inferInsert

// Barns & Housing
export const barns = fdmSchema.table(
  "barns",
  {
    b_id_barn: text().primaryKey(),
    b_barn_name: text(),
    b_floor_area: numericCasted(), // m2
    b_barn_geometry: geometry<"Polygon" | "MultiPolygon">("b_barn_geometry", {
      type: "Polygon",
    }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("b_id_barn_idx").on(table.b_id_barn),
    index("b_barn_geom_idx").using("gist", table.b_barn_geometry),
  ],
)

export type barnsTypeSelect = typeof barns.$inferSelect
export type barnsTypeInsert = typeof barns.$inferInsert

export const barnConstructing = fdmSchema.table(
  "barn_constructing",
  {
    b_id_barn: text()
      .notNull()
      .references(() => barns.b_id_barn),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    b_barn_constructing_date: timestamp({ withTimezone: true }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.b_id_barn, table.b_id_farm] })],
)

export type barnConstructingTypeSelect = typeof barnConstructing.$inferSelect
export type barnConstructingTypeInsert = typeof barnConstructing.$inferInsert

export const barnDecommissioning = fdmSchema.table("barn_decommissioning", {
  b_id_barn: text()
    .primaryKey()
    .notNull()
    .references(() => barns.b_id_barn),
  b_barn_decommissioning_date: timestamp({ withTimezone: true }),
  created: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updated: timestamp({ withTimezone: true }),
})

export type barnDecommissioningTypeSelect = typeof barnDecommissioning.$inferSelect
export type barnDecommissioningTypeInsert = typeof barnDecommissioning.$inferInsert

export const herdHousing = fdmSchema.table(
  "herd_housing",
  {
    l_id_herd: text()
      .notNull()
      .references(() => herds.l_id_herd),
    b_id_barn: text()
      .notNull()
      .references(() => barns.b_id_barn),
    b_housing_start: timestamp({ withTimezone: true }).notNull(),
    b_housing_end: timestamp({ withTimezone: true }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.l_id_herd, table.b_id_barn, table.b_housing_start] })],
)

export type herdHousingTypeSelect = typeof herdHousing.$inferSelect
export type herdHousingTypeInsert = typeof herdHousing.$inferInsert

// Milk
export const milkTanks = fdmSchema.table(
  "milk_tanks",
  {
    l_id_milktank: text().primaryKey(),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    l_milktank_name: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("l_id_milktank_idx").on(table.l_id_milktank)],
)

export type milkTanksTypeSelect = typeof milkTanks.$inferSelect
export type milkTanksTypeInsert = typeof milkTanks.$inferInsert

export const herdMilking = fdmSchema.table(
  "herd_milking",
  {
    l_id_herd: text()
      .notNull()
      .references(() => herds.l_id_herd),
    l_id_milktank: text()
      .notNull()
      .references(() => milkTanks.l_id_milktank),
    l_milking_start: timestamp({ withTimezone: true }).notNull(),
    l_milking_end: timestamp({ withTimezone: true }),
    l_milking_amount: numericCasted(), // kg
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    primaryKey({
      columns: [table.l_id_herd, table.l_id_milktank, table.l_milking_start],
    }),
  ],
)

export type herdMilkingTypeSelect = typeof herdMilking.$inferSelect
export type herdMilkingTypeInsert = typeof herdMilking.$inferInsert

export const animalMilking = fdmSchema.table(
  "animal_milking",
  {
    l_id_animal: text()
      .notNull()
      .references(() => animals.l_id_animal),
    l_id_milktank: text()
      .notNull()
      .references(() => milkTanks.l_id_milktank),
    l_milking_start: timestamp({ withTimezone: true }).notNull(),
    l_milking_end: timestamp({ withTimezone: true }),
    l_milking_amount: numericCasted(), // kg
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    primaryKey({
      columns: [table.l_id_animal, table.l_id_milktank, table.l_milking_start],
    }),
  ],
)

export type animalMilkingTypeSelect = typeof animalMilking.$inferSelect
export type animalMilkingTypeInsert = typeof animalMilking.$inferInsert

export const milkDeliveries = fdmSchema.table(
  "milk_deliveries",
  {
    l_id_milkdelivery: text().primaryKey(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("l_id_milkdelivery_idx").on(table.l_id_milkdelivery)],
)

export type milkDeliveriesTypeSelect = typeof milkDeliveries.$inferSelect
export type milkDeliveriesTypeInsert = typeof milkDeliveries.$inferInsert

export const milkDelivering = fdmSchema.table(
  "milk_delivering",
  {
    l_id_milktank: text()
      .notNull()
      .references(() => milkTanks.l_id_milktank),
    l_id_milkdelivery: text()
      .notNull()
      .references(() => milkDeliveries.l_id_milkdelivery),
    l_milkdelivery_date: timestamp({ withTimezone: true }),
    l_milkdelivery_amount: numericCasted(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.l_id_milktank, table.l_id_milkdelivery] })],
)

export type milkDeliveringTypeSelect = typeof milkDelivering.$inferSelect
export type milkDeliveringTypeInsert = typeof milkDelivering.$inferInsert

export const milkSampling = fdmSchema.table(
  "milk_sampling",
  {
    l_id_milkdelivery: text()
      .notNull()
      .references(() => milkDeliveries.l_id_milkdelivery),
    l_id_milkanalysis: text()
      .notNull()
      .references(() => milkAnalyses.l_id_milkanalysis),
    l_milksampling_date: timestamp({ withTimezone: true }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.l_id_milkdelivery, table.l_id_milkanalysis] })],
)

export type milkSamplingTypeSelect = typeof milkSampling.$inferSelect
export type milkSamplingTypeInsert = typeof milkSampling.$inferInsert

export const milkAnalyses = fdmSchema.table(
  "milk_analyses",
  {
    l_id_milkanalysis: text().primaryKey(),
    l_milk_fat: numericCasted(),
    l_milk_protein: numericCasted(),
    l_milk_lactose: numericCasted(),
    l_milk_urea: numericCasted(),
    l_milk_scc: numericCasted(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("l_id_milkanalysis_idx").on(table.l_id_milkanalysis)],
)

export type milkAnalysesTypeSelect = typeof milkAnalyses.$inferSelect
export type milkAnalysesTypeInsert = typeof milkAnalyses.$inferInsert

// Manure
export const manurePits = fdmSchema.table(
  "manure_pits",
  {
    b_id_manurepit: text().primaryKey(),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    b_manurepit_name: text(),
    b_pit_area: numericCasted(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("b_id_manurepit_idx").on(table.b_id_manurepit)],
)

export type manurePitsTypeSelect = typeof manurePits.$inferSelect
export type manurePitsTypeInsert = typeof manurePits.$inferInsert

export const herdExcreting = fdmSchema.table(
  "herd_excreting",
  {
    l_id_excreting: text().primaryKey(),
    l_id_herd: text()
      .notNull()
      .references(() => herds.l_id_herd),
    b_id_manurepit: text()
      .notNull()
      .references(() => manurePits.b_id_manurepit),
    l_excreting_start: timestamp({ withTimezone: true }),
    l_excreting_end: timestamp({ withTimezone: true }),
    l_excreting_amount: numericCasted(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("l_id_excreting_idx").on(table.l_id_excreting)],
)

export type herdExcretingTypeSelect = typeof herdExcreting.$inferSelect
export type herdExcretingTypeInsert = typeof herdExcreting.$inferInsert

export const manureDeliveries = fdmSchema.table(
  "manure_deliveries",
  {
    p_id_delivery: text().primaryKey(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("p_id_delivery_idx").on(table.p_id_delivery)],
)

export type manureDeliveriesTypeSelect = typeof manureDeliveries.$inferSelect
export type manureDeliveriesTypeInsert = typeof manureDeliveries.$inferInsert

export const manureDisposing = fdmSchema.table(
  "manure_disposing",
  {
    b_id_manurepit: text()
      .notNull()
      .references(() => manurePits.b_id_manurepit),
    p_id_delivery: text()
      .notNull()
      .references(() => manureDeliveries.p_id_delivery),
    p_disposing_date: timestamp({ withTimezone: true }),
    p_disposing_amount: numericCasted(), // kg
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.b_id_manurepit, table.p_id_delivery] })],
)

export type manureDisposingTypeSelect = typeof manureDisposing.$inferSelect
export type manureDisposingTypeInsert = typeof manureDisposing.$inferInsert

export const manureSampling = fdmSchema.table(
  "manure_sampling",
  {
    p_id_delivery: text()
      .notNull()
      .references(() => manureDeliveries.p_id_delivery),
    p_id_analysis: text()
      .notNull()
      .references(() => manureAnalyses.p_id_analysis),
    p_sampling_date: timestamp({ withTimezone: true }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.p_id_delivery, table.p_id_analysis] })],
)

export type manureSamplingTypeSelect = typeof manureSampling.$inferSelect
export type manureSamplingTypeInsert = typeof manureSampling.$inferInsert

export const manureAnalyses = fdmSchema.table(
  "manure_analyses",
  {
    p_id_analysis: text().primaryKey(),
    p_n_rt: numericCasted(),
    p_p_rt: numericCasted(),
    p_dm: numericCasted(),
    p_om: numericCasted(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("p_id_analysis_idx").on(table.p_id_analysis)],
)

export type manureAnalysesTypeSelect = typeof manureAnalyses.$inferSelect
export type manureAnalysesTypeInsert = typeof manureAnalyses.$inferInsert

// Feed
export const feedBatches = fdmSchema.table(
  "feed_batches",
  {
    f_id_batch: text().primaryKey(),
    b_id_farm: text()
      .notNull()
      .references(() => farms.b_id_farm),
    f_batch_name: text(),
    f_id_catalogue: text()
      .notNull()
      .references(() => feedsCatalogue.f_id_catalogue),
    f_batch_origin: feedOriginEnum(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("f_id_batch_idx").on(table.f_id_batch)],
)

export type feedBatchesTypeSelect = typeof feedBatches.$inferSelect
export type feedBatchesTypeInsert = typeof feedBatches.$inferInsert

export const feedSampling = fdmSchema.table(
  "feed_sampling",
  {
    f_id_batch: text()
      .notNull()
      .references(() => feedBatches.f_id_batch),
    f_id_feed_analysis: text()
      .notNull()
      .references(() => feedAnalyses.f_id_feed_analysis),
    f_sampling_date: timestamp({ withTimezone: true }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.f_id_batch, table.f_id_feed_analysis] })],
)

export type feedSamplingTypeSelect = typeof feedSampling.$inferSelect
export type feedSamplingTypeInsert = typeof feedSampling.$inferInsert

export const feedAnalyses = fdmSchema.table(
  "feed_analyses",
  {
    f_id_feed_analysis: text().primaryKey(),
    f_dm: numericCasted(),
    f_cp: numericCasted(),
    f_vem: numericCasted(),
    f_oeb: numericCasted(),
    f_ndf: numericCasted(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("f_id_feed_analysis_idx").on(table.f_id_feed_analysis)],
)

export type feedAnalysesTypeSelect = typeof feedAnalyses.$inferSelect
export type feedAnalysesTypeInsert = typeof feedAnalyses.$inferInsert

export const herdFeeding = fdmSchema.table(
  "herd_feeding",
  {
    f_id_batch: text()
      .notNull()
      .references(() => feedBatches.f_id_batch),
    l_id_herd: text()
      .notNull()
      .references(() => herds.l_id_herd),
    f_feeding_start: timestamp({ withTimezone: true }).notNull(),
    f_feeding_end: timestamp({ withTimezone: true }),
    f_amount: numericCasted(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    primaryKey({
      columns: [table.f_id_batch, table.l_id_herd, table.f_feeding_start],
    }),
  ],
)

export type herdFeedingTypeSelect = typeof herdFeeding.$inferSelect
export type herdFeedingTypeInsert = typeof herdFeeding.$inferInsert

export const animalFeeding = fdmSchema.table(
  "animal_feeding",
  {
    l_id_animal: text()
      .notNull()
      .references(() => animals.l_id_animal),
    f_id_batch: text()
      .notNull()
      .references(() => feedBatches.f_id_batch),
    f_feeding_start: timestamp({ withTimezone: true }).notNull(),
    f_feeding_end: timestamp({ withTimezone: true }),
    f_amount: numericCasted(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    primaryKey({
      columns: [table.l_id_animal, table.f_id_batch, table.f_feeding_start],
    }),
  ],
)

export type animalFeedingTypeSelect = typeof animalFeeding.$inferSelect
export type animalFeedingTypeInsert = typeof animalFeeding.$inferInsert

// Grazing
export const herdGrazing = fdmSchema.table(
  "herd_grazing",
  {
    l_id_grazing: text().primaryKey(),
    b_id: text().references(() => fields.b_id),
    l_id_herd: text()
      .notNull()
      .references(() => herds.l_id_herd),
    l_grazing_start: timestamp({ withTimezone: true }).notNull(),
    l_grazing_end: timestamp({ withTimezone: true }),
    l_grazing_hours: numericCasted(), // hours per day
    // Grazed part of the field without a known location; only set when there is no zone
    l_grazing_area: numericCasted(), // ha
    // Grazed part of the field as a geometry within the field. Stored as MultiPolygon; null means
    // the whole field, or the part given by l_grazing_area
    l_grazing_geometry_zone: geometry("l_grazing_geometry_zone", {
      type: "MultiPolygon",
    }),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("l_id_grazing_idx").on(table.l_id_grazing),
    index("herd_grazing_l_id_herd_idx").on(table.l_id_herd),
    index("herd_grazing_zone_idx").using("gist", table.l_grazing_geometry_zone),
  ],
)

export type herdGrazingTypeSelect = typeof herdGrazing.$inferSelect
export type herdGrazingTypeInsert = typeof herdGrazing.$inferInsert

// ─── Crop protection ──────────────────────────────────────────────────────────
//
// The catalogue tables are filled from fdm-data only; its types describe the source, unit and
// meaning of each value. Calendar dates are stored without a time zone.

/**
 * Crop protection products and basic substances. A product that leaves the source keeps its row, so
 * the applications that use it stay complete.
 */
export const cropProtectionCatalogue = fdmSchema.table(
  "cropprotection_catalogue",
  {
    g_id_catalogue: text().primaryKey(), // e.g. "ctgb_14709"
    g_source: text().$type<CatalogueCropProtectionName>().notNull(),
    g_name: text().notNull(),
    g_auth_number: text(), // Not unique; null for basic substances
    g_auth_type: text().notNull(), // e.g. "Regulier", "Vrijstelling", "Basisstof"
    g_outcome_types: text().array().notNull(),
    g_auth_start: date({ mode: "string" }), // First day of the authorisation
    g_auth_expiry: date({ mode: "string" }), // Last day of the authorisation; null = no end
    g_auth_use_up_end: date({ mode: "string" }), // Last day on which stocks may be used
    g_organic: boolean(), // null = not clear in the regulation, not "no"
    g_label_url: text(),
    g_label_start: date({ mode: "string" }), // Start of the current label
    hash: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("g_id_catalogue_idx").on(table.g_id_catalogue)],
)

export type cropProtectionCatalogueTypeSelect = typeof cropProtectionCatalogue.$inferSelect
export type cropProtectionCatalogueTypeInsert = typeof cropProtectionCatalogue.$inferInsert

/**
 * Active substances of a product. A product can have the same substance twice, so product and
 * substance together are not unique.
 */
export const cropProtectionCatalogueSubstances = fdmSchema.table(
  "cropprotection_catalogue_substances",
  {
    g_id_product_substance: text().primaryKey(),
    g_id_catalogue: text()
      .notNull()
      .references(() => cropProtectionCatalogue.g_id_catalogue, { onDelete: "restrict" }),
    g_id_substance: text().notNull(),
    g_substance_name: text().notNull(),
    g_substance_cas: text(),
    g_substance_content: numericCasted(), // in g_substance_content_unit
    g_substance_content_text: text(), // The content when it is not one number, such as a range
    g_substance_content_unit: text(),
    g_substance_priority_hazardous: boolean(), // null = not known, not "no"
    g_substance_organic: boolean(), // null = not clear in the regulation, not "no"
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("g_id_product_substance_idx").on(table.g_id_product_substance),
    index("cropprotection_catalogue_substances_g_id_catalogue_idx").on(table.g_id_catalogue),
  ],
)

export type cropProtectionCatalogueSubstancesTypeSelect =
  typeof cropProtectionCatalogueSubstances.$inferSelect
export type cropProtectionCatalogueSubstancesTypeInsert =
  typeof cropProtectionCatalogueSubstances.$inferInsert

/**
 * Each crop on the labels once. The name alone is not unique: "Appel" is a fruit crop and also a tree
 * in a nursery.
 */
export const cropProtectionLabelCrops = fdmSchema.table(
  "cropprotection_label_crops",
  {
    g_id_label_crop: text().primaryKey(), // Hash of the name and the groups
    g_label_crop_name: text().notNull(),
    g_label_crop_groups: text().array().notNull(), // From large to small
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("g_id_label_crop_idx").on(table.g_id_label_crop)],
)

export type cropProtectionLabelCropsTypeSelect = typeof cropProtectionLabelCrops.$inferSelect
export type cropProtectionLabelCropsTypeInsert = typeof cropProtectionLabelCrops.$inferInsert

/** Each pest, disease, weed or other target on the labels once. */
export const cropProtectionLabelTargets = fdmSchema.table(
  "cropprotection_label_targets",
  {
    g_id_label_target: text().primaryKey(), // Hash of the name and the EPPO code
    g_label_target_name: text().notNull(),
    g_label_target_eppo: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("g_id_label_target_idx").on(table.g_id_label_target)],
)

export type cropProtectionLabelTargetsTypeSelect = typeof cropProtectionLabelTargets.$inferSelect
export type cropProtectionLabelTargetsTypeInsert = typeof cropProtectionLabelTargets.$inferInsert

/** The lists of crops of the uses. Uses with the same crops share one list, which never changes. */
export const cropProtectionCatalogueUseCrops = fdmSchema.table(
  "cropprotection_catalogue_use_crops",
  {
    g_id_use_crops: text().primaryKey(), // Hash of the list
    g_id_label_crops: text().array().notNull(), // g_id_label_crop values
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("g_id_use_crops_idx").on(table.g_id_use_crops)],
)

export type cropProtectionCatalogueUseCropsTypeSelect =
  typeof cropProtectionCatalogueUseCrops.$inferSelect
export type cropProtectionCatalogueUseCropsTypeInsert =
  typeof cropProtectionCatalogueUseCrops.$inferInsert

/** The lists of targets of the uses. Uses with the same targets share one list, which never changes. */
export const cropProtectionCatalogueUseTargets = fdmSchema.table(
  "cropprotection_catalogue_use_targets",
  {
    g_id_use_targets: text().primaryKey(), // Hash of the list
    g_id_label_targets: text().array().notNull(), // g_id_label_target values
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("g_id_use_targets_idx").on(table.g_id_use_targets)],
)

export type cropProtectionCatalogueUseTargetsTypeSelect =
  typeof cropProtectionCatalogueUseTargets.$inferSelect
export type cropProtectionCatalogueUseTargetsTypeInsert =
  typeof cropProtectionCatalogueUseTargets.$inferInsert

/**
 * The legal uses of a product, one row per version. When a use changes, the old version is closed and
 * a new one is added, so an application keeps pointing to the use as it was on its date.
 */
export const cropProtectionCatalogueUses = fdmSchema.table(
  "cropprotection_catalogue_uses",
  {
    g_id_use: text().primaryKey(),
    g_id_catalogue: text()
      .notNull()
      .references(() => cropProtectionCatalogue.g_id_catalogue, { onDelete: "restrict" }),
    g_use_key: text().notNull(), // The same for all versions of a use
    g_id_use_crops: text()
      .notNull()
      .references(() => cropProtectionCatalogueUseCrops.g_id_use_crops, { onDelete: "restrict" }),
    g_id_use_targets: text()
      .notNull()
      .references(() => cropProtectionCatalogueUseTargets.g_id_use_targets, {
        onDelete: "restrict",
      }),
    g_use_crop_purpose: text().$type<CropProtectionUsePurpose>(), // null = the normal crop
    g_use_bbch_min: integer(), // BBCH growth stage, 0-99
    g_use_bbch_max: integer(), // BBCH growth stage, 0-99; can be lower than the minimum
    g_use_months: integer().array(), // 1-12, in order of the season
    g_use_dose_max: numericCasted(), // in g_use_dose_unit, per application
    g_use_dose_unit: text(),
    g_use_applications_max_cultivation: integer(), // per crop cycle
    g_use_applications_max_12_months: integer(), // per 12 months
    g_use_dose_max_season: numericCasted(), // in g_use_dose_max_season_unit
    g_use_dose_max_season_unit: text(),
    g_use_interval_min: integer(), // days
    g_use_water_min: numericCasted(), // L / ha
    g_use_water_max: numericCasted(), // L / ha
    g_use_pre_harvest_interval: integer(), // days
    g_use_remarks: text(),
    g_use_substance_max: numericCasted(), // kg active substance / ha per 12 months
    g_use_valid_from: date({ mode: "string" }).notNull(), // First day of this version
    g_use_valid_to: date({ mode: "string" }), // Last day of this version; null = current version
    hash: text(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("g_id_use_idx").on(table.g_id_use),
    // At most one current version per use
    uniqueIndex("cropprotection_catalogue_uses_current_idx")
      .on(table.g_use_key)
      .where(sql`${table.g_use_valid_to} IS NULL`),
    index("cropprotection_catalogue_uses_g_id_catalogue_idx").on(table.g_id_catalogue),
    index("cropprotection_catalogue_uses_g_id_use_crops_idx").on(table.g_id_use_crops),
  ],
)

export type cropProtectionCatalogueUsesTypeSelect = typeof cropProtectionCatalogueUses.$inferSelect
export type cropProtectionCatalogueUsesTypeInsert = typeof cropProtectionCatalogueUses.$inferInsert

/** Restrictions on the label of a use, such as a ban in groundwater protection areas. */
export const cropProtectionCatalogueUseRestrictions = fdmSchema.table(
  "cropprotection_catalogue_use_restrictions",
  {
    g_id_use_restriction: text().primaryKey(),
    g_id_use: text()
      .notNull()
      .references(() => cropProtectionCatalogueUses.g_id_use, { onDelete: "restrict" }),
    g_use_restriction_category: text().notNull(),
    g_use_restriction_location: text().notNull(),
    g_use_restriction_type: text().$type<CatalogueCropProtectionUseRestriction["type"]>().notNull(), // "ban" (always all year) | "condition"
    g_use_restriction_start: text(), // First day in each year (MM-DD)
    g_use_restriction_end: text(), // Last day in each year (MM-DD), also "02-29"
    g_use_restriction_sentence: text().notNull(),
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("g_id_use_restriction_idx").on(table.g_id_use_restriction),
    index("cropprotection_catalogue_use_restrictions_g_id_use_idx").on(table.g_id_use),
  ],
)

export type cropProtectionCatalogueUseRestrictionsTypeSelect =
  typeof cropProtectionCatalogueUseRestrictions.$inferSelect
export type cropProtectionCatalogueUseRestrictionsTypeInsert =
  typeof cropProtectionCatalogueUseRestrictions.$inferInsert

/** The date and version of the source data that is in the catalogue tables. */
export const cropProtectionCatalogueSyncing = fdmSchema.table(
  "cropprotection_catalogue_syncing",
  {
    g_source: text().$type<CatalogueCropProtectionName>().primaryKey(),
    g_source_date: date({ mode: "string" }).notNull(), // Day on which the source was downloaded
    g_source_version: integer().notNull(), // Version of the content in fdm-data
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("g_source_idx").on(table.g_source)],
)

export type cropProtectionCatalogueSyncingTypeSelect =
  typeof cropProtectionCatalogueSyncing.$inferSelect
export type cropProtectionCatalogueSyncingTypeInsert =
  typeof cropProtectionCatalogueSyncing.$inferInsert

/**
 * Links between the cultivations of FDM and the crops on the labels. A cultivation can have several
 * links.
 */
export const cropProtectionCrops = fdmSchema.table(
  "cropprotection_crops",
  {
    g_id_crop_link: text().primaryKey(),
    b_lu_catalogue: text()
      .notNull()
      .references(() => cultivationsCatalogue.b_lu_catalogue, { onDelete: "restrict" }),
    g_crop_label_term: text(), // null = no label has the crop
    g_crop_label_group: text(), // Group in which the term has the right meaning
    g_crop_label_purpose: text().$type<CropProtectionCropPurpose>(), // null = the normal crop
    g_crop_eppo: text(),
    g_crop_checked: boolean().notNull(), // Whether a person has checked the link
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("g_id_crop_link_idx").on(table.g_id_crop_link),
    unique("cropprotection_crops_link_unique")
      .on(
        table.b_lu_catalogue,
        table.g_crop_label_term,
        table.g_crop_label_group,
        table.g_crop_label_purpose,
      )
      .nullsNotDistinct(),
  ],
)

export type cropProtectionCropsTypeSelect = typeof cropProtectionCrops.$inferSelect
export type cropProtectionCropsTypeInsert = typeof cropProtectionCrops.$inferInsert

/** Public rules on crop protection in the zones around drinking water wells. */
export const cropProtectionAreaRules = fdmSchema.table(
  "cropprotection_area_rules",
  {
    g_id_rule: text().primaryKey(),
    g_rule_source: text().notNull(), // "national" or the code of the province
    g_area_type: text().$type<CropProtectionAreaType>().notNull(),
    g_rule_type: text().$type<CropProtectionAreaRuleItem["g_rule_type"]>().notNull(),
    // g_id_substance values; null with "ban_substances" = all priority hazardous substances
    g_rule_substances: text().array(),
    g_rule_url: text().notNull(),
    g_rule_valid_from: date({ mode: "string" }).notNull(),
    g_rule_valid_to: date({ mode: "string" }), // null = still applies
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex("g_id_rule_idx").on(table.g_id_rule)],
)

export type cropProtectionAreaRulesTypeSelect = typeof cropProtectionAreaRules.$inferSelect
export type cropProtectionAreaRulesTypeInsert = typeof cropProtectionAreaRules.$inferInsert

/**
 * Applications of crop protection products: one row per field and product. The rows of one pass have
 * the same `g_app_pass`, for a treatment of several fields and for a tank mix. Without an area and a
 * zone, the whole field was treated.
 *
 * The contents follow the Annex of Implementing Regulation (EU) 2023/564 on the records of
 * professional users.
 */
export const cropProtectionApplying = fdmSchema.table(
  "cropprotection_applying",
  {
    g_app_id: text().primaryKey(),
    g_app_pass: text().notNull(),
    b_id: text()
      .notNull()
      .references(() => fields.b_id, { onDelete: "restrict" }),
    // The current crop on the field, or the next one for a treatment before sowing or planting
    b_lu: text()
      .notNull()
      .references(() => cultivations.b_lu, { onDelete: "restrict" }),
    g_id_catalogue: text()
      .notNull()
      .references(() => cropProtectionCatalogue.g_id_catalogue, { onDelete: "restrict" }),
    // Version of the use on the label; null = the use is not on the label in FDM
    g_id_use: text().references(() => cropProtectionCatalogueUses.g_id_use, {
      onDelete: "restrict",
    }),
    g_app_date: timestamp({ withTimezone: true }).notNull(),
    g_app_start: time({ precision: 0 }), // Local start time, for labels that limit the time of day
    g_app_dose: numericCasted(), // in g_app_dose_unit
    g_app_dose_unit: text(),
    g_app_water: numericCasted(), // L / ha
    // Treated part of the field without a known location; only set when there is no zone
    g_app_area: numericCasted(), // ha
    // Treated part of the field as a geometry within the field. Stored as MultiPolygon; null means
    // the whole field, or the part given by g_app_area
    g_app_geometry_zone: geometry("g_app_geometry_zone", { type: "MultiPolygon" }),
    g_app_bbch: integer(), // BBCH growth stage of the crop, 0-99
    g_app_target: text().array(), // Names of the targets, as on the label
    g_app_target_note: text(), // Targets that are not on the label
    created: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("g_app_id_idx").on(table.g_app_id),
    index("cropprotection_applying_b_id_date_idx").on(table.b_id, table.g_app_date),
    index("cropprotection_applying_b_lu_idx").on(table.b_lu),
    index("cropprotection_applying_g_id_catalogue_idx").on(table.g_id_catalogue),
    index("cropprotection_applying_g_id_use_idx").on(table.g_id_use),
    index("cropprotection_applying_g_app_pass_idx").on(table.g_app_pass),
    index("cropprotection_applying_zone_idx").using("gist", table.g_app_geometry_zone),
    check(
      "cropprotection_applying_area_or_zone",
      sql`${table.g_app_area} IS NULL OR ${table.g_app_geometry_zone} IS NULL`,
    ),
  ],
)

export type cropProtectionApplyingTypeSelect = typeof cropProtectionApplying.$inferSelect
export type cropProtectionApplyingTypeInsert = typeof cropProtectionApplying.$inferInsert
