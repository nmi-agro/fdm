import type { ApiKeyScope } from "@nmi-agro/fdm-core"
import { useId, useMemo, useState } from "react"
import { Button } from "~/components/ui/button"
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "~/components/ui/combobox"
import { DialogFooter } from "~/components/ui/dialog"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"
import { getScopeSelection, type ScopeKind } from "./api-key-scope-summary"

/** A farm, farm group or organization that a key can be restricted to. */
export interface ScopeOption {
  id: string
  name: string
}

export type ApiKeyAccess = "read" | "read_write"
export type ApiKeyResources = "all" | ScopeKind

/** The values of the form, as submitted to the route action. */
export interface ApiKeyFormValues {
  name: string
  access: ApiKeyAccess
  resources: ApiKeyResources
  ids: string[]
  /**
   * For an existing key: the number of IDs of other kinds in its scope, which the form cannot
   * show. A scope set in the app has one kind, so this is normally 0.
   */
  otherIds?: number
}

/**
 * Turns the name and scope of an existing key into the values of the form. A key with `write`
 * shows as "Lezen en schrijven", any other key as "Alleen lezen".
 */
export function scopeToFormValues(name: string, scope: ApiKeyScope): ApiKeyFormValues {
  const selection = getScopeSelection(scope)
  const total = scope.resources
    ? scope.resources.farm_ids.length +
      scope.resources.farm_group_ids.length +
      scope.resources.organization_ids.length
    : 0
  return {
    name,
    access: scope.write ? "read_write" : "read",
    resources: selection?.kind ?? "all",
    ids: selection?.ids ?? [],
    otherIds: total - (selection?.ids.length ?? 0),
  }
}

const SELECT_LABELS = {
  farms: { label: "Kies bedrijven", empty: "Geen bedrijven gevonden." },
  farm_groups: { label: "Kies bedrijfsgroepen", empty: "Geen bedrijfsgroepen gevonden." },
  organizations: { label: "Kies organisaties", empty: "Geen organisaties gevonden." },
} as const

const UNAVAILABLE = {
  farms: ["bedrijf is", "bedrijven zijn"],
  farm_groups: ["bedrijfsgroep is", "bedrijfsgroepen zijn"],
  organizations: ["organisatie is", "organisaties zijn"],
} as const

interface Item {
  value: string
  label: string
}

/** The items for the IDs that are still among the options; other IDs are left out. */
function toItems(ids: string[], options: ScopeOption[]): Item[] {
  return options
    .filter((option) => ids.includes(option.id))
    .map((option) => ({ value: option.id, label: option.name }))
}

/**
 * The form in the dialogs that create and edit an API key: its name, what it may do (read, or
 * read and write) and what it may reach (all farms, or selected farms, farm groups or
 * organizations). With `initial` the form starts from an existing key. Farms, farm groups and
 * organizations of that key that are no longer among the options are left out, and the form
 * says so.
 */
export function ApiKeyForm({
  farms,
  farmGroups,
  organizations,
  initial,
  namePlaceholder,
  submitLabel,
  submittingLabel,
  isSubmitting,
  onSubmit,
  onCancel,
}: {
  farms: ScopeOption[]
  farmGroups: ScopeOption[]
  organizations: ScopeOption[]
  initial?: ApiKeyFormValues
  namePlaceholder: string
  submitLabel: string
  submittingLabel: string
  isSubmitting: boolean
  onSubmit: (values: ApiKeyFormValues) => void
  onCancel: () => void
}) {
  const idPrefix = useId()
  const options: Record<ScopeKind, ScopeOption[]> = {
    farms,
    farm_groups: farmGroups,
    organizations,
  }
  const [name, setName] = useState(initial?.name ?? "")
  const [access, setAccess] = useState<ApiKeyAccess>(initial?.access ?? "read")
  const [resources, setResources] = useState<ApiKeyResources>(initial?.resources ?? "all")
  // The selection per kind, so switching between kinds keeps what was chosen
  const [selection, setSelection] = useState<Record<ScopeKind, Item[]>>(() => ({
    farms: initial?.resources === "farms" ? toItems(initial.ids, farms) : [],
    farm_groups: initial?.resources === "farm_groups" ? toItems(initial.ids, farmGroups) : [],
    organizations:
      initial?.resources === "organizations" ? toItems(initial.ids, organizations) : [],
  }))
  // IDs of the existing key that no longer match a farm, farm group or organization of the user
  const unavailable =
    !initial || initial.resources === "all"
      ? 0
      : initial.ids.filter(
          (id) => !options[initial.resources as ScopeKind].some((option) => option.id === id),
        ).length

  const items = useMemo(
    () => ({
      farms: farms.map((f) => ({ value: f.id, label: f.name })),
      farm_groups: farmGroups.map((g) => ({ value: g.id, label: g.name })),
      organizations: organizations.map((o) => ({ value: o.id, label: o.name })),
    }),
    [farms, farmGroups, organizations],
  )
  const unavailableNote =
    unavailable > 0 && resources !== "all" && resources === initial?.resources
      ? `${unavailable} ${UNAVAILABLE[resources][unavailable === 1 ? 0 : 1]} niet meer beschikbaar en ${unavailable === 1 ? "valt" : "vallen"} weg bij opslaan.`
      : undefined

  const selected = resources === "all" ? [] : selection[resources]
  // Errors show only after a first attempt, so the form does not open with warnings
  const [attempted, setAttempted] = useState(false)
  const nameError = name.trim().length === 0 ? "Geef de sleutel een naam." : null
  const selectionError =
    resources === "all" || selected.length > 0
      ? null
      : resources === "farms"
        ? "Kies minstens één bedrijf."
        : resources === "farm_groups"
          ? "Kies minstens één bedrijfsgroep."
          : "Kies minstens één organisatie."

  function submit() {
    setAttempted(true)
    if (nameError || selectionError || isSubmitting) return
    onSubmit({
      name: name.trim(),
      access,
      resources,
      ids: selected.map((item) => item.value),
    })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="space-y-6"
      noValidate
    >
      <FieldGroup className="gap-6">
        <Field data-invalid={attempted && nameError ? true : undefined}>
          <Label htmlFor={`${idPrefix}-name`}>Naam</Label>
          <Input
            id={`${idPrefix}-name`}
            placeholder={namePlaceholder}
            maxLength={100}
            value={name}
            aria-invalid={attempted && nameError ? true : undefined}
            aria-describedby={attempted && nameError ? `${idPrefix}-name-error` : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {attempted && nameError && (
            <FieldError id={`${idPrefix}-name-error`}>{nameError}</FieldError>
          )}
        </Field>

        <FieldSet>
          <FieldLegend variant="label">Toegang</FieldLegend>
          <RadioGroup value={access} onValueChange={(value) => setAccess(value as ApiKeyAccess)}>
            <ChoiceCard
              idPrefix={idPrefix}
              value="read"
              title="Alleen lezen"
              description="De sleutel kan gegevens bekijken en berekeningen ophalen, maar niets wijzigen."
            />
            <ChoiceCard
              idPrefix={idPrefix}
              value="read_write"
              title="Lezen en schrijven"
              description="De sleutel kan ook gegevens toevoegen, wijzigen en verwijderen."
            />
          </RadioGroup>
        </FieldSet>

        <FieldSet>
          <FieldLegend variant="label">Bereik</FieldLegend>
          <RadioGroup
            value={resources}
            onValueChange={(value) => setResources(value as ApiKeyResources)}
          >
            <ChoiceCard
              idPrefix={idPrefix}
              value="all"
              title="Alle bedrijven"
              description="Alles waar jij toegang toe hebt, ook bedrijven die later bijkomen."
            />
            <ChoiceCard
              idPrefix={idPrefix}
              value="farms"
              title="Geselecteerde bedrijven"
              description={
                farms.length === 0
                  ? "Je hebt nog geen bedrijven."
                  : "Alleen de bedrijven die je hieronder kiest."
              }
              disabled={farms.length === 0}
            />
            <ChoiceCard
              idPrefix={idPrefix}
              value="farm_groups"
              title="Geselecteerde bedrijfsgroepen"
              description={
                farmGroups.length === 0
                  ? "Je organisaties hebben nog geen bedrijfsgroepen."
                  : "De bedrijven in deze groepen, ook bedrijven die er later bij komen."
              }
              disabled={farmGroups.length === 0}
            />
            <ChoiceCard
              idPrefix={idPrefix}
              value="organizations"
              title="Geselecteerde organisaties"
              description={
                organizations.length === 0
                  ? "Je bent nog geen lid van een organisatie."
                  : "De bedrijven die met deze organisaties zijn gedeeld, ook later."
              }
              disabled={organizations.length === 0}
            />
          </RadioGroup>
          {resources !== "all" && (
            <ScopeSelect
              key={resources}
              id={`${idPrefix}-${resources}`}
              label={SELECT_LABELS[resources].label}
              description={unavailableNote}
              empty={SELECT_LABELS[resources].empty}
              items={items[resources]}
              value={selection[resources]}
              onValueChange={(value) =>
                setSelection((current) => ({ ...current, [resources]: value }))
              }
              error={attempted ? selectionError : null}
            />
          )}
          {initial?.otherIds ? (
            <FieldDescription>
              Deze sleutel is ook beperkt tot {initial.otherIds} andere bedrijven, bedrijfsgroepen
              of organisaties, die je hier niet ziet. Die vallen weg als je de toegang of het bereik
              wijzigt.
            </FieldDescription>
          ) : null}
        </FieldSet>
      </FieldGroup>

      <DialogFooter className="bg-background sticky bottom-0 pt-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Annuleren
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          <span key={isSubmitting ? "busy" : "idle"}>
            {isSubmitting ? submittingLabel : submitLabel}
          </span>
        </Button>
      </DialogFooter>
    </form>
  )
}

function ChoiceCard({
  idPrefix,
  value,
  title,
  description,
  disabled,
}: {
  idPrefix: string
  value: string
  title: string
  description: string
  disabled?: boolean
}) {
  const id = `${idPrefix}-choice-${value}`
  return (
    <FieldLabel htmlFor={id} className={disabled ? "opacity-60" : undefined}>
      <Field orientation="horizontal" data-disabled={disabled ? true : undefined}>
        <RadioGroupItem value={value} id={id} disabled={disabled} />
        <FieldContent>
          <FieldTitle>{title}</FieldTitle>
          <FieldDescription>{description}</FieldDescription>
        </FieldContent>
      </Field>
    </FieldLabel>
  )
}

function ScopeSelect({
  id,
  label,
  description,
  empty,
  items,
  value,
  onValueChange,
  error,
}: {
  id: string
  label: string
  description?: string
  empty: string
  items: Item[]
  value: Item[]
  onValueChange: (value: Item[]) => void
  error: string | null
}) {
  const anchor = useComboboxAnchor()
  const describedBy =
    [description ? `${id}-description` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined
  return (
    <Field data-invalid={error ? true : undefined}>
      <Label htmlFor={id}>{label}</Label>
      <Combobox
        multiple
        autoHighlight
        items={items}
        value={value}
        onValueChange={(next) => onValueChange(next as Item[])}
        isItemEqualToValue={(a: Item, b: Item) => a.value === b.value}
      >
        <ComboboxChips ref={anchor} className="w-full">
          <ComboboxValue>
            {(values: Item[]) => (
              <>
                {values.map((item) => (
                  <ComboboxChip key={item.value}>
                    <span>{item.label}</span>
                  </ComboboxChip>
                ))}
                <ComboboxChipsInput
                  id={id}
                  placeholder="Typ om te zoeken…"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy}
                />
              </>
            )}
          </ComboboxValue>
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
          <ComboboxEmpty>{empty}</ComboboxEmpty>
          <ComboboxList>
            {(item: Item) => (
              <ComboboxItem key={item.value} value={item}>
                <span>{item.label}</span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {description && <FieldDescription id={`${id}-description`}>{description}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  )
}
