import { zodResolver } from "@hookform/resolvers/zod"
import { type Cultivation } from "@nmi-agro/fdm-core"
import { cn } from "cn"
import { useEffect, useState } from "react"
import {
  Controller,
  useWatch,
  type FieldValues,
  type Resolver,
  type UseFormReturn,
} from "react-hook-form"
import { Form, useFetcher, useLocation } from "react-router"
import { RemixFormProvider, useRemixForm } from "remix-hook-form"
import { DatePicker } from "~/components/custom/date-picker"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import { Field, FieldLabel, FieldError, FieldContent } from "~/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { Spinner } from "~/components/ui/spinner"
import { isCultivationUnavailableInPeriod } from "~/lib/cultivation-availability"
import {
  CultivationAvailabilityWarning,
  getCultivationAvailabilityMessage,
} from "./availability-warning"
import { CultivationDetailsFormSchema, type CultivationDetailsFormSchemaType } from "./schema"

function toDate(value: Date | string | null | undefined) {
  if (!value) {
    return undefined
  }
  return value instanceof Date ? value : new Date(value)
}

export function CultivationDetailsCard({
  cultivation,
  b_lu_variety_options,
  b_lu_ya,
  lastCultivationAvailabilityYear,
  editable = true,
}: {
  cultivation: Cultivation
  b_lu_variety_options: { value: string; label: string }[]
  b_lu_ya: number[] | null
  lastCultivationAvailabilityYear?: number
  editable?: boolean
}) {
  const fetcher = useFetcher()
  // Computed once, not on every render: used only as the default when there's no start date yet.
  const [today] = useState(() => new Date())
  const form = useRemixForm<CultivationDetailsFormSchemaType>({
    resolver: zodResolver(
      CultivationDetailsFormSchema,
    ) as Resolver<CultivationDetailsFormSchemaType>,
    mode: "onTouched",
    defaultValues: {
      b_lu_start: toDate(cultivation.b_lu_start) ?? today,
      b_lu_end: toDate(cultivation.b_lu_end) ?? null,
      m_cropresidue:
        cultivation.b_lu_croprotation === "cereal"
          ? (cultivation.m_cropresidue ?? undefined)
          : undefined,
      b_lu_variety: cultivation.b_lu_variety ?? undefined,
    },
  })

  const { pathname } = useLocation()
  const isCreateWizard = pathname.includes("/farm/create/")

  const formReset = form.reset
  useEffect(() => {
    formReset({
      b_lu_start: toDate(cultivation.b_lu_start) ?? today,
      b_lu_end: toDate(cultivation.b_lu_end) ?? null,
      m_cropresidue:
        cultivation.b_lu_croprotation === "cereal"
          ? (cultivation.m_cropresidue ?? undefined)
          : undefined,
      b_lu_variety: cultivation.b_lu_variety ?? undefined,
    })
  }, [formReset, cultivation, today])

  const handleDeleteCultivation = () => {
    return fetcher.submit(null, { method: "delete" })
  }

  const current_b_lu_start = useWatch({ control: form.control, name: "b_lu_start" })
  const current_b_lu_end = useWatch({ control: form.control, name: "b_lu_end" })
  const isCultivationUnavailable = isCultivationUnavailableInPeriod(
    { b_lu_start: current_b_lu_start, b_lu_end: current_b_lu_end },
    b_lu_ya,
    lastCultivationAvailabilityYear,
  )
  const formCultivationAvailabilityWarning =
    isCultivationUnavailable && form.formState.isDirty
      ? getCultivationAvailabilityMessage(isCultivationUnavailable)
      : null

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-xl font-semibold tracking-tight text-gray-900">
          {cultivation.b_lu_name}
        </CardTitle>
        {!isCreateWizard && editable ? (
          <div className="flex justify-between">
            <Button
              variant="destructive"
              onClick={handleDeleteCultivation}
              disabled={form.formState.isSubmitting || fetcher.state !== "idle"}
            >
              {form.formState.isSubmitting || fetcher.state !== "idle" ? (
                <div className="flex items-center space-x-2">
                  <Spinner />
                </div>
              ) : null}
              <span>Verwijderen</span>
            </Button>
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Cultivation warning is show according to the last saved values because the user could think that the values are already saved whenever the warning changes. */}
        <CultivationAvailabilityWarning
          period={{ b_lu_start: cultivation.b_lu_start, b_lu_end: cultivation.b_lu_end }}
          b_lu_ya={b_lu_ya}
          lastCultivationAvailabilityYear={lastCultivationAvailabilityYear}
        />
        <RemixFormProvider {...form}>
          <Form onSubmit={form.handleSubmit} method="post">
            <fieldset
              disabled={!editable || form.formState.isSubmitting || fetcher.state !== "idle"}
              className="space-y-4"
            >
              <div className="grid gap-x-4 gap-y-2 lg:grid-cols-2">
                <DatePicker
                  form={form as unknown as UseFormReturn<FieldValues>}
                  name="b_lu_start"
                  label="Zaaidatum"
                  description=""
                  disabled={!editable}
                />
                <DatePicker
                  form={form as unknown as UseFormReturn<FieldValues>}
                  name="b_lu_end"
                  label="Einddatum"
                  description=""
                  disabled={!editable}
                />
                {formCultivationAvailabilityWarning && (
                  <span className="text-destructive text-sm lg:col-span-2">
                    {formCultivationAvailabilityWarning}
                  </span>
                )}
              </div>
              <div className="grid items-end gap-4 lg:grid-cols-2">
                <Controller
                  name="m_cropresidue"
                  render={({ field, fieldState }) => (
                    <Field
                      orientation="horizontal"
                      data-invalid={fieldState.invalid}
                      className={cn(
                        "rounded-md border p-4",
                        /* Hide for non-cereals */ cultivation.b_lu_croprotation !== "cereal" &&
                          "invisible",
                      )}
                    >
                      <Checkbox
                        id={field.name}
                        checked={Boolean(field.value)}
                        onCheckedChange={field.onChange}
                        disabled={
                          !editable || form.formState.isSubmitting || fetcher.state !== "idle"
                        }
                      />
                      <FieldContent>
                        <FieldLabel htmlFor={field.name}>Gewasresten achterlaten</FieldLabel>
                        <FieldError errors={[fieldState.error]} />
                      </FieldContent>
                    </Field>
                  )}
                />
                <Controller
                  name="b_lu_variety"
                  render={({ field, fieldState }) => (
                    <Field>
                      <FieldLabel htmlFor={field.name}>Variëteit</FieldLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value ?? null}
                        items={b_lu_variety_options}
                        disabled={!editable || b_lu_variety_options.length === 0}
                      >
                        <FieldContent>
                          <SelectTrigger id={field.name}>
                            <SelectValue
                              placeholder={
                                b_lu_variety_options.length === 0
                                  ? "Geen variëteiten beschikbaar"
                                  : "Selecteer een variëteit"
                              }
                            />
                          </SelectTrigger>
                        </FieldContent>
                        <SelectContent>
                          {b_lu_variety_options.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
              </div>
              <div className={cn("flex justify-end", !editable ? "invisible" : "")}>
                <Button
                  type="submit"
                  disabled={form.formState.isSubmitting || fetcher.state !== "idle"}
                >
                  {form.formState.isSubmitting || fetcher.state !== "idle" ? (
                    <div className="flex items-center space-x-2">
                      <Spinner /> <p>Bijwerken...</p>
                    </div>
                  ) : (
                    <span>Bijwerken</span>
                  )}
                </Button>
              </div>
            </fieldset>
          </Form>
        </RemixFormProvider>
      </CardContent>
    </Card>
  )
}
