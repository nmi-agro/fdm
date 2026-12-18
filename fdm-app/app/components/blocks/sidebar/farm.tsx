import type { getFarm } from "@nmi-agro/fdm-core"
import { cowHead } from "@lucide/lab"
import {
  Bot,
  Bubbles,
  Calendar,
  CalendarDays,
  CalendarPlus,
  ChartColumn,
  Check,
  ChevronRight,
  ClipboardList,
  FileText,
  GanttChart,
  Grid2x2,
  House,
  Icon,
  LandPlot,
  LayoutGrid,
  Repeat,
  Shapes,
  Sprout,
  Warehouse,
} from "lucide-react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { Suspense, use, useState } from "react"
import { NavLink, useLocation, useSearchParams, useNavigate, useFetcher } from "react-router"
import type { FieldOption } from "~/lib/hoofdteelt.server"
import { getCalendarSelection } from "@/app/lib/calendar"
import { useCalendarJump, useCalendarStore } from "@/app/store/calendar"
import { useFarmStore } from "@/app/store/farm"
import { useSelectedFieldStore } from "@/app/store/selected-field"
import { FieldPickerItem } from "~/components/blocks/header/field-picker"
import { FarmPickerDialog } from "~/components/blocks/sidebar/farm-picker-dialog"
import { FieldPickerDialog } from "~/components/blocks/sidebar/field-picker-dialog"
import { Badge } from "~/components/ui/badge"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandList,
} from "~/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "~/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip"
import { useHydrated } from "~/hooks/use-hydrated"
import { useKeyedState } from "~/hooks/use-keyed-state"
import { getFieldNavigationItems } from "~/lib/field-navigation"

export type { FieldOption }

/** No data requests, for a sidebar without a farm. */
const NO_REQUESTS = Promise.resolve(0)

/** The number of data requests that ask for attention, read out after "Rapporten". */
function AttentionLabel({ count }: { count: Promise<number> }) {
  const value = use(count)
  if (value === 0) return null
  return (
    <span className="sr-only">
      {value === 1 ? ", 1 uitvraag vraagt uw aandacht" : `, ${value} uitvragen vragen uw aandacht`}
    </span>
  )
}

/** The number of data requests that ask for attention, as a badge next to "Rapporten". */
function AttentionBadge({ count }: { count: Promise<number> }) {
  const value = use(count)
  if (value === 0) return null
  return (
    <SidebarMenuBadge
      aria-hidden="true"
      className="bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-active/menu-button:text-primary-foreground"
    >
      {value}
    </SidebarMenuBadge>
  )
}

export function SidebarFarm({
  farm,
  farms = [],
  fields = [],
  activeFieldId,
  fieldWritePermission = false,
  hasHerds = false,
  farmWritePermission = false,
  requestsNeedingAttention = NO_REQUESTS,
}: {
  farm: Awaited<ReturnType<typeof getFarm>> | undefined
  farms?: { b_id_farm: string; b_name_farm: string | null }[]
  fields?: FieldOption[]
  activeFieldId?: string | null
  fieldWritePermission?: boolean
  /** The farm has (or had) a herd, so the Melkvee pages are shown. */
  hasHerds?: boolean
  /** The user can change the farm, for example add a first herd. */
  farmWritePermission?: boolean
  /**
   * The number of data requests the farm has not answered, or that changed since it accepted
   * them. A promise, so the sidebar shows it when it arrives.
   */
  requestsNeedingAttention?: Promise<number>
}) {
  function getSuperiorRole(allRoles: { role: "owner" | "advisor" | "researcher" }[]) {
    if (allRoles.length > 0) {
      const ordering = ["owner", "advisor", "researcher"] as const
      const sorted = [...allRoles].sort(
        (a, b) => ordering.indexOf(a.role) - ordering.indexOf(b.role),
      )
      return sorted[0].role
    }
    return null
  }

  const farmId = useFarmStore((state) => state.farmId)

  const selectedCalendar = useCalendarStore((state) => state.calendar)
  const setCalendar = useCalendarStore((state) => state.setCalendar)
  const jumpToYear = useCalendarJump((state) => state.jumpToYear)
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const calendarSelection = getCalendarSelection()

  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  // Check if the page or its return page contains `farm/create` in url
  const isCreateFarmWizard =
    location.pathname.includes("farm/create") ||
    searchParams.get("returnUrl")?.includes("farm/create")
  const farmRole = farm ? getSuperiorRole(farm.roles) : null

  const isFarmOverview = location.pathname === "/farm" || location.pathname === "/farm/"

  const isFarmSelected = farmId && farmId !== "undefined" && !isCreateFarmWizard

  const { recentFieldIds, addRecentFieldId } = useSelectedFieldStore()

  const activeFieldName = activeFieldId
    ? (fields.find((f) => f.b_id === activeFieldId)?.b_name ?? null)
    : null
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  // Defaults to open whenever a field is active; re-derives per field, so the user's own
  // collapse/expand still sticks until they navigate to a different field.
  const [isPerceelOpen, setIsPerceelOpen] = useKeyedState(activeFieldId, (id) => !!id)
  // The Melkvee pages all live under /livestock. The group is expanded by default while one of
  // them is open; the user's own toggle sticks until they enter or leave the Melkvee pages.
  const isMelkveeRoute = location.pathname.includes("/livestock")
  const [isMelkveeOpen, setIsMelkveeOpen] = useKeyedState(isMelkveeRoute, (onRoute) => onRoute)
  const isMelkveeOverview = /\/livestock\/?$/.test(location.pathname)
  const isGrazingInsights = location.pathname.includes("/livestock/grazing/insights")
  const isGrazingPlan = location.pathname.includes("/livestock/grazing/plan")
  const isGrazingCalendar =
    location.pathname.includes("/livestock/grazing") && !isGrazingInsights && !isGrazingPlan
  const isAnimals = location.pathname.includes("/livestock/animal")
  const [targetSegment, setTargetSegment] = useState("")

  // Which farm-scoped feature the user tried to reach without a farm selected.
  const [pendingFeature, setPendingFeature] = useState<
    | { kind: "navigate"; label: string; resolvePath: (b_id_farm: string) => string }
    | { kind: "pick-field"; label: string }
    | null
  >(null)
  // Once a farm has been picked for the "pick-field" flow, load that farm's fields.
  const [fieldPickerFarmId, setFieldPickerFarmId] = useState<string | null>(null)
  const fieldOptionsFetcher = useFetcher<{ fields: FieldOption[] }>()

  const openFarmPicker = (label: string, resolvePath: (b_id_farm: string) => string) => {
    setPendingFeature({ kind: "navigate", label, resolvePath })
  }

  const openFieldFarmPicker = (label: string) => {
    setPendingFeature({ kind: "pick-field", label })
  }

  const handleFarmPicked = (b_id_farm: string) => {
    if (pendingFeature?.kind === "navigate") {
      void navigate(pendingFeature.resolvePath(b_id_farm))
    } else if (pendingFeature?.kind === "pick-field") {
      setFieldPickerFarmId(b_id_farm)
      void fieldOptionsFetcher.load(`/farm/${b_id_farm}/${selectedCalendar}/field-options`)
    }
    setPendingFeature(null)
  }

  const handleFieldPickedForNewFarm = (b_id: string) => {
    if (fieldPickerFarmId) {
      void navigate(`/farm/${fieldPickerFarmId}/${selectedCalendar}/field/${b_id}`)
    }
    setFieldPickerFarmId(null)
  }

  const getActiveSegment = () => {
    if (location.pathname.includes("/cultivation")) return "cultivation"
    if (location.pathname.includes("/fertilizer")) return "fertilizer"
    if (location.pathname.includes("/soil")) return "soil"
    if (location.pathname.includes("/bcs")) return "bcs"
    if (location.pathname.includes("/delete")) return "delete"
    if (location.pathname.includes("/settings")) return "settings"
    // The grazing page of a field, not the Melkvee grazing pages (/livestock/grazing)
    if (/\/field\/[^/]+\/grazing/.test(location.pathname)) return "grazing"
    return ""
  }

  const handleSubSectionClick = (e: React.MouseEvent, segment: string) => {
    if (!activeFieldId) {
      e.preventDefault()
      setTargetSegment(segment)
      setIsPickerOpen(true)
    }
  }

  const handleSelectField = (b_id: string, _b_name: string) => {
    setIsPickerOpen(false)
    addRecentFieldId(b_id)

    const activeSegment = getActiveSegment()
    const segment = activeFieldId ? activeSegment : targetSegment

    void navigate(
      segment
        ? `/farm/${farmId}/${selectedCalendar}/field/${b_id}/${segment}`
        : `/farm/${farmId}/${selectedCalendar}/field/${b_id}`,
    )
  }

  // LRU order: iterate recentFieldIds so most-recent-first is preserved
  const recentFields = recentFieldIds
    .map((id) => fields.find((f) => f.b_id === id))
    .filter((f): f is NonNullable<typeof f> => f !== undefined)
  const regularFields = fields
    .filter((f) => !recentFieldIds.includes(f.b_id))
    .sort(
      (a, b) => (b.b_area ?? 0) - (a.b_area ?? 0) || (a.b_name ?? "").localeCompare(b.b_name ?? ""),
    )

  const navigationItems = activeFieldId
    ? getFieldNavigationItems(farmId!, selectedCalendar!, activeFieldId, fieldWritePermission)
    : getFieldNavigationItems(farmId ?? "", selectedCalendar ?? "", "", false)

  let rotationLink: string | undefined
  if (isCreateFarmWizard) {
    rotationLink = undefined
  } else if (farmId && farmId !== "undefined") {
    rotationLink = `/farm/${farmId}/${selectedCalendar}/rotation`
  } else {
    rotationLink = undefined
  }

  let fertilizersLink: string | undefined
  if (farmId && farmId !== "undefined") {
    fertilizersLink = `/farm/${farmId}/fertilizers`
  } else {
    fertilizersLink = undefined
  }
  const reportsLink =
    !isCreateFarmWizard && farmId && farmId !== "undefined" ? `/farm/${farmId}/reports` : undefined

  let timelineLink: string | undefined
  if (isCreateFarmWizard) {
    timelineLink = undefined
  } else if (farmId && farmId !== "undefined") {
    timelineLink = `/farm/${farmId}/${selectedCalendar}/timeline`
  } else {
    timelineLink = undefined
  }

  let measuresLink: string | undefined
  if (isCreateFarmWizard) {
    measuresLink = undefined
  } else if (farmId && farmId !== "undefined") {
    measuresLink = `/farm/${farmId}/${selectedCalendar}/measures`
  } else {
    measuresLink = undefined
  }

  // Links to pages whose loaders only read the database use `prefetch="intent"`, so their data
  // starts loading on hover. Never prefetch pages that call external APIs (indicators, measures,
  // nutrient advice, mineralization): a hover would start those requests. The fields table loads
  // its cultivation suggestions from the NMI API with a fetcher after it renders, so its loader
  // stays database-only.
  return (
    <TooltipProvider>
      <SidebarGroup>
        <SidebarGroupLabel>Bedrijf</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={isFarmOverview || isCreateFarmWizard}
                tooltip="Mijn bedrijven"
                render={
                  <NavLink to="/farm" prefetch="intent">
                    <LayoutGrid />
                    <span>{isCreateFarmWizard ? "Terug naar bedrijven" : "Mijn bedrijven"}</span>
                  </NavLink>
                }
              />
            </SidebarMenuItem>

            {isFarmSelected && (
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={
                    location.pathname === `/farm/${farmId}` ||
                    location.pathname.includes(`/farm/${farmId}/settings`)
                  }
                  tooltip={farm?.b_name_farm ?? "Bedrijfsoverzicht"}
                  render={
                    <NavLink to={`/farm/${farmId}`}>
                      <House />
                      <span className="truncate font-medium">
                        {farm?.b_name_farm ?? "Overzicht"}
                      </span>
                      {farmRole && (
                        <Badge key={farmRole} variant="outline" className="ml-auto text-[10px]">
                          {farmRole === "owner"
                            ? "Eigenaar"
                            : farmRole === "advisor"
                              ? "Adviseur"
                              : farmRole === "researcher"
                                ? "Onderzoeker"
                                : "Lid"}
                        </Badge>
                      )}
                    </NavLink>
                  }
                />
              </SidebarMenuItem>
            )}

            {/* Conditionally render the Kalender item */}
            {isFarmSelected ? (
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
                        {calendarSelection?.map((item) => {
                          // Construct the new URL with the selected calendar
                          const newUrl = `${location.pathname.replace(/\/(\d{4}|all)(\/|$)/, `/${item}/`)}${location.search}`
                          return (
                            <SidebarMenuSubItem
                              key={item}
                              className={
                                selectedCalendar === item ? "bg-accent text-accent-foreground" : ""
                              }
                            >
                              <SidebarMenuSubButton
                                onClick={(event) => {
                                  // On the timeline page, "jump" by scrolling the already-loaded
                                  // Gantt to that year instead of a full page navigation — every
                                  // other route has no handler registered, so this is a no-op there
                                  // and the NavLink below navigates normally.
                                  if (jumpToYear?.(item)) {
                                    event.preventDefault()
                                  }
                                  setCalendar(item)
                                }}
                                render={
                                  <NavLink to={newUrl} className="flex items-center">
                                    <span>{item === "all" ? "Alle jaren" : item}</span>
                                    {selectedCalendar === item && (
                                      <Check className="ml-auto h-4 w-4" />
                                    )}
                                  </NavLink>
                                }
                              />
                            </SidebarMenuSubItem>
                          )
                        })}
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
                        className="text-muted-foreground"
                        onClick={() =>
                          openFarmPicker("de kalender", (b_id_farm) => `/farm/${b_id_farm}`)
                        }
                      >
                        <Calendar />
                        <span>Kalender</span>
                      </SidebarMenuButton>
                    }
                  />
                  <TooltipContent side="right">
                    Selecteer een bedrijf om de kalender te gebruiken
                  </TooltipContent>
                </Tooltip>
              </SidebarMenuItem>
            )}
            {/* Opens the wizard in the year the farm can plan; no prefetch, its loader calculates */}
            {isFarmSelected ? (
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={
                    location.pathname.includes(`/farm/${farmId}/`) &&
                    location.pathname.includes("/plan-next")
                  }
                  tooltip="Plan volgend seizoen"
                  render={
                    <NavLink to={`/farm/${farmId}/plan-next`}>
                      <CalendarPlus />
                      <span>Plan volgend seizoen</span>
                    </NavLink>
                  }
                />
              </SidebarMenuItem>
            ) : null}
            {isFarmSelected ? (
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={
                    location.pathname === `/farm/${farmId}/${selectedCalendar}/field` ||
                    location.pathname === `/farm/${farmId}/${selectedCalendar}/field/`
                  }
                  render={
                    <NavLink to={`/farm/${farmId}/${selectedCalendar}/field`} prefetch="intent">
                      <Grid2x2 />
                      <span>Percelen</span>
                    </NavLink>
                  }
                />
              </SidebarMenuItem>
            ) : (
              <SidebarMenuItem>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <SidebarMenuButton
                        className="text-muted-foreground"
                        onClick={() =>
                          openFarmPicker(
                            "uw percelen",
                            (b_id_farm) => `/farm/${b_id_farm}/${selectedCalendar}/field`,
                          )
                        }
                      >
                        <Grid2x2 />
                        <span>Percelen</span>
                      </SidebarMenuButton>
                    }
                  />
                  <TooltipContent side="right">
                    Selecteer een bedrijf om uw percelen te bekijken
                  </TooltipContent>
                </Tooltip>
              </SidebarMenuItem>
            )}
            <SidebarMenuItem>
              {rotationLink ? (
                <SidebarMenuButton
                  isActive={
                    location.pathname.includes(`/farm/${farmId}/`) &&
                    location.pathname.includes("/rotation")
                  }
                  render={
                    <NavLink to={rotationLink} prefetch="intent">
                      <Sprout />
                      <span>Bouwplan</span>
                    </NavLink>
                  }
                />
              ) : (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <SidebarMenuButton
                        className="text-muted-foreground"
                        onClick={() =>
                          openFarmPicker(
                            "het bouwplan",
                            (b_id_farm) => `/farm/${b_id_farm}/${selectedCalendar}/rotation`,
                          )
                        }
                      >
                        <Sprout />
                        <span>Bouwplan</span>
                      </SidebarMenuButton>
                    }
                  />
                  <TooltipContent side="right">
                    Selecteer een bedrijf om het bouwplan te beheren
                  </TooltipContent>
                </Tooltip>
              )}
            </SidebarMenuItem>
            <SidebarMenuItem>
              {timelineLink ? (
                <SidebarMenuButton
                  isActive={location.pathname.includes("/timeline")}
                  render={
                    <NavLink to={timelineLink} prefetch="intent">
                      <GanttChart />
                      <span>Tijdlijn</span>
                    </NavLink>
                  }
                />
              ) : (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <SidebarMenuButton
                        className="text-muted-foreground"
                        onClick={() =>
                          openFarmPicker(
                            "de tijdlijn",
                            (b_id_farm) => `/farm/${b_id_farm}/${selectedCalendar}/timeline`,
                          )
                        }
                      >
                        <GanttChart />
                        <span>Tijdlijn</span>
                      </SidebarMenuButton>
                    }
                  />
                  <TooltipContent side="right">
                    Selecteer een bedrijf om de tijdlijn te bekijken
                  </TooltipContent>
                </Tooltip>
              )}
            </SidebarMenuItem>
            <SidebarMenuItem>
              {measuresLink ? (
                <SidebarMenuButton
                  isActive={location.pathname.includes("/measures")}
                  render={
                    <NavLink to={measuresLink}>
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
                        className="text-muted-foreground"
                        onClick={() =>
                          openFarmPicker(
                            "de maatregelen",
                            (b_id_farm) => `/farm/${b_id_farm}/${selectedCalendar}/measures`,
                          )
                        }
                      >
                        <ClipboardList />
                        <span>Maatregelen</span>
                      </SidebarMenuButton>
                    }
                  />
                  <TooltipContent side="right">
                    Selecteer een bedrijf om de maatregelen te beheren
                  </TooltipContent>
                </Tooltip>
              )}
            </SidebarMenuItem>
            <SidebarMenuItem>
              {reportsLink ? (
                // No prefetch: the page checks whether each report is still up to date
                <>
                  <SidebarMenuButton
                    isActive={location.pathname.includes(reportsLink)}
                    render={
                      <NavLink to={reportsLink}>
                        <FileText />
                        <span>Rapporten</span>
                        <Suspense fallback={null}>
                          <AttentionLabel count={requestsNeedingAttention} />
                        </Suspense>
                      </NavLink>
                    }
                  />
                  <Suspense fallback={null}>
                    <AttentionBadge count={requestsNeedingAttention} />
                  </Suspense>
                </>
              ) : (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <SidebarMenuButton
                        className="text-muted-foreground"
                        onClick={() =>
                          openFarmPicker("rapporten", (b_id_farm) => `/farm/${b_id_farm}/reports`)
                        }
                      >
                        <FileText />
                        <span>Rapporten</span>
                      </SidebarMenuButton>
                    }
                  ></TooltipTrigger>
                  <TooltipContent side="right">
                    Selecteer een bedrijf om de rapporten te bekijken
                  </TooltipContent>
                </Tooltip>
              )}
            </SidebarMenuItem>
            <SidebarMenuItem>
              {fertilizersLink ? (
                <SidebarMenuButton
                  isActive={location.pathname.includes(fertilizersLink)}
                  render={
                    <NavLink to={fertilizersLink} prefetch="intent">
                      <Shapes />
                      <span>Meststoffen</span>
                    </NavLink>
                  }
                />
              ) : (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <SidebarMenuButton
                        className="text-muted-foreground"
                        onClick={() =>
                          openFarmPicker(
                            "meststoffen",
                            (b_id_farm) => `/farm/${b_id_farm}/fertilizers`,
                          )
                        }
                      >
                        <Shapes />
                        <span>Meststoffen</span>
                      </SidebarMenuButton>
                    }
                  ></TooltipTrigger>
                  <TooltipContent side="right">
                    Selecteer een bedrijf om meststoffen te beheren
                  </TooltipContent>
                </Tooltip>
              )}
            </SidebarMenuItem>
            {/* Melkvee group or onboarding CTA */}
            {isFarmSelected &&
              (hasHerds ? (
                // "Melkvee" opens the overview; the chevron expands its subpages, and only the
                // page that is open is highlighted
                <Collapsible
                  open={isMelkveeOpen}
                  className="group/collapsible"
                  onOpenChange={setIsMelkveeOpen}
                  render={
                    <SidebarMenuItem>
                      <div className="flex w-full items-center">
                        <SidebarMenuButton
                          tooltip="Melkvee"
                          isActive={isMelkveeOverview}
                          className="min-w-0 flex-1"
                          render={
                            <NavLink to={`/farm/${farmId}/${selectedCalendar}/livestock`} end>
                              <Icon iconNode={cowHead} className="size-4" />
                              <span>Melkvee</span>
                            </NavLink>
                          }
                        />
                        <CollapsibleTrigger
                          type="button"
                          aria-label="Melkvee sectie in- of uitklappen"
                          className="hover:bg-sidebar-accent/50 rounded-sm p-1 transition-transform duration-200 group-data-open/collapsible:rotate-90"
                        >
                          <ChevronRight className="text-muted-foreground h-4 w-4 shrink-0" />
                        </CollapsibleTrigger>
                      </div>
                      <CollapsibleContent>
                        <SidebarMenuSub>
                          <SidebarMenuSubItem>
                            <SidebarMenuSubButton
                              isActive={isGrazingCalendar}
                              render={
                                <NavLink
                                  to={`/farm/${farmId}/${selectedCalendar}/livestock/grazing`}
                                  end
                                >
                                  <CalendarDays className="size-4" />
                                  <span>Beweidingskalender</span>
                                </NavLink>
                              }
                            />
                          </SidebarMenuSubItem>
                          <SidebarMenuSubItem>
                            <SidebarMenuSubButton
                              isActive={isGrazingPlan}
                              render={
                                <NavLink
                                  to={`/farm/${farmId}/${selectedCalendar}/livestock/grazing/plan`}
                                >
                                  <Repeat className="size-4" />
                                  <span>Beweidingsplanner</span>
                                </NavLink>
                              }
                            />
                          </SidebarMenuSubItem>
                          <SidebarMenuSubItem>
                            <SidebarMenuSubButton
                              isActive={isGrazingInsights}
                              render={
                                <NavLink
                                  to={`/farm/${farmId}/${selectedCalendar}/livestock/grazing/insights`}
                                >
                                  <ChartColumn className="size-4" />
                                  <span>Weidegang</span>
                                </NavLink>
                              }
                            />
                          </SidebarMenuSubItem>
                          <SidebarMenuSubItem>
                            <SidebarMenuSubButton
                              isActive={isAnimals}
                              render={
                                <NavLink
                                  to={`/farm/${farmId}/${selectedCalendar}/livestock/animals`}
                                >
                                  <Warehouse className="size-4" />
                                  <span>Vee</span>
                                </NavLink>
                              }
                            />
                          </SidebarMenuSubItem>
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </SidebarMenuItem>
                  }
                />
              ) : farmWritePermission ? (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="Melkvee toevoegen"
                    className="text-muted-foreground hover:text-foreground"
                    render={
                      <NavLink to={`/farm/${farmId}/${selectedCalendar}/livestock/new`}>
                        <Icon iconNode={cowHead} className="size-4" />
                        <span>Melkvee toevoegen</span>
                      </NavLink>
                    }
                  />
                </SidebarMenuItem>
              ) : null)}
            {/* Context-aware Perceel group */}
            {isFarmSelected ? (
              <Collapsible
                open={isPerceelOpen}
                className="group/collapsible"
                onOpenChange={setIsPerceelOpen}
                render={
                  <SidebarMenuItem>
                    <div className="flex w-full items-center">
                      <Popover open={isPickerOpen} onOpenChange={setIsPickerOpen}>
                        <PopoverTrigger
                          render={
                            <SidebarMenuButton
                              tooltip={"Perceel"}
                              className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden"
                            >
                              <LandPlot className="size-4 shrink-0" />
                              <span className="truncate font-medium">
                                {activeFieldName ?? "Kies een perceel"}
                              </span>
                            </SidebarMenuButton>
                          }
                        />
                        <PopoverContent className="w-70 p-0" align="start" side="right">
                          <Command>
                            <CommandInput
                              placeholder="Zoek perceel..."
                              className="border-none focus:ring-0 focus-visible:ring-0"
                            />
                            <CommandList className="max-h-75 overflow-y-auto">
                              <CommandEmpty>Geen percelen gevonden.</CommandEmpty>
                              {recentFields.length > 0 && (
                                <CommandGroup heading="Onlangs bezocht">
                                  {recentFields.map((field) => (
                                    <FieldPickerItem
                                      key={`recent-${field.b_id}`}
                                      keyPrefix="recent"
                                      option={field}
                                      onSelect={handleSelectField}
                                    />
                                  ))}
                                </CommandGroup>
                              )}
                              {regularFields.length > 0 && (
                                <CommandGroup heading="Alle percelen">
                                  {regularFields.map((field) => (
                                    <FieldPickerItem
                                      key={field.b_id}
                                      option={field}
                                      onSelect={handleSelectField}
                                    />
                                  ))}
                                </CommandGroup>
                              )}
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                      <CollapsibleTrigger
                        type="button"
                        aria-label="Perceel sectie in- of uitklappen"
                        className="hover:bg-sidebar-accent/50 rounded-sm p-1 transition-transform duration-200 group-data-open/collapsible:rotate-90"
                      >
                        <ChevronRight className="text-muted-foreground h-4 w-4 shrink-0" />
                      </CollapsibleTrigger>
                    </div>

                    <CollapsibleContent>
                      <SidebarMenuSub>
                        {navigationItems.map((item) => (
                          <SidebarMenuSubItem key={item.segment}>
                            <SidebarMenuSubButton
                              isActive={
                                item.segment === ""
                                  ? location.pathname === item.to ||
                                    location.pathname === `${item.to}/`
                                  : location.pathname.startsWith(item.to)
                              }
                              render={
                                <NavLink
                                  to={activeFieldId ? item.to : "#"}
                                  onClick={(e) => handleSubSectionClick(e, item.segment)}
                                >
                                  <span>{item.title}</span>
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
                        className="text-muted-foreground"
                        onClick={() => openFieldFarmPicker("een perceel")}
                      >
                        <LandPlot />
                        <span>Kies een perceel</span>
                      </SidebarMenuButton>
                    }
                  />
                  <TooltipContent side="right">
                    Selecteer een bedrijf om uw percelen te beheren
                  </TooltipContent>
                </Tooltip>
              </SidebarMenuItem>
            )}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
      <FarmPickerDialog
        open={pendingFeature !== null}
        onOpenChange={(open) => {
          if (!open) setPendingFeature(null)
        }}
        farms={farms}
        featureLabel={pendingFeature?.label ?? ""}
        onSelectFarm={handleFarmPicked}
      />
      <FieldPickerDialog
        open={fieldPickerFarmId !== null}
        onOpenChange={(open) => {
          if (!open) setFieldPickerFarmId(null)
        }}
        farmName={
          farms.find((f) => f.b_id_farm === fieldPickerFarmId)?.b_name_farm ?? "dit bedrijf"
        }
        loading={fieldOptionsFetcher.state !== "idle"}
        fields={fieldOptionsFetcher.data?.fields ?? []}
        createFieldLink={
          fieldPickerFarmId ? `/farm/${fieldPickerFarmId}/${selectedCalendar}/field/new` : "#"
        }
        onSelectField={handleFieldPickedForNewFarm}
      />
    </TooltipProvider>
  )
}

export function SidebarLabs({
  farms = [],
}: {
  farms?: { b_id_farm: string; b_name_farm: string | null }[]
}) {
  const farmId = useFarmStore((state) => state.farmId)
  const selectedCalendar = useCalendarStore((state) => state.calendar)
  const location = useLocation()
  const navigate = useNavigate()
  const [isFarmPickerOpen, setIsFarmPickerOpen] = useState(false)
  // Feature flags only exist in the browser: the server never has a PostHog client, so it cannot
  // know them. Until hydration has finished, keep the Labs items hidden on both sides, otherwise
  // they differ between both renders and React reports a hydration mismatch. The fallback is a
  // constant on purpose: deriving it from configuration could resolve differently on the server
  // and in the browser. After hydration the flags decide; without PostHog there are no flags and
  // the items are shown.
  const isHydrated = useHydrated()
  const gerritFlag = useFeatureFlagEnabled("gerrit")
  const mineralizationFlag = useFeatureFlagEnabled("mineralization")
  const isGerritEnabled = isHydrated && (gerritFlag ?? true)
  const isMineralizationEnabled = isHydrated && (mineralizationFlag ?? true)

  const isFarmSelected = farmId && farmId !== "undefined"
  const isCreateFarmWizard = location.pathname.includes("farm/create")
  if (!isFarmSelected && !isGerritEnabled) return null

  return (
    <TooltipProvider>
      <SidebarGroup>
        <SidebarGroupLabel>Labs</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {isFarmSelected && isMineralizationEnabled && (
              <SidebarMenuItem>
                {!isCreateFarmWizard ? (
                  <SidebarMenuButton
                    isActive={location.pathname.includes(
                      `/farm/${farmId}/${selectedCalendar}/mineralization`,
                    )}
                    tooltip="Stikstofmineralisatie per perceel"
                    render={
                      <NavLink to={`/farm/${farmId}/${selectedCalendar}/mineralization`}>
                        <Bubbles />
                        <span>Mineralisatie</span>
                      </NavLink>
                    }
                  />
                ) : (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <SidebarMenuButton className="cursor-not-allowed opacity-50 hover:bg-transparent">
                          <span className="flex items-center gap-2">
                            <Bubbles />
                            <span>Mineralisatie</span>
                          </span>
                        </SidebarMenuButton>
                      }
                    />
                    <TooltipContent side="right">
                      Voltooi het aanmaken van uw bedrijf om Mineralisatie te gebruiken
                    </TooltipContent>
                  </Tooltip>
                )}
              </SidebarMenuItem>
            )}
            {isGerritEnabled && (
              <SidebarMenuItem>
                {!isFarmSelected && !isCreateFarmWizard ? (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <SidebarMenuButton
                          className="text-muted-foreground"
                          onClick={() => setIsFarmPickerOpen(true)}
                        >
                          <Bot />
                          <span>Gerrit</span>
                          <Badge variant="secondary" className="ml-auto h-4 px-1 py-0 text-[10px]">
                            AI
                          </Badge>
                        </SidebarMenuButton>
                      }
                    />
                    <TooltipContent side="right">
                      Selecteer een bedrijf om Gerrit te gebruiken
                    </TooltipContent>
                  </Tooltip>
                ) : !isCreateFarmWizard ? (
                  <SidebarMenuButton
                    isActive={location.pathname.includes(
                      `/farm/${farmId}/${selectedCalendar}/gerrit`,
                    )}
                    tooltip="Gerrit (AI-bemestingsplanner)"
                    render={
                      <NavLink to={`/farm/${farmId}/${selectedCalendar}/gerrit`}>
                        <Bot />
                        <span>Gerrit</span>
                        <Badge variant="secondary" className="ml-auto h-4 px-1 py-0 text-[10px]">
                          AI
                        </Badge>
                      </NavLink>
                    }
                  />
                ) : (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <SidebarMenuButton
                          className="cursor-not-allowed opacity-50 hover:bg-transparent"
                          render={
                            <span className="flex items-center gap-2">
                              <Bot />
                              <span>Gerrit</span>
                              <Badge
                                variant="secondary"
                                className="ml-auto h-4 px-1 py-0 text-[10px]"
                              >
                                AI
                              </Badge>
                            </span>
                          }
                        />
                      }
                    />
                    <TooltipContent side="right">
                      Voltooi het aanmaken van uw bedrijf om Gerrit te gebruiken
                    </TooltipContent>
                  </Tooltip>
                )}
              </SidebarMenuItem>
            )}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
      <FarmPickerDialog
        open={isFarmPickerOpen}
        onOpenChange={setIsFarmPickerOpen}
        farms={farms}
        featureLabel="Gerrit"
        onSelectFarm={(b_id_farm) => {
          setIsFarmPickerOpen(false)
          void navigate(`/farm/${b_id_farm}/${selectedCalendar}/gerrit`)
        }}
      />
    </TooltipProvider>
  )
}
