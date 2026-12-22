import type { ControllerFieldState, ControllerRenderProps, FieldValues } from "react-hook-form"
import { format } from "date-fns"
import { useRef, useState } from "react"
import { DatePicker, parseDateText } from "~/components/custom/date-picker-v2"
import { formatLongDate } from "~/lib/mineralization"

/** Local midnight of a calendar date (`YYYY-MM-DD`) as ISO string, the value DatePicker expects. */
function toPickerValue(date: string): string {
  const [y, m, d] = date.split("-").map(Number)
  return new Date(y, m - 1, d).toISOString()
}

/**
 * The app's date picker for a calendar date (`YYYY-MM-DD`) kept in plain React state instead of a
 * react-hook-form field. Dates outside `min`–`max` are rejected with a message.
 */
export function DateField({
  name,
  label,
  description,
  value,
  onChange,
  min,
  max,
  required,
  className,
}: {
  name: string
  label: string
  /** A hint below the field. */
  description?: string
  /** Selected date (`YYYY-MM-DD`). */
  value: string
  onChange: (date: string) => void
  /** Earliest allowed date (`YYYY-MM-DD`). */
  min?: string
  /** Latest allowed date (`YYYY-MM-DD`). */
  max?: string
  required?: boolean
  className?: string
}) {
  const [error, setError] = useState<string | null>(null)
  // DatePicker reports both an empty field and text it cannot read as `null`; the text in the input
  // tells them apart
  const inputRef = useRef<HTMLInputElement | null>(null)

  const field = {
    name,
    value: value ? toPickerValue(value) : "",
    disabled: false,
    ref: (element: HTMLInputElement | null) => {
      inputRef.current = element
    },
    onBlur: () => undefined,
    onChange: (next: string | null) => {
      const input = inputRef.current
      // Deselecting a day in the calendar also reports `null`, while the input still shows that
      // (readable) date, so only text that is not a date counts as unreadable
      if (!next && input?.value.trim() && !parseDateText(input.value.trim())) {
        // Keep the date as it was, say that the typed text is not a date, and block submitting the
        // form until it is corrected, so a mistyped date is never dropped unnoticed
        const message = "Deze datum is niet herkend. Typ bijvoorbeeld 31-12-2027 of kies een datum."
        input.setCustomValidity(message)
        setError(message)
        return
      }
      input?.setCustomValidity("")
      if (!next) {
        setError(required ? "Vul een datum in." : null)
        // An optional date can be cleared
        if (!required && value) onChange("")
        return
      }
      const date = format(new Date(next), "yyyy-MM-dd")
      if ((min && date < min) || (max && date > max)) {
        const year = min?.slice(0, 4)
        // Name only the bounds that are set: a missing bound is open, not the typed date
        const message =
          year && min === `${year}-01-01` && max === `${year}-12-31`
            ? `Kies een datum in ${year}.`
            : min && max
              ? `Kies een datum tussen ${formatLongDate(min)} en ${formatLongDate(max)}.`
              : min
                ? `Kies een datum op of na ${formatLongDate(min)}.`
                : `Kies een datum op of vóór ${formatLongDate(max ?? date)}.`
        // The earlier date stays in the form, so block submitting until the date is corrected
        input?.setCustomValidity(message)
        setError(message)
        return
      }
      setError(null)
      if (date !== value) onChange(date)
    },
  } as unknown as ControllerRenderProps<FieldValues, string>

  const fieldState: ControllerFieldState = {
    invalid: error !== null,
    isTouched: true,
    isDirty: false,
    isValidating: false,
    error: error ? { type: "validate", message: error } : undefined,
  }

  return (
    <DatePicker
      label={label}
      description={description}
      field={field}
      fieldState={fieldState}
      required={required}
      className={className}
    />
  )
}
