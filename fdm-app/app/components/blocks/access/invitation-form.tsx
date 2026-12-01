import type { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { User, Users } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useWatch } from "react-hook-form"
import { Form, useNavigation, useSubmit } from "react-router"
import { RemixFormProvider, useRemixForm } from "remix-hook-form"
import isEmail from "validator/lib/isEmail"
import { AutoComplete } from "~/components/custom/autocomplete"
import { Button } from "~/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { Spinner } from "~/components/ui/spinner"
import { AccessFormSchema } from "~/lib/schemas/access.schema"
import { FARM_ROLES } from "./principal-row"

// Define the type for the principal object based on usage
type Principal = {
  username: string
  email?: string | null
  displayUserName: string | null
  image?: string | null
  initials: string
  role: string
  type: "user" | "organization"
  status: "active" | "pending"
  invitation_id?: string
  invitation_expires_at?: Date | string
}

type InvitationFormProps = {
  principals: Principal[]
}

export const InvitationForm = ({ principals }: InvitationFormProps) => {
  const submit = useSubmit()
  const navigation = useNavigation()
  const isSubmitting = navigation.state !== "idle"
  const wasSubmitting = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)
  const [selectedValue, setSelectedValue] = useState<string>("")
  // Farm roles the selected organization accepts; null when no organization is selected.
  // Derived from the selection, so clearing the selection after a submit also clears it.
  const [acceptedRolesOfSelection, setAcceptedRoles] = useState<string[] | null>(null)
  const acceptedRoles = selectedValue ? acceptedRolesOfSelection : null
  const roleOptions = FARM_ROLES.filter(
    (option) => acceptedRoles === null || acceptedRoles.includes(option.value),
  )
  const acceptsNoRoles = acceptedRoles !== null && acceptedRoles.length === 0
  const form = useRemixForm<z.infer<typeof AccessFormSchema>>({
    mode: "onTouched",
    resolver: zodResolver(AccessFormSchema),
    defaultValues: {
      role: "advisor", // Set default role
      intent: "invite_user",
    },
    submitHandlers: {
      onValid: (data) => {
        void submit(
          {
            username: data.username ?? "",
            role: (data.role as string) ?? "advisor",
            intent: "invite_user",
          },
          { method: "post" },
        )
      },
    },
  })

  const selectedRole = useWatch({ control: form.control, name: "role" })

  // Reset form and autocomplete input when submission completes
  const formGetValues = form.getValues
  const formReset = form.reset
  useEffect(() => {
    if (wasSubmitting.current && navigation.state === "idle") {
      setSelectedValue("")
      formReset({ role: formGetValues("role"), intent: "invite_user" })
    }
    wasSubmitting.current = navigation.state !== "idle"
  }, [navigation.state, formReset, formGetValues])

  // Define icon map for AutoComplete
  const iconMap = { user: User, organization: Users }

  return (
    <RemixFormProvider {...form}>
      <Form ref={formRef} method="post" onSubmit={form.handleSubmit} className="space-y-2">
        <fieldset disabled={isSubmitting} className="flex items-center justify-between space-x-4">
          <AutoComplete
            className="flex-1"
            lookupUrl="/api/lookup/principal"
            excludeValues={principals.flatMap((p) =>
              p.email ? [p.username, p.email] : [p.username],
            )}
            iconMap={iconMap}
            selectedValue={selectedValue}
            onSelectedValueChange={(value, item) => {
              setSelectedValue(value ?? "")
              form.setValue("username", value ?? "", { shouldTouch: true })
              const accepted = item?.meta?.acceptedFarmRoles
              const nextAccepted = Array.isArray(accepted) ? (accepted as string[]) : null
              setAcceptedRoles(nextAccepted)
              // Switch to the least-privileged role the organization accepts when the chosen one is not
              if (nextAccepted?.length && !nextAccepted.includes(form.getValues("role") ?? "")) {
                const fallback = (["researcher", "advisor", "owner"] as const).find((role) =>
                  nextAccepted.includes(role),
                )
                if (fallback) form.setValue("role", fallback)
              }
            }}
            emptyMessage={(value) => {
              const typedEmail = value.trim().toLowerCase()
              // The lookup hides principals that already have access, so detect them here
              const existingPrincipal = principals.find(
                (p) =>
                  p.username.toLowerCase() === typedEmail || p.email?.toLowerCase() === typedEmail,
              )
              if (existingPrincipal) {
                return existingPrincipal.status === "pending"
                  ? `${value.trim()} is al uitgenodigd.`
                  : `${value.trim()} heeft al toegang.`
              }
              if (isEmail(value.trim())) {
                return (
                  <button
                    className="w-full cursor-pointer text-center hover:underline"
                    onClick={() => {
                      form.setValue("username", value.trim(), {
                        shouldTouch: true,
                        shouldValidate: true,
                      })
                      formRef.current?.requestSubmit()
                    }}
                    type="button"
                  >
                    Nodig {value.trim()} uit voor toegang als{" "}
                    {form.getValues("role") === "owner"
                      ? "eigenaar"
                      : form.getValues("role") === "advisor"
                        ? "adviseur"
                        : "onderzoeker"}
                    .
                  </button>
                )
              }
              return value.includes("@")
                ? "Vul het volledige e-mailadres in."
                : "Geen organisatie gevonden. Wil je een persoon toevoegen? Vul dan het volledige e-mailadres in."
            }}
            placeholder="Vul een volledig e-mailadres of organisatienaam in"
            allowValuesOutsideList={true}
            disabled={isSubmitting}
            form={form} // Pass the form instance
            name="username" // Name for remix-hook-form registration
          />
          <div className="flex items-center justify-end space-x-2">
            <Select
              value={selectedRole}
              name="role"
              items={roleOptions}
              disabled={acceptsNoRoles}
              onValueChange={(value) =>
                form.setValue("role", value as "owner" | "advisor" | "researcher")
              }
            >
              <SelectTrigger className="ml-auto w-[150px]">
                <SelectValue placeholder="Selecteer rol" />
              </SelectTrigger>
              <SelectContent>
                {roleOptions.map((desc) => (
                  <SelectItem key={desc.value} value={desc.value}>
                    {desc.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="default"
              className="shrink-0"
              name="intent" // Ensure intent is part of submission
              value="invite_user"
              type="submit"
              disabled={acceptsNoRoles}
            >
              {isSubmitting ? (
                <span key="submitting" className="sr-only">
                  <Spinner /> Uitnodigen
                </span>
              ) : (
                <span key="idle">Uitnodigen</span>
              )}
            </Button>
          </div>
        </fieldset>
        {acceptsNoRoles ? (
          <p key="reports-only" role="status" className="text-sm">
            Deze organisatie vraagt geen toegang tot je bedrijf, alleen rapporten.
          </p>
        ) : roleOptions.length < FARM_ROLES.length ? (
          <p key="limited-roles" role="status" className="text-muted-foreground text-sm">
            {`Deze organisatie neemt alleen de ${roleOptions.length > 1 ? "rollen" : "rol"} ${roleOptions.map((option) => option.label).join(" en ")} aan.`}
          </p>
        ) : (
          <p key="hint" className="text-muted-foreground text-sm">
            Personen voeg je toe met hun volledige e-mailadres, bijvoorbeeld naam@bedrijf.nl.
            Organisaties kun je op naam zoeken.
          </p>
        )}
      </Form>
    </RemixFormProvider>
  )
}
