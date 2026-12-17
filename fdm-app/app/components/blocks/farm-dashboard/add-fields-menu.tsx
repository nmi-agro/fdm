import { ChevronDown, CloudDownload, CloudUpload, MapPin, Plus } from "lucide-react"
import { NavLink, useNavigate } from "react-router"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"

/** The ways to add fields to a farm, in the order the menu shows them. */
export function getAddFieldOptions(b_id_farm: string, calendar: string, isRvoConfigured: boolean) {
  return [
    {
      key: "map",
      label: "Kiezen op de kaart",
      description: "Selecteer percelen op de kaart of teken ze zelf.",
      href: `/farm/${b_id_farm}/${calendar}/field/new`,
      icon: MapPin,
    },
    ...(isRvoConfigured
      ? [
          {
            key: "rvo",
            label: "Ophalen bij RVO",
            description: "Haal de percelen op die bij RVO geregistreerd zijn.",
            href: `/farm/${b_id_farm}/${calendar}/rvo`,
            icon: CloudDownload,
          },
        ]
      : []),
    {
      key: "upload",
      label: "RVO Shapefile uploaden",
      description: "Upload de shapefile uit Mijn Percelen van RVO.",
      href: `/farm/${b_id_farm}/${calendar}/upload`,
      icon: CloudUpload,
    },
  ]
}

/**
 * The "Percelen toevoegen" menu: choose fields on the map, fetch them from RVO (when this
 * deployment has an RVO connection) or upload an RVO shapefile. Used on the farm dashboard and
 * the fields page, so both offer the same three ways.
 */
export function AddFieldsMenu({
  b_id_farm,
  calendar,
  isRvoConfigured,
  variant = "default",
  size = "default",
}: {
  b_id_farm: string
  calendar: string
  isRvoConfigured: boolean
  variant?: "default" | "outline"
  size?: "default" | "sm"
}) {
  const navigate = useNavigate()
  const options = getAddFieldOptions(b_id_farm, calendar, isRvoConfigured)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant={variant} size={size} className="gap-1.5">
            <Plus className="h-4 w-4" />
            <span>Percelen toevoegen</span>
            <ChevronDown className="h-4 w-4 opacity-70" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-72">
        {options.map((option) => (
          <DropdownMenuItem
            key={option.key}
            className="items-start gap-3 py-2"
            onClick={() => void navigate(option.href)}
          >
            <option.icon className="text-muted-foreground mt-0.5" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium">{option.label}</span>
              <span className="text-muted-foreground text-xs">{option.description}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The same three ways as full buttons, for a farm without fields: there is nothing else on the
 * page yet, so the choice gets the room.
 */
export function AddFieldsButtons({
  b_id_farm,
  calendar,
  isRvoConfigured,
}: {
  b_id_farm: string
  calendar: string
  isRvoConfigured: boolean
}) {
  const options = getAddFieldOptions(b_id_farm, calendar, isRvoConfigured)
  return (
    <ul className="grid gap-3 sm:grid-cols-3">
      {options.map((option, index) => (
        <li key={option.key}>
          <NavLink
            to={option.href}
            className={buttonVariants({
              variant: index === 0 ? "default" : "outline",
              className:
                "h-auto w-full flex-col items-start gap-1 px-4 py-3 text-left whitespace-normal",
            })}
          >
            <span className="flex items-center gap-2 font-medium">
              <option.icon className="h-4 w-4" />
              <span>{option.label}</span>
            </span>
            <span
              className={
                index === 0
                  ? "text-primary-foreground/80 text-xs font-normal"
                  : "text-muted-foreground text-xs font-normal"
              }
            >
              {option.description}
            </span>
          </NavLink>
        </li>
      ))}
    </ul>
  )
}
