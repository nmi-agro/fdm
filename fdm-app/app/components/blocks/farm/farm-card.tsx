import { ArrowRight, Building, House, UserGroup } from "lucide-react"
import { NavLink } from "react-router"
import { OrganizationName } from "~/components/blocks/organization/organization-name"
import { Badge } from "~/components/ui/badge"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "~/components/ui/card"
import { getFarmDashboardPath } from "~/lib/calendar"
import { useCalendarStore } from "~/store/calendar"

type Role = "owner" | "advisor" | "researcher"
export interface FarmWithRoles {
  b_id_farm: string
  b_name_farm: string | null
  b_address_farm: string | null
  b_postalcode_farm: string | null
  b_businessid_farm: string | null
  userRoles: Role[]
  organizationRoles?: Role[]
  /** Farm groups the farm is part of, shown as badges when present. */
  groups?: { b_id_group: string; b_name_group: string }[]
  organization?: {
    id?: string
    slug: string
    name: string
    isVerified?: boolean | null
  }
}

export function FarmCard({ farm }: { farm: FarmWithRoles }) {
  const calendar = useCalendarStore((state) => state.calendar)
  return (
    <Card className="group hover:border-primary/50 relative flex flex-col py-0 transition-all hover:shadow-md">
      <NavLink to={getFarmDashboardPath(farm.b_id_farm, calendar)} className="flex h-full flex-col">
        <CardHeader className="pt-6 pb-2">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary flex h-10 w-10 items-center justify-center rounded-lg transition-colors">
                <House className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-xl">{farm.b_name_farm ?? "Onbekend"}</CardTitle>
                <div className="mt-1 flex gap-1">
                  {farm.organization && (
                    <Badge
                      variant="secondary"
                      className="gap-1 text-[10px] tracking-wider uppercase"
                    >
                      <Building className="h-4 w-4" aria-hidden="true" />
                      <OrganizationName
                        name={farm.organization.name}
                        isVerified={farm.organization.isVerified}
                        className="gap-1 [&_svg]:size-3"
                      />
                    </Badge>
                  )}
                  {(farm.organization ? (farm.organizationRoles ?? []) : farm.userRoles).map(
                    (role) => (
                      <Badge
                        key={role}
                        variant="secondary"
                        className="text-[10px] tracking-wider uppercase"
                      >
                        {role === "owner"
                          ? "Eigenaar"
                          : role === "advisor"
                            ? "Adviseur"
                            : role === "researcher"
                              ? "Onderzoeker"
                              : "Lid"}
                      </Badge>
                    ),
                  )}
                </div>
                {farm.groups && farm.groups.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {farm.groups.map((group) => (
                      <Badge key={group.b_id_group} variant="outline" className="gap-1 text-xs">
                        <UserGroup className="h-3 w-3" /> {group.b_name_group}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grow py-4">
          <dl className="grid gap-2 text-left text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Adres</dt>
              <dd className="text-right font-medium">{farm.b_address_farm || "Onbekend"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Postcode</dt>
              <dd className="text-right font-medium">{farm.b_postalcode_farm || "Onbekend"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">KvK</dt>
              <dd className="text-right font-medium">{farm.b_businessid_farm || "Onbekend"}</dd>
            </div>
          </dl>
        </CardContent>
        <CardFooter className="bg-muted/50 group-hover:bg-primary/5 flex h-10 items-center border-t py-0!">
          <span className="text-primary flex items-center text-sm font-semibold transition-transform group-hover:translate-x-1">
            Selecteer bedrijf <ArrowRight className="ml-2 h-4 w-4" />
          </span>
        </CardFooter>
      </NavLink>
    </Card>
  )
}
