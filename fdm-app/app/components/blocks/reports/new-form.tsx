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
    <fetcher.Form method="post">
      <input type="hidden" name="intent" value="establish_report" />
      <div className={cn("flex flex-wrap items-center gap-2", className)}>
        <Select
          name="b_report_type"
          value={reportType}
          items={REPORT_TYPE_OPTIONS}
          onValueChange={(value) => {
            if (typeof value === "string") setReportType(value)
          }}
        >
          <SelectTrigger className="w-44" aria-label="Soort rapport">
            <SelectValue placeholder="Kies een rapport" />
          </SelectTrigger>
          <SelectContent>
            {REPORT_TYPE_OPTIONS.map((option) => (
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
