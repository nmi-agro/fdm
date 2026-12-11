import type { Organization } from "better-auth/plugins"
import {
  Building,
  Calendar,
  Check,
  ChevronRight,
  ClipboardList,
  Cog,
  FileText,
  House,
  Inbox,
  LayoutGrid,
  UserGroup,
  Users,
} from "lucide-react"
import { useState } from "react"
import { NavLink, useLocation } from "react-router"
import { getCalendarSelection } from "@/app/lib/calendar"
import { useCalendarStore } from "@/app/store/calendar"
import { VerifiedMark } from "~/components/blocks/organization/organization-name"
import { Badge } from "~/components/ui/badge"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "~/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"

export function SidebarOrganization({
  organization,
  roles,
}: {
  organization?: Organization & { isVerified?: boolean | null }
  roles?: ("owner" | "admin" | "member" | "viewer")[]
}) {
  function getSuperiorRole(allRoles: ("owner" | "admin" | "member" | "viewer")[]) {
    if (allRoles.length > 0) {
      const ordering = ["owner", "admin", "member", "viewer"] as const
      const sorted = [...allRoles].sort((a, b) => ordering.indexOf(a) - ordering.indexOf(b))
      return sorted[0]
    }
    return null
  }

  const location = useLocation()

  const selectedCalendar = useCalendarStore((state) => state.calendar)
  const setCalendar = useCalendarStore((state) => state.setCalendar)
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const calendarSelection = getCalendarSelection()

  const organizationRole = roles?.length ? getSuperiorRole(roles) : null
  // Set the farm link
  let organizationLink: string
  let organizationLinkDisplay: string
  if (organization?.slug) {
    organizationLink = `/organization/${organization.slug}`
    organizationLinkDisplay = organization?.name ? organization.name : "Organisatie"
  } else {
    organizationLink = "/organization"
    organizationLinkDisplay = "Organisatie Dashboard"
  }

  // Determine the active (highlighted) tab
  let activeTab: string | undefined
  if (organization) {
    const prefix = `/organization/${organization.slug}/`
    if (location.pathname.startsWith(prefix)) {
      const subPath = location.pathname.substring(prefix.length)
      if (subPath.includes("settings")) activeTab = "settings"
      if (subPath.includes("members")) activeTab = "members"
      if (subPath.includes("farms")) activeTab = "farms"
      if (subPath.includes("measures")) activeTab = "measures"
      if (subPath.includes("groups")) activeTab = "groups"
      if (subPath.startsWith("reports")) activeTab = "reports"
      if (subPath.startsWith("requests")) activeTab = "requests"
    }
  }

  function getLinkForYear(pathname: string, item: string) {
    // Construct the new URL with the selected calendar
    if (!organization) return pathname
    const prefix = `/organization/${organization.slug}/`
    if (pathname.length <= prefix.length) {
      return pathname
    }
    const suffixStart = pathname.indexOf("/", prefix.length)
    if (suffixStart === -1) {
      return pathname
    }
    const toReplace = pathname.substring(prefix.length, suffixStart)
    if (!/(\d{4}|all)/.test(toReplace)) {
      return pathname
    }
    return `${prefix}${item}${pathname.substring(suffixStart)}`
  }

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Organisatie</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={location.pathname === "/organization"}
              render={
                <NavLink to={"/organization"}>
                  <LayoutGrid />
                  <span>Mijn organisaties</span>
                </NavLink>
              }
            />
          </SidebarMenuItem>
          {organization && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname === organizationLink}
                render={
                  <NavLink to={organizationLink}>
                    <Building />
                    <span className="min-w-0 truncate" title={organizationLinkDisplay}>
                      {organizationLinkDisplay}
                    </span>
                    {organization.isVerified ? <VerifiedMark /> : null}
                    {organizationRole && (
                      <Badge key={organizationRole} variant="outline" className="ml-auto shrink-0">
                        {
                          {
                            owner: "Eigenaar",
                            admin: "Beheerder",
                            member: "Lid",
                            viewer: "Kijker",
                          }[organizationRole]
                        }
                      </Badge>
                    )}
                  </NavLink>
                }
              />
            </SidebarMenuItem>
          )}
          {organization ? (
            <Collapsible
              open={isCalendarOpen}
              className="group/collapsible"
              onOpenChange={setIsCalendarOpen}
              render={
                <SidebarMenuItem>
                  <CollapsibleTrigger
                    render={
                      <SidebarMenuButton tooltip={"Kalender"} className="flex items-center">
                        <Calendar />
                        <span>Kalender </span>
                        {!isCalendarOpen && (
                          <Badge className="ml-1">
                            {selectedCalendar === "all" ? "Alle jaren" : selectedCalendar}
                          </Badge>
                        )}
                        <ChevronRight className="ml-auto transition-transform duration-200 group-data-open/collapsible:rotate-90" />
                      </SidebarMenuButton>
                    }
                  />
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {calendarSelection?.map((item) => (
                        <SidebarMenuSubItem
                          key={item}
                          className={
                            selectedCalendar === item ? "bg-accent text-accent-foreground" : ""
                          }
                        >
                          <SidebarMenuSubButton
                            onClick={() => setCalendar(item)}
                            render={
                              <NavLink
                                to={getLinkForYear(location.pathname, item)}
                                className="flex items-center"
                              >
                                <span>{item === "all" ? "Alle jaren" : item}</span>
                                {selectedCalendar === item && <Check className="ml-auto h-4 w-4" />}
                              </NavLink>
                            }
                          />
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              }
            />
          ) : (
            <SidebarMenuItem>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <SidebarMenuButton
                      aria-disabled="true"
                      className="cursor-not-allowed opacity-50 hover:bg-transparent"
                    >
                      <Calendar />
                      <span>Kalender</span>
                    </SidebarMenuButton>
                  }
                />
                <TooltipContent side="right">
                  Selecteer een organisatie om de kalender te gebruiken
                </TooltipContent>
              </Tooltip>
            </SidebarMenuItem>
          )}
          <SidebarMenuItem>
            {organization ? (
              <SidebarMenuButton
                isActive={activeTab === "farms"}
                render={
                  <NavLink to={`/organization/${organization.slug}/${selectedCalendar}/farms`}>
                    <House />
                    <span>Bedrijven</span>
                  </NavLink>
                }
              />
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <SidebarMenuButton
                      aria-disabled="true"
                      className="cursor-not-allowed opacity-50 hover:bg-transparent"
                    >
                      <House />
                      <span>Bedrijven</span>
                    </SidebarMenuButton>
                  }
                />
                <TooltipContent side="right">
                  Selecteer een organisatie om de bedrijven te beheren
                </TooltipContent>
              </Tooltip>
            )}
          </SidebarMenuItem>
          <SidebarMenuItem>
            {organization ? (
              <SidebarMenuButton
                isActive={activeTab === "groups"}
                render={
                  <NavLink to={`/organization/${organization.slug}/${selectedCalendar}/groups`}>
                    <UserGroup />
                    <span>Groepen</span>
                  </NavLink>
                }
              />
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <SidebarMenuButton
                      aria-disabled="true"
                      className="cursor-not-allowed opacity-50 hover:bg-transparent"
                    >
                      <UserGroup />
                      <span>Groepen</span>
                    </SidebarMenuButton>
                  }
                />
                <TooltipContent side="right">
                  Selecteer een organisatie om de groepen te beheren
                </TooltipContent>
              </Tooltip>
            )}
          </SidebarMenuItem>
          <SidebarMenuItem>
            {organization ? (
              <SidebarMenuButton
                isActive={activeTab === "reports"}
                render={
                  <NavLink to={`/organization/${organization.slug}/reports`}>
                    <FileText />
                    <span>Rapporten</span>
                  </NavLink>
                }
              />
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <SidebarMenuButton
                      aria-disabled="true"
                      className="cursor-not-allowed opacity-50 hover:bg-transparent"
                    >
                      <FileText />
                      <span>Rapporten</span>
                    </SidebarMenuButton>
                  }
                />
                <TooltipContent side="right">
                  Selecteer een organisatie om de gedeelde rapporten te bekijken
                </TooltipContent>
              </Tooltip>
            )}
          </SidebarMenuItem>
          <SidebarMenuItem>
            {organization ? (
              <SidebarMenuButton
                isActive={activeTab === "requests"}
                render={
                  <NavLink to={`/organization/${organization.slug}/requests`}>
                    <Inbox />
                    <span>Uitvragen</span>
                  </NavLink>
                }
              />
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <SidebarMenuButton
                      aria-disabled="true"
                      className="cursor-not-allowed opacity-50 hover:bg-transparent"
                    >
                      <Inbox />
                      <span>Uitvragen</span>
                    </SidebarMenuButton>
                  }
                />
                <TooltipContent side="right">
                  Selecteer een organisatie om haar uitvragen te bekijken
                </TooltipContent>
              </Tooltip>
            )}
          </SidebarMenuItem>
          <SidebarMenuItem>
            {organization ? (
              <SidebarMenuButton
                isActive={activeTab === "measures"}
                render={
                  <NavLink to={`/organization/${organization.slug}/${selectedCalendar}/measures`}>
                    <ClipboardList />
                    <span>Maatregelen</span>
                  </NavLink>
                }
              />
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <SidebarMenuButton
                      aria-disabled="true"
                      className="cursor-not-allowed opacity-50 hover:bg-transparent"
                    >
                      <ClipboardList />
                      <span>Maatregelen</span>
                    </SidebarMenuButton>
                  }
                />
                <TooltipContent side="right">
                  Selecteer een organisatie om de maatregelen in bedrijven te bekijken
                </TooltipContent>
              </Tooltip>
            )}
          </SidebarMenuItem>
          <SidebarMenuItem>
            {organization ? (
              <SidebarMenuButton
                isActive={activeTab === "members"}
                render={
                  <NavLink to={`/organization/${organization.slug}/members`}>
                    <Users />
                    <span>Leden</span>
                  </NavLink>
                }
              />
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <SidebarMenuButton
                      aria-disabled="true"
                      className="cursor-not-allowed opacity-50 hover:bg-transparent"
                    >
                      <Users />
                      <span>Leden</span>
                    </SidebarMenuButton>
                  }
                />
                <TooltipContent side="right">
                  Selecteer een organisatie om de leden te beheren
                </TooltipContent>
              </Tooltip>
            )}
          </SidebarMenuItem>
          <SidebarMenuItem>
            {organization ? (
              <SidebarMenuButton
                isActive={activeTab === "settings"}
                render={
                  <NavLink to={`/organization/${organization.slug}/settings`}>
                    <Cog />
                    <span>Instellingen</span>
                  </NavLink>
                }
              />
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <SidebarMenuButton
                      aria-disabled="true"
                      className="cursor-not-allowed opacity-50 hover:bg-transparent"
                    >
                      <Cog />
                      <span>Instellingen</span>
                    </SidebarMenuButton>
                  }
                />
                <TooltipContent side="right">
                  Selecteer een organisatie om de instellingen te beheren
                </TooltipContent>
              </Tooltip>
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
