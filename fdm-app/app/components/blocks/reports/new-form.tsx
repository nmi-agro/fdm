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
import { REPORT_TYPE_OPTIONS } from "./util"

/** Form to generate a new report: the report type and the year. */
export function NewReportForm({ className }: { className?: string }) {
  const years = getCalendarSelection()
  const fetcher = useFetcher()
  const isSubmitting = fetcher.state !== "idle"
  const calendar = useCalendarStore((store) => store.calendar)
  const [year, setYear] = useKeyedState(calendar, (c) => c)
  const [reportType, setReportType] = useState(REPORT_TYPE_OPTIONS[0].value)

  return (
    <fetcher.Form method="post" aria-busy={isSubmitting} className="w-full sm:w-auto">
      <input type="hidden" name="intent" value="establish_report" />
      {/* Stacked and full width on a phone, one row from sm up */}
      <div
        className={cn("flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center", className)}
      >
        <Select
          name="b_report_type"
          disabled={isSubmitting}
          value={reportType}
          items={REPORT_TYPE_OPTIONS}
          onValueChange={(value) => {
            if (typeof value === "string") setReportType(value)
          }}
        >
          {/* Wide enough for the longest report name ("BedrijfsBodemWaterPlan") */}
          <SelectTrigger className="w-full sm:w-56" aria-label="Soort rapport">
            <SelectValue placeholder="Kies een rapport" />
          </SelectTrigger>
          <SelectContent className="min-w-max">
            {REPORT_TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          name="year"
          disabled={isSubmitting}
          value={year}
          items={years.map((y) => ({ value: y, label: `Teeltjaar ${y}` }))}
          onValueChange={(y) => {
            if (typeof y === "string") {
              setYear(y)
            }
          }}
        >
          <SelectTrigger className="w-full sm:w-44" aria-label="Teeltjaar">
            <SelectValue placeholder="Kies een teeltjaar" />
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
