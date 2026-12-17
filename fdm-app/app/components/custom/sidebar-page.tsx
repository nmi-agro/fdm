import { cn } from "cn"
import { NavLink, useLocation } from "react-router"
import { buttonVariants } from "~/components/ui/button"

export interface SidebarPageProps extends React.HTMLAttributes<HTMLElement> {
  items: {
    to: string
    title: string
    /** Active on this exact path only, not on the pages below it (like an overview page). */
    end?: boolean
  }[]
}

export function SidebarPage({ className, items, children, ...props }: SidebarPageProps) {
  const { pathname, search } = useLocation()
  const domainUrl = `${pathname}${search}`

  return (
    <nav
      className={cn(
        "flex space-x-2 overflow-x-auto pb-2 lg:flex-col lg:space-y-1 lg:space-x-0 lg:overflow-visible lg:pb-0",
        className,
      )}
      {...props}
    >
      {items.map((item) => {
        const isActive = item.end
          ? pathname.replace(/\/$/, "") === item.to
          : domainUrl.startsWith(item.to)
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            aria-current={isActive ? "page" : undefined}
            aria-label={item.title}
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              isActive ? "bg-muted hover:bg-muted " : "hover:bg-transparent hover:underline",
              "justify-start",
            )}
          >
            {item.title}
          </NavLink>
        )
      })}

      {children}
    </nav>
  )
}
