import type React from "react"
import { formatDistanceToNow } from "date-fns"
import { nl } from "date-fns/locale"
// FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
// import { BadgeCheck } from "lucide-react"
import { useFetcher } from "react-router"
// FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
// import {
//   AlertDialog,
//   AlertDialogAction,
//   AlertDialogCancel,
//   AlertDialogContent,
//   AlertDialogDescription,
//   AlertDialogFooter,
//   AlertDialogHeader,
//   AlertDialogTitle,
//   AlertDialogTrigger,
// } from "~/components/ui/alert-dialog"
import { VerifiedMark } from "~/components/blocks/organization/organization-name"
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Select, SelectContent, SelectTrigger, SelectValue } from "~/components/ui/select"
import { Spinner } from "~/components/ui/spinner"
import { FARM_ROLES, FarmRoleSelectItems } from "./farm-role-select-items"
// FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
// import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"

// Define the props type based on usage in the original file
type PrincipalRowProps = {
  username: string
  displayUserName: string | null
  image?: string | null
  initials: string
  role: "owner" | "advisor" | "researcher"
  type: "user" | "organization"
  status: "active" | "pending"
  invitation_id?: string
  invitation_expires_at?: Date | string
  /** Farm roles the principal accepts; the current role stays selectable even when it is no longer accepted. */
  acceptedFarmRoles: string[]
  /** A verified organization, shown with the verified sign after its name. */
  isVerified?: boolean
  hasSharePermission: boolean
  isVerificationProvider: boolean
  isLastVerificationProvider: boolean
  farmName: string | null
}

export const PrincipalRow = ({
  username,
  displayUserName,
  image,
  initials,
  role,
  type,
  status,
  invitation_id,
  invitation_expires_at,
  acceptedFarmRoles,
  isVerified = false,
  hasSharePermission,
  // isVerificationProvider,
  // farmName,
}: PrincipalRowProps) => {
  const fetcher = useFetcher()

  // Reflect the in-flight submission optimistically; fall back to the server value otherwise.
  const selectedRole = (fetcher.formData?.get("role") as typeof role | null) ?? role
  const roleLabel = FARM_ROLES.find((option) => option.value === role)?.label ?? "Onbekend"
  const roleNoLongerAccepted = !acceptedFarmRoles.includes(role)

  // Handler for removing the user/principal
  const handleRemove = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    void fetcher.submit(
      {
        username: username,
        intent: "remove_user",
        ...(invitation_id ? { invitation_id } : {}),
      },
      { method: "post" },
    )
  }

  const isPending = status === "pending"

  // FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
  // const farmLabel = farmName || "dit bedrijf"

  const expiryLabel =
    isPending && invitation_expires_at
      ? formatDistanceToNow(new Date(invitation_expires_at), {
          locale: nl,
          addSuffix: true,
        })
      : null

  return (
    // On a phone the role and "Verwijder" wrap below the name instead of squeezing it
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex min-w-0 items-center space-x-4">
        <Avatar>
          <AvatarImage src={image ?? undefined} />
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
        <div>
          <p className="flex items-center gap-1.5 text-sm leading-none font-medium">
            <span>{displayUserName}</span>
            {isVerified ? <VerifiedMark /> : null}
          </p>
          <div className="flex items-center space-x-2">
            {isPending ? (
              <p className="text-muted-foreground text-sm">
                Uitnodiging
                {expiryLabel ? ` · verloopt ${expiryLabel}` : ""}
              </p>
            ) : (
              <p className="text-muted-foreground text-sm">
                <span key={`${type}-${roleNoLongerAccepted}`}>
                  {type === "user"
                    ? "Gebruiker"
                    : type === "organization"
                      ? roleNoLongerAccepted
                        ? "Organisatie · neemt deze rol niet meer aan"
                        : "Organisatie"
                      : "Onbekend"}
                </span>
              </p>
            )}
          </div>
        </div>
      </div>
      {hasSharePermission ? (
        <fieldset
          // Disable fieldset during submission
          disabled={fetcher.state !== "idle"}
          className="ml-auto flex items-center space-x-4"
        >
          {/* Show spinner during submission */}
          {fetcher.state !== "idle" ? <Spinner /> : null}

          {isPending ? (
            <Badge>{roleLabel}</Badge>
          ) : (
            <Select
              value={selectedRole}
              name="role"
              items={FARM_ROLES}
              onValueChange={(value) => {
                if (typeof value !== "string") return
                const formData = new FormData()
                formData.append("intent", "update_role")
                formData.append("username", username)
                formData.append("role", value)
                void fetcher.submit(formData, { method: "POST" })
              }}
              disabled={fetcher.state !== "idle"}
            >
              <SelectTrigger className="ml-auto w-37.5" aria-label={`Rol van ${displayUserName}`}>
                <SelectValue placeholder="Selecteer rol" />
              </SelectTrigger>
              <SelectContent>
                <FarmRoleSelectItems
                  acceptedRoles={acceptedFarmRoles}
                  keepRole={role}
                  principalName={displayUserName}
                />
              </SelectContent>
            </Select>
          )}
          {/* Button to trigger removal */}
          {/* FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm{isLastVerificationProvider ? (
            <AlertDialog>
              <AlertDialogTrigger
                render={
                  <Button
                    type="button"
                    variant="destructive"
                    className="shrink-0"
                    disabled={fetcher.state !== "idle"}
                  >
                    Verwijder
                  </Button>
                }
              />
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Laatste verificatiehouder verwijderen?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Deze gebruiker is de enige gebruiker die {farmLabel} via eHerkenning heeft
                    geverifieerd. Als u deze gebruiker verwijdert, verliest {farmLabel} direct de
                    geverifieerde status. Weet u zeker dat u de toegang van deze gebruiker wilt
                    verwijderen?
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuleren</AlertDialogCancel>
                  <AlertDialogAction onClick={handleRemove}>Verwijderen</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : (
            removeButton
          )}*/}
          <Button
            type="submit"
            variant="destructive"
            className="shrink-0"
            name="intent"
            value="remove_user"
            disabled={fetcher.state !== "idle"}
            onClick={handleRemove}
          >
            Verwijder
          </Button>
        </fieldset>
      ) : (
        // Display role as Badge if user doesn't have permission to change it
        <p className="text-sm leading-none font-medium">
          <Badge>{roleLabel}</Badge>
        </p>
      )}
    </div>
  )
}
