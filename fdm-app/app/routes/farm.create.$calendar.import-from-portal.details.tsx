import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm, useWatch } from "react-hook-form"
import { type MetaFunction, NavLink, redirect, useLocation, useNavigate } from "react-router"
import type { PortalImportRetryState } from "~/components/blocks/portal-import/run-import"
import type { HelpHandle } from "~/lib/manual/help-targets"
import {
  isValidKvkNumber,
  KVK_NUMBER_ERROR,
  KvkLookupButton,
  KvkLookupStatus,
  useKvkLookup,
} from "~/components/blocks/farm/kvk-lookup"
import { PortalImportActions } from "~/components/blocks/portal-import/actions"
import {
  type PortalImportFarmDetails,
  type PortalImportFarmDetailsInput,
  PortalImportFarmDetailsSchema,
} from "~/components/blocks/portal-import/farm-details"
import { PortalImportPage } from "~/components/blocks/portal-import/page"
import { portalImportPath } from "~/components/blocks/portal-import/paths"
import { Button, buttonVariants } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Field, FieldDescription, FieldError, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Textarea } from "~/components/ui/textarea"
import { isKvkConfigured } from "~/integrations/kvk.server"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  assertPortalImportConfigured,
  type AppLookupResult,
  lookupLegacyFarmOfUser,
} from "~/lib/portal-import.server"
import type { Route } from "./+types/farm.create.$calendar.import-from-portal.details"

export const handle: HelpHandle = { help: "nmi-portal" }

export const meta: MetaFunction = () => {
  return [
    { title: `Bedrijfsgegevens - Importeren uit NMI Portal | ${clientConfig.name}` },
    {
      name: "description",
      content: "Controleer de gegevens van uw bedrijf voordat u het importeert uit NMI Portal.",
    },
  ]
}

/**
 * Looks the legacy farm up again for its name. When it can't be imported (any more), the user goes
 * back to the lookup page, which says why.
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  let lookup: AppLookupResult
  try {
    assertPortalImportConfigured()
    const session = await getSession(request)
    lookup = await lookupLegacyFarmOfUser(fdm, session.principal_id)
  } catch (err) {
    throw handleLoaderError(err)
  }
  // Outside the try, so the redirect is not handled as an error
  if (lookup.result !== "found" || !/^\d{4}$/.test(params.calendar)) {
    throw redirect(portalImportPath(params.calendar))
  }
  return {
    calendar: params.calendar,
    // A farm without a name of its own in NMI Portal starts as "Mijn Bedrijf"
    b_name_farm: lookup.farm.b_name_farm ?? "Mijn Bedrijf",
    hasPortalName: lookup.farm.b_name_farm !== null,
    isKvkConfigured: isKvkConfigured(),
  }
}

/**
 * First step of the NMI Portal import: the user confirms the name of the farm, which comes from
 * NMI Portal, and adds the KvK number, looked up in the Handelsregister, or the address by hand.
 * These details replace those of NMI Portal. The next page checks the crops and then starts the
 * import with them.
 */
export default function PortalImportDetailsPage({ loaderData }: Route.ComponentProps) {
  const { calendar, b_name_farm, hasPortalName, isKvkConfigured } = loaderData
  const navigate = useNavigate()
  const location = useLocation()
  // After a failed import, the progress page sends the details back, so they need no new typing
  const retryState = location.state as Partial<PortalImportRetryState> | null
  const previous = retryState?.details

  const form = useForm<PortalImportFarmDetailsInput, unknown, PortalImportFarmDetails>({
    mode: "onTouched",
    resolver: zodResolver(PortalImportFarmDetailsSchema),
    defaultValues: {
      b_name_farm: previous?.b_name_farm ?? b_name_farm,
      b_businessid_farm: previous?.b_businessid_farm ?? "",
      b_address_farm: previous?.b_address_farm ?? "",
      b_postalcode_farm: previous?.b_postalcode_farm ?? "",
    },
  })

  const kvkNumber = useWatch({ control: form.control, name: "b_businessid_farm" })
  // The name stays the one from NMI Portal; the Handelsregister fills in the address
  const kvkLookup = useKvkLookup(kvkNumber ?? "", (result) => {
    if (result.status !== "found") return
    const options = { shouldDirty: true, shouldValidate: true }
    form.setValue("b_address_farm", result.address ?? "", options)
    // Also without a postcode, so the postcode of a previous address doesn't stay
    form.setValue("b_postalcode_farm", result.postalcode ?? "", options)
  })

  const lookupKvk = () => {
    if (!isValidKvkNumber(kvkNumber)) {
      form.setError("b_businessid_farm", { message: KVK_NUMBER_ERROR }, { shouldFocus: true })
      return
    }
    form.clearErrors("b_businessid_farm")
    kvkLookup.lookup(kvkNumber ?? "")
  }

  const goToGrassland = form.handleSubmit(() => {
    void navigate(`/farm/create/${calendar}/import-from-portal/grassland`, {
      state: {
        details: form.getValues(),
        grassland: retryState?.grassland,
        grazingCount: retryState?.grazingCount,
      } satisfies PortalImportRetryState,
    })
  })

  return (
    <PortalImportPage step="details">
      <Card className="mx-auto w-full max-w-2xl overflow-visible pb-0">
        <form
          onSubmit={goToGrassland}
          onKeyDown={(event) => {
            // The import runs once, so the user goes on only with the button, not with Enter
            if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
              event.preventDefault()
            }
          }}
          noValidate
          className="flex flex-col gap-6"
        >
          <CardHeader>
            <CardTitle>
              <h3>Bedrijfsgegevens</h3>
            </CardTitle>
            <CardDescription>
              <span>
                {isKvkConfigured
                  ? "Controleer de naam van uw bedrijf. Vul uw KvK-nummer in om het adres op te halen uit het Handelsregister, of vul het adres zelf in."
                  : "Controleer de naam van uw bedrijf en vul het KvK-nummer en het adres in als u ze bij de hand heeft."}
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="b_name_farm"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="sm:col-span-2">
                  <FieldLabel htmlFor="b_name_farm">Bedrijfsnaam</FieldLabel>
                  <Input
                    id="b_name_farm"
                    autoComplete="organization"
                    aria-required="true"
                    aria-invalid={fieldState.invalid}
                    {...field}
                  />
                  <FieldDescription>
                    <span key={hasPortalName ? "portal" : "default"}>
                      {hasPortalName
                        ? "Zoals in NMI Portal. U kunt de naam aanpassen."
                        : "Uw bedrijf had in NMI Portal geen eigen naam. Pas de naam gerust aan."}
                    </span>
                  </FieldDescription>
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="b_businessid_farm"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="sm:col-span-2">
                  <FieldLabel htmlFor="b_businessid_farm">KvK-nummer</FieldLabel>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="b_businessid_farm"
                      placeholder="12345678"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={8}
                      className="sm:max-w-48"
                      aria-invalid={fieldState.invalid}
                      {...field}
                      onChange={(event) => {
                        field.onChange(event)
                        // Drop the error of an incomplete number as soon as it is complete
                        if (fieldState.invalid && isValidKvkNumber(event.target.value)) {
                          form.clearErrors("b_businessid_farm")
                        }
                      }}
                      onKeyDown={(event) => {
                        // Enter looks up the KvK number instead of starting the import
                        if (isKvkConfigured && event.key === "Enter") {
                          event.preventDefault()
                          lookupKvk()
                        }
                      }}
                    />
                    {isKvkConfigured && (
                      <KvkLookupButton
                        variant="outline"
                        isLoading={kvkLookup.isLoading}
                        onLookup={lookupKvk}
                      />
                    )}
                  </div>
                  <FieldDescription>Optioneel</FieldDescription>
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  <KvkLookupStatus result={kvkLookup.result} />
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="b_address_farm"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="sm:col-span-2">
                  <FieldLabel htmlFor="b_address_farm">Adres</FieldLabel>
                  <Textarea
                    id="b_address_farm"
                    placeholder="Bv. Nieuwe Kanaal 7, Wageningen"
                    rows={2}
                    maxLength={300}
                    autoComplete="street-address"
                    aria-invalid={fieldState.invalid}
                    {...field}
                  />
                  <FieldDescription>Optioneel</FieldDescription>
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="b_postalcode_farm"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="b_postalcode_farm">Postcode</FieldLabel>
                  <Input
                    id="b_postalcode_farm"
                    placeholder="1234 AB"
                    maxLength={7}
                    autoComplete="postal-code"
                    aria-invalid={fieldState.invalid}
                    {...field}
                  />
                  <FieldDescription>Optioneel</FieldDescription>
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            <p className="text-sm sm:col-span-2">
              Er wordt een nieuw bedrijf aangemaakt met deze gegevens en de gegevens uit NMI Portal.
              Een bedrijf kunt u één keer importeren.
            </p>
          </CardContent>
          <PortalImportActions className="rounded-b-xl px-(--card-spacing)">
            <Button type="submit">Verder</Button>
            <NavLink
              to={portalImportPath(calendar)}
              className={buttonVariants({ variant: "ghost" })}
            >
              Terug
            </NavLink>
          </PortalImportActions>
        </form>
      </Card>
    </PortalImportPage>
  )
}
