import { listOrganizationRolesOfUser } from "@nmi-agro/fdm-core"
import { Plus } from "lucide-react"
import { NavLink, useLoaderData } from "react-router"
import { dataWithError, redirectWithSuccess } from "remix-toast"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { OrganizationCard } from "~/components/blocks/organization/organization-card"
import { PendingOrganizationInvitationCard } from "~/components/blocks/organization/pending-organization-invitation"
import { buttonVariants } from "~/components/ui/button"
import { Card, CardDescription, CardTitle } from "~/components/ui/card"
import { Empty, EmptyContent, EmptyHeader } from "~/components/ui/empty"
import { auth, getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { extractFormValuesFromRequest } from "~/lib/form"
import { parseOrganizationMetadata } from "~/lib/organization-helpers"
import { withOrganizationVerification } from "~/lib/organization-verification.server"
import type { Route } from "./+types/organization._index"
import { AccessFormSchema } from "../lib/schemas/access.schema"

// Meta
export const meta: Route.MetaFunction = () => {
  return [
    {
      title: `Organisaties | ${clientConfig.name}`,
    },
    {
      name: "description",
      content: "Bekijk de organisaties waarvan je lid bent.",
    },
  ]
}

export async function loader({ request }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)

    // The roles of the user in all organizations come from one read, instead of listing the
    // members of every organization
    const [organizationsRaw, organizationRoles, invitations] = await Promise.all([
      auth.api.listOrganizations({ headers: request.headers }),
      listOrganizationRolesOfUser(fdm, session.principal_id, session.principal_id),
      auth.api.listUserInvitations({ headers: request.headers }),
    ])

    const organizations = organizationsRaw.map((org) => {
      const userRoles = organizationRoles.get(org.id) ?? []
      const orderedUserRoles = (["owner", "admin", "member"] as const).filter((r) =>
        userRoles.includes(r),
      )
      return {
        ...org,
        userRoles: orderedUserRoles,
        metadata: parseOrganizationMetadata(org),
      }
    })

    return { organizations, invitations: await withOrganizationVerification(invitations) }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export default function OrganizationsIndex() {
  const { organizations, invitations } = useLoaderData<typeof loader>()

  return (
    <div>
      <FarmTitle
        title="Mijn organisaties"
        description="Organisaties stellen je in staat om met anderen samen te werken. Je kunt organisaties aanmaken of lid worden om samen gegevens te beheren."
      />
      {organizations.length > 0 || invitations.length > 0 ? (
        <>
          {organizations.length > 0 && (
            <div className="grid gap-6 p-6 md:p-10 md:pt-0 lg:grid-cols-2 xl:grid-cols-3">
              {organizations.map((organization) => (
                <OrganizationCard key={organization.id} organization={organization} />
              ))}

              <Card className="hover:border-primary/50 hover:bg-muted/50 flex flex-col border-dashed transition-all">
                <NavLink
                  to="/organization/new"
                  className="flex h-full flex-col items-center justify-center"
                >
                  <div className="bg-muted text-muted-foreground mb-4 flex h-12 w-12 items-center justify-center rounded-full">
                    <Plus className="h-6 w-6" />
                  </div>
                  <CardTitle>Nieuwe organisatie</CardTitle>
                  <CardDescription>Voeg een extra organisatie toe aan je account.</CardDescription>
                </NavLink>
              </Card>
            </div>
          )}
          {invitations.length > 0 && (
            <>
              {organizations.length > 0 && (
                <FarmTitle
                  title="Openstaande uitnodigingen naar organisaties"
                  description="Je hebt uitnodigingen ontvangen voor toegang tot de volgende organisaties."
                />
              )}
              <div className="grid gap-6 p-6 md:p-10 md:pt-0 lg:grid-cols-2 xl:grid-cols-3">
                {invitations.map((invitation) => (
                  <PendingOrganizationInvitationCard key={invitation.id} invitation={invitation} />
                ))}
              </div>
            </>
          )}
        </>
      ) : (
        <div className="mx-auto flex flex-col items-center justify-center space-y-6 sm:w-87.5">
          <Empty>
            <EmptyHeader>Het lijkt erop dat je nog geen organisatie hebt.</EmptyHeader>
            <EmptyContent>
              <NavLink to="/organization/new" className={buttonVariants({})} data-slot="button">
                Maak een organisatie
              </NavLink>
              <p className="text-muted-foreground text-center text-sm">
                of je kunt organisaties vragen om je uit te nodigen.
              </p>
            </EmptyContent>
          </Empty>
        </div>
      )}
    </div>
  )
}

export async function action({ request }: Route.ActionArgs) {
  try {
    const formValues = await extractFormValuesFromRequest(request, AccessFormSchema)

    // getSession call is important to validate session
    await getSession(request)

    if (formValues.intent === "accept_organization_invitation") {
      if (!formValues.invitation_id) {
        return dataWithError(null, "Ontbrekend uitnodigings-ID")
      }
      await auth.api.acceptInvitation({
        headers: request.headers,
        body: { invitationId: formValues.invitation_id },
      })
      return redirectWithSuccess("/organization", {
        message: "Uitnodiging geaccepteerd! 🎉",
      })
    }
    if (formValues.intent === "decline_organization_invitation") {
      if (!formValues.invitation_id) {
        return dataWithError(null, "Ontbrekend uitnodigings-ID")
      }
      await auth.api.rejectInvitation({
        headers: request.headers,
        body: { invitationId: formValues.invitation_id },
      })
      return redirectWithSuccess("/organization", {
        message: "Uitnodiging geweigerd.",
      })
    }
    throw new Error("invalid intent")
  } catch (error) {
    return handleActionError(error)
  }
}
