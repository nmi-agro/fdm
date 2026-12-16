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

/** Refuses a form without a type, before it is sent. */
function requireType(form: FormData): string | null {
  return form.get("b_drainage_type") ? null : "Kies een type drainage."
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
}) {
  // A replacement says what it replaces, so the user need not remember it
  const description =
    mode === "replace" && drainage
      ? `Vervangt: ${optionLabel(options.types, drainage.b_drainage_type)}, ${describeDrainagePeriod(drainage).toLowerCase()}. De huidige drainage eindigt op de dag voor de nieuwe begint.`
      : DESCRIPTIONS[mode]
  return (
    <FetcherDialog
      open={open}
      onOpenChange={onOpenChange}
      title={TITLES[mode]}
      description={description}
      intent={mode === "add" ? "add" : mode === "edit" ? "update" : "replace"}
      hidden={drainage && mode !== "add" ? { b_id_drainage: drainage.b_id_drainage } : {}}
      submitLabel={mode === "replace" ? "Vervangen" : "Opslaan"}
      validate={requireType}
    >
      <DrainageFormFields
        mode={mode}
        drainage={mode === "edit" ? drainage : undefined}
        replacing={mode === "replace" ? drainage : undefined}
        options={options}
        defaultStart={defaultStart}
      />
      {mode === "add" && <OtherFieldsPicker fields={otherFields} showDrainage />}
    </FetcherDialog>
  )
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
  const [type, setType] = useState(drainage?.b_drainage_type ?? "")
  const [start, setStart] = useState(
    mode === "replace" ? defaultStart : toDateValue(drainage?.b_drainage_start),
  )
  const hasConstruction =
    drainage !== undefined &&
    [
      drainage.b_drainage_envelope,
      drainage.b_drainage_layout,
      drainage.b_drainage_diameter,
      drainage.b_drainage_slope,
      drainage.b_drainage_komo,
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
          <input type="hidden" name="b_drainage_type" value={type} />
          <p className="text-sm font-medium">{typeOption?.label ?? type}</p>
          <FieldDescription>
            Ander type of nieuwe drains? Kies dan Vervangen onder Meer.
          </FieldDescription>
        </Field>
      ) : (
        <Field>
          <FieldLabel htmlFor="b_drainage_type">Type</FieldLabel>
          <input type="hidden" name="b_drainage_type" value={type} />
          <Select
            value={type || null}
            onValueChange={(value) => setType(String(value ?? ""))}
            items={options.types}
          >
            <SelectTrigger id="b_drainage_type" className="w-full">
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

      <input type="hidden" name="b_drainage_start" value={start} />
      <DateField
        name="b_drainage_start_picker"
        label={
          mode === "replace" ? "Nieuwe drainage vanaf" : isNone ? "Geldt vanaf" : "Aangelegd op"
        }
        description={mode === "replace" ? undefined : "Leeg laten als de datum onbekend is."}
        value={start}
        onChange={setStart}
        required={mode === "replace"}
        // A replacement starts after the drainage it replaces; a correction cannot start after
        // the end
        min={shiftDateValue(replacing?.b_drainage_start, 1)}
        max={toDateValue(drainage?.b_drainage_end) || undefined}
      />

      {type && !isNone && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <NumberField
              name="b_drainage_depth"
              label="Diepte"
              unit="cm-mv"
              defaultValue={numberValue(drainage?.b_drainage_depth)}
            />
            <NumberField
              name="b_drainage_spacing"
              label="Drainafstand"
              unit="m"
              defaultValue={numberValue(drainage?.b_drainage_spacing)}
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
                    name="b_drainage_envelope"
                    label="Omhulling"
                    options={options.envelopes}
                    defaultValue={drainage?.b_drainage_envelope ?? null}
                  />
                )}
                <CodeSelect
                  name="b_drainage_layout"
                  label="Ligging"
                  description="Lozen de drains elk op de sloot (enkelvoudig), of via een verzameldrain (samengesteld, visgraat)?"
                  options={options.layouts}
                  defaultValue={drainage?.b_drainage_layout ?? null}
                />
                <div className="grid grid-cols-2 gap-4">
                  {!isMole && (
                    <NumberField
                      name="b_drainage_diameter"
                      label="Diameter"
                      unit="mm"
                      hint="meestal 60 of 80 mm"
                      defaultValue={numberValue(drainage?.b_drainage_diameter)}
                    />
                  )}
                  <NumberField
                    name="b_drainage_slope"
                    label="Afschot"
                    unit="mm/m"
                    hint="meestal 1 tot 3 mm per m"
                    defaultValue={numberValue(drainage?.b_drainage_slope)}
                  />
                </div>
                {!isMole && (
                  <CodeSelect
                    name="b_drainage_komo"
                    label="KOMO-keurmerk"
                    options={[
                      { value: "true", label: "Ja" },
                      { value: "false", label: "Nee" },
                    ]}
                    defaultValue={
                      drainage?.b_drainage_komo === null || drainage?.b_drainage_komo === undefined
                        ? null
                        : String(drainage.b_drainage_komo)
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
