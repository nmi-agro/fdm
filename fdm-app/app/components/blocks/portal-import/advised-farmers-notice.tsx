import { cn } from "cn"
import { Send, X } from "lucide-react"
import { Link } from "react-router"
import { buttonVariants } from "~/components/ui/button"
import { useAdvisedFarmers } from "~/hooks/use-advised-farmers"
import { useAnalytics } from "~/hooks/use-analytics"
import { ADVISED_FARMERS_ANCHOR, ADVISOR_EVENTS } from "~/lib/advised-farmers"

const LIST_PATH = `/farm#${ADVISED_FARMERS_ANCHOR}`

/**
 * Points an advisor to the list of farmers they can invite.
 *
 * @param source - The page that shows the notice: `farm` announces how many farmers can be invited,
 *   `farm_create` explains that the farmers import their farms themselves.
 * @param openCount - How many farmers were not invited yet and can be invited now.
 * @param onDismiss - When given, the notice gets a close button that calls it.
 */
export function AdvisedFarmersNotice({
  source,
  openCount,
  onDismiss,
}: {
  source: "farm" | "farm_create"
  openCount: number
  onDismiss?: () => void
}) {
  const { capture } = useAnalytics()
  const isCreate = source === "farm_create"
  return (
    <div
      role="status"
      className="bg-card motion-safe:animate-in motion-safe:fade-in relative flex flex-col items-start gap-4 rounded-xl border p-5 shadow-sm duration-300 ease-out sm:flex-row sm:items-center sm:justify-between"
    >
      <div className={cn("flex items-start gap-3", onDismiss && "pr-8 sm:pr-0")}>
        <div
          aria-hidden="true"
          className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg"
        >
          <Send className="size-5" />
        </div>
        <div className="space-y-1">
          <p key={openCount} className="font-semibold">
            {isCreate
              ? "Adviseert u telers uit NMI Portal?"
              : `Nodig ${openCount} ${openCount === 1 ? "teler" : "telers"} uit NMI Portal uit om over te stappen`}
          </p>
          <p className="text-muted-foreground text-sm">
            {isCreate
              ? "Maak hun bedrijf niet zelf aan. De teler importeert het zelf uit NMI Portal en kan u daarna toegang geven."
              : "U was hun adviseur in NMI Portal. Na uw uitnodiging importeren ze hun bedrijf zelf en kunnen ze u toegang geven."}
          </p>
        </div>
      </div>
      <Link
        to={LIST_PATH}
        onClick={() =>
          capture(ADVISOR_EVENTS.noticeClicked, { source, can_invite_count: openCount })
        }
        className={buttonVariants({
          variant: isCreate ? "outline" : "default",
          className: cn("shrink-0", onDismiss && "sm:mr-8"),
        })}
      >
        {isCreate ? "Naar uw telers" : "Bekijk de telers"}
      </Link>
      {onDismiss && (
        <button
          type="button"
          onClick={() => {
            capture(ADVISOR_EVENTS.noticeDismissed, { source, can_invite_count: openCount })
            onDismiss()
          }}
          aria-label="Melding over telers uitnodigen sluiten"
          className="text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring absolute top-2 right-2 flex size-8 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  )
}

/**
 * A line on the import page for a user without a farm of their own in NMI Portal who advised
 * farmers there. Shows nothing for everyone else.
 */
export function AdvisedFarmersHint() {
  const { capture } = useAnalytics()
  // The import page only exists when the import is configured.
  const { farmers, openCount } = useAdvisedFarmers(true)
  if (farmers.length === 0) return null
  return (
    <span className="block">
      <span>U was in NMI Portal adviseur van telers. </span>
      <Link
        to={LIST_PATH}
        onClick={() =>
          capture(ADVISOR_EVENTS.noticeClicked, {
            source: "import_page",
            can_invite_count: openCount,
          })
        }
        className="hover:text-primary underline underline-offset-4"
      >
        Nodig ze uit om over te stappen
      </Link>
    </span>
  )
}
