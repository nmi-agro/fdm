import type { ApiKeyScope } from "@nmi-agro/fdm-core"
import { TriangleAlertIcon } from "lucide-react"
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

/** The longest name better-auth accepts for an API key (its default `maximumNameLength`). */
export const API_KEY_NAME_MAX_LENGTH = 32

/** A farm or organization that a key can be restricted to. */
export interface ScopeOption {
  id: string
  name: string
}

export type ApiKeyAccess = "read" | "read_write"
export type ApiKeyResources = "all" | "farms" | "organizations"

/** The values of the form, as submitted to the route action. */
export interface ApiKeyFormValues {
  name: string
  access: ApiKeyAccess
  resources: ApiKeyResources
  ids: string[]
}

/**
 * Turns the name and scope of an existing key into the values of the form. A key with `write`
 * shows as "Lezen en schrijven", any other key as "Alleen lezen".
 */
export function scopeToFormValues(name: string, scope: ApiKeyScope): ApiKeyFormValues {
  return {
    name,
    access: scope.actions.includes("write") ? "read_write" : "read",
    resources: scope.farm_ids ? "farms" : scope.organization_ids ? "organizations" : "all",
    ids: scope.farm_ids ?? scope.organization_ids ?? [],
  }
}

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
 * read and write) and what it may reach (all farms, selected farms or selected organizations).
 * With `initial` the form starts from an existing key; with `canShare` it warns that choosing
 * read-only takes away the key's right to share. Farms and organizations of that key that
 * are no longer among the options are left out, and the form says so.
 */
export function ApiKeyForm({
  farms,
  organizations,
  initial,
  canShare = false,
  namePlaceholder,
  submitLabel,
  submittingLabel,
  isSubmitting,
  onSubmit,
  onCancel,
}: {
  farms: ScopeOption[]
  organizations: ScopeOption[]
  initial?: ApiKeyFormValues
  /** The existing key may also share access, which the form cannot offer for new keys. */
  canShare?: boolean
  namePlaceholder: string
  submitLabel: string
  submittingLabel: string
  isSubmitting: boolean
  onSubmit: (values: ApiKeyFormValues) => void
  onCancel: () => void
}) {
  const idPrefix = useId()
  const [name, setName] = useState(initial?.name ?? "")
  const [access, setAccess] = useState<ApiKeyAccess>(initial?.access ?? "read")
  const [resources, setResources] = useState<ApiKeyResources>(initial?.resources ?? "all")
  const [selectedFarms, setSelectedFarms] = useState<Item[]>(() =>
    initial?.resources === "farms" ? toItems(initial.ids, farms) : [],
  )
  const [selectedOrganizations, setSelectedOrganizations] = useState<Item[]>(() =>
    initial?.resources === "organizations" ? toItems(initial.ids, organizations) : [],
  )
  // IDs of the existing key that no longer match a farm or organization of the user
  const initialOptions = initial?.resources === "farms" ? farms : organizations
  const unavailable =
    !initial || initial.resources === "all"
      ? 0
      : initial.ids.filter((id) => !initialOptions.some((option) => option.id === id)).length

  const farmItems = useMemo(() => farms.map((f) => ({ value: f.id, label: f.name })), [farms])
  const organizationItems = useMemo(
    () => organizations.map((o) => ({ value: o.id, label: o.name })),
    [organizations],
  )
  const unavailableNote =
    unavailable > 0 && resources === initial?.resources
      ? `${unavailable} ${
          resources === "farms"
            ? unavailable === 1
              ? "bedrijf is"
              : "bedrijven zijn"
            : unavailable === 1
              ? "organisatie is"
              : "organisaties zijn"
        } niet meer beschikbaar en ${unavailable === 1 ? "valt" : "vallen"} weg bij opslaan.`
      : undefined

  const selected =
    resources === "farms"
      ? selectedFarms
      : resources === "organizations"
        ? selectedOrganizations
        : []
  // Errors show only after a first attempt, so the form does not open with warnings
  const [attempted, setAttempted] = useState(false)
  const nameError = name.trim().length === 0 ? "Geef de sleutel een naam." : null
  const selectionError =
    resources === "farms" && selected.length === 0
      ? "Kies minstens één bedrijf."
      : resources === "organizations" && selected.length === 0
        ? "Kies minstens één organisatie."
        : null

  function submit() {
    setAttempted(true)
    // Bring the first invalid field into view: the selection may sit below the fold of the dialog
    if (nameError) document.getElementById(`${idPrefix}-name`)?.focus()
    else if (selectionError) document.getElementById(`${idPrefix}-${resources}`)?.focus()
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
            maxLength={API_KEY_NAME_MAX_LENGTH}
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
          {/* Not reversible, so it reads as a warning in full ink rather than as a muted hint */}
          {canShare && access === "read" && (
            <p className="text-foreground flex gap-2 text-sm leading-normal">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                Deze sleutel mag nu ook toegang tot bedrijven delen. Met Alleen lezen vervalt dat,
                en je kunt het daarna niet meer terugzetten.
              </span>
            </p>
          )}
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
              title="Alle bedrijven en organisaties"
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
          {resources === "farms" && (
            <ScopeSelect
              key="farms"
              id={`${idPrefix}-farms`}
              label="Kies bedrijven"
              description={unavailableNote}
              empty="Geen bedrijven gevonden."
              items={farmItems}
              value={selectedFarms}
              onValueChange={setSelectedFarms}
              error={attempted ? selectionError : null}
            />
          )}
          {resources === "organizations" && (
            <ScopeSelect
              key="organizations"
              id={`${idPrefix}-organizations`}
              label="Kies organisaties"
              description={[
                "De sleutel werkt met de rol van de organisatie, ook als je zelf een hogere rol op een bedrijf hebt.",
                unavailableNote,
              ]
                .filter(Boolean)
                .join(" ")}
              empty="Geen organisaties gevonden."
              items={organizationItems}
              value={selectedOrganizations}
              onValueChange={setSelectedOrganizations}
              error={attempted ? selectionError : null}
            />
          )}
        </FieldSet>
      </FieldGroup>

      {/* Full-bleed to the dialog's edges, so scrolled content cannot show under the buttons */}
      <DialogFooter className="bg-popover sticky -bottom-6 -mx-6 -mb-6 px-6 pt-3 pb-6">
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
        {/* An advisor may pick dozens of farms: the chips scroll instead of stretching the dialog */}
        <ComboboxChips ref={anchor} className="max-h-32 w-full overflow-y-auto">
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
