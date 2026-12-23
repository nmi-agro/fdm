import { cn } from "cn"

/**
 * The actions of a step of the NMI Portal import, such as the button to the next step. They stay in
 * view at the bottom of the screen while the content above them scrolls. No parent may clip its
 * overflow, or the actions stay at the end of the page.
 */
export function PortalImportActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-sticky-actions=""
      className={cn(
        "bg-background sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t py-3",
        className,
      )}
      {...props}
    />
  )
}
