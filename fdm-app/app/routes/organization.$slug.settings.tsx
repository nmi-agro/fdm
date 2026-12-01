import {
  getPrincipal,
  listFarmsWithUnacceptedRole,
  revokeOrganizationFromFarm,
} from "@nmi-agro/fdm-core"
import { FileUpload, parseFormData } from "@remix-run/form-data-parser"
import imageSize from "image-size"
import { Building } from "lucide-react"
import crypto from "node:crypto"
import { data, useLoaderData } from "react-router"
import { dataWithError, dataWithSuccess, redirectWithSuccess } from "remix-toast"
import z from "zod"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { FarmAccessCard } from "~/components/blocks/organization/farm-access-card"
import { OrganizationSettingsForm } from "~/components/blocks/organization/form"
import { OrganizationInfoSchema } from "~/components/blocks/organization/schema"
import { detectExistingProfilePictureObjectKey } from "~/components/blocks/profile/detect-existing.server"
import {
  ProfilePictureManager,
  MAX_SIZE_BYTES,
  MAX_DIMENSIONS,
} from "~/components/blocks/profile/profile-picture-manager"
import { ProfilePictureSchema } from "~/components/blocks/profile/profile-picture-schema"
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar"
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card"
import { buildObjectKey, deleteObject, uploadObject } from "~/integrations/gcs.server"
import { auth, getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { parseOrganizationMetadata } from "~/lib/organization-helpers"
import { ALLOWED_IMAGE_MIME_TYPES, getFileExtensionFromMime } from "~/lib/upload-utils"
import { readAndValidateFileUpload } from "~/lib/upload-utils.server"
import type { Route } from "./+types/organization.$slug.settings"

// Meta
export const meta: Route.MetaFunction = () => {
  return [
    {
      title: `Instellingen - Organisatie | ${clientConfig.name}`,
    },
    {
      name: "description",
      content: "Bekijk en bewerk de gegevens van jouw organisatie.",
    },
  ]
}

export async function loader({ params, request }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)

    const organizations = await auth.api.listOrganizations({
      headers: request.headers,
    })

    const organizationRaw = organizations.find((org) => org.slug === params.slug)

    if (!organizationRaw) {
      throw data("Organisatie niet gevonden.", {
        status: 404,
        statusText: "Organisatie niet gevonden.",
      })
    }

    const members = (
      await auth.api.listMembers({
        headers: request.headers,
        query: {
          organizationId: organizationRaw.id,
        },
      })
    ).members

    // Determine permissions
    const currentUserMember = members.find((m) => m.userId === session.principal_id)
    const role = currentUserMember?.role ?? "viewer"
    const organizationEditPermission = role === "owner" || role === "admin"

    const organization = {
      ...organizationRaw,
      metadata: parseOrganizationMetadata(organizationRaw),
    }

    const [principal, farmsWithUnacceptedRole] = await Promise.all([
      getPrincipal(fdm, organizationRaw.id),
      listFarmsWithUnacceptedRole(fdm, session.principal_id, organizationRaw.id),
    ])

    return {
      organization: organization,
      organizationEditPermission: organizationEditPermission,
      acceptedFarmRoles: principal?.acceptedFarmRoles ?? [],
      farmsWithUnacceptedRole: farmsWithUnacceptedRole,
    }
  } catch (e) {
    throw handleLoaderError(e)
  }
}

/**
 * Renders a form for updating organization properties.
 *
 * This component initializes a form using data loaded from the route loader and sets default values for fields such as organization name (required), slug, and description. It leverages validation with a Zod schema and automatically resets form data when the loader data changes. Upon submission, the form sends a POST request to update the organization settings.
 */
export default function OrganizationSettingsBlock() {
  const loaderData = useLoaderData<typeof loader>()
  return (
    <div>
      <FarmTitle
        title={"Organisatie instellingen"}
        description={"Werk de gegevens bij van deze organisatie."}
      />
      <div className="flex flex-col gap-4 px-4 pb-4 md:flex-row md:px-8">
        <Card className="md:min-w-sm">
          <CardHeader>
            <CardTitle>Logo</CardTitle>
          </CardHeader>
          <CardContent>
            {loaderData.organizationEditPermission ? (
              <ProfilePictureManager
                currentTitle="Huidige logo"
                currentPicture={loaderData.organization.logo}
                currentAlt={`Logo van ${loaderData.organization.name}`}
                cropBounds="outer"
                frameShape="rectangle"
                avatarFallback={<Building className="text-muted-foreground size-3/4" />}
              />
            ) : (
              <div className="aspect-4/3 w-full px-6">
                <Avatar className="mx-auto aspect-square h-full w-auto">
                  <AvatarImage src="" alt="Huidige logo" />
                  <AvatarFallback className="text-muted-foreground">
                    <Building className="text-muted-foreground size-3/4" />
                  </AvatarFallback>
                </Avatar>
              </div>
            )}
          </CardContent>
        </Card>
        <OrganizationSettingsForm
          key={loaderData.organization?.id}
          className="grow"
          organization={loaderData.organization}
          canModify={loaderData.organizationEditPermission}
          profilePictureField={false}
        />
      </div>
      <div className="px-4 pb-8 md:px-8">
        <FarmAccessCard
          // Remount per organization: the checkboxes are uncontrolled and keep their state otherwise
          key={loaderData.organization.id}
          acceptedFarmRoles={loaderData.acceptedFarmRoles}
          farmsWithUnacceptedRole={loaderData.farmsWithUnacceptedRole}
          canModify={loaderData.organizationEditPermission}
        />
      </div>
    </div>
  )
}

const ActionSchema = z.discriminatedUnion("intent", [
  ProfilePictureSchema.extend({ intent: z.literal("update_profile_picture") }),
  OrganizationInfoSchema.extend({ intent: z.literal("update_organization_info") }),
  z.object({ intent: z.literal("delete_profile_picture") }),
  z.object({
    intent: z.literal("update_farm_access"),
    role_owner: z.literal("on").optional(),
    role_advisor: z.literal("on").optional(),
    role_researcher: z.literal("on").optional(),
  }),
  z.object({ intent: z.literal("revoke_farm_role"), b_id_farm: z.string().min(1) }),
])

export async function action({ params, request }: Route.ActionArgs) {
  try {
    const session = await getSession(request)
    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 })
    }

    let fileBuffer: Buffer | null = null
    let detectedMime: string | null = null

    const uploadHandler = async (fileUpload: FileUpload) => {
      if (fileUpload.fieldName !== "file") return undefined
      const result = await readAndValidateFileUpload(fileUpload, new Set(ALLOWED_IMAGE_MIME_TYPES))
      fileBuffer = result.buffer
      detectedMime = result.mime

      const imagePixelSize = imageSize(new Uint8Array(fileBuffer))
      if (imagePixelSize.width > MAX_DIMENSIONS || imagePixelSize.height > MAX_DIMENSIONS) {
        throw new Error("De foto is te groot of te breed.")
      }

      return new File([new Uint8Array(fileBuffer)], fileUpload.name, {
        type: detectedMime,
      })
    }

    let formData: FormData
    try {
      formData = await parseFormData(request, { maxFileSize: MAX_SIZE_BYTES }, uploadHandler)
    } catch (error) {
      console.error("Failed to parse form data for profile picture/logo upload:", error)
      const message = error instanceof Error ? error.message : "Invalid upload"
      return dataWithError(null, message)
    }

    const actionSchemaResult = ActionSchema.safeParse(Object.fromEntries(formData.entries()))

    if (actionSchemaResult.error) {
      console.error("Action validation failed for organization settings:", actionSchemaResult.error)
      return dataWithError(null, "De ingevoerde gegevens zijn ongeldig.")
    }

    const currentOrganization = (
      await auth.api.listOrganizations({ headers: request.headers })
    ).find((org) => org.slug === params.slug)

    if (!currentOrganization) {
      throw data("Organisatie niet gevonden.", {
        status: 404,
        statusText: "Organisatie niet gevonden.",
      })
    }

    const oldProfilePictureObjectKey = detectExistingProfilePictureObjectKey(
      currentOrganization.logo,
    )

    if (actionSchemaResult.data.intent === "update_profile_picture") {
      if (!fileBuffer || !detectedMime) {
        return dataWithError(null, "Er is geen geldige afbeelding toegevoegd.")
      }

      const detectedExt = getFileExtensionFromMime(detectedMime)

      const hash = crypto.createHash("md5", { outputLength: 16 }).update(fileBuffer).digest("hex")

      const objectKey = buildObjectKey(
        "profile_picture_organization",
        currentOrganization.id,
        detectedExt as string,
      )

      await uploadObject(objectKey, fileBuffer, detectedMime)

      try {
        await auth.api.updateOrganization({
          headers: request.headers,
          body: {
            organizationId: currentOrganization.id,
            data: {
              logo: `/api/profile-picture/organization/${currentOrganization.id}.${detectedExt}?hash=${hash}`,
            },
          },
        })

        if (oldProfilePictureObjectKey && oldProfilePictureObjectKey !== objectKey) {
          await deleteObject(oldProfilePictureObjectKey)
        }
      } catch (err) {
        try {
          await deleteObject(objectKey)
        } catch (revertErr) {
          void handleActionError(revertErr)
        }
        // Caught by the outer try catch block
        throw err
      }

      return redirectWithSuccess(`/organization/${params.slug}/settings`, {
        message: "Profielfoto is succesvol geüpload.",
      })
    }

    if (actionSchemaResult.data.intent === "delete_profile_picture") {
      await auth.api.updateOrganization({
        headers: request.headers,
        body: {
          organizationId: currentOrganization.id,
          data: {
            logo: null,
          },
        },
      })

      if (oldProfilePictureObjectKey) {
        try {
          await deleteObject(oldProfilePictureObjectKey)
        } catch (err) {
          try {
            await auth.api.updateOrganization({
              headers: request.headers,
              body: {
                organizationId: currentOrganization.id,
                data: {
                  logo: currentOrganization.logo,
                },
              },
            })
          } catch (revertErr) {
            void handleActionError(revertErr)
          }
          // Caught by the outer try catch block
          throw err
        }
      }

      return redirectWithSuccess(`/organization/${params.slug}/settings`, {
        message: "Profielfoto is succesvol verwijderd.",
      })
    }

    if (actionSchemaResult.data.intent === "update_organization_info") {
      const formValues = actionSchemaResult.data

      const name = formValues.name
      const description = formValues.description || ""

      // Update the organization
      await auth.api.updateOrganization({
        headers: request.headers,
        body: {
          organizationId: currentOrganization.id,
          data: {
            name,
            metadata: {
              description,
            },
          },
        },
      })

      // Slug is NOT changed, so this redirect should succeed.
      return redirectWithSuccess(`/organization/${params.slug}/settings`, {
        message: `Organisatie ${formValues.name} is succesvol bijgewerkt! 🎉`,
      })
    }

    if (actionSchemaResult.data.intent === "update_farm_access") {
      const formValues = actionSchemaResult.data
      const acceptedFarmRoles = [
        formValues.role_owner ? "owner" : null,
        formValues.role_advisor ? "advisor" : null,
        formValues.role_researcher ? "researcher" : null,
      ].filter((role): role is string => role !== null)

      // The auth library only lets owners and admins of the organization update it
      await auth.api.updateOrganization({
        headers: request.headers,
        body: {
          organizationId: currentOrganization.id,
          data: { acceptedFarmRoles },
        },
      })

      return dataWithSuccess(null, {
        message:
          acceptedFarmRoles.length === 0
            ? "Bedrijven kunnen je organisatie geen toegang meer geven."
            : "De toegang van bedrijven is bijgewerkt.",
      })
    }

    if (actionSchemaResult.data.intent === "revoke_farm_role") {
      // fdm-core checks that the user is an owner or admin of the organization
      await revokeOrganizationFromFarm(
        fdm,
        session.principal_id,
        currentOrganization.id,
        actionSchemaResult.data.b_id_farm,
      )
      return dataWithSuccess(null, { message: "De rol bij dit bedrijf is opgegeven." })
    }

    throw data("Ongeldige actie", { status: 400 })
  } catch (error) {
    if (
      error &&
      (error as { body?: { code?: string } }).body?.code === "ORGANIZATION_SLUG_ALREADY_TAKEN"
    ) {
      return dataWithError(
        null,
        "Naam voor organisatie is niet meer beschikbaar. Kies een andere naam",
      )
    }

    return handleActionError(error)
  }
}
