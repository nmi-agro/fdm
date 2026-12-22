import type * as schema from "./db/schema"

/**
 * A level setting of controlled drainage: from this date on, the outlet level is set to
 * `b_drain_level`, until the next setting or the end of the drainage.
 */
export interface DrainageLevel {
  b_id_drain_level: schema.drainageLevelSettingTypeSelect["b_id_drain_level"]
  b_id_drain: schema.drainageLevelSettingTypeSelect["b_id_drain"]
  /** Date from which the level applies. */
  b_drain_level_date: schema.drainageLevelSettingTypeSelect["b_drain_level_date"]
  /** Outlet level, in cm below the surface. */
  b_drain_level: schema.drainageLevelSettingTypeSelect["b_drain_level"]
  created: schema.drainageLevelSettingTypeSelect["created"]
  updated: schema.drainageLevelSettingTypeSelect["updated"]
}

/** A flushing of the drains, to remove silt and iron ochre. */
export interface DrainageFlushing {
  b_id_drain_flushing: schema.drainageFlushingTypeSelect["b_id_drain_flushing"]
  b_id_drain: schema.drainageFlushingTypeSelect["b_id_drain"]
  b_drain_flushing_date: schema.drainageFlushingTypeSelect["b_drain_flushing_date"]
  created: schema.drainageFlushingTypeSelect["created"]
  updated: schema.drainageFlushingTypeSelect["updated"]
}

/** The drainage of a field during a period, with its construction, level settings and flushings. */
export interface Drainage {
  b_id_drain: schema.drainagesTypeSelect["b_id_drain"]
  b_id: schema.drainageInstallingTypeSelect["b_id"]
  b_drain_type: schema.DrainageType
  /** Depth of the drains, in cm below the surface. */
  b_drain_depth: schema.drainagesTypeSelect["b_drain_depth"]
  /** Distance between the drains, in m. */
  b_drain_spacing: schema.drainagesTypeSelect["b_drain_spacing"]
  b_drain_envelope: schema.DrainageEnvelope | null
  b_drain_layout: schema.DrainageLayout | null
  /** Diameter of the drain pipes, in mm. */
  b_drain_diameter: schema.drainagesTypeSelect["b_drain_diameter"]
  /** Slope of the drains, in mm per m. */
  b_drain_slope: schema.drainagesTypeSelect["b_drain_slope"]
  /** Whether the drainage was installed with a KOMO quality mark; `null` when unknown. */
  b_drain_komo: schema.drainagesTypeSelect["b_drain_komo"]
  /** Date the drainage was installed; `null` when it is present since an unknown date. */
  b_drain_start: schema.drainageInstallingTypeSelect["b_drain_start"]
  /**
   * Last day of the drainage (inclusive, Europe/Amsterdam); `null` while it is in use. A date on
   * 1 January is returned as the end of 31 December of the previous year.
   */
  b_drain_end: schema.drainageRemovingTypeSelect["b_drain_end"]
  /** Level settings, oldest first. */
  levels: DrainageLevel[]
  /** Flushings, newest first. */
  flushings: DrainageFlushing[]
  created: schema.drainagesTypeSelect["created"]
  updated: schema.drainagesTypeSelect["updated"]
}

/** The construction of a drainage. Every property is optional; `null` means unknown. */
export interface DrainageProperties {
  b_drain_depth?: number | null
  b_drain_spacing?: number | null
  b_drain_envelope?: schema.DrainageEnvelope | null
  b_drain_layout?: schema.DrainageLayout | null
  b_drain_diameter?: number | null
  b_drain_slope?: number | null
  b_drain_komo?: boolean | null
}

/**
 * Whether a field lies in an area with onderbemaling (a pump keeps the water level below the
 * surrounding target level) from `b_subpolder_date` on, until the next status of the field.
 */
export interface SubpolderStatus {
  b_id_subpolder: schema.fieldSubpolderSettingTypeSelect["b_id_subpolder"]
  b_id: schema.fieldSubpolderSettingTypeSelect["b_id"]
  b_subpolder: schema.fieldSubpolderSettingTypeSelect["b_subpolder"]
  b_subpolder_date: schema.fieldSubpolderSettingTypeSelect["b_subpolder_date"]
  created: schema.fieldSubpolderSettingTypeSelect["created"]
  updated: schema.fieldSubpolderSettingTypeSelect["updated"]
}
