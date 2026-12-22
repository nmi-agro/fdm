import { type FormEvent, useId, useState } from "react"
import type { PortalImportGrasslandConflict } from "~/components/blocks/portal-import/run-import"
import { Button } from "~/components/ui/button"
import { Field, FieldError, FieldLabel } from "~/components/ui/field"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"

/** "2 keer gemaaid en 1 keer beweid" */
function formatUse({ mowings, grazings }: PortalImportGrasslandConflict) {
  return [
    mowings > 0 ? `${mowings} keer gemaaid` : null,
    grazings > 0 ? `${grazings} keer beweid` : null,
  ]
    .filter(Boolean)
    .join(" en ")
}

/**
 * Asks per field and year whether the field was grassland, for the years in which NMI Portal has
 * mowings or grazings while the BRP has no grassland. Every question needs an answer.
 *
 * @param conflicts - The fields and years to ask about.
 * @param initialAnswers - Answers given before, by the key of the conflict.
 * @param onSubmit - Called with an answer for every conflict.
 * @param children - Extra actions next to the submit button.
 */
export function PortalImportGrasslandForm({
  conflicts,
  initialAnswers = {},
  onSubmit,
  children,
}: {
  conflicts: PortalImportGrasslandConflict[]
  initialAnswers?: Record<string, boolean>
  onSubmit: (answers: Record<string, boolean>) => void
  children?: React.ReactNode
}) {
  const formId = useId()
  const [answers, setAnswers] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      conflicts.flatMap(({ key }) => (key in initialAnswers ? [[key, initialAnswers[key]]] : [])),
    ),
  )
  const [showErrors, setShowErrors] = useState(false)
  const unanswered = conflicts.filter(({ key }) => !(key in answers))

  const answerAll = (isGrassland: boolean) =>
    setAnswers(Object.fromEntries(conflicts.map(({ key }) => [key, isGrassland])))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (unanswered.length > 0) {
      setShowErrors(true)
      document.getElementById(`${formId}-${unanswered[0].key}-yes`)?.focus()
      return
    }
    onSubmit(answers)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {conflicts.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => answerAll(true)}>
            Alles grasland
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => answerAll(false)}>
            Alles geen grasland
          </Button>
        </div>
      )}
      <ul className="divide-y border-y">
        {conflicts.map((conflict) => {
          const { key, b_name, year, b_lu_name } = conflict
          const id = `${formId}-${key}`
          const invalid = showErrors && !(key in answers)
          return (
            <li
              key={key}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
            >
              <div className="min-w-0 space-y-1">
                <p id={`${id}-label`} className="font-medium wrap-break-word">
                  {`${b_name ?? "Perceel zonder naam"}, ${year}`}
                </p>
                <p id={`${id}-use`} className="text-muted-foreground text-sm">
                  {`NMI Portal: ${formatUse(conflict)}. BRP: ${b_lu_name ?? "geen gewas bekend"}.`}
                </p>
                {invalid && (
                  <FieldError id={`${id}-error`}>Kies of dit perceel grasland was.</FieldError>
                )}
              </div>
              <RadioGroup
                value={key in answers ? (answers[key] ? "yes" : "no") : null}
                onValueChange={(value) =>
                  setAnswers((current) => ({ ...current, [key]: value === "yes" }))
                }
                aria-labelledby={`${id}-label`}
                aria-describedby={invalid ? `${id}-use ${id}-error` : `${id}-use`}
                aria-required="true"
                className="flex w-auto shrink-0 gap-6"
              >
                <Field orientation="horizontal" className="w-auto">
                  <RadioGroupItem id={`${id}-yes`} value="yes" aria-invalid={invalid} />
                  <FieldLabel htmlFor={`${id}-yes`} className="font-normal">
                    Grasland
                  </FieldLabel>
                </Field>
                <Field orientation="horizontal" className="w-auto">
                  <RadioGroupItem id={`${id}-no`} value="no" aria-invalid={invalid} />
                  <FieldLabel htmlFor={`${id}-no`} className="font-normal">
                    Geen grasland
                  </FieldLabel>
                </Field>
              </RadioGroup>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Importeren starten</Button>
        {children}
      </div>
    </form>
  )
}
