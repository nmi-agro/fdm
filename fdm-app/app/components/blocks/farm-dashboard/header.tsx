import { Settings, Users } from "lucide-react"
import { NavLink } from "react-router"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Badge } from "~/components/ui/badge"
import { buttonVariants } from "~/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { getCalendarSelection } from "~/lib/calendar"

const formatArea = (ha: number) =>
  ha.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/**
 * The title block of the farm dashboard: the farm name, the user's role, the number of fields
 * and their area, the characteristics that set the norms, and the year, access and settings.
 */
export function FarmDashboardHeader({
  b_id_farm,
  name,
  roleLabel,
  fieldCount,
  area,
  characteristics,
  calendar,
  onCalendarChange,
  accessCount,
}: {
  b_id_farm: string
  name: string
  roleLabel: string | null
  fieldCount: number
  area: number
  characteristics: {
    isOrganic: boolean
    hasGrazingIntention: boolean
    /** `null` from 2026, when derogation no longer exists. */
    derogation: boolean | null
  }
  calendar: string
  onCalendarChange: (year: string) => void
  accessCount: number
}) {
  const years = getCalendarSelection()
  const settingsHref = `/farm/${b_id_farm}/settings`

  return (
    <FarmTitle
      title={name}
      description=""
      descriptionNode={
        <div className="space-y-2 pt-1">
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-sm">
            {roleLabel && <span className="text-foreground font-medium">{roleLabel}</span>}
            {roleLabel && <span aria-hidden="true">·</span>}
            <span>
              {fieldCount === 1 ? "1 perceel" : `${fieldCount} percelen`}
              {fieldCount > 0 ? `, ${formatArea(area)} ha` : ""}
            </span>
          </p>
          <ul className="flex flex-wrap gap-1.5" aria-label={`Kenmerken in ${calendar}`}>
            <li>
              <Badge variant="outline">
                <span key={characteristics.isOrganic ? "bio" : "regular"}>
                  {characteristics.isOrganic ? "Biologisch" : "Niet biologisch"}
                </span>
              </Badge>
            </li>
            <li>
              <Badge variant="outline">
                <span key={characteristics.hasGrazingIntention ? "yes" : "no"}>
                  {`Beweiding: ${characteristics.hasGrazingIntention ? "ja" : "nee"}`}
                </span>
              </Badge>
            </li>
            {characteristics.derogation && (
              <li>
                <Badge variant="outline">Derogatie</Badge>
              </li>
            )}
          </ul>
        </div>
      }
      rightNode={
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={calendar}
            onValueChange={(value) => {
              if (typeof value === "string") onCalendarChange(value)
            }}
          >
            <SelectTrigger className="w-28" aria-label="Jaar">
              <SelectValue placeholder="Jaar" />
            </SelectTrigger>
            <SelectContent>
              {years.map((year) => (
                <SelectItem key={year} value={year}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <NavLink
            to={`${settingsHref}/access`}
            prefetch="intent"
            className={buttonVariants({ variant: "outline" })}
          >
            <Users className="size-4" aria-hidden="true" />
            <span>{`Toegang · ${accessCount}`}</span>
          </NavLink>
          <NavLink
            to={settingsHref}
            prefetch="intent"
            className={buttonVariants({ variant: "outline" })}
          >
            <Settings className="size-4" aria-hidden="true" />
            <span>Instellingen</span>
          </NavLink>
        </div>
      }
    />
  )
}
