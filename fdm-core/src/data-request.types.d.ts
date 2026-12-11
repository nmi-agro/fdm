import type { MultiPolygon, Polygon } from "geojson"
import type { ReceivedReport } from "./report-sharing.types"

/**
 * What an organization asks in a data request ("uitvraag"): one report type for one or more
 * years, why, until when, and optionally which farms (the target group). A farm fits when it
 * meets every criterion that is set.
 */
export interface DataRequestDefinition {
  /** Title shown to farms. */
  b_request_title: string
  /** What the organization uses the reports for. */
  b_request_purpose: string
  /** The report type the farms are asked for, e.g. `"fertilizer_plan"`. */
  b_report_type: string
  /** The calendar years of the requested reports, from 2020 up to and including next year. */
  b_request_years: number[]
  /** Reports submitted after this moment are accepted and marked "na de deadline". */
  b_request_deadline?: Date | null
  /** After this moment the organization can no longer open the submitted reports. */
  b_request_access_end?: Date | null
  /** Region: a farm fits when one of its fields in a requested year intersects it (WGS84). */
  b_request_region?: Polygon | MultiPolygon | null
  /** Cultivations (`b_lu_catalogue`): a farm fits when it grows one of them in a requested year. */
  b_request_cultivations?: string[] | null
  /** Crop groups (`b_lu_croprotation`): a farm fits when it grows one of them in a requested year. */
  b_request_croprotations?: string[] | null
  /** Animal species (`l_specie`): a farm fits when it has a herd of one of them in a requested year. */
  b_request_species?: string[] | null
  /**
   * KvK numbers of 8 digits: a farm fits when the KvK number it entered itself
   * (`b_businessid_farm`) is on the list. Spaces and dots are left out, so "1234 5678" counts as
   * "12345678". Only admins of the organization see the list.
   */
  b_request_businessids?: string[] | null
  /**
   * Only the matching fields: the field-level parts of the report hold only the fields that meet
   * the region and crop criteria, instead of all fields of the farm. Needs a region or crop
   * criterion. The farm-level parts still cover the whole farm. Default `false`.
   */
  b_request_matching_fields_only?: boolean
  /**
   * Only through the invitation link: the request is not listed for the farms that fit; a farm
   * that opens the link and fits can take part. Default `false`.
   */
  b_request_link_only?: boolean
}

/**
 * Where a data request stands, derived from its actions. The platform operator approves
 * (`approved`) or rejects (`rejected`) a `pending` request; farms only see approved requests. A
 * rejected request that the organization changes is `pending` again. The organization can end an
 * approved request (`ended`).
 */
export type DataRequestStatus = "pending" | "approved" | "rejected" | "ended"

/**
 * A change to a data request, see `updateDataRequest`. A field that is left out stays as it is.
 * Before approval everything can change; after approval only the title and `b_request_link_only`.
 */
export type DataRequestUpdate = Partial<DataRequestDefinition>

/** A data request. */
export interface DataRequest {
  b_id_request: string
  b_id_organization: string
  b_request_title: string
  b_request_purpose: string
  b_report_type: string
  b_request_years: number[]
  b_request_deadline: Date | null
  b_request_access_end: Date | null
  b_request_region: MultiPolygon | null
  b_request_cultivations: string[] | null
  b_request_croprotations: string[] | null
  b_request_species: string[] | null
  /** The KvK list; `null` for principals that are not an admin of the organization, and for farms. */
  b_request_businessids: string[] | null
  /** Whether the report holds only the fields that meet the region and crop criteria. */
  b_request_matching_fields_only: boolean
  /** Whether farms reach the request only through the invitation link. */
  b_request_link_only: boolean
  b_request_status: DataRequestStatus
  /**
   * Why the platform operator rejected the request, while it is `rejected`; only for members of
   * its organization.
   */
  b_request_rejecting_reason: string | null
  /** When the request was placed. */
  created: Date
}

/** Whether a farm fits the target group of a data request, per criterion that is set. */
export interface DataRequestEligibility {
  /** Whether the farm meets every criterion that is set. */
  fits: boolean
  /** Fields of the farm in the requested years that intersect the region, of all its fields then. */
  region?: { fits: boolean; matchingFields: number; totalFields: number }
  cultivations?: { fits: boolean }
  croprotations?: { fits: boolean }
  species?: { fits: boolean }
  businessids?: { fits: boolean }
}

/** How a farm takes part in a data request. */
export interface DataRequestParticipation {
  b_id_request: string
  b_id_farm: string
  /** Whether the farm takes part now: it joined, did not leave since, and the request did not end. */
  active: boolean
  b_request_joined: Date
  b_request_leaved: Date | null
}

/** The organization that placed a data request, as a farm sees it. */
export interface DataRequestOrganization {
  b_id_organization: string
  name: string
  slug: string
  /** Verified by the platform operator. */
  isVerified: boolean
  /** URL of the logo of the organization, or `null` when it has none. */
  logo: string | null
}

/** A data request as a farm sees it: without the KvK list and the reason of a rejection. */
export interface DataRequestForFarm {
  request: DataRequest
  organization: DataRequestOrganization
  eligibility: DataRequestEligibility
  /** How the farm takes part, or `null` when it never did. */
  participation: DataRequestParticipation | null
  /**
   * When the farm said it does not take part ("Niet deelnemen"), or `null`. The farm can still
   * take part later; the organization does not see it.
   */
  b_request_declined: Date | null
}

/**
 * Who an organization tells about an ended or deleted data request or an ended participation: the
 * farms concerned, each with the e-mail addresses of its owners. Meant for sending messages; the
 * organization does not see the addresses.
 */
export interface DataRequestNotification {
  b_id_request: string
  b_request_title: string
  /** The name of the organization that placed the request. */
  organization_name: string
  farms: {
    b_id_farm: string
    b_name_farm: string | null
    /** The e-mail addresses of the owners of the farm. */
    recipients: string[]
  }[]
}

/** A farm that takes part in a data request, as the organization sees it. */
export interface DataRequestParticipant {
  b_id_farm: string
  b_name_farm: string | null
  participation: DataRequestParticipation
  /** The reports submitted for the request, including withdrawn, replaced and expired ones. */
  submissions: (Pick<
    ReceivedReport,
    | "b_id_sharing"
    | "b_report_year"
    | "b_id_report"
    | "b_report_date"
    | "b_sharing_date"
    | "b_unsharing_reason"
    | "b_unsharing_date"
  > & {
    /** Submitted after the deadline of the request. */
    afterDeadline: boolean
  })[]
}
