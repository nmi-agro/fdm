import { zodResolver } from "@hookform/resolvers/zod"
import { Building, X } from "lucide-react"
import { useEffect, useRef, useState, useTransition } from "react"
import { Controller, useWatch } from "react-hook-form"
import { useFetcher, type HTMLFormMethod } from "react-router"
import { RemixFormProvider, useRemixForm } from "remix-hook-form"
import z from "zod"
import type { ParsedOrganization } from "~/lib/organization-helpers"
import {
  cropProfilePicture,
  MAX_SIZE_BYTES,
  ProfilePictureInput,
} from "~/components/blocks/profile/profile-picture-manager"
import { Button } from "~/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import { Field, FieldError, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Spinner } from "~/components/ui/spinner"
import { Textarea } from "~/components/ui/textarea"
import { AcceptedFarmRolesFields } from "./accepted-farm-roles-fields"
import { OrganizationInfoSchema } from "./schema"

const FormSchema = OrganizationInfoSchema.extend({ intent: z.literal("update_organization_info") })

/** A new organization accepts the advisor and researcher roles unless the user changes it. */
const DEFAULT_ACCEPTED_FARM_ROLES = ["advisor", "researcher"] as const

/**
 * Builds a slug from the organization's name. It removes non-alphanumeric characters,
 * replacing the rest with -. Sequences of more than one - are collapsed to one - too.
 * @param name Name of the organization as filled-in by the user.
 */
export function convertOrganizationNameToSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-") // Replace non-alphanumeric with -
    .replace(/--+/g, "-") // Replace multiple - with single -
    .replace(/^-|-$/g, "") // Trim - from start and end
}

export function OrganizationSettingsForm({
  className,
  organization,
  action,
  method = "POST",
  canModify,
  profilePictureField,
  acceptedFarmRolesField = false,
}: {
  className?: string
  organization?: ParsedOrganization
  action?: string
  method?: HTMLFormMethod
  canModify: boolean
  profilePictureField: boolean
  /** Show the farm roles the organization accepts (advisor and researcher checked); used when creating an organization. */
  acceptedFarmRolesField?: boolean
}) {
  const fetcher = useFetcher()

  const [profilePictureFiles, setProfilePictureFiles] = useState<File[]>([])

  const [isProcessingForm, processForm] = useTransition()

  const formRef = useRef<HTMLFormElement>(null)
  const form = useRemixForm({
    mode: "onTouched",
    resolver: zodResolver(FormSchema),
    fetcher: fetcher,
    stringifyAllValues: false,
    submitHandlers: {
      async onValid() {
        if (!formRef.current) return
        const formData = new FormData(formRef.current)
        processForm(async () => {
          const formDataWithCroppedPic = await cropProfilePicture(formData)
          void fetcher.submit(formDataWithCroppedPic, {
            method: "post",
            encType: "multipart/form-data",
          })
        })
      },
    },
    defaultValues: {
      intent: "update_organization_info" as const,
      name: organization?.name,
      slug: organization?.slug,
      description: organization?.metadata?.data?.description,
    },
  })

  // Update slug when name changes.
  // Unless editing an organization, then always set to the organization's current slug.
  const formOrganizationName = useWatch({ control: form.control, name: "name" })
  const formOrganizationSlug = useWatch({ control: form.control, name: "slug" })
  const currentOrganizationSlug = organization?.slug
  const formSetValue = form.setValue
  useEffect(() => {
    // If editing an organization and it has a slug defined do not submit a slug
    if (typeof currentOrganizationSlug === "string") {
      if (formOrganizationSlug !== currentOrganizationSlug) {
        formSetValue("slug", currentOrganizationSlug)
      }
      return
    }

    // Can't do anything if the organization name is not filled in
    if (!formOrganizationName) return

    // Update the slug based on the name the user has inputted
    const newSlug = convertOrganizationNameToSlug(formOrganizationName)
    if (formOrganizationSlug !== newSlug) {
      formSetValue("slug", newSlug)
    }
  }, [formSetValue, currentOrganizationSlug, formOrganizationName, formOrganizationSlug])

  const isSubmitting = isProcessingForm || fetcher.state !== "idle"
  const disabled = !canModify || isSubmitting
  return (
    <Card className={className}>
      <RemixFormProvider {...form}>
        <fetcher.Form
          ref={formRef}
          action={action}
          method={method}
          onSubmit={form.handleSubmit}
          className="flex flex-col gap-6"
        >
          <CardHeader>
            <CardTitle>Organisatiegegevens</CardTitle>
            <CardDescription>Voer de gegevens van je organisatie in.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <fieldset disabled={disabled} className="space-y-4">
              <input type="hidden" name="intent" value="update_organization_info" />
              <Controller
                name="name"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel>Naam organisatie</FieldLabel>
                    <Input {...field} value={field.value ?? ""} type="text" required />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
              <Controller
                name="slug"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel>Organisatie ID</FieldLabel>
                    <Input
                      {...field}
                      value={field.value ?? ""}
                      type="text"
                      readOnly
                      className="text-muted-foreground pointer-events-none"
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
              <Controller
                name="description"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel>Beschrijving</FieldLabel>
                    <Textarea
                      placeholder="Een korte toelichting op je organisatie zodat andere gebruikers er meer te weten over komen."
                      className="resize-none"
                      {...field}
                      value={field.value ?? ""}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
              {profilePictureField && (
                <Field>
                  <FieldLabel>Logo (optioneel)</FieldLabel>
                  <div className="relative mx-auto max-w-sm">
                    <ProfilePictureInput
                      frameShape="rectangle"
                      cropBounds="outer"
                      files={profilePictureFiles}
                      onFilesChange={setProfilePictureFiles}
                      maxFileSize={MAX_SIZE_BYTES}
                      avatarFallback={<Building className="text-muted-foreground size-3/4" />}
                    />
                    {profilePictureFiles.length > 0 ? (
                      <Button
                        variant="ghost"
                        type="button"
                        onClick={() => setProfilePictureFiles([])}
                        className="hover:text-destructive absolute top-2 right-2 size-auto text-gray-100 has-[>svg]:px-1 has-[>svg]:py-1"
                        title="Logo verwijderen"
                        aria-label="Logo verwijderen"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </Field>
              )}
              {acceptedFarmRolesField ? (
                <AcceptedFarmRolesFields
                  defaultRoles={DEFAULT_ACCEPTED_FARM_ROLES}
                  defaultFarmRole="advisor"
                  disabled={disabled}
                />
              ) : null}
            </fieldset>
          </CardContent>
          <CardFooter className="flex-row justify-end">
            <Button type="submit" disabled={disabled}>
              {isSubmitting && <Spinner />}
              <span key={organization ? "update" : "create"}>
                {organization ? "Bijwerken" : "Aanmaken"}
              </span>
            </Button>
          </CardFooter>
        </fetcher.Form>
      </RemixFormProvider>
    </Card>
  )
}
