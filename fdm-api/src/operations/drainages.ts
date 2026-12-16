import type * as core from "@nmi-agro/fdm-core"
import { z } from "@hono/zod-openapi"
import {
  codeEnum,
  DRAINAGE_ENVELOPES,
  DRAINAGE_LAYOUTS,
  DRAINAGE_TYPES,
  describeCodes,
} from "../codes"
import { ApiError } from "../error"
import {
  DrainageFlushingIdSchema,
  DrainageIdSchema,
  DrainageLevelIdSchema,
  FarmIdSchema,
  FieldIdSchema,
  SubpolderStatusIdSchema,
} from "../fields"
import { assertFarmSizeSupported, type LimitServices } from "../limits"
import {
  DateStringSchema,
  parseTimeframeQuery,
  serializeDate,
  TimeframeQuerySchema,
} from "../schemas"
import { DELETED, DeletedSchema } from "./common"
import { defineOperation, type OperationContext } from "./types"

/** Defines the drainage and onderbemaling data access functions required by the operations. */
export interface DrainageServices extends LimitServices {
  /** Lists the drainages of a field. */
  getDrainages: typeof core.getDrainages
  /** Lists the drainages of all fields of a farm, grouped by field. */
  getDrainagesForFarm: typeof core.getDrainagesForFarm
  /** Returns a single drainage with its level settings and flushings. */
  getDrainage: typeof core.getDrainage
  /** Adds a drainage to a field. */
  addDrainage: typeof core.addDrainage
  /** Corrects a drainage, or sets or clears its end date. */
  updateDrainage: typeof core.updateDrainage
  /** Ends a drainage and adds the drainage that replaces it. */
  replaceDrainage: typeof core.replaceDrainage
  /** Permanently deletes a drainage with its level settings and flushings. */
  removeDrainage: typeof core.removeDrainage
  /** Returns a single level setting. */
  getDrainageLevel: typeof core.getDrainageLevel
  /** Adds a level setting to controlled drainage. */
  addDrainageLevel: typeof core.addDrainageLevel
  /** Corrects a level setting. */
  updateDrainageLevel: typeof core.updateDrainageLevel
  /** Permanently deletes a level setting. */
  removeDrainageLevel: typeof core.removeDrainageLevel
  /** Returns a single flushing. */
  getDrainageFlushing: typeof core.getDrainageFlushing
  /** Records a flushing of the drains. */
  addDrainageFlushing: typeof core.addDrainageFlushing
  /** Corrects the date of a flushing. */
  updateDrainageFlushing: typeof core.updateDrainageFlushing
  /** Permanently deletes a flushing. */
  removeDrainageFlushing: typeof core.removeDrainageFlushing
  /** Lists the onderbemaling statuses of a field. */
  getSubpolderStatuses: typeof core.getSubpolderStatuses
  /** Returns a single onderbemaling status. */
  getSubpolderStatus: typeof core.getSubpolderStatus
  /** Records the onderbemaling status of a field from a date on. */
  addSubpolderStatus: typeof core.addSubpolderStatus
  /** Corrects an onderbemaling status. */
  updateSubpolderStatus: typeof core.updateSubpolderStatus
  /** Permanently deletes an onderbemaling status. */
  removeSubpolderStatus: typeof core.removeSubpolderStatus
}

// ─── Schemas ──────────────────────────────────────────────────────────────────

const END_DATE_DESCRIPTION =
  "Last day the drainage is present (inclusive, Europe/Amsterdam), in YYYY-MM-DD format. A date on 1 January is returned as 31 December of the previous year."

/** Property schemas of a drainage, without modifiers, so requests and responses describe them alike. */
const drainageProperties = {
  b_drainage_depth: {
    schema: z.number().positive(),
    description: "Depth of the drains, in cm below the surface. Greater than 0.",
  },
  b_drainage_spacing: {
    schema: z.number().positive(),
    description: "Distance between the drains, in m. Greater than 0.",
  },
  b_drainage_envelope: {
    schema: codeEnum(DRAINAGE_ENVELOPES),
    description: describeCodes(
      "Envelope around the drain pipes, which keeps soil particles and iron ochre out. Not for mole drains.",
      DRAINAGE_ENVELOPES,
    ),
  },
  b_drainage_layout: {
    schema: codeEnum(DRAINAGE_LAYOUTS),
    description: describeCodes("Layout of the drainage system.", DRAINAGE_LAYOUTS),
  },
  b_drainage_diameter: {
    schema: z.number().positive(),
    description: "Diameter of the drain pipes, in mm (usually 60 or 80). Not for mole drains.",
  },
  b_drainage_slope: {
    schema: z.number().positive(),
    description: "Slope of the drains, in mm per m (usually 1 to 3).",
  },
  b_drainage_komo: {
    schema: z.boolean(),
    description:
      "Whether the drainage was installed with a KOMO quality mark. Not for mole drains.",
  },
} as const

type DrainagePropertyKey = keyof typeof drainageProperties

/** Builds the property shape, with `null` meaning unknown; `optional` for request bodies. */
function drainagePropertyShape<Optional extends boolean>(optional: Optional) {
  return Object.fromEntries(
    Object.entries(drainageProperties).map(([key, { schema, description }]) => {
      const nullable = schema.nullable()
      return [
        key,
        (optional ? nullable.optional() : nullable).describe(
          `${description} \`null\` when unknown.`,
        ),
      ]
    }),
  ) as {
    [K in DrainagePropertyKey]: Optional extends true
      ? z.ZodOptional<z.ZodNullable<(typeof drainageProperties)[K]["schema"]>>
      : z.ZodNullable<(typeof drainageProperties)[K]["schema"]>
  }
}

const DrainageTypeSchema = codeEnum(DRAINAGE_TYPES)
const DRAINAGE_TYPE_DESCRIPTION = describeCodes(
  "Type of drainage. `none` records that the field has no drainage, which is different from unknown (no drainage recorded). `none` has no properties, level settings or flushings; `mole` has no envelope, diameter or KOMO mark.",
  DRAINAGE_TYPES,
)

/** A level setting of controlled drainage. */
export const DrainageLevelSchema = z
  .object({
    b_id_drainage_level: DrainageLevelIdSchema,
    b_id_drainage: DrainageIdSchema,
    b_drainage_level_date: DateStringSchema.describe(
      "Date from which the level applies, until the next setting or the end of the drainage, in YYYY-MM-DD format.",
    ),
    b_drainage_level: z.number().describe("Outlet level, in cm below the surface."),
  })
  .describe("A level setting of controlled drainage: the outlet level from a date on.")
  .openapi("DrainageLevel")

/** A flushing of the drains. */
export const DrainageFlushingSchema = z
  .object({
    b_id_drainage_flushing: DrainageFlushingIdSchema,
    b_id_drainage: DrainageIdSchema,
    b_drainage_flushing_date: DateStringSchema.describe(
      "Date the drains were flushed, in YYYY-MM-DD format.",
    ),
  })
  .describe("A flushing of the drains, to remove silt and iron ochre.")
  .openapi("DrainageFlushing")

/** The drainage of a field during a period. */
export const DrainageSchema = z
  .object({
    b_id_drainage: DrainageIdSchema,
    b_id: FieldIdSchema.describe("Unique identifier of the field the drainage lies in."),
    b_drainage_type: DrainageTypeSchema.describe(DRAINAGE_TYPE_DESCRIPTION),
    ...drainagePropertyShape(false),
    b_drainage_start: DateStringSchema.nullable().describe(
      "Date the drainage was installed, in YYYY-MM-DD format. `null` when it is present since an unknown date.",
    ),
    b_drainage_end: DateStringSchema.nullable().describe(
      `${END_DATE_DESCRIPTION} \`null\` while the drainage is present.`,
    ),
    levels: z
      .array(DrainageLevelSchema)
      .describe(
        "Level settings, oldest first. In a list with a timeframe: the settings within it plus the last one before its start, so the level at its start is known. Only controlled drainage has level settings.",
      ),
    flushings: z
      .array(DrainageFlushingSchema)
      .describe("All flushings of the drains, newest first."),
  })
  .openapi("Drainage")

/** Request body for adding a drainage to a field. */
export const CreateDrainageBodySchema = z
  .object({
    b_drainage_type: DrainageTypeSchema.describe(DRAINAGE_TYPE_DESCRIPTION),
    ...drainagePropertyShape(true),
    b_drainage_start: DateStringSchema.nullable()
      .optional()
      .describe(
        "Date the drainage was installed, in YYYY-MM-DD format. Leave out or `null` when unknown.",
      ),
    b_drainage_end: DateStringSchema.nullable()
      .optional()
      .describe(`${END_DATE_DESCRIPTION} Leave out or \`null\` while the drainage is present.`),
  })
  .openapi("CreateDrainage")

/**
 * Request body for correcting a drainage. Only supplied fields are changed; `null` clears a value.
 */
export const UpdateDrainageBodySchema = z
  .object({
    b_drainage_type: DrainageTypeSchema.optional().describe(
      `${DRAINAGE_TYPE_DESCRIPTION} To record a change of system, replace the drainage instead.`,
    ),
    ...drainagePropertyShape(true),
    b_drainage_start: DateStringSchema.nullable()
      .optional()
      .describe("Date the drainage was installed, in YYYY-MM-DD format. `null` when unknown."),
    b_drainage_end: DateStringSchema.nullable()
      .optional()
      .describe(`${END_DATE_DESCRIPTION} \`null\` reopens an ended drainage.`),
  })
  .openapi("UpdateDrainage")

/** Request body for replacing a drainage. */
export const ReplaceDrainageBodySchema = z
  .object({
    b_drainage_type: DrainageTypeSchema.describe(DRAINAGE_TYPE_DESCRIPTION),
    ...drainagePropertyShape(true),
    b_drainage_start: DateStringSchema.describe(
      "Date the new drainage starts, in YYYY-MM-DD format. The replaced drainage ends the day before.",
    ),
    b_drainage_end: DateStringSchema.nullable()
      .optional()
      .describe(`${END_DATE_DESCRIPTION} Leave out or \`null\` while the drainage is present.`),
  })
  .openapi("ReplaceDrainage")

/** Request body for adding a level setting. */
export const CreateDrainageLevelBodySchema = z
  .object({
    b_drainage_level_date: DateStringSchema.describe(
      "Date from which the level applies, in YYYY-MM-DD format. Within the period of the drainage; at most one setting per day.",
    ),
    b_drainage_level: z
      .number()
      .min(0)
      .describe(
        "Outlet level, in cm below the surface. At least 0 and at most the drain depth, when known.",
      ),
  })
  .openapi("CreateDrainageLevel")

/** Request body for correcting a level setting. Only supplied fields are changed. */
export const UpdateDrainageLevelBodySchema = z
  .object({
    b_drainage_level_date: DateStringSchema.optional().describe(
      "Date from which the level applies, in YYYY-MM-DD format.",
    ),
    b_drainage_level: z
      .number()
      .min(0)
      .optional()
      .describe("Outlet level, in cm below the surface."),
  })
  .openapi("UpdateDrainageLevel")

/** Request body for recording a flushing. */
export const CreateDrainageFlushingBodySchema = z
  .object({
    b_drainage_flushing_date: DateStringSchema.describe(
      "Date the drains were flushed, in YYYY-MM-DD format. Within the period of the drainage.",
    ),
  })
  .openapi("CreateDrainageFlushing")

/** Request body for correcting a flushing. */
export const UpdateDrainageFlushingBodySchema = z
  .object({
    b_drainage_flushing_date: DateStringSchema.optional().describe(
      "Date the drains were flushed, in YYYY-MM-DD format.",
    ),
  })
  .openapi("UpdateDrainageFlushing")

/** An onderbemaling status of a field. */
export const SubpolderStatusSchema = z
  .object({
    b_id_subpolder: SubpolderStatusIdSchema,
    b_id: FieldIdSchema.describe("Unique identifier of the field."),
    b_subpolder: z
      .boolean()
      .describe(
        "Whether the field lies in an area with onderbemaling (a pump keeps the surface water below the surrounding target level) from `b_subpolder_date` on, until the next status of the field.",
      ),
    b_subpolder_date: DateStringSchema.describe(
      "Date from which the status holds, in YYYY-MM-DD format.",
    ),
  })
  .openapi("SubpolderStatus")

/** Request body for recording an onderbemaling status. */
export const CreateSubpolderStatusBodySchema = z
  .object({
    b_subpolder: z
      .boolean()
      .describe("Whether the field lies in an area with onderbemaling from this date on."),
    b_subpolder_date: DateStringSchema.describe(
      "Date from which the status holds, in YYYY-MM-DD format. At most one status per day.",
    ),
  })
  .openapi("CreateSubpolderStatus")

/** Request body for correcting an onderbemaling status. Only supplied fields are changed. */
export const UpdateSubpolderStatusBodySchema = z
  .object({
    b_subpolder: z
      .boolean()
      .optional()
      .describe("Whether the field lies in an area with onderbemaling from this date on."),
    b_subpolder_date: DateStringSchema.optional().describe(
      "Date from which the status holds, in YYYY-MM-DD format.",
    ),
  })
  .openapi("UpdateSubpolderStatus")

/** Path parameters that identify a field. */
export const DrainageFieldParamsSchema = z.object({ b_id: FieldIdSchema })

/** Path parameters that identify a farm. */
export const DrainageFarmParamsSchema = z.object({ b_id_farm: FarmIdSchema })

/** Path parameters that identify a drainage. */
export const DrainageParamsSchema = z.object({ b_id_drainage: DrainageIdSchema })

/** Path parameters that identify a level setting. */
export const DrainageLevelParamsSchema = z.object({ b_id_drainage_level: DrainageLevelIdSchema })

/** Path parameters that identify a flushing. */
export const DrainageFlushingParamsSchema = z.object({
  b_id_drainage_flushing: DrainageFlushingIdSchema,
})

/** Path parameters that identify an onderbemaling status. */
export const SubpolderStatusParamsSchema = z.object({ b_id_subpolder: SubpolderStatusIdSchema })

// ─── Serialisation and parsing ────────────────────────────────────────────────

function serialiseLevel(level: core.DrainageLevel): z.infer<typeof DrainageLevelSchema> {
  return {
    b_id_drainage_level: level.b_id_drainage_level,
    b_id_drainage: level.b_id_drainage,
    b_drainage_level_date: serializeDate(level.b_drainage_level_date) ?? "",
    b_drainage_level: level.b_drainage_level,
  }
}

function serialiseFlushing(
  flushing: core.DrainageFlushing,
): z.infer<typeof DrainageFlushingSchema> {
  return {
    b_id_drainage_flushing: flushing.b_id_drainage_flushing,
    b_id_drainage: flushing.b_id_drainage,
    b_drainage_flushing_date: serializeDate(flushing.b_drainage_flushing_date) ?? "",
  }
}

function serialiseDrainage(drainage: core.Drainage): z.infer<typeof DrainageSchema> {
  return {
    b_id_drainage: drainage.b_id_drainage,
    b_id: drainage.b_id,
    b_drainage_type: drainage.b_drainage_type,
    b_drainage_depth: drainage.b_drainage_depth,
    b_drainage_spacing: drainage.b_drainage_spacing,
    b_drainage_envelope: drainage.b_drainage_envelope,
    b_drainage_layout: drainage.b_drainage_layout,
    b_drainage_diameter: drainage.b_drainage_diameter,
    b_drainage_slope: drainage.b_drainage_slope,
    b_drainage_komo: drainage.b_drainage_komo,
    b_drainage_start: serializeDate(drainage.b_drainage_start),
    b_drainage_end: serializeDate(drainage.b_drainage_end),
    levels: drainage.levels.map(serialiseLevel),
    flushings: drainage.flushings.map(serialiseFlushing),
  }
}

function serialiseSubpolderStatus(
  status: core.SubpolderStatus,
): z.infer<typeof SubpolderStatusSchema> {
  return {
    b_id_subpolder: status.b_id_subpolder,
    b_id: status.b_id,
    b_subpolder: status.b_subpolder,
    b_subpolder_date: serializeDate(status.b_subpolder_date) ?? "",
  }
}

/** Converts the drainage properties of a request body; leaves out what the body leaves out. */
function parseProperties(body: Partial<Record<DrainagePropertyKey, unknown>>) {
  const properties: core.DrainageProperties = {}
  for (const key of Object.keys(drainageProperties) as DrainagePropertyKey[]) {
    if (body[key] !== undefined) {
      ;(properties as Record<string, unknown>)[key] = body[key]
    }
  }
  return properties
}

/** Converts an optional, nullable date string: `undefined` keeps, `null` clears. */
function parseOptionalDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined
  return value === null ? null : new Date(value)
}

function assertNotEmpty(body: Record<string, unknown>): void {
  if (Object.values(body).every((value) => value === undefined)) {
    throw new ApiError(400, "validation-failed", "At least one field must be provided.")
  }
}

// ─── Drainages ────────────────────────────────────────────────────────────────

/** Lists the drainages of a field, optionally limited to a period. */
export const listFieldDrainages = defineOperation({
  name: "listFieldDrainages",
  kind: "read",
  bucket: "general",
  input: DrainageFieldParamsSchema.extend(TimeframeQuerySchema.shape),
  output: z.array(DrainageSchema),
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id, ...timeframe },
  ) => {
    const drainages = await services.getDrainages(
      fdm,
      principal.effectivePrincipalId,
      b_id,
      parseTimeframeQuery(timeframe),
    )
    return drainages.map(serialiseDrainage)
  },
})

/** Lists the drainages of all fields of a farm, sorted by field and start date. */
export const listFarmDrainages = defineOperation({
  name: "listFarmDrainages",
  kind: "read",
  bucket: "general",
  input: DrainageFarmParamsSchema.extend(TimeframeQuerySchema.shape),
  output: z.array(DrainageSchema),
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_farm, ...timeframe },
  ) => {
    await assertFarmSizeSupported(fdm, services, principal.effectivePrincipalId, b_id_farm)
    const byField = await services.getDrainagesForFarm(
      fdm,
      principal.effectivePrincipalId,
      b_id_farm,
      parseTimeframeQuery(timeframe),
    )
    const items = [...byField.values()].flat().map(serialiseDrainage)
    items.sort(
      (a, b) =>
        a.b_id.localeCompare(b.b_id) ||
        (a.b_drainage_start ?? "").localeCompare(b.b_drainage_start ?? "") ||
        a.b_id_drainage.localeCompare(b.b_id_drainage),
    )
    return items
  },
})

/** Adds a drainage to a field. */
export const createDrainage = defineOperation({
  name: "createDrainage",
  kind: "create",
  bucket: "write",
  input: DrainageFieldParamsSchema.extend(CreateDrainageBodySchema.shape),
  output: DrainageSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id, b_drainage_type, b_drainage_start, b_drainage_end, ...properties },
  ) => {
    const b_id_drainage = await services.addDrainage(
      fdm,
      principal.effectivePrincipalId,
      b_id,
      b_drainage_type as core.fdmSchema.DrainageType,
      {
        ...parseProperties(properties),
        b_drainage_start: parseOptionalDate(b_drainage_start),
        b_drainage_end: parseOptionalDate(b_drainage_end),
      },
    )
    return serialiseDrainage(
      await services.getDrainage(fdm, principal.effectivePrincipalId, b_id_drainage),
    )
  },
})

/** Returns a single drainage with all its level settings and flushings. */
export const getDrainage = defineOperation({
  name: "getDrainage",
  kind: "read",
  bucket: "general",
  input: DrainageParamsSchema,
  output: DrainageSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage },
  ) =>
    serialiseDrainage(
      await services.getDrainage(fdm, principal.effectivePrincipalId, b_id_drainage),
    ),
})

/** Corrects a drainage, or sets or clears its end date. Only supplied fields are changed. */
export const updateDrainage = defineOperation({
  name: "updateDrainage",
  kind: "update",
  bucket: "write",
  input: DrainageParamsSchema.extend(UpdateDrainageBodySchema.shape),
  output: DrainageSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage, ...body },
  ) => {
    assertNotEmpty(body)
    const { b_drainage_type, b_drainage_start, b_drainage_end, ...properties } = body
    await services.updateDrainage(fdm, principal.effectivePrincipalId, b_id_drainage, {
      ...parseProperties(properties),
      b_drainage_type: b_drainage_type as core.fdmSchema.DrainageType | undefined,
      b_drainage_start: parseOptionalDate(b_drainage_start),
      b_drainage_end: parseOptionalDate(b_drainage_end),
    })
    return serialiseDrainage(
      await services.getDrainage(fdm, principal.effectivePrincipalId, b_id_drainage),
    )
  },
})

/**
 * Replaces a drainage, for a change of system: the drainage ends the day before the new one
 * starts, and the new drainage is added. Returns the new drainage.
 */
export const replaceDrainage = defineOperation({
  name: "replaceDrainage",
  kind: "create",
  bucket: "write",
  input: DrainageParamsSchema.extend(ReplaceDrainageBodySchema.shape),
  output: DrainageSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage, b_drainage_type, b_drainage_start, b_drainage_end, ...properties },
  ) => {
    const b_id_new = await services.replaceDrainage(
      fdm,
      principal.effectivePrincipalId,
      b_id_drainage,
      b_drainage_type as core.fdmSchema.DrainageType,
      new Date(b_drainage_start),
      { ...parseProperties(properties), b_drainage_end: parseOptionalDate(b_drainage_end) },
    )
    return serialiseDrainage(
      await services.getDrainage(fdm, principal.effectivePrincipalId, b_id_new),
    )
  },
})

/** Permanently deletes a drainage with its level settings and flushings. */
export const deleteDrainage = defineOperation({
  name: "deleteDrainage",
  kind: "delete",
  bucket: "write",
  input: DrainageParamsSchema,
  output: DeletedSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage },
  ) => {
    await services.removeDrainage(fdm, principal.effectivePrincipalId, b_id_drainage)
    return DELETED
  },
})

// ─── Level settings ───────────────────────────────────────────────────────────

/** Lists all level settings of a drainage, oldest first. */
export const listDrainageLevels = defineOperation({
  name: "listDrainageLevels",
  kind: "read",
  bucket: "general",
  input: DrainageParamsSchema,
  output: z.array(DrainageLevelSchema),
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage },
  ) => {
    const drainage = await services.getDrainage(fdm, principal.effectivePrincipalId, b_id_drainage)
    return drainage.levels.map(serialiseLevel)
  },
})

/** Adds a level setting to controlled drainage. */
export const createDrainageLevel = defineOperation({
  name: "createDrainageLevel",
  kind: "create",
  bucket: "write",
  input: DrainageParamsSchema.extend(CreateDrainageLevelBodySchema.shape),
  output: DrainageLevelSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage, b_drainage_level_date, b_drainage_level },
  ) => {
    const b_id_drainage_level = await services.addDrainageLevel(
      fdm,
      principal.effectivePrincipalId,
      b_id_drainage,
      new Date(b_drainage_level_date),
      b_drainage_level,
    )
    return serialiseLevel(
      await services.getDrainageLevel(fdm, principal.effectivePrincipalId, b_id_drainage_level),
    )
  },
})

/** Corrects a level setting. Only supplied fields are changed. */
export const updateDrainageLevel = defineOperation({
  name: "updateDrainageLevel",
  kind: "update",
  bucket: "write",
  input: DrainageLevelParamsSchema.extend(UpdateDrainageLevelBodySchema.shape),
  output: DrainageLevelSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage_level, ...body },
  ) => {
    assertNotEmpty(body)
    await services.updateDrainageLevel(fdm, principal.effectivePrincipalId, b_id_drainage_level, {
      b_drainage_level_date: body.b_drainage_level_date
        ? new Date(body.b_drainage_level_date)
        : undefined,
      b_drainage_level: body.b_drainage_level,
    })
    return serialiseLevel(
      await services.getDrainageLevel(fdm, principal.effectivePrincipalId, b_id_drainage_level),
    )
  },
})

/** Permanently deletes a level setting. */
export const deleteDrainageLevel = defineOperation({
  name: "deleteDrainageLevel",
  kind: "delete",
  bucket: "write",
  input: DrainageLevelParamsSchema,
  output: DeletedSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage_level },
  ) => {
    await services.removeDrainageLevel(fdm, principal.effectivePrincipalId, b_id_drainage_level)
    return DELETED
  },
})

// ─── Flushings ────────────────────────────────────────────────────────────────

/** Lists all flushings of a drainage, newest first. */
export const listDrainageFlushings = defineOperation({
  name: "listDrainageFlushings",
  kind: "read",
  bucket: "general",
  input: DrainageParamsSchema,
  output: z.array(DrainageFlushingSchema),
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage },
  ) => {
    const drainage = await services.getDrainage(fdm, principal.effectivePrincipalId, b_id_drainage)
    return drainage.flushings.map(serialiseFlushing)
  },
})

/** Records a flushing of the drains. */
export const createDrainageFlushing = defineOperation({
  name: "createDrainageFlushing",
  kind: "create",
  bucket: "write",
  input: DrainageParamsSchema.extend(CreateDrainageFlushingBodySchema.shape),
  output: DrainageFlushingSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage, b_drainage_flushing_date },
  ) => {
    const b_id_drainage_flushing = await services.addDrainageFlushing(
      fdm,
      principal.effectivePrincipalId,
      b_id_drainage,
      new Date(b_drainage_flushing_date),
    )
    return serialiseFlushing(
      await services.getDrainageFlushing(
        fdm,
        principal.effectivePrincipalId,
        b_id_drainage_flushing,
      ),
    )
  },
})

/** Corrects the date of a flushing. */
export const updateDrainageFlushing = defineOperation({
  name: "updateDrainageFlushing",
  kind: "update",
  bucket: "write",
  input: DrainageFlushingParamsSchema.extend(UpdateDrainageFlushingBodySchema.shape),
  output: DrainageFlushingSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage_flushing, ...body },
  ) => {
    assertNotEmpty(body)
    await services.updateDrainageFlushing(
      fdm,
      principal.effectivePrincipalId,
      b_id_drainage_flushing,
      {
        b_drainage_flushing_date: body.b_drainage_flushing_date
          ? new Date(body.b_drainage_flushing_date)
          : undefined,
      },
    )
    return serialiseFlushing(
      await services.getDrainageFlushing(
        fdm,
        principal.effectivePrincipalId,
        b_id_drainage_flushing,
      ),
    )
  },
})

/** Permanently deletes a flushing. */
export const deleteDrainageFlushing = defineOperation({
  name: "deleteDrainageFlushing",
  kind: "delete",
  bucket: "write",
  input: DrainageFlushingParamsSchema,
  output: DeletedSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_drainage_flushing },
  ) => {
    await services.removeDrainageFlushing(
      fdm,
      principal.effectivePrincipalId,
      b_id_drainage_flushing,
    )
    return DELETED
  },
})

// ─── Onderbemaling ────────────────────────────────────────────────────────────

/**
 * Lists the onderbemaling statuses of a field, oldest first. With a timeframe: the statuses within
 * it plus the last one before its start, so the status at its start is known.
 */
export const listSubpolderStatuses = defineOperation({
  name: "listSubpolderStatuses",
  kind: "read",
  bucket: "general",
  input: DrainageFieldParamsSchema.extend(TimeframeQuerySchema.shape),
  output: z.array(SubpolderStatusSchema),
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id, ...timeframe },
  ) => {
    const statuses = await services.getSubpolderStatuses(
      fdm,
      principal.effectivePrincipalId,
      b_id,
      parseTimeframeQuery(timeframe),
    )
    return statuses.map(serialiseSubpolderStatus)
  },
})

/** Records the onderbemaling status of a field from a date on. */
export const createSubpolderStatus = defineOperation({
  name: "createSubpolderStatus",
  kind: "create",
  bucket: "write",
  input: DrainageFieldParamsSchema.extend(CreateSubpolderStatusBodySchema.shape),
  output: SubpolderStatusSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id, b_subpolder, b_subpolder_date },
  ) => {
    const b_id_subpolder = await services.addSubpolderStatus(
      fdm,
      principal.effectivePrincipalId,
      b_id,
      b_subpolder,
      new Date(b_subpolder_date),
    )
    return serialiseSubpolderStatus(
      await services.getSubpolderStatus(fdm, principal.effectivePrincipalId, b_id_subpolder),
    )
  },
})

/** Corrects an onderbemaling status. Only supplied fields are changed. */
export const updateSubpolderStatus = defineOperation({
  name: "updateSubpolderStatus",
  kind: "update",
  bucket: "write",
  input: SubpolderStatusParamsSchema.extend(UpdateSubpolderStatusBodySchema.shape),
  output: SubpolderStatusSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_subpolder, ...body },
  ) => {
    assertNotEmpty(body)
    await services.updateSubpolderStatus(fdm, principal.effectivePrincipalId, b_id_subpolder, {
      b_subpolder: body.b_subpolder,
      b_subpolder_date: body.b_subpolder_date ? new Date(body.b_subpolder_date) : undefined,
    })
    return serialiseSubpolderStatus(
      await services.getSubpolderStatus(fdm, principal.effectivePrincipalId, b_id_subpolder),
    )
  },
})

/** Permanently deletes an onderbemaling status. */
export const deleteSubpolderStatus = defineOperation({
  name: "deleteSubpolderStatus",
  kind: "delete",
  bucket: "write",
  input: SubpolderStatusParamsSchema,
  output: DeletedSchema,
  run: async (
    { fdm, services, principal }: OperationContext<DrainageServices>,
    { b_id_subpolder },
  ) => {
    await services.removeSubpolderStatus(fdm, principal.effectivePrincipalId, b_id_subpolder)
    return DELETED
  },
})
