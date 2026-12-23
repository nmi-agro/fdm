import { cn } from "cn"
import { CircleHelp, Settings, Users } from "lucide-react"
import { NavLink } from "react-router"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Badge, badgeVariants } from "~/components/ui/badge"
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

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const listFormat = new Intl.ListFormat("nl", { type: "conjunction" })

/** A trait of the farm as a badge that opens its setting. */
const traitLinkClass = cn(
  badgeVariants({ variant: "outline" }),
  "hover:bg-muted focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]",
)

/**
 * The title block of the farm dashboard: the farm name, the user's role, the production fields
 * and their area (with the landscape elements, nature and buffer strips apart), the
 * characteristics that set the norms, and the year, access and settings.
 */
export function FarmDashboardHeader({
  b_id_farm,
  name,
  roleLabel,
  production,
  excluded,
  characteristics,
  calendar,
  onCalendarChange,
  accessCount,
}: {
  b_id_farm: string
  name: string
  roleLabel: string | null
  /** The fields the calculations count, and their area in ha. */
  production: { count: number; area: number }
  /** Fields left out of the calculations, per kind. */
  excluded: { landscape_element: number; nature: number; bufferstrip: number }
  characteristics: {
    isOrganic: boolean
    hasGrazingIntention: boolean
    /** Whether the grazing intention of the year is filled in at all. */
    grazingIntentionRecorded: boolean
    /** `null` from 2026, when derogation no longer exists. */
    derogation: boolean | null
  }
  calendar: string
  onCalendarChange: (year: string) => void
  accessCount: number
}) {
  const years = getCalendarSelection()
  const settingsHref = `/farm/${b_id_farm}/settings`
  const excludedParts = [
    excluded.landscape_element > 0
      ? count(excluded.landscape_element, "landschapselement", "landschapselementen")
      : null,
    excluded.nature > 0 ? count(excluded.nature, "natuurperceel", "natuurpercelen") : null,
    excluded.bufferstrip > 0 ? count(excluded.bufferstrip, "bufferstrook", "bufferstroken") : null,
  ].filter((part): part is string => part !== null)

  return (
    <FarmTitle
      title={name}
      description=""
      help="dashboard"
      descriptionNode={
        <div className="space-y-2 pt-1">
          <div className="text-muted-foreground flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
            {roleLabel && <span className="text-foreground font-medium">{roleLabel}</span>}
            {roleLabel && <span aria-hidden="true">·</span>}
            <span>
              <span className="text-foreground font-medium">
                {count(production.count, "productieperceel", "productiepercelen")}
              </span>
              <span>{production.count > 0 ? `, ${formatArea(production.area)} ha` : ""}</span>
            </span>
            {excludedParts.length > 0 && (
              <span className="text-xs">{`+ ${listFormat.format(excludedParts)}`}</span>
            )}
          </div>
          {/* Each trait opens its own setting, so the settings are found where they show */}
          <ul className="flex flex-wrap gap-1.5" aria-label={`Kenmerken in ${calendar}`}>
            {characteristics.isOrganic && (
              <li>
                <NavLink
                  to={`${settingsHref}/organic-certification`}
                  prefetch="intent"
                  className={traitLinkClass}
                >
                  <span>Biologisch</span>
                </NavLink>
              </li>
            )}
            <li>
              {characteristics.grazingIntentionRecorded ? (
                <NavLink
                  to={`${settingsHref}/grazing-intention`}
                  prefetch="intent"
                  className={traitLinkClass}
                >
                  <span key={characteristics.hasGrazingIntention ? "yes" : "no"}>
                    {`Beweiding: ${characteristics.hasGrazingIntention ? "ja" : "nee"}`}
                  </span>
                </NavLink>
              ) : (
                // Not filled in sets the norms too, so it is not shown as "nee"
                <NavLink
                  to={`${settingsHref}/grazing-intention`}
                  className={cn(
                    badgeVariants({ variant: "outline" }),
                    "gap-1 border-amber-300 text-amber-800 hover:bg-amber-50",
                  )}
                >
                  <CircleHelp className="size-3" aria-hidden="true" />
                  <span>Beweiding: niet ingevuld</span>
                </NavLink>
              )}
            </li>
            {characteristics.derogation && (
              <li>
                <NavLink
                  to={`${settingsHref}/derogation`}
                  prefetch="intent"
                  className={traitLinkClass}
                >
                  <span>Derogatie</span>
                </NavLink>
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
            aria-label={`Toegang: ${count(accessCount, "persoon", "personen")}`}
          >
            <Users className="size-4" aria-hidden="true" />
            <span>Toegang</span>
            <Badge variant="secondary" className="px-1.5 tabular-nums">
              {accessCount}
            </Badge>
          </NavLink>
          {/* The way in to the farm settings, which have no sidebar entry: filled, so it stands
              out from the outline controls beside it */}
          <NavLink
            to={settingsHref}
            prefetch="intent"
            className={buttonVariants({ variant: "secondary" })}
          >
            <Settings className="size-4" aria-hidden="true" />
            <span>Instellingen</span>
          </NavLink>
        </div>
      }
    />
  )
}
