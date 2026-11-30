import { useSearchParams } from "react-router"
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs"

/** Search parameter that selects the livestock units of today on the herd cards. */
const GVE_PARAM = "gve"

/** The two moments the herd cards can show the livestock units (GVE) for, in display order. */
const GVE_MOMENTS = ["gemiddeld", "vandaag"] as const
export type GveMoment = (typeof GVE_MOMENTS)[number]

const GVE_MOMENT_LABELS: Record<GveMoment, string> = {
  gemiddeld: "Gemiddeld",
  vandaag: "Vandaag",
}

function isGveMoment(value: string): value is GveMoment {
  return (GVE_MOMENTS as readonly string[]).includes(value)
}

/**
 * The moment the herd cards show the livestock units for: the average over the year (default) or
 * today, read from the URL (`?gve=vandaag`).
 */
export function useGveMoment(): GveMoment {
  const [searchParams] = useSearchParams()
  return searchParams.get(GVE_PARAM) === "vandaag" ? "vandaag" : "gemiddeld"
}

/**
 * Choice between the livestock units (GVE) of a herd averaged over the year and those of today.
 * Only useful in the current year, where the average runs up to today and differs from today's
 * animals. The choice is stored in the URL, so it is kept on reload and when the page is shared.
 */
export function GveMomentToggle() {
  const [, setSearchParams] = useSearchParams()
  const moment = useGveMoment()

  const onMomentChange = (value: GveMoment) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (value === "vandaag") {
          next.set(GVE_PARAM, value)
        } else {
          next.delete(GVE_PARAM)
        }
        return next
      },
      { preventScrollReset: true, replace: true },
    )
  }

  return (
    <div className="flex items-center gap-2">
      <span id="gve-moment-label" className="text-muted-foreground text-xs">
        GVE
      </span>
      <Tabs
        value={moment}
        onValueChange={(value) => {
          if (isGveMoment(value)) onMomentChange(value)
        }}
      >
        <TabsList aria-labelledby="gve-moment-label">
          {GVE_MOMENTS.map((item) => (
            <TabsTrigger
              key={item}
              value={item}
              // Drop the focus after a mouse or touch click, so the focus ring only shows when
              // navigating with the keyboard
              onPointerUp={(event) => event.currentTarget.blur()}
            >
              {GVE_MOMENT_LABELS[item]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  )
}
