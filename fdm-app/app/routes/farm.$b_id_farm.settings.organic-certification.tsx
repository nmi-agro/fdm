import type { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  addOrganicCertification,
  checkPermission,
  listOrganicCertifications,
  removeOrganicCertification,
} from "@nmi-agro/fdm-core"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { ScrollText, Trash2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Controller } from "react-hook-form"
import {
  type ActionFunctionArgs,
  Form,
  type LoaderFunctionArgs,
  type MetaFunction,
  useLoaderData,
  useNavigation,
} from "react-router"
import { RemixFormProvider, useRemixForm } from "remix-hook-form"
import { dataWithSuccess } from "remix-toast"
import type { FarmSettingsHandle } from "~/components/blocks/farm-settings/page"
import { formSchema } from "~/components/blocks/organic-certification/schema"
import { DatePicker } from "~/components/custom/date-picker-v2"
import { Button } from "~/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Spinner } from "~/components/ui/spinner"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { extractFormValuesFromRequest } from "~/lib/form"
import { pickCurrentOrganicCertification } from "~/lib/organic-certification"

export const handle: FarmSettingsHandle = {
  settingsPage: {
    title: "Bio-certificaat",
    description: "Een geldig bio-certificaat telt mee voor de normen van het bedrijf.",
  },
}

export const meta: MetaFunction = () => {
  return [
    {
      title: `Bio-certificaat - Instellingen - Bedrijf | ${clientConfig.name}`,
    },
    {
      name: "description",
      content: "Bekijk of voeg een bio-certificaat voor dit bedrijf toe.",
    },
  ]
}

export async function loader({ request, params, url }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (b_id_farm === undefined) {
      throw new Error("missing: b_id_farm")
    }

    const session = await getSession(request)
    const organicCertifications = await listOrganicCertifications(
      fdm,
      session.principal_id,
      b_id_farm,
    )

    // The certificate that is valid now, as on the settings overview
    const organicCertification = pickCurrentOrganicCertification(organicCertifications)

    const farmWritePermission = await checkPermission(
      fdm,
      "farm",
      "write",
      b_id_farm,
      session.principal_id,
      url.pathname,
      false,
    )

    return { b_id_farm, organicCertification, farmWritePermission }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export async function action({ request, params }: ActionFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (b_id_farm === undefined) {
      throw new Error("missing: b_id_farm")
    }
    const session = await getSession(request)

    if (request.method === "POST") {
      const formValues = await extractFormValuesFromRequest(request, formSchema)

      const b_organic_traces = formValues.b_organic_traces
      const b_organic_skal = formValues.b_organic_skal
      const b_organic_issued = formValues.b_organic_issued
      const b_organic_expires = formValues.b_organic_expires

      await addOrganicCertification(
        fdm,
        session.principal_id,
        b_id_farm,
        b_organic_traces,
        b_organic_skal,
        b_organic_issued,
        b_organic_expires,
      )

      return dataWithSuccess("organic certification added", {
        message: "Bio-certificaat is toegevoegd! 🎉",
      })
    }
    if (request.method === "DELETE") {
      const formData = await request.formData()
      const b_id_organic = formData.get("b_id_organic")

      if (typeof b_id_organic !== "string") {
        throw new Error("missing: b_id_organic")
      }
      await removeOrganicCertification(fdm, session.principal_id, b_id_organic)
      return dataWithSuccess("organic certification deleted", {
        message: "Bio-certificaat is verwijderd",
      })
    }
    throw new Error("invalid method")
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export default function OrganicCertificationSettings() {
  const { organicCertification, farmWritePermission } = useLoaderData<typeof loader>()
  const navigation = useNavigation()

  const isDeleting = navigation.state !== "idle" && navigation.formMethod === "DELETE"

  if (!organicCertification) {
    // Unmounts once a certificate is added, so after a delete it starts closed again
    return <AddOrganicCertification canWrite={farmWritePermission} />
  }

  return (
    <Card>
      <CardContent>
        <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground text-sm">TRACES-nummer</dt>
            <dd className="font-medium">
              {organicCertification.b_organic_traces ? (
                <a
                  href={`https://webgate.ec.europa.eu/tracesnt/directory/publication/organic-operator/${organicCertification.b_organic_traces}.pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4"
                >
                  {organicCertification.b_organic_traces}
                </a>
              ) : (
                <span>Onbekend</span>
              )}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground text-sm">SKAL-nummer</dt>
            <dd className="font-medium">{organicCertification.b_organic_skal || "Onbekend"}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground text-sm">Geldig vanaf</dt>
            <dd className="font-medium">
              {organicCertification.b_organic_issued
                ? format(new Date(organicCertification.b_organic_issued), "PP", { locale: nl })
                : "Onbekend"}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground text-sm">Verloopt op</dt>
            <dd className="font-medium">
              {organicCertification.b_organic_expires
                ? format(new Date(organicCertification.b_organic_expires), "PP", { locale: nl })
                : "Geen einddatum"}
            </dd>
          </div>
        </dl>
      </CardContent>
      {farmWritePermission ? (
        <CardFooter className="justify-end border-t">
          <Dialog>
            <DialogTrigger
              render={
                <Button variant="outline" size="sm">
                  <Trash2 className="mr-2 h-4 w-4" />
                  Verwijderen
                </Button>
              }
            />
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Weet u het zeker?</DialogTitle>
                <DialogDescription>
                  Deze actie kan niet ongedaan worden gemaakt. Dit zal het bio-certificaat permanent
                  verwijderen.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose render={<Button variant="outline">Annuleren</Button>} />
                <Form method="delete">
                  <input
                    type="hidden"
                    name="b_id_organic"
                    value={organicCertification.b_id_organic}
                  />
                  <Button type="submit" variant="destructive" disabled={isDeleting}>
                    {isDeleting ? (
                      <div className="flex items-center space-x-2">
                        <Spinner />
                        <span>Verwijderen...</span>
                      </div>
                    ) : (
                      <span>Verwijderen</span>
                    )}
                  </Button>
                </Form>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardFooter>
      ) : null}
    </Card>
  )
}

/**
 * The page without a certificate: an empty state that opens the form to add one in place.
 */
function AddOrganicCertification({ canWrite }: { canWrite: boolean }) {
  const [adding, setAdding] = useState(false)

  if (adding) {
    return <OrganicCertificationForm onCancel={() => setAdding(false)} />
  }

  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ScrollText />
        </EmptyMedia>
        <EmptyTitle>Dit bedrijf heeft geen bio-certificaat</EmptyTitle>
        <EmptyDescription>
          {canWrite
            ? "Heeft het bedrijf een bio-certificaat? Voeg het toe, zodat het meetelt voor de normen."
            : "Een eigenaar of adviseur kan een bio-certificaat toevoegen."}
        </EmptyDescription>
      </EmptyHeader>
      {canWrite ? (
        <EmptyContent>
          <Button onClick={() => setAdding(true)}>Bio-certificaat toevoegen</Button>
        </EmptyContent>
      ) : null}
    </Empty>
  )
}

/**
 * The form to add a certificate, on the page itself. The dates sit side by side, as do the two
 * numbers. Once the certificate is saved, the page shows it instead of this form.
 */
function OrganicCertificationForm({ onCancel }: { onCancel: () => void }) {
  const form = useRemixForm<z.input<typeof formSchema>, any, z.output<typeof formSchema>>({
    mode: "onTouched",
    resolver: zodResolver(formSchema),
    defaultValues: {
      b_organic_traces: "",
      b_organic_skal: "",
      b_organic_issued: undefined, // DatePicker handles undefined for initial state
      b_organic_expires: undefined,
    },
  })

  // The form replaces the button that opened it, so focus moves to its first field (the date
  // picker makes its own input id, so it is found through the fieldset)
  const fieldsetRef = useRef<HTMLFieldSetElement>(null)
  useEffect(() => {
    fieldsetRef.current?.querySelector("input")?.focus()
  }, [])

  return (
    <RemixFormProvider {...form}>
      <Form onSubmit={form.handleSubmit} method="POST">
        <Card>
          <CardHeader>
            <CardTitle>Bio-certificaat toevoegen</CardTitle>
            <CardDescription>Vul de gegevens van het bio-certificaat in.</CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset
              ref={fieldsetRef}
              disabled={form.formState.isSubmitting}
              className="grid gap-x-6 gap-y-6 sm:grid-cols-2"
            >
              {/* An emptied date is `null` in the picker; the schema expects `undefined` for
                  "not filled in" (coercing `null` would give 1 January 1970) */}
              <Controller
                name="b_organic_issued"
                control={form.control}
                render={({ field, fieldState }) => (
                  <DatePicker
                    label="Startdatum"
                    description="De datum waarop het certificaat is ingegaan."
                    field={{ ...field, onChange: (value) => field.onChange(value ?? undefined) }}
                    fieldState={fieldState}
                    required
                  />
                )}
              />
              <Controller
                name="b_organic_expires"
                control={form.control}
                render={({ field, fieldState }) => (
                  <DatePicker
                    label="Einddatum"
                    description="De datum waarop het certificaat verloopt."
                    field={{ ...field, onChange: (value) => field.onChange(value ?? undefined) }}
                    fieldState={fieldState}
                  />
                )}
              />
              <Controller
                name="b_organic_traces"
                render={({ field, fieldState }) => (
                  <Field>
                    <FieldLabel htmlFor="b_organic_traces">TRACES-nummer</FieldLabel>
                    <FieldContent>
                      <Input id="b_organic_traces" aria-invalid={fieldState.invalid} {...field} />
                    </FieldContent>
                    <FieldDescription>
                      Het volledige documentnummer volgens de EU Traces-database.
                    </FieldDescription>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <Controller
                name="b_organic_skal"
                render={({ field, fieldState }) => (
                  <Field>
                    <FieldLabel htmlFor="b_organic_skal">SKAL-nummer</FieldLabel>
                    <FieldContent>
                      <Input id="b_organic_skal" aria-invalid={fieldState.invalid} {...field} />
                    </FieldContent>
                    <FieldDescription>Het SKAL-nummer van de certificering.</FieldDescription>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            </fieldset>
          </CardContent>
          <CardFooter className="justify-end gap-2 border-t">
            <Button
              type="button"
              variant="outline"
              // Keep focus in the field on press: its blur would show a "verplicht" error that
              // moves this button down before the click lands
              onMouseDown={(event) => event.preventDefault()}
              onClick={onCancel}
              disabled={form.formState.isSubmitting}
            >
              Annuleren
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? <Spinner /> : null}
              <span>Toevoegen</span>
            </Button>
          </CardFooter>
        </Card>
      </Form>
    </RemixFormProvider>
  )
}
