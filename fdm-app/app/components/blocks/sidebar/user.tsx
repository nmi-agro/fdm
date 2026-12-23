import {
  BadgeCheck,
  Building,
  ChevronsUpDown,
  Cookie,
  Languages,
  LogOut,
  Settings,
  Sparkles,
} from "lucide-react"
import posthog from "posthog-js"
import { useRef } from "react"
import { Form, NavLink } from "react-router"
import { useIsMobile } from "@/app/hooks/use-mobile"
import { clientConfig } from "@/app/lib/config"
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import {
  SidebarFooter,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "~/components/ui/sidebar"
import { clearSessionState } from "~/hooks/use-session-boundary"
import { useCookieConsentStore } from "~/store/cookie-consent"

/** The signed-in user at the foot of the sidebar, with the account menu and sign-out. */
export function SidebarUser({
  name,
  email,
  image,
  avatarInitials,
  userName,
}: {
  name: string
  email: string
  image?: string | null
  avatarInitials: string
  userName: string
}) {
  const isMobile = useIsMobile()
  const logoutFormRef = useRef<HTMLFormElement>(null)

  return (
    <SidebarFooter>
      {/* A full document request, so the state of this user in memory goes with the sign-out */}
      <Form ref={logoutFormRef} method="post" action="/logout" reloadDocument hidden />
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  size="lg"
                  className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
                >
                  <Avatar className="h-8 w-8 rounded-lg">
                    <AvatarImage src={image ?? undefined} alt={name} />
                    <AvatarFallback className="rounded-lg">{avatarInitials}</AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">{userName}</span>
                    <span className="truncate text-xs">{email}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              }
            />
            <DropdownMenuContent
              className="w-(--anchor-width) min-w-56 rounded-lg"
              side={isMobile ? "bottom" : "right"}
              align="end"
              sideOffset={4}
            >
              <div className="flex items-center gap-2 p-0 px-1 py-1.5 text-left text-sm font-normal">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarImage src={image ?? undefined} alt={name} />
                  <AvatarFallback className="rounded-lg">{avatarInitials}</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">{userName}</span>
                  <span className="truncate text-xs">{email}</span>
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  render={
                    <NavLink to="/user/settings">
                      <BadgeCheck className="mr-2 h-4 w-4" />
                      Account
                    </NavLink>
                  }
                />
                <DropdownMenuItem onClick={openCookieSettings}>
                  <Cookie className="mr-2 h-4 w-4" />
                  Cookies
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="hover:text-muted-foreground active:text-muted-foreground hover:bg-transparent active:bg-transparent"
                  render={
                    <span className="text-muted-foreground flex cursor-default items-center gap-2">
                      <Languages className="mr-2 h-4 w-4" />
                      <span>Taal</span>
                    </span>
                  }
                />
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                render={
                  <NavLink to="/organization">
                    <Building className="mr-2 h-4 w-4" />
                    Organisaties
                  </NavLink>
                }
              />
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  className="hover:text-muted-foreground active:text-muted-foreground hover:bg-transparent active:bg-transparent"
                  render={
                    <span className="text-muted-foreground flex cursor-default items-center gap-2">
                      <Settings className="mr-2 h-4 w-4" />
                      <span>Instellingen</span>
                    </span>
                  }
                />
                <DropdownMenuItem
                  render={
                    <NavLink to="/about/whats-new">
                      <Sparkles className="mr-2 h-4 w-4" />
                      Wat is er nieuw?
                    </NavLink>
                  }
                />
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  if (clientConfig.analytics.posthog) {
                    posthog.reset()
                  }
                  clearSessionState()
                  logoutFormRef.current?.requestSubmit()
                }}
              >
                <LogOut className="mr-2 h-4 w-4" />
                Uitloggen
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>
  )
}

const openCookieSettings = () => {
  useCookieConsentStore.getState().openCookieSettings()
}
