import { cn } from "cn"
import { useEffect, useRef } from "react"
import { NavLink, useLocation } from "react-router"
import { buttonVariants } from "~/components/ui/button"

type NavItem = {
  /** The path after `/farm/:b_id_farm/settings`; empty for the overview. */
  path: string
  title: string
  destructive?: boolean
}

type NavGroup = {
  title: string
  items: NavItem[]
}

/** The groups of the settings, in the order and with the titles of the overview. */
function getGroups(canWrite: boolean): NavGroup[] {
  const groups: NavGroup[] = [
    { title: "Bedrijf", items: [{ path: "/properties", title: "Gegevens" }] },
    {
      title: "Kenmerken die de normen bepalen",
      items: [
        { path: "/organic-certification", title: "Bio-certificaat" },
        { path: "/grazing-intention", title: "Beweiding" },
      ],
    },
    { title: "Samenwerken", items: [{ path: "/access", title: "Toegang" }] },
    { title: "Eerdere jaren", items: [{ path: "/derogation", title: "Derogatie" }] },
  ]
  if (canWrite) {
    groups.push({
      title: "Gevarenzone",
      items: [{ path: "/delete", title: "Bedrijf verwijderen", destructive: true }],
    })
  }
  return groups
}

function FarmSettingsNavLink({ to, item }: { to: string; item: NavItem }) {
  return (
    <NavLink
      to={to}
      end
      prefetch="intent"
      className={({ isActive }) =>
        cn(
          buttonVariants({ variant: "ghost", size: "sm" }),
          // A finger-sized target on touch screens, as elsewhere in the app
          "shrink-0 justify-start whitespace-nowrap @4xl:w-full pointer-coarse:h-10",
          isActive ? "bg-muted hover:bg-muted" : "text-muted-foreground hover:text-foreground",
          item.destructive && "text-destructive hover:text-destructive",
        )
      }
    >
      {item.title}
    </NavLink>
  )
}

/**
 * The menu of the farm settings: the overview, then every setting in the groups of the overview.
 * When the settings have room (a container query on the layout), it is a column beside the page;
 * otherwise one row of links above it that scrolls sideways. "Bedrijf verwijderen" only shows to
 * users who may change the farm.
 */
export function FarmSettingsNav({ b_id_farm, canWrite }: { b_id_farm: string; canWrite: boolean }) {
  const base = `/farm/${b_id_farm}/settings`
  const navRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()

  // In the row of links, the open page may sit off to the side: bring it into view. Only the row
  // scrolls; the column shows every link already.
  useEffect(() => {
    const nav = navRef.current
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return
    nav.scrollLeft = active.offsetLeft - nav.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2
  }, [pathname])

  return (
    <nav
      ref={navRef}
      aria-label="Instellingen"
      // As a row it runs to the screen edges, so a link cut off at the edge shows that it scrolls;
      // the thin scrollbar keeps it scrollable with a mouse in a narrow window
      className="-mx-4 flex [scrollbar-width:thin] gap-1 overflow-x-auto px-4 pb-2 md:-mx-8 md:px-8 @4xl:sticky @4xl:top-6 @4xl:mx-0 @4xl:flex-col @4xl:gap-0.5 @4xl:self-start @4xl:overflow-visible @4xl:px-0 @4xl:pb-0"
    >
      <FarmSettingsNavLink to={base} item={{ path: "", title: "Overzicht" }} />
      {getGroups(canWrite).map((group) => (
        // Only the column shows the groups; in the row their links follow each other
        <div key={group.title} className="contents @4xl:flex @4xl:flex-col @4xl:gap-0.5">
          <p className="text-muted-foreground hidden px-2.5 pt-4 pb-1 text-xs font-medium @4xl:block">
            {group.title}
          </p>
          {group.items.map((item) => (
            <FarmSettingsNavLink key={item.path} to={`${base}${item.path}`} item={item} />
          ))}
        </div>
      ))}
    </nav>
  )
}
