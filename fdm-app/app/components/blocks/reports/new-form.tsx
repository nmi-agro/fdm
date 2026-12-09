import { cn } from "cn"
import { useState } from "react"
import { useFetcher } from "react-router"
import { useCalendarStore } from "@/app/store/calendar"
import { Button } from "~/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { Spinner } from "~/components/ui/spinner"
import { useKeyedState } from "~/hooks/use-keyed-state"
import { getCalendarSelection } from "~/lib/calendar"

/**
 * Form to generate a new report: the report type and the year.
 *
 * @param reportTypeOptions - The report types the farm may generate: the types open to everyone and
 *   the limited types that a data request it takes part in asks for.
 */
export function NewReportForm({
  className,
  reportTypeOptions,
}: {
  className?: string
  reportTypeOptions: { value: string; label: string }[]
}) {
  const years = getCalendarSelection()
  const fetcher = useFetcher()
  const isSubmitting = fetcher.state !== "idle"
  const calendar = useCalendarStore((store) => store.calendar)
  const [year, setYear] = useKeyedState(calendar, (c) => c)
  const [chosenType, setReportType] = useState(reportTypeOptions[0]?.value ?? "")
  // The options change with the farm while the form stays mounted: keep the choice while it is
  // offered, otherwise take the first option
  const reportType = reportTypeOptions.some((option) => option.value === chosenType)
    ? chosenType
    : (reportTypeOptions[0]?.value ?? "")

  // Every report type can be limited to data requests, so there may be nothing to generate
  if (reportTypeOptions.length === 0) {
    return (
      <p className={cn("text-muted-foreground max-w-prose text-sm", className)}>
        U kunt nu geen rapport genereren. De soorten rapporten zijn alleen beschikbaar voor een
        uitvraag waaraan uw bedrijf deelneemt.
      </p>
    )
  }

  return (
    <fetcher.Form method="post">
      <input type="hidden" name="intent" value="establish_report" />
      <div className={cn("flex flex-wrap items-center gap-2", className)}>
        <Select
          name="b_report_type"
          value={reportType}
          items={reportTypeOptions}
          onValueChange={(value) => {
            if (typeof value === "string") setReportType(value)
          }}
        >
          <SelectTrigger className="w-44" aria-label="Soort rapport">
            <SelectValue placeholder="Kies een rapport" />
          </SelectTrigger>
          <SelectContent>
            {reportTypeOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          name="year"
          value={year}
          items={years.map((y) => ({ value: y, label: `Teeltjaar ${y}` }))}
          onValueChange={(y) => {
            if (typeof y === "string") {
              setYear(y)
            }
          }}
        >
          <SelectTrigger className="w-44" aria-label="Teeltjaar">
            <SelectValue placeholder="Selecteer teeltjaar" />
          </SelectTrigger>
          <SelectContent>
            {years.map((year) => (
              <SelectItem key={year} value={year}>
                Teeltjaar {year}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" disabled={isSubmitting}>
          <span>Genereren</span>
          {isSubmitting && <Spinner className="ml-1.5 h-4 w-4" />}
        </Button>
      </div>
    </fetcher.Form>
  )
}
