import { type FormEvent, useState } from "react"
import {
  MAX_GRAZING_COUNT,
  type PortalImportGrasslandConflict,
  type PortalImportGrazingsWithoutCount,
} from "~/components/blocks/portal-import/run-import"
import { Button } from "~/components/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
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

const yearList = new Intl.ListFormat("nl-NL", { type: "conjunction" })

/** Why the number of animals is asked, and what happens with the answer. */
export function GrazingCountExplanation({
  grazings: { count, years },
}: {
  grazings: PortalImportGrazingsWithoutCount
}) {
  const inYears = yearList.format(years.map(String))
  return (
    <p>
      {count === 1
        ? `Bij 1 beweiding in ${inYears} staat in NMI Portal geen aantal dieren. Een schatting is genoeg.`
        : `Bij ${count} beweidingen in ${inYears} staat in NMI Portal geen aantal dieren. Een schatting is genoeg; die geldt voor al deze beweidingen.`}
    </p>
  )
}

/** The number in the field: `undefined` when it is empty, `null` when it is not a valid number. */
function parseGrazingCount(text: string): number | null | undefined {
  const trimmed = text.trim()
  if (trimmed === "") return undefined
  const count = /^\d+$/.test(trimmed) ? Number(trimmed) : 0
  return count >= 1 && count <= MAX_GRAZING_COUNT ? count : null
}

/**
 * Asks per field and year whether the field was grassland, for the years in which NMI Portal has
 * mowings or grazings while the BRP has no grassland. Each of these questions needs an answer. Also
 * asks once for the number of animals of the grazings without one, which can stay empty. The submit
 * button is outside the form, in the actions of the page.
 *
 * @param id - The id of the form, for the submit button.
 * @param conflicts - The fields and years to ask about.
 * @param grazingsWithoutCount - The grazings to ask the number of animals for.
 * @param initialAnswers - Answers given before, by the key of the conflict.
 * @param initialGrazingCount - The number of animals given before.
 * @param onSubmit - Called with an answer for every conflict and the number of animals, if given.
 */
export function PortalImportGrasslandForm({
  id: formId,
  conflicts,
  grazingsWithoutCount,
  initialAnswers = {},
  initialGrazingCount,
  onSubmit,
}: {
  id: string
  conflicts: PortalImportGrasslandConflict[]
  grazingsWithoutCount: PortalImportGrazingsWithoutCount
  initialAnswers?: Record<string, boolean>
  initialGrazingCount?: number
  onSubmit: (answers: Record<string, boolean>, grazingCount: number | undefined) => void
}) {
  const [answers, setAnswers] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      conflicts.flatMap(({ key }) => (key in initialAnswers ? [[key, initialAnswers[key]]] : [])),
    ),
  )
  const [countText, setCountText] = useState(initialGrazingCount?.toString() ?? "")
  const [showErrors, setShowErrors] = useState(false)
  const asksCount = grazingsWithoutCount.count > 0
  const grazingCount = asksCount ? parseGrazingCount(countText) : undefined
  const countId = `${formId}-count`
  const countInvalid = showErrors && grazingCount === null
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
    if (grazingCount === null) {
      setShowErrors(true)
      document.getElementById(countId)?.focus()
      return
    }
    onSubmit(answers, grazingCount)
  }

  return (
    <form id={formId} onSubmit={submit} noValidate className="space-y-5">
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
      {conflicts.length > 0 && (
        <ul className="divide-y border-t">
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
      )}
      {asksCount && (
        <div className={conflicts.length > 0 ? "space-y-4 border-t pt-5" : undefined}>
          {conflicts.length > 0 && (
            <div className="max-w-prose space-y-2">
              <h3 className="font-semibold">Met hoeveel dieren heeft u ongeveer beweid?</h3>
              <div className="text-muted-foreground text-sm">
                <GrazingCountExplanation grazings={grazingsWithoutCount} />
              </div>
            </div>
          )}
          <Field data-invalid={countInvalid} className="max-w-sm">
            <FieldLabel htmlFor={countId}>Aantal dieren</FieldLabel>
            <Input
              id={countId}
              inputMode="numeric"
              autoComplete="off"
              placeholder="bijv. 96"
              value={countText}
              onChange={(event) => setCountText(event.target.value)}
              aria-invalid={countInvalid}
              aria-describedby={
                countInvalid ? `${countId}-description ${countId}-error` : `${countId}-description`
              }
            />
            <FieldDescription id={`${countId}-description`}>
              Weet u het niet? Laat het veld dan leeg. Beweiding zonder aantal dieren wordt niet
              overgenomen.
            </FieldDescription>
            {countInvalid && (
              <FieldError id={`${countId}-error`}>
                {`Vul een heel getal in van 1 tot en met ${MAX_GRAZING_COUNT}, of laat het veld leeg.`}
              </FieldError>
            )}
          </Field>
        </div>
      )}
    </form>
  )
}
