"use client"

import type { ReactNode } from "react"
import type { ControllerFieldState, ControllerRenderProps, FieldValues } from "react-hook-form"
import { nl as calenderLocale } from "@daypicker/react/locale"
import * as chrono from "chrono-node"
import { cn } from "cn"
import { format, parseISO } from "date-fns"
import { nl } from "date-fns/locale"
import { CalendarIcon } from "lucide-react"
import { type ChangeEvent, useEffect, useId, useState } from "react"
import { flushSync } from "react-dom"
import { Button } from "~/components/ui/button"
import { Calendar } from "~/components/ui/calendar"
import { Field, FieldDescription, FieldError, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover"
import { useKeyedState } from "~/hooks/use-keyed-state"
import { endMonth, getDefaultPickerMonth } from "~/lib/calendar"
import { useCalendarStore } from "~/store/calendar"

type DatePickerProps = {
  label: ReactNode
  description?: string
  placeholder?: string
  defaultValue?: Date
  field: ControllerRenderProps<FieldValues, string>
  fieldState: ControllerFieldState
  required?: boolean
  className?: string
}

export function DatePicker({
  label,
  description,
  placeholder,
  defaultValue,
  field,
  fieldState,
  required,
  className,
}: DatePickerProps) {
  const { calendar } = useCalendarStore()
  // Computed once, not on every render: only used as a fallback when the store has no calendar yet.
  const [defaultYear] = useState(() => new Date().getFullYear())
  const calendarYear = calendar ? Number(calendar) : defaultYear
  const referenceDate = getDefaultPickerMonth(calendarYear)

  const [open, setOpen] = useState(false)
  // Links the label, hint and error to the input, and keeps ids unique when a page has several pickers
  const inputId = useId()
  const descriptionId = description ? `${inputId}-description` : undefined
  const errorId = fieldState.invalid ? `${inputId}-error` : undefined
  const effectiveOpen = open && !field.disabled

  // `field.value` is already reactive (it's a Controller render prop), so the displayed date is
  // derived directly from it rather than mirrored into local state by an effect.
  const selectedDate = field.value ? parseDateText(field.value, calendarYear) : undefined

  // Keyed on field.value so the raw input text and calendar page reset whenever the field changes
  // from outside this component's own handlers (which also drive field.value, keeping these in
  // sync), while surviving this component's own in-progress typing.
  const [inputValue, setInputValue] = useKeyedState(field.value, () => {
    if (selectedDate) return formatDate(selectedDate)
    return defaultValue ? formatDate(defaultValue) : ""
  })
  const [month, setMonth] = useKeyedState(field.value, () => selectedDate ?? referenceDate)

  // A raw Date in the field (rather than the ISO string this component submits) gets normalized.
  // Depends on the plain value/onChange identifiers (not `field`, which Controller recreates every
  // render) so this doesn't re-run on every render.
  const { value: fieldValue, onChange: fieldOnChange } = field
  useEffect(() => {
    if (fieldValue instanceof Date) {
      fieldOnChange(fieldValue.toISOString())
    }
  }, [fieldValue, fieldOnChange])

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value)
  }

  const handleInputBlur = () => {
    const date = parseDateText(inputValue, calendarYear)
    if (date) {
      setMonth(date)
      field.onChange(date.toISOString()) // Submit ISO string
    } else {
      field.onChange(null)
    }
    field.onBlur()
  }

  const handleDateSelect = (date: Date | undefined) => {
    const formattedDate = formatDate(date)
    setInputValue(formattedDate)
    field.onChange(date ? date.toISOString() : null) // Submit ISO string
    setOpen(false)
  }

  return (
    <Field data-invalid={fieldState.invalid} className={cn("gap-1", className)}>
      {label ? <FieldLabel htmlFor={inputId}>{label}</FieldLabel> : null}
      <div className="relative flex gap-2">
        <Input
          {...field}
          id={inputId}
          aria-describedby={[descriptionId, errorId].filter(Boolean).join(" ") || undefined}
          value={inputValue}
          aria-required={required ? "true" : "false"}
          aria-invalid={fieldState.invalid}
          placeholder={placeholder ?? "Kies een datum"}
          className="bg-background pr-10"
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault()
              setOpen(true)
            }
            // Enter can submit the form before the field loses focus: commit the text first,
            // synchronously and as on blur, so the form reads what is shown. Empty or unreadable
            // text is committed as `null`, so the form never submits the previous date unnoticed
            if (e.key === "Enter") {
              const date = parseDateText(inputValue, calendarYear)
              flushSync(() => {
                if (date) {
                  setMonth(date)
                  field.onChange(date.toISOString())
                } else {
                  field.onChange(null)
                }
              })
            }
          }}
          required={required}
        />
        <Popover open={effectiveOpen} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                className="absolute top-1/2 right-2 size-6 -translate-y-1/2"
                disabled={field.disabled}
              >
                <CalendarIcon className="size-3.5" />
                <span className="sr-only">{placeholder ?? "Kies een datum"}</span>
              </Button>
            }
          />
          <PopoverContent className="w-auto overflow-hidden p-0" align="end">
            <Calendar
              mode="single"
              selected={selectedDate}
              captionLayout="dropdown"
              month={month}
              onMonthChange={setMonth}
              onSelect={handleDateSelect}
              startMonth={new Date(1970, 0)}
              endMonth={endMonth}
              locale={calenderLocale}
              required={required}
            />
          </PopoverContent>
        </Popover>
      </div>
      {description && <FieldDescription id={descriptionId}>{description}</FieldDescription>}
      {fieldState.invalid && <FieldError id={errorId} errors={[fieldState.error]} />}
    </Field>
  )
}

function formatDate(date: Date | undefined) {
  if (!date) {
    return ""
  }

  return format(date, "PPP", { locale: nl })
}

export function parseDateText(
  date: string | Date | undefined,
  calendarYear?: number,
): Date | undefined {
  if (date instanceof Date) {
    return date
  }
  if (!date || date === "") {
    return undefined
  }

  const currentYear = new Date().getFullYear()
  const targetYear = calendarYear ?? currentYear

  // Only treat as ISO string when it matches YYYY-MM-DD... to avoid JS's lenient Date parsing
  // (e.g. new Date("1-4-2025") returns January 4th — American order — before Dutch pre-processor runs).
  // A date without a time is a calendar day: parse it as local midnight, like a day picked in the
  // calendar, so it does not move to the previous day west of UTC. A full timestamp stays exact.
  if (/^\d{4}-\d{2}-\d{2}/.test(date)) {
    const isoDate = parseISO(date)
    if (!Number.isNaN(isoDate.getTime())) {
      return isoDate
    }
  }

  // Dutch numeric format: DD-MM, DD-MM-YY, DD-MM-YYYY (e.g. "1-4", "1-4-25", "01-04-2025")
  // Processed before chrono-node because chrono-node uses American MM-DD order for numeric dates.
  const dutchNumeric = parseDutchNumericDate(date, targetYear)
  if (dutchNumeric) {
    return dutchNumeric
  }

  // Chrono-node always uses actual today as reference so relative terms ("gisteren", "vandaag")
  // resolve to the correct real-world date.
  const results = chrono.nl.parse(date, new Date())
  if (!results?.length) {
    return undefined
  }
  const result = results[0]
  const parsedDate = result.start.date()

  // When a specific date was mentioned (month or day explicit) but no year was stated,
  // override the year with the active calendar year. Skip for pure relative terms like
  // "gisteren" where neither month nor day is explicit.
  if (
    targetYear !== currentYear &&
    !result.start.isCertain("year") &&
    (result.start.isCertain("month") || result.start.isCertain("day"))
  ) {
    parsedDate.setFullYear(targetYear)
  }

  return parsedDate
}

// Parses Dutch numeric date format DD-MM, DD-MM-YY or DD-MM-YYYY.
// Returns undefined when the input doesn't match or produces an invalid date.
function parseDutchNumericDate(text: string, targetYear: number): Date | undefined {
  const match = text.trim().match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/)
  if (!match) {
    return undefined
  }
  const day = Number(match[1])
  const month = Number(match[2])
  if (day < 1 || day > 31 || month < 1 || month > 12) {
    return undefined
  }
  let year = targetYear
  if (match[3]) {
    const y = Number(match[3])
    year = match[3].length <= 2 ? 2000 + y : y
  }
  const result = new Date(year, month - 1, day)
  if (Number.isNaN(result.getTime()) || result.getMonth() !== month - 1) {
    return undefined
  }
  return result
}
