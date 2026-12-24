import type { PhosphateBalance } from "@nmi-agro/fdm-calculator"
import { PHOSPHATE_VERDICT_ORDER } from "@nmi-agro/fdm-calculator/browser"
import { OctagonAlert } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader } from "~/components/ui/card"
import { formatAreaHa, PHOSPHATE_VERDICT_STYLE, PHOSPHATE_VERDICT_TEXT } from "./phosphate-format"
import { PhosphateCardHeading, PhosphateStatusIcon } from "./phosphate-soil"

/**
 * Area of the farm per verdict as a bar plus a legend with icon, label, hectares and number of
 * fields: the first answer on the farm page, because the farm saldo averages fields with different
 * aims.
 *
 * @param statusArea - Area and count per verdict.
 * @param failedCount - Number of fields whose balance could not be calculated.
 */
export function PhosphateStatusDistributionCard({
  statusArea,
  failedCount,
}: {
  statusArea: PhosphateBalance["status_area"]
  failedCount: number
}) {
  const total = PHOSPHATE_VERDICT_ORDER.reduce((sum, v) => sum + statusArea[v].area, 0)
  const verdicts = PHOSPHATE_VERDICT_ORDER.filter((v) => statusArea[v].count > 0)
  return (
    <Card>
      <CardHeader className="space-y-1.5 pb-3">
        <PhosphateCardHeading>Fosfaattoestand van de percelen</PhosphateCardHeading>
        <CardDescription>
          Oppervlakte per oordeel. Elk perceel wordt beoordeeld tegen zijn eigen streefzone.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {total > 0 ? (
          <div className="flex h-3 w-full gap-px overflow-hidden rounded-full" aria-hidden="true">
            {verdicts.map((v) => (
              <div
                key={v}
                className={PHOSPHATE_VERDICT_STYLE[v].bar}
                style={{ width: `${(statusArea[v].area / total) * 100}%` }}
              />
            ))}
          </div>
        ) : null}
        <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {verdicts.map((v) => (
            <li key={v} className="flex items-center gap-1.5">
              <PhosphateStatusIcon verdict={v} className="size-4" decorative />
              <span className="font-medium">{PHOSPHATE_VERDICT_TEXT[v].label}</span>
              <span className="text-muted-foreground tabular-nums">
                {formatAreaHa(statusArea[v].area)} ({statusArea[v].count}{" "}
                {statusArea[v].count === 1 ? "perceel" : "percelen"})
              </span>
            </li>
          ))}
          {verdicts.length === 0 ? (
            <li className="text-muted-foreground">Geen percelen beoordeeld</li>
          ) : null}
        </ul>
        {failedCount > 0 ? (
          <p className="flex items-center gap-1.5 text-sm text-red-800">
            <OctagonAlert className="size-4 shrink-0" aria-hidden="true" />
            {failedCount === 1
              ? "1 perceel kon niet worden berekend."
              : `${failedCount} percelen konden niet worden berekend.`}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
