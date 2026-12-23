import type { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useMemo, useRef, useState } from "react"
import { Controller, useWatch } from "react-hook-form"
import { type FetcherWithComponents, Form, useFetcher } from "react-router"
import { RemixFormProvider, useRemixForm } from "remix-hook-form"
import { DatePicker } from "~/components/custom/date-picker"
import { Button } from "~/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  createComboboxItems,
} from "~/components/ui/combobox"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog"
import { Field, FieldContent, FieldError, FieldLabel } from "~/components/ui/field"
import { Spinner } from "~/components/ui/spinner"
import type { CultivationsFormProps } from "./types"
import { CultivationAvailabilityWarning } from "./availability-warning"
import { CultivationAddFormSchema } from "./schema"

/**
 * Renders a dialog with a trigger button that holds the {@link CultivationAddForm}.
 *
 * The dialog opens right away when `defaultValues` are given, to confirm a suggested cultivation.
 *
 * @param props - The form props, plus `onClose`, which is called when the dialog closes.
 * @returns The dialog element.
 */
export function CultivationAddFormDialog({
  options,
  lastCultivationAvailabilityYear,
  defaultValues,
  onClose,
}: CultivationsFormProps & { onClose?: () => void }) {
  const [isOpen, setIsOpen] = useState(!!defaultValues)
  const isSuggested = !!defaultValues

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open)
    if (!open) {
      onClose?.()
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button>Gewas toevoegen</Button>} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isSuggested ? "Voorgesteld gewas bevestigen" : "Gewas toevoegen"}
          </DialogTitle>
        </DialogHeader>
        <CultivationAddDialogForm
          options={options}
          lastCultivationAvailabilityYear={lastCultivationAvailabilityYear}
          defaultValues={defaultValues}
          onSuccess={() => handleOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

/**
 * The {@link CultivationAddForm} for use inside a dialog or sheet. It submits with its own fetcher,
 * which is discarded together with the dialog content, so a reopened dialog does not show an old
 * error.
 *
 * @param props - The form props, plus `action`, the route to submit to (the current one by default),
 *   and `onSuccess`, which is called only after the cultivation is saved. After a failed submission the form stays, so the user can correct it.
 * @returns The form element.
 */
export function CultivationAddDialogForm({
  onSuccess,
  ...props
}: CultivationsFormProps & { action?: string; onSuccess: () => void }) {
  const fetcher = useFetcher<unknown>()
  const previousState = useRef(fetcher.state)

  useEffect(() => {
    const isFinished = previousState.current !== "idle" && fetcher.state === "idle"
    previousState.current = fetcher.state
    if (!isFinished) return

    // A saved cultivation gives a `result` (field page) or `closeSheet` (timeline), or no data when
    // the action redirects. Failed submissions always return other data, such as `errors`.
    const { data } = fetcher
    const isSaved =
      data === undefined ||
      (typeof data === "object" && data !== null && ("result" in data || "closeSheet" in data))
    if (isSaved) onSuccess()
  }, [fetcher, onSuccess])

  return <CultivationAddForm {...props} fetcher={fetcher} />
}

/**
 * Renders the form to add a cultivation, or to confirm a suggested one, with the crop, the sowing
 * date and the end date.
 *
 * @param props - The form props, plus `editable` (default `true`), `action`, the route to submit
 *   to, and `fetcher`, to submit without a navigation. Field errors that the action returns as
 *   `errors` are shown at the fields.
 * @returns The form element.
 */
export function CultivationAddForm({
  options,
  lastCultivationAvailabilityYear,
  defaultValues,
  editable = true,
  action,
  fetcher,
  intent,
  b_id,
  b_lu,
}: CultivationsFormProps & {
  editable?: boolean
  action?: string
  fetcher?: FetcherWithComponents<unknown>
}) {
  const isSuggested = !!defaultValues
  // Computed once, not on every render: used only as the default when there's no start date yet.
  const [today] = useState(() => new Date())
  // Options with default dates fill in the dates once a crop is chosen, so they start empty
  const hasDefaultDates = options.some((option) => option.defaultDates)
  const form = useRemixForm<z.infer<typeof CultivationAddFormSchema>>({
    mode: "onTouched",
    fetcher,
    resolver: zodResolver(CultivationAddFormSchema) as never,
    defaultValues: {
      intent: intent,
      b_id: b_id,
      b_lu: b_lu,
      b_lu_catalogue: defaultValues?.b_lu_catalogue ?? "",
      b_lu_start: defaultValues?.b_lu_start ?? (hasDefaultDates ? undefined : today),
      b_lu_end: defaultValues?.b_lu_end ?? undefined,
    },
  })

  const cultivationItems = useMemo(
    () =>
      createComboboxItems(options, {
        getValue: (option) => option.value,
        getLabel: (option) => option.label,
      }),
    [options],
  )

  // Read during render: react-hook-form only tracks the parts of its state that are read there
  const { dirtyFields } = form.formState
  const fillDefaultDates = (b_lu_catalogue: string | null) => {
    const dates = options.find((option) => option.value === b_lu_catalogue)?.defaultDates
    if (!dates) return
    if (!dirtyFields.b_lu_start) {
      form.setValue("b_lu_start", dates.b_lu_start, { shouldValidate: true })
    }
    if (!dirtyFields.b_lu_end) form.setValue("b_lu_end", dates.b_lu_end, { shouldValidate: true })
  }

  const current_b_lu_catalogue = useWatch({ control: form.control, name: "b_lu_catalogue" })
  const current_b_lu_start = useWatch({ control: form.control, name: "b_lu_start" })
  const current_b_lu_end = useWatch({ control: form.control, name: "b_lu_end" })
  const current_b_lu_ya = options.find((option) => option.value === current_b_lu_catalogue)?.b_lu_ya

  return (
    <RemixFormProvider {...form}>
      <Form id="formCultivation" onSubmit={form.handleSubmit} method="post" action={action}>
        <fieldset disabled={!editable || form.formState.isSubmitting}>
          {typeof intent === "string" && <input type="hidden" name="intent" value={intent} />}
          {typeof b_id === "string" && <input type="hidden" name="b_id" value={b_id} />}
          <div className="grid gap-4">
            <Controller
              control={form.control}
              name="b_lu_catalogue"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>
                    Gewas
                    <span className="text-red-500">*</span>
                  </FieldLabel>
                  <FieldContent>
                    <Combobox
                      items={cultivationItems}
                      value={field.value || null}
                      // Clear to "" rather than undefined: the Controller shows the default
                      // (suggested) crop again for undefined, while the form value is empty.
                      onValueChange={(value) => {
                        field.onChange(value ?? "")
                        fillDefaultDates(value)
                      }}
                      disabled={!!b_lu}
                    >
                      <ComboboxInput
                        id={field.name}
                        onBlur={field.onBlur}
                        aria-invalid={fieldState.invalid}
                      />
                      <ComboboxContent>
                        <ComboboxEmpty>Geen gewassen gevonden.</ComboboxEmpty>
                        <ComboboxList>
                          {(item) => (
                            <ComboboxItem key={item.value} value={item.value}>
                              {item.label}
                            </ComboboxItem>
                          )}
                        </ComboboxList>
                      </ComboboxContent>
                    </Combobox>
                  </FieldContent>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <DatePicker
                form={form as any}
                name={"b_lu_start"}
                label={"Zaaidatum"}
                description={""}
                disabled={form.formState.isSubmitting}
              />
              <DatePicker
                form={form as any}
                name={"b_lu_end"}
                label={"Einddatum"}
                description={"Datum waarop het gewas wordt beëindigd"}
                disabled={form.formState.isSubmitting}
              />
            </div>
            <CultivationAvailabilityWarning
              period={{ b_lu_start: current_b_lu_start, b_lu_end: current_b_lu_end }}
              b_lu_ya={current_b_lu_ya}
              lastCultivationAvailabilityYear={lastCultivationAvailabilityYear}
            />
            <div className="">
              <Button type="submit" className="w-full">
                {form.formState.isSubmitting ? (
                  <div className="flex items-center space-x-2">
                    <Spinner />
                    <span>Opslaan...</span>
                  </div>
                ) : isSuggested ? (
                  <span key="confirm">Bevestigen</span>
                ) : (
                  <span key="add">Voeg toe</span>
                )}
              </Button>
            </div>
          </div>
        </fieldset>
      </Form>
    </RemixFormProvider>
  )
}
