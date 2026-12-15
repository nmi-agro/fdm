import type { ApiKeyScope } from "@nmi-agro/fdm-core"
import { zodResolver } from "@hookform/resolvers/zod"
import { TriangleAlertIcon } from "lucide-react"
import { type Ref, useId, useMemo } from "react"
import { Controller, useWatch } from "react-hook-form"
import { Form, type FetcherWithComponents } from "react-router"
import { RemixFormProvider, useRemixForm } from "remix-hook-form"
import z from "zod"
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

/**
 * The fields of the form, as submitted to the route action. Both selections are kept, so that
 * switching between farms and organizations does not lose what was picked; the action uses the
 * one that matches `resources`.
 */
export const ApiKeyFormSchema = z.object({
  name: z.string().trim().min(1, "Geef de sleutel een naam.").max(API_KEY_NAME_MAX_LENGTH),
  access: z.enum(["read", "read_write"]),
  resources: z.enum(["all", "farms", "organizations"]),
  farm_ids: z.array(z.string().min(1)),
  organization_ids: z.array(z.string().min(1)),
})

/** The form's own check: a key restricted to farms or organizations needs at least one. */
const ApiKeyFormInputSchema = ApiKeyFormSchema.superRefine((values, ctx) => {
  if (values.resources === "farms" && values.farm_ids.length === 0) {
    ctx.addIssue({ code: "custom", path: ["farm_ids"], message: "Kies minstens één bedrijf." })
  }
  if (values.resources === "organizations" && values.organization_ids.length === 0) {
    ctx.addIssue({
      code: "custom",
      path: ["organization_ids"],
      message: "Kies minstens één organisatie.",
    })
  }
})

export type ApiKeyFormValues = z.infer<typeof ApiKeyFormSchema>

/**
 * Turns the name and scope of an existing key into the values of the form. A key with `write`
 * shows as "Lezen en schrijven", any other key as "Alleen lezen".
 */
export function scopeToFormValues(name: string, scope: ApiKeyScope): ApiKeyFormValues {
  return {
    name,
    access: scope.actions.includes("write") ? "read_write" : "read",
    resources: scope.farm_ids ? "farms" : scope.organization_ids ? "organizations" : "all",
    farm_ids: scope.farm_ids ?? [],
    organization_ids: scope.organization_ids ?? [],
  }
}

interface Item {
  value: string
  label: string
}

/**
 * The form in the dialogs that create and edit an API key: its name, what it may do (read, or
 * read and write) and what it may reach (all farms, selected farms or selected organizations).
 * It submits through `fetcher`, with `submitData` (such as the intent) added to the values.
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
  fetcher,
  submitData,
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
  fetcher: FetcherWithComponents<unknown>
  submitData: Record<string, string>
  onCancel: () => void
}) {
  const idPrefix = useId()
  const isSubmitting = fetcher.state !== "idle"
  // Farms and organizations of the existing key that the user can no longer choose are dropped
  const farmIds = new Set(farms.map((f) => f.id))
  const organizationIds = new Set(organizations.map((o) => o.id))
  const form = useRemixForm<ApiKeyFormValues>({
    resolver: zodResolver(ApiKeyFormInputSchema),
    fetcher,
    // Text is sent as typed, so a name such as "O'Brien" keeps its quote; arrays are sent as JSON
    stringifyAllValues: false,
    submitData,
    defaultValues: {
      name: initial?.name ?? "",
      access: initial?.access ?? "read",
      resources: initial?.resources ?? "all",
      farm_ids: initial?.farm_ids.filter((id) => farmIds.has(id)) ?? [],
      organization_ids: initial?.organization_ids.filter((id) => organizationIds.has(id)) ?? [],
    },
  })
  const access = useWatch({ control: form.control, name: "access" })
  const resources = useWatch({ control: form.control, name: "resources" })

  // IDs of the existing key that no longer match a farm or organization of the user
  const unavailable =
    initial?.resources === "farms"
      ? initial.farm_ids.filter((id) => !farmIds.has(id)).length
      : initial?.resources === "organizations"
        ? initial.organization_ids.filter((id) => !organizationIds.has(id)).length
        : 0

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

  return (
    <RemixFormProvider {...form}>
      <Form method="post" onSubmit={form.handleSubmit} className="space-y-6" noValidate>
        <FieldGroup className="gap-6">
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid || undefined}>
                <Label htmlFor={`${idPrefix}-name`}>Naam</Label>
                <Input
                  {...field}
                  id={`${idPrefix}-name`}
                  placeholder={namePlaceholder}
                  maxLength={API_KEY_NAME_MAX_LENGTH}
                  aria-invalid={fieldState.invalid || undefined}
                  aria-describedby={fieldState.error ? `${idPrefix}-name-error` : undefined}
                />
                {fieldState.error && (
                  <FieldError id={`${idPrefix}-name-error`}>{fieldState.error.message}</FieldError>
                )}
              </Field>
            )}
          />

          <FieldSet>
            <FieldLegend variant="label">Toegang</FieldLegend>
            <Controller
              control={form.control}
              name="access"
              render={({ field }) => (
                <RadioGroup value={field.value} onValueChange={field.onChange}>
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
              )}
            />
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
            <Controller
              control={form.control}
              name="resources"
              render={({ field }) => (
                <RadioGroup
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value)
                    // After a first attempt, the error follows the selection that is shown
                    if (form.formState.isSubmitted) {
                      void form.trigger(["farm_ids", "organization_ids"])
                    }
                  }}
                >
                  <ChoiceCard
                    idPrefix={idPrefix}
                    value="all"
                    title="Volledige toegang"
                    description="Alle bedrijven en organisaties waar jij toegang toe hebt, ook die welke later bijkomen."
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
              )}
            />
            {resources === "farms" && (
              <Controller
                key="farms"
                control={form.control}
                name="farm_ids"
                render={({ field, fieldState }) => (
                  <ScopeSelect
                    id={`${idPrefix}-farms`}
                    label="Kies bedrijven"
                    description={unavailableNote}
                    empty="Geen bedrijven gevonden."
                    items={farmItems}
                    value={field.value}
                    onValueChange={field.onChange}
                    inputRef={field.ref}
                    error={fieldState.error?.message ?? null}
                  />
                )}
              />
            )}
            {resources === "organizations" && (
              <Controller
                key="organizations"
                control={form.control}
                name="organization_ids"
                render={({ field, fieldState }) => (
                  <ScopeSelect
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
                    value={field.value}
                    onValueChange={field.onChange}
                    inputRef={field.ref}
                    error={fieldState.error?.message ?? null}
                  />
                )}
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
      </Form>
    </RemixFormProvider>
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
  inputRef,
  error,
}: {
  id: string
  label: string
  description?: string
  empty: string
  items: Item[]
  /** The IDs of the selected items, in the order they were picked. */
  value: string[]
  onValueChange: (value: string[]) => void
  /** Lets the form focus the search field when the selection is invalid. */
  inputRef: Ref<HTMLInputElement>
  error: string | null
}) {
  const anchor = useComboboxAnchor()
  const selected = value.flatMap((v) => items.find((item) => item.value === v) ?? [])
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
        value={selected}
        onValueChange={(next) => onValueChange((next as Item[]).map((item) => item.value))}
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
                  ref={inputRef}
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
