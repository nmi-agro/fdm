import { useMemo, useState } from "react"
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

/** A farm or organization that a new key can be restricted to. */
export interface ScopeOption {
  id: string
  name: string
}

export type ApiKeyAccess = "read" | "read_write"
export type ApiKeyResources = "all" | "farms" | "organizations"

/** The values of the form, as submitted to the route action. */
export interface CreateApiKeyValues {
  name: string
  access: ApiKeyAccess
  resources: ApiKeyResources
  ids: string[]
}

interface Item {
  value: string
  label: string
}

/**
 * The form in the dialog that creates an API key: its name, what it may do (read, or read and
 * write) and what it may reach (all farms, selected farms or selected organizations).
 * The scope cannot be changed after the key is created.
 */
export function CreateApiKeyForm({
  farms,
  organizations,
  namePlaceholder,
  isSubmitting,
  onSubmit,
  onCancel,
}: {
  farms: ScopeOption[]
  organizations: ScopeOption[]
  namePlaceholder: string
  isSubmitting: boolean
  onSubmit: (values: CreateApiKeyValues) => void
  onCancel: () => void
}) {
  const [name, setName] = useState("")
  const [access, setAccess] = useState<ApiKeyAccess>("read")
  const [resources, setResources] = useState<ApiKeyResources>("all")
  const [selectedFarms, setSelectedFarms] = useState<Item[]>([])
  const [selectedOrganizations, setSelectedOrganizations] = useState<Item[]>([])

  const farmItems = useMemo(() => farms.map((f) => ({ value: f.id, label: f.name })), [farms])
  const organizationItems = useMemo(
    () => organizations.map((o) => ({ value: o.id, label: o.name })),
    [organizations],
  )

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
          <Label htmlFor="key-name">Naam</Label>
          <Input
            id="key-name"
            placeholder={namePlaceholder}
            maxLength={100}
            value={name}
            aria-invalid={attempted && nameError ? true : undefined}
            aria-describedby={attempted && nameError ? "key-name-error" : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {attempted && nameError && <FieldError id="key-name-error">{nameError}</FieldError>}
        </Field>

        <FieldSet>
          <FieldLegend variant="label">Toegang</FieldLegend>
          <RadioGroup value={access} onValueChange={(value) => setAccess(value as ApiKeyAccess)}>
            <ChoiceCard
              value="read"
              title="Alleen lezen"
              description="De sleutel kan gegevens bekijken en berekeningen ophalen, maar niets wijzigen."
            />
            <ChoiceCard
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
              value="all"
              title="Alle bedrijven"
              description="Alles waar jij toegang toe hebt, ook bedrijven die later bijkomen."
            />
            <ChoiceCard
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
              id="api-key-farms"
              label="Kies bedrijven"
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
              id="api-key-organizations"
              label="Kies organisaties"
              description="De sleutel werkt met de rol van de organisatie, ook als je zelf een hogere rol op een bedrijf hebt."
              empty="Geen organisaties gevonden."
              items={organizationItems}
              value={selectedOrganizations}
              onValueChange={setSelectedOrganizations}
              error={attempted ? selectionError : null}
            />
          )}
        </FieldSet>
      </FieldGroup>

      <DialogFooter className="bg-background sticky bottom-0 pt-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Annuleren
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          <span key={isSubmitting ? "busy" : "idle"}>
            {isSubmitting ? "Aanmaken…" : "Aanmaken"}
          </span>
        </Button>
      </DialogFooter>
    </form>
  )
}

function ChoiceCard({
  value,
  title,
  description,
  disabled,
}: {
  value: string
  title: string
  description: string
  disabled?: boolean
}) {
  const id = `api-key-choice-${value}`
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
