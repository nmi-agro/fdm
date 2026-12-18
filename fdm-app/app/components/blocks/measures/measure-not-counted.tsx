import { cn } from "cn"
import { AlertTriangle } from "lucide-react"
import { Alert } from "~/components/ui/alert"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip"

/**
 * Explains why a measure that was recorded does not count in a year.
 *
 * @param year - The calendar year.
 * @returns The message for the user.
 */
export function getMeasureNotCountedMessage(year: number): string {
  return `Deze maatregel is niet beschikbaar in ${year} en telt daarom in ${year} niet mee in de scores. Waar hij al is vastgelegd, blijft hij staan.`
}

/**
 * Short note next to a recorded measure that is not available in the year, with the explanation
 * in a tooltip. Meant for tables and lists.
 */
export function MeasureNotCountedNote({ year, className }: { year: number; className?: string }) {
  const message = getMeasureNotCountedMessage(year)
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger
          render={
            <span
              className={cn(
                "inline-flex items-center gap-1 text-xs font-medium text-amber-700",
                className,
              )}
            >
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Telt niet mee in {year}</span>
            </span>
          }
        />
        <TooltipContent className="max-w-xs">{message}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

/**
 * Alert on the page of a measure that is not available in the year.
 *
 * @param recorded - Whether the measure is recorded on the farm or field in the year. Without a
 *   recorded measure the alert only says that the measure is not available.
 */
export function MeasureNotAvailableAlert({
  year,
  recorded,
  className,
}: {
  year: number
  recorded: boolean
  className?: string
}) {
  return (
    <Alert className={cn("border-amber-200 bg-amber-50 text-amber-700", className)}>
      <AlertTriangle className="size-4 stroke-amber-700" />
      <p>
        {recorded
          ? getMeasureNotCountedMessage(year)
          : `Deze maatregel is niet beschikbaar in ${year} en kan in dat jaar niet worden toegevoegd.`}
      </p>
    </Alert>
  )
}
