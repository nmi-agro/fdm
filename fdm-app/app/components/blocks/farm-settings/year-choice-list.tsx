import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group"

/**
 * The chosen answer is filled, so the stored value reads at a glance. On touch screens the
 * answers are finger-sized, as elsewhere in the app.
 */
const choiceClass =
  "min-w-12 pointer-coarse:h-10 pointer-coarse:min-w-14 data-pressed:bg-primary data-pressed:text-primary-foreground data-pressed:hover:bg-primary/90"

/**
 * A yes-or-no setting per year, such as derogation or the grazing intention: one row per year,
 * newest first, in the same bordered list as the settings overview. A year without a value shows
 * "Niet ingevuld" until the user chooses. Users who may only view the farm see the choice
 * disabled.
 */
export function YearChoiceList({
  years,
  value,
  label,
  canWrite,
  onChange,
}: {
  years: number[]
  /** The value of a year, or `null` when nothing is filled in. */
  value: (year: number) => boolean | null
  /** The accessible name of a year's choice, such as "Derogatie in 2024". */
  label: (year: number) => string
  canWrite: boolean
  onChange: (year: number, value: boolean) => void
}) {
  const sorted = [...years].sort((a, b) => b - a)
  return (
    // Narrow, so a year and its answer stay within one glance
    <ul className="max-w-md divide-y overflow-hidden rounded-xl border">
      {sorted.map((year) => {
        const current = value(year)
        return (
          <li key={year} className="flex items-center justify-between gap-4 px-4 py-2.5">
            <span className="text-sm font-medium tabular-nums">{year}</span>
            <div className="flex items-center gap-3">
              {current === null ? (
                <span className="text-muted-foreground text-sm">Niet ingevuld</span>
              ) : null}
              <ToggleGroup
                aria-label={label(year)}
                variant="outline"
                size="sm"
                spacing={0}
                disabled={!canWrite}
                value={current === null ? [] : [current ? "yes" : "no"]}
                onValueChange={(next) => {
                  // Pressing the chosen option again keeps it: a value is cleared nowhere
                  const choice = next[0]
                  if (choice) onChange(year, choice === "yes")
                }}
              >
                <ToggleGroupItem value="yes" className={choiceClass}>
                  Ja
                </ToggleGroupItem>
                <ToggleGroupItem value="no" className={choiceClass}>
                  Nee
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
