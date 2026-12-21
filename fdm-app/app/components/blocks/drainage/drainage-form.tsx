import type { Drainage } from "@nmi-agro/fdm-core"
import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { DateField } from "~/components/blocks/mineralization/date-field"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible"
import { Field, FieldDescription, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { FetcherDialog } from "./dialogs"
import {
  type DrainageOption,
  type DrainageOptions,
  describeDrainagePeriod,
  formatDrainageDate,
  formatDrainageNumber,
  optionLabel,
  shiftDateValue,
  toDateValue,
  UNKNOWN,
} from "./format"
import { type OtherField, OtherFieldsPicker } from "./other-fields"

/** What the form does: add a drainage, correct one, or replace one by a new system. */
export type DrainageFormMode = "add" | "edit" | "replace"

const TITLES: Record<DrainageFormMode, string> = {
  add: "Drainage toevoegen",
  edit: "Drainage bewerken",
  replace: "Drainage vervangen",
}

const DESCRIPTIONS: Record<DrainageFormMode, string> = {
  add: "Alleen het type is verplicht. Laat leeg wat je niet weet.",
  edit: "Herstel een fout in de gegevens.",
  replace:
    "Leg een nieuw systeem vast. De huidige drainage eindigt op de dag voor de nieuwe begint.",
}

/** The numbers of the form that must be greater than 0 when filled in, with their labels. */
const POSITIVE_FIELDS: [name: string, label: string][] = [
  ["b_drain_depth", "Diepte"],
  ["b_drain_spacing", "Drainafstand"],
  ["b_drain_diameter", "Diameter"],
  ["b_drain_slope", "Afschot"],
]

/**
 * Checks the form before it is sent: a type is chosen, the numbers are greater than 0, and a
 * corrected depth is not shallower than a level setting of the drainage, in any year.
 *
 * @param form - The form data.
 * @param levels - The level settings of the drainage that is corrected; none for a new drainage.
 * @returns The message to show, or `null` to send the form.
 */
function validateDrainageForm(form: FormData, levels: Drainage["levels"]): string | null {
  const text = (name: string) => {
    const value = form.get(name)
    return typeof value === "string" ? value.trim() : ""
  }
  if (!text("b_drain_type")) return "Kies een type drainage."
  for (const [name, label] of POSITIVE_FIELDS) {
    const value = text(name)
    if (value !== "" && !(Number(value) > 0)) return `${label} moet groter zijn dan 0.`
  }
  const depthValue = text("b_drain_depth")
  if (depthValue === "") return null
  const depth = Number(depthValue)
  // The levels card shows one year, so name the deepest level that no longer fits
  const deepest = levels
    .filter((level) => level.b_drain_level > depth)
    .sort((a, b) => b.b_drain_level - a.b_drain_level)[0]
  if (!deepest) return null
  return `Op ${formatDrainageDate(deepest.b_drain_level_date)} staat het peil op ${formatDrainageNumber(deepest.b_drain_level)} cm-mv, dieper dan deze diepte. Pas eerst dat peil aan of kies een grotere diepte.`
}

/**
 * The dialog to add, correct or replace the drainage of a field. Only the type is required; the
 * construction details sit in a collapsed group, because most users will not know them. Fields
 * that do not apply to the chosen type are hidden and saved as unknown.
 */
export function DrainageFormDialog({
  open,
  onOpenChange,
  mode,
  drainage,
  options,
  defaultStart,
  otherFields = [],
  forFields,
  action,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: DrainageFormMode
  /** The drainage to correct or replace. */
  drainage?: Drainage
  options: DrainageOptions
  /** Start date for a replacement (`YYYY-MM-DD`). */
  defaultStart: string
  /** The other fields of the farm, which a new drainage can also be added to. */
  otherFields?: OtherField[]
  /**
   * Add the drainage to these fields instead, as chosen on the fields list. They are sent as
   * `b_ids` to `action`, the drainage page of one of them.
   */
  forFields?: { b_id: string; b_name: string }[]
  action?: string
}) {
  // A replacement says what it replaces, so the user need not remember it
  const description =
    mode === "replace" && drainage
      ? `Vervangt: ${optionLabel(options.types, drainage.b_drain_type)}, ${describeDrainagePeriod(drainage).toLowerCase()}. De huidige drainage eindigt op de dag voor de nieuwe begint.`
      : forFields
        ? `${describeFields(forFields)} Een perceel dat in die periode al drainage heeft, wordt overgeslagen; laat je de datum leeg, dan ook een perceel dat eerder drainage had.`
        : DESCRIPTIONS[mode]
  return (
    <FetcherDialog
      open={open}
      onOpenChange={onOpenChange}
      title={TITLES[mode]}
      description={description}
      intent={mode === "add" ? "add" : mode === "edit" ? "update" : "replace"}
      hidden={drainage && mode !== "add" ? { b_id_drain: drainage.b_id_drain } : {}}
      submitLabel={mode === "replace" ? "Vervangen" : "Opslaan"}
      validate={(form) =>
        validateDrainageForm(form, mode === "edit" && drainage ? drainage.levels : [])
      }
      action={action}
    >
      <DrainageFormFields
        mode={mode}
        drainage={mode === "edit" ? drainage : undefined}
        replacing={mode === "replace" ? drainage : undefined}
        options={options}
        defaultStart={defaultStart}
      />
      {forFields && <input type="hidden" name="scope" value="selection" />}
      {forFields?.map((field) => (
        <input key={field.b_id} type="hidden" name="b_ids" value={field.b_id} />
      ))}
      {mode === "add" && !forFields && <OtherFieldsPicker fields={otherFields} showDrainage />}
    </FetcherDialog>
  )
}

/** "Voor 3 percelen: A, B, C." with at most five names. */
function describeFields(fields: { b_name: string }[]): string {
  const names = fields.slice(0, 5).map((field) => field.b_name)
  const rest = fields.length - names.length
  const count = fields.length === 1 ? "1 perceel" : `${fields.length} percelen`
  return `Voor ${count}: ${names.join(", ")}${rest > 0 ? ` en ${rest} andere` : ""}.`
}

function numberValue(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value)
}

function DrainageFormFields({
  mode,
  drainage,
  replacing,
  options,
  defaultStart,
}: {
  mode: DrainageFormMode
  /** The drainage to correct. */
  drainage?: Drainage
  /** The drainage to replace. */
  replacing?: Drainage
  options: DrainageOptions
  defaultStart: string
}) {
  const [type, setType] = useState(drainage?.b_drain_type ?? "")
  const [start, setStart] = useState(
    mode === "replace" ? defaultStart : toDateValue(drainage?.b_drain_start),
  )
  const hasConstruction =
    drainage !== undefined &&
    [
      drainage.b_drain_envelope,
      drainage.b_drain_layout,
      drainage.b_drain_diameter,
      drainage.b_drain_slope,
      drainage.b_drain_komo,
    ].some((value) => value !== null)
  const [showMore, setShowMore] = useState(hasConstruction)

  const typeOption = options.types.find((option) => option.value === type)
  const isNone = type === "none"
  const isMole = type === "mole"

  return (
    <>
      {mode === "edit" ? (
        // The type is not corrected here: another type is another system, which Vervangen records
        <Field>
          <FieldLabel>Type</FieldLabel>
          <input type="hidden" name="b_drain_type" value={type} />
          <p className="text-sm font-medium">{typeOption?.label ?? type}</p>
          <FieldDescription>
            Ander type of nieuwe drains? Kies dan Vervangen onder Meer.
          </FieldDescription>
        </Field>
      ) : (
        <Field>
          <FieldLabel htmlFor="b_drain_type">Type</FieldLabel>
          <input type="hidden" name="b_drain_type" value={type} />
          <Select
            value={type || null}
            onValueChange={(value) => setType(String(value ?? ""))}
            items={options.types}
          >
            <SelectTrigger id="b_drain_type" className="w-full">
              <SelectValue placeholder="Kies een type" />
            </SelectTrigger>
            <SelectContent>
              {options.types.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {typeOption && <FieldDescription>{typeOption.description}</FieldDescription>}
        </Field>
      )}

      <input type="hidden" name="b_drain_start" value={start} />
      <DateField
        name="b_drain_start_picker"
        label={
          mode === "replace" ? "Nieuwe drainage vanaf" : isNone ? "Geldt vanaf" : "Aangelegd op"
        }
        description={mode === "replace" ? undefined : "Leeg laten als de datum onbekend is."}
        value={start}
        onChange={setStart}
        required={mode === "replace"}
        // A replacement starts after the drainage it replaces; a correction cannot start after
        // the end
        min={shiftDateValue(replacing?.b_drain_start, 1)}
        max={toDateValue(drainage?.b_drain_end) || undefined}
      />

      {type && !isNone && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <NumberField
              name="b_drain_depth"
              label="Diepte"
              unit="cm-mv"
              defaultValue={numberValue(drainage?.b_drain_depth)}
            />
            <NumberField
              name="b_drain_spacing"
              label="Drainafstand"
              unit="m"
              defaultValue={numberValue(drainage?.b_drain_spacing)}
            />
          </div>

          <Collapsible open={showMore} onOpenChange={setShowMore}>
            <CollapsibleTrigger className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm font-medium">
              <ChevronDown
                className={`h-4 w-4 transition-transform ${showMore ? "rotate-180" : ""}`}
                aria-hidden
              />
              <span>Meer gegevens</span>
            </CollapsibleTrigger>
            {/* Kept mounted while collapsed, so the values are still sent */}
            <CollapsibleContent keepMounted className="data-closed:hidden">
              <div className="grid gap-4 pt-4">
                {!isMole && (
                  <CodeSelect
                    name="b_drain_envelope"
                    label="Omhulling"
                    options={options.envelopes}
                    defaultValue={drainage?.b_drain_envelope ?? null}
                  />
                )}
                <CodeSelect
                  name="b_drain_layout"
                  label="Ligging"
                  description="Lozen de drains elk op de sloot (enkelvoudig), of via een verzameldrain (samengesteld, visgraat)?"
                  options={options.layouts}
                  defaultValue={drainage?.b_drain_layout ?? null}
                />
                <div className="grid grid-cols-2 gap-4">
                  {!isMole && (
                    <NumberField
                      name="b_drain_diameter"
                      label="Diameter"
                      unit="mm"
                      hint="meestal 60 of 80 mm"
                      defaultValue={numberValue(drainage?.b_drain_diameter)}
                    />
                  )}
                  <NumberField
                    name="b_drain_slope"
                    label="Afschot"
                    unit="mm/m"
                    hint="meestal 1 tot 3 mm per m"
                    defaultValue={numberValue(drainage?.b_drain_slope)}
                  />
                </div>
                {!isMole && (
                  <CodeSelect
                    name="b_drain_komo"
                    label="KOMO-keurmerk"
                    options={[
                      { value: "true", label: "Ja" },
                      { value: "false", label: "Nee" },
                    ]}
                    defaultValue={
                      drainage?.b_drain_komo === null || drainage?.b_drain_komo === undefined
                        ? null
                        : String(drainage.b_drain_komo)
                    }
                  />
                )}
              </div>
            </CollapsibleContent>
          </Collapsible>
        </>
      )}
    </>
  )
}

function NumberField({
  name,
  label,
  unit,
  hint,
  defaultValue,
}: {
  name: string
  label: string
  unit: string
  hint?: string
  defaultValue: string
}) {
  return (
    <Field>
      <FieldLabel htmlFor={name}>
        {label} <span className="text-muted-foreground font-normal">({unit})</span>
      </FieldLabel>
      <Input
        id={name}
        name={name}
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        defaultValue={defaultValue}
      />
      {hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  )
}

/** A select of coded values, with "Onbekend" to leave the value unknown. */
function CodeSelect({
  name,
  label,
  description,
  options,
  defaultValue,
}: {
  name: string
  label: string
  description?: string
  options: DrainageOption[]
  defaultValue: string | null
}) {
  const [value, setValue] = useState(defaultValue ?? UNKNOWN)
  const items = [{ value: UNKNOWN, label: "Onbekend" }, ...options]
  const descriptionId = `${name}-description`
  return (
    <Field>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <input type="hidden" name={name} value={value} />
      <Select
        value={value}
        onValueChange={(next) => setValue(String(next ?? UNKNOWN))}
        items={items}
      >
        <SelectTrigger
          id={name}
          className="w-full"
          aria-describedby={description ? descriptionId : undefined}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description && <FieldDescription id={descriptionId}>{description}</FieldDescription>}
    </Field>
  )
}
