import { cn } from "cn"
import { CircleAlert, CircleCheck, Info, Loader2, RotateCw, TriangleAlert, X } from "lucide-react"
import { useState } from "react"
import { Button } from "~/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { useHydrated } from "~/hooks/use-hydrated"
import {
  type AttentionItem,
  type AttentionLevel,
  splitVisibleAttentionItems,
} from "~/lib/farm-attention"
import { farmDashboardKey, useFarmDashboardStore } from "~/store/farm-dashboard"
import { InlineLink, inlineLinkClass } from "./inline-link"

const LEVEL_ICON: Record<AttentionLevel, typeof CircleAlert> = {
  urgent: CircleAlert,
  attention: TriangleAlert,
  info: Info,
}

const LEVEL_ICON_CLASS: Record<AttentionLevel, string> = {
  urgent: "text-destructive",
  attention: "text-amber-600",
  info: "text-muted-foreground",
}

const LEVEL_LABEL: Record<AttentionLevel, string> = {
  urgent: "Dringend",
  attention: "Aandacht",
  info: "Ter info",
}

/** Stable empty list, so the store selector returns the same value while nothing is hidden. */
const NONE: string[] = []

/**
 * "Dit vraagt aandacht": the rows of the attention rules, most urgent first. At most five show;
 * the rest are behind "Toon nog n punten", but an urgent row is never hidden. Info rows can be
 * hidden for the year in this browser. While calculations still run, a row at the top says so.
 */
export function AttentionList({
  b_id_farm,
  calendar,
  items,
  pending,
  emptyMessage,
  onReviewSuggestions,
  onRetry,
}: {
  b_id_farm: string
  calendar: string
  items: AttentionItem[]
  /** Whether calculated rules are still loading. */
  pending: boolean
  /** What to say when no row remains; by default that nothing needs attention in the year. */
  emptyMessage?: string
  onReviewSuggestions: () => void
  /** Runs the failed calculations again. */
  onRetry: () => void
}) {
  const key = farmDashboardKey(b_id_farm, calendar)
  // Hidden rows live in this browser only; they count once the page is hydrated, so the server
  // render and the first client render agree
  const isHydrated = useHydrated()
  const storedHidden = useFarmDashboardStore((state) => state.hiddenRules[key] ?? NONE)
  const hiddenRules = isHydrated ? storedHidden : NONE
  const hideRule = useFarmDashboardStore((state) => state.hideRule)
  const showHiddenRules = useFarmDashboardStore((state) => state.showHiddenRules)
  const [expanded, setExpanded] = useState(false)

  const shownItems = items.filter((item) => !(item.dismissible && hiddenRules.includes(item.id)))
  const hiddenCount = items.length - shownItems.length
  const { visible, hidden } = splitVisibleAttentionItems(shownItems)
  const rows = expanded ? shownItems : visible

  return (
    <section aria-labelledby="attention-title" className="space-y-3">
      <h2 id="attention-title" className="text-lg font-semibold tracking-tight">
        Dit vraagt aandacht
      </h2>
      {shownItems.length === 0 && !pending ? (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <CircleCheck className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{emptyMessage ?? `Niets vraagt aandacht in ${calendar}.`}</span>
        </p>
      ) : (
        // A container, so the rows stack by the width of the list, not of the screen
        <ul className="@container/attention divide-y overflow-hidden rounded-xl border">
          {pending && (
            <li
              key="pending"
              className="text-muted-foreground flex items-center gap-3 px-4 py-3 text-sm"
            >
              <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
              <span>Berekeningen lopen nog. Er kunnen nog punten bijkomen.</span>
            </li>
          )}
          {rows.map((item) => (
            <AttentionRow
              key={item.id}
              item={item}
              calendar={calendar}
              onHide={() => hideRule(key, item.id)}
              onReviewSuggestions={onReviewSuggestions}
              onRetry={onRetry}
            />
          ))}
        </ul>
      )}
      {(hidden.length > 0 || hiddenCount > 0) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {hidden.length > 0 && (
            <Button
              variant="link"
              size="sm"
              className="h-auto px-0"
              onClick={() => setExpanded(!expanded)}
            >
              <span key={expanded ? "less" : `more:${hidden.length}`}>
                {expanded
                  ? "Toon minder"
                  : `Toon nog ${hidden.length} ${hidden.length === 1 ? "punt" : "punten"}`}
              </span>
            </Button>
          )}
          {hiddenCount > 0 && (
            <Button
              variant="link"
              size="sm"
              className="text-muted-foreground h-auto px-0"
              onClick={() => showHiddenRules(key)}
            >
              <span key={hiddenCount}>
                {`${hiddenCount} verborgen ${hiddenCount === 1 ? "punt" : "punten"} weer tonen`}
              </span>
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

function AttentionRow({
  item,
  calendar,
  onHide,
  onReviewSuggestions,
  onRetry,
}: {
  item: AttentionItem
  calendar: string
  onHide: () => void
  onReviewSuggestions: () => void
  onRetry: () => void
}) {
  const Icon = LEVEL_ICON[item.level]
  const { action } = item
  const hideLabel = `Verbergen voor ${calendar} in deze browser`

  return (
    <li
      className={cn(
        "flex flex-col gap-2 px-4 py-3 @2xl/attention:flex-row @2xl/attention:items-center @2xl/attention:gap-4",
        item.level === "urgent" && "bg-destructive/5",
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Icon
          className={cn("mt-0.5 size-4 shrink-0", LEVEL_ICON_CLASS[item.level])}
          aria-hidden="true"
        />
        {/* A headline to scan, the figures below it. Keyed by the text: a row keeps its id while
            its text changes */}
        <div className="min-w-0 space-y-0.5 text-sm text-pretty">
          <p className="font-medium">
            <span className="sr-only">{`${LEVEL_LABEL[item.level]}: `}</span>
            <span key={item.title}>{item.title}</span>
          </p>
          {item.detail ? (
            <p key={item.detail} className="text-muted-foreground">
              {item.detail}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 pl-7 @2xl/attention:pl-0">
        {"href" in action ? (
          <InlineLink to={action.href}>{action.label}</InlineLink>
        ) : action.kind === "pending" ? (
          // Not known yet: a disabled placeholder, so the label does not change under the cursor
          <span className="text-muted-foreground inline-flex min-h-6 items-center gap-1.5 text-sm">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            <span>{`${action.label}…`}</span>
          </span>
        ) : (
          // Opens a dialog or acts on this page, so no arrow
          <button
            type="button"
            className={cn(inlineLinkClass, "cursor-pointer")}
            onClick={action.kind === "retry" ? onRetry : onReviewSuggestions}
          >
            {action.kind === "retry" && <RotateCw className="size-3.5" aria-hidden="true" />}
            <span key={action.label}>{action.label}</span>
          </button>
        )}
        {item.dismissible && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground size-7 pointer-coarse:size-10"
                  aria-label={hideLabel}
                  onClick={onHide}
                >
                  <X className="size-4" />
                </Button>
              }
            />
            <TooltipContent>
              <p>{hideLabel}</p>
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </li>
  )
}
