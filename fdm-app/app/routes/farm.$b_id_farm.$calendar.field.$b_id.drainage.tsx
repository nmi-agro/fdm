import type { Drainage } from "@nmi-agro/fdm-core"
import {
  addDrainage,
  addDrainageFlushing,
  addDrainageLevel,
  addSubpolderStatus,
  checkPermission,
  DrainageRuleError,
  fdmSchema,
  getDrainages,
  getDrainagesForFarm,
  getField,
  getFields,
  getSubpolderStatuses,
  hasLevelControl,
  removeDrainage,
  removeDrainageFlushing,
  removeDrainageLevel,
  removeSubpolderStatus,
  replaceDrainage,
  updateDrainage,
  updateDrainageFlushing,
  updateDrainageLevel,
  updateSubpolderStatus,
} from "@nmi-agro/fdm-core"
import { format, isValid } from "date-fns"
import { ChevronDown, Droplets, Plus } from "lucide-react"
import { useState } from "react"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  useFetcher,
  useLoaderData,
  useParams,
} from "react-router"
import { dataWithSuccess, dataWithWarning } from "remix-toast"
import { z } from "zod"
import type { OtherField } from "~/components/blocks/drainage/other-fields"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { DrainageCard } from "~/components/blocks/drainage/drainage-card"
import { DrainageFlushings } from "~/components/blocks/drainage/drainage-flushings"
import { DrainageFormDialog } from "~/components/blocks/drainage/drainage-form"
import { DrainageLevels } from "~/components/blocks/drainage/drainage-levels"
import { type DrainageOptions, optionLabel, UNKNOWN } from "~/components/blocks/drainage/format"
import { SubpolderCard } from "~/components/blocks/drainage/subpolder-card"
import { FieldNotAvailableForYear } from "~/components/blocks/field/not-available-for-year"
import { Button } from "~/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { getSession } from "~/lib/auth.server"
import { getContextualDate, getTimeframe } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { getDrainageOptions } from "~/lib/drainage-options.server"
import { periodForUnknownStart, UNKNOWN_START_NOT_FIRST } from "~/lib/drainage-rules"
import {
  handleActionError,
  handleLoaderError,
  isDrainageFieldConflict,
  needsDrainageStartDate,
  isToastResponse,
} from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { getFieldAvailability } from "~/lib/field-availability"
import { extractFormValuesFromFormData, formText } from "~/lib/form"

export const handle: HelpHandle = { help: "drainage" }

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => {
  const fieldName = loaderData?.field?.b_name ?? "Perceel"
  return [
    { title: `${fieldName} | Drainage | ${clientConfig.name}` },
    {
      name: "description",
      content: `Drainage, peil, doorspuiten en onderbemaling van ${fieldName}.`,
    },
  ]
}

/** The calendar year of the page; the current year when all years are selected. */
function getYear(calendar: string | undefined): number {
  const year = Number(calendar)
  return Number.isInteger(year) ? year : new Date().getFullYear()
}

/** Whether a drainage is present at some time in a calendar year. */
function isPresentInYear(drainage: Drainage, year: number): boolean {
  const start = new Date(year, 0, 1)
  const end = new Date(year + 1, 0, 1)
  return (
    (!drainage.b_drainage_start || new Date(drainage.b_drainage_start) < end) &&
    (!drainage.b_drainage_end || new Date(drainage.b_drainage_end) >= start)
  )
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  try {
    const b_id = params.b_id
    const b_id_farm = params.b_id_farm
    if (!b_id_farm || !b_id) {
      throw data("Farm ID and field ID are required", { status: 400 })
    }

    const session = await getSession(request)
    const timeframe = getTimeframe(params)
    const field = await getField(fdm, session.principal_id, b_id)
    if (!field) {
      throw data("Field is not found", { status: 404 })
    }

    const fieldAvailability = getFieldAvailability(field, timeframe)
    if (fieldAvailability) {
      return { field, fieldAvailability, calendar: params.calendar ?? "" }
    }

    // The whole history, so the page can show earlier drainages and the level at 1 January
    const [drainages, subpolderStatuses, fieldWritePermission, farmFields, farmDrainages] =
      await Promise.all([
        getDrainages(fdm, session.principal_id, b_id),
        getSubpolderStatuses(fdm, session.principal_id, b_id),
        checkPermission(
          fdm,
          "field",
          "write",
          b_id,
          session.principal_id,
          "routes/farm.$b_id_farm.$calendar.field.$b_id.drainage",
          false,
        ),
        // The other fields of the year, which a new record can also be saved for
        getFields(fdm, session.principal_id, b_id_farm, timeframe),
        getDrainagesForFarm(fdm, session.principal_id, b_id_farm, timeframe),
      ])

    const year = getYear(params.calendar)
    // getDrainages returns the newest first, so the first one present in the year is the latest
    const current = drainages.find((drainage) => isPresentInYear(drainage, year)) ?? null
    const earlier = drainages.filter(
      (drainage) =>
        drainage !== current &&
        drainage.b_drainage_end !== null &&
        new Date(drainage.b_drainage_end) < new Date(year + 1, 0, 1),
    )

    const options = getDrainageOptions()

    const otherFields: OtherField[] = farmFields
      .filter((other) => other.b_id !== b_id)
      .map((other) => {
        const present = farmDrainages
          .get(other.b_id)
          ?.find((drainage) => isPresentInYear(drainage, year))
        return {
          b_id: other.b_id,
          b_name: other.b_name ?? "Naamloos perceel",
          drainage: present ? optionLabel(options.types, present.b_drainage_type) : null,
        }
      })
      .sort((a, b) => a.b_name.localeCompare(b.b_name, "nl"))

    return {
      field,
      fieldAvailability: null,
      calendar: params.calendar ?? "",
      year,
      current,
      earlier,
      hasRecords: drainages.length > 0,
      subpolderStatuses,
      options,
      otherFields,
      defaultDate: format(getContextualDate(params.calendar, 1, 1), "yyyy-MM-dd"),
      defaultEndDate: format(getContextualDate(params.calendar, 12, 31), "yyyy-MM-dd"),
      fieldWritePermission,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/**
 * The drainage page of a field: the drainage in the selected year with its level settings and
 * flushings, earlier drainages, and the onderbemaling status. Without a record, it asks whether
 * the field is drained.
 */
export default function FieldDrainagePage() {
  const loaderData = useLoaderData<typeof loader>()
  const { b_id_farm, b_id } = useParams()
  const [adding, setAdding] = useState(false)

  if (loaderData.fieldAvailability) {
    return (
      <FieldNotAvailableForYear
        availability={loaderData.fieldAvailability}
        calendar={loaderData.calendar}
        b_name={loaderData.field.b_name}
        b_start={loaderData.field.b_start}
        b_end={loaderData.field.b_end}
        settingsHref={`/farm/${b_id_farm}/${loaderData.calendar}/field/${b_id}/settings`}
      />
    )
  }

  const {
    year,
    current,
    earlier,
    subpolderStatuses,
    options,
    otherFields,
    defaultDate,
    defaultEndDate,
    fieldWritePermission: canWrite,
  } = loaderData
  const levelControl =
    current !== null &&
    options.types.some((option) => option.value === current.b_drainage_type && option.levelControl)
  const drained = current !== null && current.b_drainage_type !== "none"
  // A new drainage can follow one that ended during the year
  const canAddAfterCurrent = canWrite && current?.b_drainage_end

  return (
    <div className="space-y-6">
      {/* The field title above is the page title; the drainage in the main column, onderbemaling
          of the field beside it */}
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {canAddAfterCurrent && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-4">
              <p className="text-muted-foreground text-sm">
                De drainage is buiten gebruik. Ligt er daarna een nieuw systeem?
              </p>
              <Button size="sm" onClick={() => setAdding(true)}>
                <Plus aria-hidden />
                <span>Drainage toevoegen</span>
              </Button>
            </div>
          )}
          {current === null ? (
            <UnknownDrainage
              year={year}
              hasRecords={loaderData.hasRecords}
              canWrite={canWrite}
              onAdd={() => setAdding(true)}
            />
          ) : (
            <>
              <DrainageCard
                drainage={current}
                options={options}
                canWrite={canWrite}
                defaultDate={defaultDate}
                defaultEndDate={defaultEndDate}
              />
              {levelControl && (
                <DrainageLevels
                  drainage={current}
                  year={year}
                  canWrite={canWrite}
                  defaultDate={defaultDate}
                />
              )}
              {drained && (
                <DrainageFlushings
                  drainage={current}
                  canWrite={canWrite}
                  defaultDate={defaultDate}
                />
              )}
            </>
          )}
          {earlier.length > 0 && (
            <EarlierDrainages
              drainages={earlier}
              year={year}
              options={options}
              canWrite={canWrite}
              defaultDate={defaultDate}
              defaultEndDate={defaultEndDate}
            />
          )}
        </div>
        <SubpolderCard
          statuses={subpolderStatuses}
          year={year}
          canWrite={canWrite}
          // A status usually holds for the whole year
          defaultDate={`${year}-01-01`}
          otherFields={otherFields}
        />
      </div>

      <DrainageFormDialog
        open={adding}
        onOpenChange={setAdding}
        mode="add"
        options={options}
        defaultStart={defaultDate}
        otherFields={otherFields}
      />
    </div>
  )
}

function UnknownDrainage({
  year,
  hasRecords,
  canWrite,
  onAdd,
}: {
  year: number
  hasRecords: boolean
  canWrite: boolean
  onAdd: () => void
}) {
  const fetcher = useFetcher()
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Droplets aria-hidden />
        </EmptyMedia>
        <EmptyTitle>Drainage onbekend</EmptyTitle>
        <EmptyDescription>
          <span>
            {hasRecords
              ? `Voor ${year} is nog niet bekend of dit perceel gedraineerd is.`
              : "Het is nog niet bekend of dit perceel gedraineerd is."}
          </span>{" "}
          <span>Drainage bepaalt mee welke bodemmaatregelen bij het perceel passen.</span>
        </EmptyDescription>
      </EmptyHeader>
      {canWrite && (
        <EmptyContent className="flex-row justify-center gap-2">
          <Button onClick={onAdd}>
            <Plus aria-hidden />
            <span>Drainage toevoegen</span>
          </Button>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="add-none" />
            <Button type="submit" variant="outline" disabled={fetcher.state !== "idle"}>
              Geen drainage
            </Button>
          </fetcher.Form>
        </EmptyContent>
      )}
    </Empty>
  )
}

function EarlierDrainages({
  drainages,
  year,
  options,
  canWrite,
  defaultDate,
  defaultEndDate,
}: {
  drainages: Drainage[]
  year: number
  options: DrainageOptions
  canWrite: boolean
  defaultDate: string
  defaultEndDate: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="space-y-4">
      <CollapsibleTrigger className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm font-medium">
        <ChevronDown
          className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
        <span>Eerdere drainage</span>
        <span className="tabular-nums">{`(${drainages.length})`}</span>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-4">
        {drainages.map((drainage) => (
          <div key={drainage.b_id_drainage} className="space-y-4">
            <DrainageCard
              drainage={drainage}
              options={options}
              canWrite={canWrite}
              defaultDate={defaultDate}
              defaultEndDate={defaultEndDate}
              showLastFlushing
            />
            {/* Its level settings and flushings stay correctable, for example after a replacement in
                the same year */}
            {options.types.some(
              (option) => option.value === drainage.b_drainage_type && option.levelControl,
            ) &&
              drainage.levels.length > 0 && (
                <DrainageLevels
                  drainage={drainage}
                  year={year}
                  canWrite={canWrite}
                  defaultDate={defaultDate}
                />
              )}
            {drainage.flushings.length > 0 && (
              <DrainageFlushings
                drainage={drainage}
                canWrite={canWrite}
                defaultDate={defaultDate}
              />
            )}
          </div>
        ))}
      </CollapsibleContent>
    </Collapsible>
  )
}

// ─── Action ───────────────────────────────────────────────────────────────────

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Kies een geldige datum.")
  // A day that doesn't exist, such as 30 February, would otherwise move to the next month
  .refine((value) => {
    const date = toDate(value)
    return isValid(date) && format(date, "yyyy-MM-dd") === value
  }, "Kies een geldige datum.")

/** An empty or missing value as `null`. */
function emptyToNull(value: unknown): unknown {
  return value === undefined || value === "" || value === UNKNOWN ? null : value
}

const optionalDate = z.preprocess(emptyToNull, dateSchema.nullable())
const optionalPositive = z.preprocess(
  emptyToNull,
  z.coerce.number<string | number>().positive("Vul een getal groter dan 0 in.").nullable(),
)
/** The codes of an option list, as the tuple `z.enum` takes. */
function codes<T extends string>(options: readonly { value: T }[]): [T, ...T[]] {
  return options.map((option) => option.value) as [T, ...T[]]
}

const drainageType = z.enum(codes(fdmSchema.drainageTypeOptions), {
  error: "Kies een type drainage.",
})

/** The properties of a drainage as the form sends them; a hidden or empty field is unknown. */
const PropertiesSchema = z.object({
  b_drainage_depth: optionalPositive,
  b_drainage_spacing: optionalPositive,
  b_drainage_envelope: z.preprocess(
    emptyToNull,
    z.enum(codes(fdmSchema.drainageEnvelopeOptions)).nullable(),
  ),
  b_drainage_layout: z.preprocess(
    emptyToNull,
    z.enum(codes(fdmSchema.drainageLayoutOptions)).nullable(),
  ),
  b_drainage_diameter: optionalPositive,
  b_drainage_slope: optionalPositive,
  b_drainage_komo: z.preprocess(emptyToNull, z.boolean().nullable()),
})
type DrainagePropertyValues = z.infer<typeof PropertiesSchema>

const DrainageFormSchema = PropertiesSchema.extend({
  b_drainage_type: drainageType,
  b_drainage_start: optionalDate,
})

function toDate(value: string): Date
function toDate(value: string | null): Date | null
function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(value)
}

/** The properties to save: none for `none`, as the data model requires. */
function propertiesFor(
  type: fdmSchema.DrainageType,
  values: DrainagePropertyValues,
): DrainagePropertyValues {
  if (type !== "none") return values
  return {
    b_drainage_depth: null,
    b_drainage_spacing: null,
    b_drainage_envelope: null,
    b_drainage_layout: null,
    b_drainage_diameter: null,
    b_drainage_slope: null,
    b_drainage_komo: null,
  }
}

type Transaction = Parameters<Parameters<typeof fdm.transaction>[0]>[0]

/**
 * The period of a new drainage: from the given start, or, when the start is left empty, as
 * `periodForUnknownStart` decides; refused when the field had an earlier drainage.
 */
async function periodFor(
  tx: Transaction | typeof fdm,
  principal_id: string,
  b_id: string,
  type: fdmSchema.DrainageType,
  start: string | null,
  year: number,
): Promise<{ b_drainage_start: Date | null; b_drainage_end?: Date | null }> {
  if (start !== null) return { b_drainage_start: toDate(start) }
  const period = periodForUnknownStart(await getDrainages(tx, principal_id, b_id), year, type)
  if (period === "occupied") {
    // The same refusal as fdm-core gives for an overlap, so a bulk add skips the field
    throw new DrainageRuleError("The field already has a drainage in this period")
  }
  if (!period) {
    throw new DrainageRuleError(`${UNKNOWN_START_NOT_FIRST} date; give the start date`)
  }
  return period
}

/** "1 perceel" or "3 percelen". */
function fieldsLabel(count: number): string {
  return count === 1 ? "1 perceel" : `${count} percelen`
}

/**
 * Saves a record for the field and for the chosen other fields in one transaction. An other field
 * that already has such a record there is skipped, and so is this field when `ownMaySkip` is set
 * (a selection on the fields list, where every field counts the same); any other error rolls back
 * every field. The
 * conflict checks of fdm-core throw before they write, so the transaction stays usable.
 */
async function saveForFields(
  b_id: string,
  others: string[],
  save: (tx: Transaction, b_id: string) => Promise<unknown>,
  ownMaySkip = false,
): Promise<{ ownSaved: boolean; added: number; skipped: number; needsDate: number }> {
  let ownSaved = false
  let added = 0
  let needsDate = 0
  await fdm.transaction(async (tx) => {
    for (const field of [b_id, ...others]) {
      try {
        await save(tx, field)
        if (field === b_id) ownSaved = true
        else added++
      } catch (error) {
        if (!isDrainageFieldConflict(error) || (field === b_id && !ownMaySkip)) throw error
        if (needsDrainageStartDate(error)) needsDate++
      }
    }
  })
  return {
    ownSaved,
    added,
    skipped: others.length + 1 - added - (ownSaved ? 1 : 0),
    needsDate,
  }
}

/** "Overgeslagen: …" for the fields a drainage was not added to, by reason. */
function skippedMessage(skipped: number, needsDate: number): string {
  const reasons = []
  if (skipped > needsDate) {
    reasons.push(`${fieldsLabel(skipped - needsDate)} met al drainage in deze periode`)
  }
  if (needsDate > 0) {
    reasons.push(`${fieldsLabel(needsDate)} met eerdere drainage, waarvoor de datum nodig is`)
  }
  return `Overgeslagen: ${reasons.join(" en ")}.`
}

export async function action({ request, params }: ActionFunctionArgs) {
  try {
    const b_id = params.b_id
    if (!b_id) {
      throw data("Field ID is required", { status: 400 })
    }
    const session = await getSession(request)
    const principal_id = session.principal_id
    const year = getYear(params.calendar)
    const formData = await request.formData()
    const intent = formText(formData, "intent")
    // Returned on success, so the dialog that sent the form knows it was saved and can close
    const submission = formText(formData, "submission")
    const parse = <T extends z.ZodType>(schema: T) =>
      extractFormValuesFromFormData(formData, schema)
    // The other fields of the farm the record is also saved for; others are ignored
    const otherFieldIds = async (): Promise<string[]> => {
      const chosen = new Set(formData.getAll("b_ids").map(String))
      chosen.delete(b_id)
      if (chosen.size === 0 || !params.b_id_farm) return []
      const fields = await getFields(fdm, principal_id, params.b_id_farm)
      return fields.filter((field) => chosen.has(field.b_id)).map((field) => field.b_id)
    }

    switch (intent) {
      case "add": {
        const values = await parse(DrainageFormSchema)
        const { b_drainage_type, b_drainage_start, ...properties } = values
        // Sent from the fields list: the selected fields, of which this is just the first
        const selection = formText(formData, "scope") === "selection"
        const { ownSaved, added, skipped, needsDate } = await saveForFields(
          b_id,
          await otherFieldIds(),
          async (tx, field) =>
            addDrainage(tx, principal_id, field, b_drainage_type, {
              ...propertiesFor(b_drainage_type, properties),
              ...(await periodFor(
                tx,
                principal_id,
                field,
                b_drainage_type,
                b_drainage_start,
                year,
              )),
            }),
          selection,
        )
        if (selection) {
          const total = added + (ownSaved ? 1 : 0)
          if (total === 0) {
            // Nothing saved: the dialog stays open, so another date can be tried
            const warning =
              skipped > 1
                ? `Geen drainage toegevoegd. ${skippedMessage(skipped, needsDate)}`
                : needsDate === 1
                  ? "Dit perceel had al eerder drainage. Vul in vanaf wanneer deze drainage er ligt."
                  : "Dit perceel heeft in die periode al drainage."
            return dataWithWarning({ warning }, warning, { status: 400 })
          }
          const saved = `Drainage is toegevoegd aan ${fieldsLabel(total)}.`
          return skipped > 0
            ? dataWithWarning({ submission }, `${saved} ${skippedMessage(skipped, needsDate)}`)
            : dataWithSuccess({ submission }, { message: saved })
        }
        const saved = `Drainage is toegevoegd${added > 0 ? `, ook voor ${fieldsLabel(added)}` : ""}.`
        if (skipped > 0) {
          return dataWithWarning({ submission }, `${saved} ${skippedMessage(skipped, needsDate)}`)
        }
        return dataWithSuccess(
          { submission },
          {
            message: hasLevelControl(b_drainage_type) ? `${saved} Stel nu het peil in.` : saved,
          },
        )
      }
      case "add-none": {
        await addDrainage(
          fdm,
          principal_id,
          b_id,
          "none",
          await periodFor(fdm, principal_id, b_id, "none", null, year),
        )
        return dataWithSuccess({ submission }, { message: "Vastgelegd: geen drainage." })
      }
      case "update": {
        const values = await parse(DrainageFormSchema.extend({ b_id_drainage: z.string().min(1) }))
        const { b_id_drainage, b_drainage_type, b_drainage_start, ...properties } = values
        await updateDrainage(fdm, principal_id, b_id_drainage, {
          ...propertiesFor(b_drainage_type, properties),
          b_drainage_type,
          b_drainage_start: toDate(b_drainage_start),
        })
        return dataWithSuccess({ submission }, { message: "Drainage is bijgewerkt." })
      }
      case "replace": {
        const values = await parse(
          DrainageFormSchema.extend({
            b_id_drainage: z.string().min(1),
            b_drainage_start: dateSchema,
          }),
        )
        const { b_id_drainage, b_drainage_type, b_drainage_start, ...properties } = values
        await replaceDrainage(
          fdm,
          principal_id,
          b_id_drainage,
          b_drainage_type,
          toDate(b_drainage_start),
          propertiesFor(b_drainage_type, properties),
        )
        return dataWithSuccess({ submission }, { message: "Drainage is vervangen." })
      }
      case "end": {
        const values = await parse(
          z.object({ b_id_drainage: z.string().min(1), b_drainage_end: dateSchema }),
        )
        await updateDrainage(fdm, principal_id, values.b_id_drainage, {
          b_drainage_end: toDate(values.b_drainage_end),
        })
        return dataWithSuccess({ submission }, { message: "Drainage is buiten gebruik gesteld." })
      }
      case "reopen": {
        const values = await parse(z.object({ b_id_drainage: z.string().min(1) }))
        await updateDrainage(fdm, principal_id, values.b_id_drainage, { b_drainage_end: null })
        return dataWithSuccess({ submission }, { message: "Drainage is weer in gebruik." })
      }
      case "delete": {
        const values = await parse(z.object({ b_id_drainage: z.string().min(1) }))
        await removeDrainage(fdm, principal_id, values.b_id_drainage)
        return dataWithSuccess({ submission }, { message: "Drainage is verwijderd." })
      }
      case "level-add":
      case "level-update": {
        const LevelSchema = z.object({
          b_drainage_level_date: dateSchema,
          b_drainage_level: z.coerce
            .number<string | number>()
            .min(0, "Het peil kan niet boven maaiveld liggen."),
        })
        if (intent === "level-add") {
          const values = await parse(LevelSchema.extend({ b_id_drainage: z.string().min(1) }))
          await addDrainageLevel(
            fdm,
            principal_id,
            values.b_id_drainage,
            toDate(values.b_drainage_level_date),
            values.b_drainage_level,
          )
          return dataWithSuccess({ submission }, { message: "Peil is ingesteld." })
        }
        const values = await parse(LevelSchema.extend({ b_id_drainage_level: z.string().min(1) }))
        await updateDrainageLevel(fdm, principal_id, values.b_id_drainage_level, {
          b_drainage_level_date: toDate(values.b_drainage_level_date),
          b_drainage_level: values.b_drainage_level,
        })
        return dataWithSuccess({ submission }, { message: "Peil is bijgewerkt." })
      }
      case "level-delete": {
        const values = await parse(z.object({ b_id_drainage_level: z.string().min(1) }))
        await removeDrainageLevel(fdm, principal_id, values.b_id_drainage_level)
        return dataWithSuccess({ submission }, { message: "Peil is verwijderd." })
      }
      case "flushing-add": {
        const values = await parse(
          z.object({ b_id_drainage: z.string().min(1), b_drainage_flushing_date: dateSchema }),
        )
        await addDrainageFlushing(
          fdm,
          principal_id,
          values.b_id_drainage,
          toDate(values.b_drainage_flushing_date),
        )
        return dataWithSuccess({ submission }, { message: "Doorspuiten is vastgelegd." })
      }
      case "flushing-update": {
        const values = await parse(
          z.object({
            b_id_drainage_flushing: z.string().min(1),
            b_drainage_flushing_date: dateSchema,
          }),
        )
        await updateDrainageFlushing(fdm, principal_id, values.b_id_drainage_flushing, {
          b_drainage_flushing_date: toDate(values.b_drainage_flushing_date),
        })
        return dataWithSuccess({ submission }, { message: "Doorspuiten is bijgewerkt." })
      }
      case "flushing-delete": {
        const values = await parse(z.object({ b_id_drainage_flushing: z.string().min(1) }))
        await removeDrainageFlushing(fdm, principal_id, values.b_id_drainage_flushing)
        return dataWithSuccess({ submission }, { message: "Doorspuiten is verwijderd." })
      }
      case "subpolder-add":
      case "subpolder-update": {
        const StatusSchema = z.object({
          b_subpolder: z.boolean({ error: "Kies Ja of Nee." }),
          b_subpolder_date: dateSchema,
        })
        if (intent === "subpolder-add") {
          const values = await parse(StatusSchema)
          const { added, skipped } = await saveForFields(b_id, await otherFieldIds(), (tx, field) =>
            addSubpolderStatus(
              tx,
              principal_id,
              field,
              values.b_subpolder,
              toDate(values.b_subpolder_date),
            ),
          )
          const saved = `Onderbemaling is vastgelegd${added > 0 ? `, ook voor ${fieldsLabel(added)}` : ""}.`
          if (skipped > 0) {
            return dataWithWarning(
              { submission },
              `${saved} Overgeslagen: ${fieldsLabel(skipped)} met al een status op deze datum.`,
            )
          }
          return dataWithSuccess({ submission }, { message: saved })
        }
        const values = await parse(StatusSchema.extend({ b_id_subpolder: z.string().min(1) }))
        await updateSubpolderStatus(fdm, principal_id, values.b_id_subpolder, {
          b_subpolder: values.b_subpolder,
          b_subpolder_date: toDate(values.b_subpolder_date),
        })
        return dataWithSuccess({ submission }, { message: "Onderbemaling is bijgewerkt." })
      }
      case "subpolder-delete": {
        const values = await parse(z.object({ b_id_subpolder: z.string().min(1) }))
        await removeSubpolderStatus(fdm, principal_id, values.b_id_subpolder)
        return dataWithSuccess({ submission }, { message: "Onderbemaling is verwijderd." })
      }
      default:
        throw data("Ongeldige actie", { status: 400 })
    }
  } catch (error) {
    if (isToastResponse(error)) return error
    return handleActionError(error)
  }
}
