import { ArrowLeft, Bot, Cookie, KeyRound, Languages, Send, Sparkles, User } from "lucide-react"
import { NavLink, useLocation } from "react-router"
import { clientConfig } from "@/app/lib/config"
import { buttonVariants } from "~/components/ui/button"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "~/components/ui/sidebar"
import { usePortalImportEnabled } from "~/hooks/use-portal-import-enabled"
import { getMcpEndpoint } from "~/lib/mcp-clients"
import { useCookieConsentStore } from "~/store/cookie-consent"

/**
 * The sidebar of the account and about pages.
 *
 * @param isPortalImportConfigured - Whether the import from NMI Portal is configured; then the
 *   page to invite farmers from NMI Portal is offered, unless its feature flag is off.
 */
export function SidebarPlatform({
  isPortalImportConfigured = false,
}: {
  isPortalImportConfigured?: boolean
}) {
  const location = useLocation()
  const showPortalAdvice = usePortalImportEnabled(isPortalImportConfigured)
  return (
    <>
      <SidebarGroup>
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <NavLink
                to="/farm"
                className={buttonVariants({
                  variant: "default",
                  className: "w-full justify-start",
                })}
                data-slot="button"
              >
                <ArrowLeft />
                <span>Terug naar bedrijven</span>
              </NavLink>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
      <SidebarGroup>
        <SidebarGroupLabel>Account</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname === "/user/settings/profile"}
                render={
                  <NavLink to="/user/settings/profile">
                    <User />
                    <span>Profiel</span>
                  </NavLink>
                }
              />
            </SidebarMenuItem>
            {getMcpEndpoint(clientConfig.mcpUrl) && (
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={location.pathname === "/user/settings/mcp"}
                  render={
                    <NavLink to="/user/settings/mcp">
                      <Bot />
                      <span>AI-assistenten</span>
                    </NavLink>
                  }
                />
              </SidebarMenuItem>
            )}
            {showPortalAdvice && (
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={location.pathname === "/user/settings/portal-advice"}
                  render={
                    <NavLink to="/user/settings/portal-advice">
                      <Send />
                      <span>Boeren uitnodigen</span>
                    </NavLink>
                  }
                />
              </SidebarMenuItem>
            )}
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname === "/user/settings/api-keys"}
                render={
                  <NavLink to="/user/settings/api-keys">
                    <KeyRound />
                    <span>API-sleutels</span>
                  </NavLink>
                }
              />
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                render={
                  <span className="hover:text-muted-foreground active:text-muted-foreground text-muted-foreground flex cursor-default items-center gap-2 hover:bg-transparent active:bg-transparent">
                    <Languages />
                    <span>Taal</span>
                  </span>
                }
              />
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={openCookieSettings}>
                <Cookie />
                <span>Cookies</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
      <SidebarGroup>
        <SidebarGroupLabel>Over {clientConfig.name}</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname.includes("/about/whats-new")}
                render={
                  <NavLink to={"/about/whats-new"}>
                    <Sparkles />
                    <span>Wat is er nieuw?</span>
                  </NavLink>
                }
              />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </>
  )
}

const openCookieSettings = () => {
  useCookieConsentStore.getState().openCookieSettings()
}
