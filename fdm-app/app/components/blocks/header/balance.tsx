import { ChevronDown } from "lucide-react"
import { NavLink, useLocation } from "react-router"
import { useCalendarStore } from "@/app/store/calendar"
import { HeaderFieldPicker } from "~/components/blocks/header/field-picker"
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbSeparator } from "~/components/ui/breadcrumb"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"

export function HeaderBalance({
  b_id_farm,
  b_id,
  fieldOptions,
}: {
  b_id_farm: string
  b_id: string | undefined
  fieldOptions: HeaderFieldOption[]
}) {
  const location = useLocation()
  const currentPath = String(location.pathname)
  const calendar = useCalendarStore((state) => state.calendar)
  const balanceKind = currentPath.includes("/balance/nitrogen")
    ? "nitrogen"
    : currentPath.includes("/balance/phosphate")
      ? "phosphate"
      : "organic-matter"
  const balanceLabel = {
    nitrogen: "Stikstof",
    phosphate: "Fosfaat",
    "organic-matter": "Organische stof",
  }[balanceKind]

  return (
    <>
      <BreadcrumbSeparator className="hidden xl:block" />
      <BreadcrumbItem className="hidden xl:block">
        <BreadcrumbLink href={`/farm/${b_id_farm}/${calendar}/balance`}>Balans</BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        <DropdownMenu>
          <DropdownMenuTrigger className="focus-visible:ring-ring flex max-w-30 items-center gap-1 outline-none focus-visible:ring-2 focus-visible:ring-offset-2 sm:max-w-50 md:max-w-none">
            <span className="truncate">{balanceLabel}</span>
            <ChevronDown className="text-muted-foreground h-4 w-4 shrink-0" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuCheckboxItem
              checked={currentPath.includes("/balance/nitrogen")}
              key={"nitrogen"}
            >
              <NavLink to={`/farm/${b_id_farm}/${calendar}/balance/nitrogen`}>Stikstof</NavLink>
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={currentPath.includes("/balance/organic-matter")}
              key={"organic-matter"}
            >
              <NavLink to={`/farm/${b_id_farm}/${calendar}/balance/organic-matter`}>
                Organische stof
              </NavLink>
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={currentPath.includes("/balance/phosphate")}
              key={"phosphate"}
            >
              <NavLink to={`/farm/${b_id_farm}/${calendar}/balance/phosphate`}>Fosfaat</NavLink>
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </BreadcrumbItem>
      {b_id ? (
        <>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <HeaderFieldPicker
              b_id={b_id}
              fieldOptions={fieldOptions}
              buildHref={(optionId) =>
                `/farm/${b_id_farm}/${calendar}/balance/${balanceKind}/${optionId}`
              }
            />
          </BreadcrumbItem>
        </>
      ) : null}
    </>
  )
}

type HeaderFieldOption = {
  b_id: string
  b_name: string | undefined | null
}
