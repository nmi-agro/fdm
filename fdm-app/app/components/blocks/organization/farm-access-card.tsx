import { NavLink, useFetcher } from "react-router"
import { FARM_ROLES } from "~/components/blocks/access/principal-row"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "~/components/ui/field"
import { Spinner } from "~/components/ui/spinner"

/** What a farm role means for the organization, shown next to each checkbox. */
const ROLE_DESCRIPTIONS: Record<(typeof FARM_ROLES)[number]["value"], string> = {
  owner: "Beheert het bedrijf en bepaalt wie er toegang heeft.",
  advisor: "Kijkt mee en werkt mee aan de gegevens van het bedrijf.",
  researcher: "Kijkt alleen mee met de gegevens van het bedrijf.",
}

type FarmWithUnacceptedRole = {
  b_id_farm: string
  b_name_farm: string | null
  role: string
}

function roleLabel(role: string) {
  return FARM_ROLES.find((option) => option.value === role)?.label ?? role
}

/** Lets an admin give up the organization's role on one farm, after a confirmation. */
function GiveUpRoleButton({ farm }: { farm: FarmWithUnacceptedRole }) {
  const fetcher = useFetcher()
  const isSubmitting = fetcher.state !== "idle"
  const farmName = farm.b_name_farm ?? "dit bedrijf"

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button type="button" variant="outline" size="sm" disabled={isSubmitting}>
            {isSubmitting && <Spinner />}
            <span>Rol opgeven</span>
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{`Rol bij ${farmName} opgeven?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {`Je organisatie verliest de rol ${roleLabel(farm.role)} en ziet ${farmName} niet meer. Wil je later weer toegang, dan moet de eigenaar je organisatie opnieuw uitnodigen.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuleren</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() =>
              void fetcher.submit(
                { intent: "revoke_farm_role", b_id_farm: farm.b_id_farm },
                { method: "post" },
              )
            }
          >
            Rol opgeven
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * Lets the admins of an organization choose which farm roles the organization accepts, and lists
 * the farms on which it still holds a role it no longer accepts.
 */
export function FarmAccessCard({
  acceptedFarmRoles,
  farmsWithUnacceptedRole,
  canModify,
}: {
  acceptedFarmRoles: string[]
  farmsWithUnacceptedRole: FarmWithUnacceptedRole[]
  canModify: boolean
}) {
  const fetcher = useFetcher()
  const isSubmitting = fetcher.state !== "idle"

  return (
    <Card>
      <fetcher.Form method="post" className="flex flex-col gap-6">
        <CardHeader>
          <CardTitle>Toegang van bedrijven</CardTitle>
          <CardDescription>
            Kies welke rollen je organisatie aanneemt als een bedrijf je organisatie toegang geeft.
            Bestaande rollen blijven staan als je hier iets uitzet.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <input type="hidden" name="intent" value="update_farm_access" />
          <FieldSet disabled={!canModify || isSubmitting} className="gap-4">
            <FieldLegend variant="label" className="mb-0">
              Rollen die bedrijven je organisatie mogen geven
            </FieldLegend>
            <FieldDescription id="accepted-roles-none">
              Zet je alle rollen uit, dan kunnen bedrijven je organisatie geen toegang meer geven.
            </FieldDescription>
            {FARM_ROLES.map((role) => (
              <Field key={role.value} orientation="horizontal">
                <Checkbox
                  id={`accepted-role-${role.value}`}
                  name={`role_${role.value}`}
                  defaultChecked={acceptedFarmRoles.includes(role.value)}
                  disabled={!canModify || isSubmitting}
                  aria-describedby={`accepted-role-${role.value}-description`}
                />
                <FieldContent>
                  <FieldLabel htmlFor={`accepted-role-${role.value}`}>{role.label}</FieldLabel>
                  <FieldDescription id={`accepted-role-${role.value}-description`}>
                    {ROLE_DESCRIPTIONS[role.value]}
                  </FieldDescription>
                </FieldContent>
              </Field>
            ))}
            {canModify ? null : (
              <p className="text-muted-foreground text-sm">
                Alleen eigenaren en beheerders van de organisatie kunnen dit aanpassen.
              </p>
            )}
          </FieldSet>
          {farmsWithUnacceptedRole.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">Bedrijven met een rol die je niet meer aanneemt</p>
              <ul className="divide-y rounded-md border">
                {farmsWithUnacceptedRole.map((farm) => (
                  <li
                    key={farm.b_id_farm}
                    className="flex items-center justify-between gap-4 px-3 py-2 text-sm"
                  >
                    <NavLink
                      to={`/farm/${farm.b_id_farm}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {farm.b_name_farm ?? "Onbekend bedrijf"}
                    </NavLink>
                    <div className="flex items-center gap-3">
                      <Badge>{roleLabel(farm.role)}</Badge>
                      {canModify ? <GiveUpRoleButton farm={farm} /> : null}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground text-sm">
                Geef de rol op, of vraag de eigenaar van het bedrijf om je organisatie een andere
                rol te geven.
              </p>
            </div>
          ) : null}
        </CardContent>
        {canModify ? (
          <CardFooter className="flex-row justify-end">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Spinner />}
              <span>Opslaan</span>
            </Button>
          </CardFooter>
        ) : null}
      </fetcher.Form>
    </Card>
  )
}
