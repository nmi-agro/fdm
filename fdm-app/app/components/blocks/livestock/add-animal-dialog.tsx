import { format } from "date-fns"
import { useState } from "react"
import { useFetcher } from "react-router"
import {
  AnimalNumberFields,
  focusEartagInput,
  getEartagError,
} from "~/components/blocks/livestock/animal-number-fields"
import { HerdArrivalField } from "~/components/blocks/livestock/herd-arrival-field"
import { DatePicker } from "~/components/custom/date-picker-v2"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "~/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { useKeyedState } from "~/hooks/use-keyed-state"

/** How an animal came to the farm, as the dialog offers it. */
const ARRIVING_METHOD_OPTIONS = [
  { value: "born", label: "Geboren op het bedrijf" },
  { value: "transferred", label: "Aangevoerd" },
  { value: "imported", label: "Geïmporteerd" },
] as const
type ArrivingMethod = (typeof ARRIVING_METHOD_OPTIONS)[number]["value"]

/**
 * Dialog to add one animal to a herd. It posts `intent=add_animal` to the action of the current
 * route, which handles it with `handleLivestockEvent` (`~/lib/livestock-events.server`). Used on the
 * Melkvee overview and the Dieren page.
 */
export function AddAnimalDialog({
  open,
  onOpenChange,
  herds,
  defaultArrivalDay,
  defaultBirthDay,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  herds: Array<{
    l_id_herd: string
    l_herd_name: string | null
    l_category?: string | null
    l_specie?: string | null
  }>
  /**
   * The day a transferred or imported animal arrives unless the user picks another, as
   * `YYYY-MM-DD`: the same default as for a new herd (1 January of the chosen year).
   */
  defaultArrivalDay: string
  /**
   * The birth date of an animal born on the farm unless the user picks another, as `YYYY-MM-DD`:
   * today in the current year, 1 January of an earlier year (see `birthDefaultKey`).
   */
  defaultBirthDay: string
}) {
  const fetcher = useFetcher()
  const [herdId, setHerdId] = useState(herds[0]?.l_id_herd ?? "")
  const [eartag, setEartag] = useState("")
  const [worknumber, setWorknumber] = useState("")
  const [sex, setSex] = useState<"female" | "male">("female")
  // How the animal came to the farm: an animal born here arrives on its birth date, any other
  // animal on the day it arrived, and may have an unknown birth date. It starts unchosen, so an
  // animal is never recorded as born on the farm, with a birth date, without the user saying so.
  const [arrivingMethod, setArrivingMethod] = useState<ArrivingMethod | null>(null)
  // Only an animal born on the farm gets a default birth date; a transferred or imported animal
  // starts without one, so no birth date is made up for it. Starts over when the chosen year
  // changes, and when the origin changes to or from "born" (see `chooseArrivingMethod`).
  const [birthdate, setBirthdate] = useKeyedState(defaultBirthDay, (day) =>
    arrivingMethod === "born" ? day : "",
  )
  const chooseArrivingMethod = (next: ArrivingMethod) => {
    if ((next === "born") !== (arrivingMethod === "born")) {
      setBirthdate(next === "born" ? defaultBirthDay : "")
    }
    setArrivingMethod(next)
  }
  // Follows the chosen year until the user picks a day
  const [arrivalDay, setArrivalDay] = useKeyedState(defaultArrivalDay, (day) => day)
  const [showErrors, setShowErrors] = useState(false)
  const isCattle = herds.find((h) => h.l_id_herd === herdId)?.l_specie === "cattle"
  const isBorn = arrivingMethod === "born"
  const canSubmit =
    herdId !== "" && arrivingMethod !== null && (isBorn ? birthdate !== "" : arrivalDay !== "")

  // The category in parentheses, unless the herd already carries its name
  const herdLabel = (h: (typeof herds)[number]) =>
    h.l_category && h.l_category !== h.l_herd_name
      ? `${h.l_herd_name ?? "Koppel"} (${h.l_category})`
      : (h.l_herd_name ?? "Koppel")

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || arrivingMethod === null) return
    if (getEartagError(eartag, isCattle)) {
      setShowErrors(true)
      focusEartagInput("add")
      return
    }

    const formData = new FormData()
    formData.set("intent", "add_animal")
    formData.set("l_id_herd", herdId)
    formData.set("l_id_eartag", eartag.trim())
    formData.set("l_id_worknumber", worknumber.trim())
    if (birthdate) formData.set("l_birth_date", birthdate)
    formData.set("l_sex", sex)
    formData.set("l_arriving_method", arrivingMethod)
    if (!isBorn) formData.set("l_arriving_date", arrivalDay)

    void fetcher.submit(formData, { method: "post" })
    onOpenChange(false)
    setEartag("")
    setWorknumber("")
    // The next animal starts over, with the origin unchosen again
    setArrivingMethod(null)
    setBirthdate("")
    setArrivalDay(defaultArrivalDay)
    setShowErrors(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Dier toevoegen</DialogTitle>
            <DialogDescription>
              Voeg een nieuw dier toe en wijs het direct toe aan een koppel.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="add-herd-select">Koppel *</FieldLabel>
                <Select
                  value={herdId}
                  items={herds.map((h) => ({ value: h.l_id_herd, label: herdLabel(h) }))}
                  onValueChange={(v) => {
                    if (v !== null) setHerdId(v)
                  }}
                >
                  <SelectTrigger id="add-herd-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {herds.map((h) => (
                      <SelectItem key={h.l_id_herd} value={h.l_id_herd}>
                        {herdLabel(h)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <AnimalNumberFields
                idPrefix="add"
                eartag={eartag}
                worknumber={worknumber}
                onEartagChange={(value) => {
                  setEartag(value)
                  setShowErrors(false)
                }}
                onWorknumberChange={setWorknumber}
                isCattle={isCattle}
                showErrors={showErrors}
                worknumberDescription={
                  isCattle
                    ? "Volgt uit een Nederlands levensnummer, anders een nummer vanaf 10001."
                    : "Leeg laten geeft een nummer vanaf 10001."
                }
                stacked
              />

              <Field>
                <FieldLabel htmlFor="add-arriving-method">Herkomst *</FieldLabel>
                <Select
                  value={arrivingMethod}
                  items={ARRIVING_METHOD_OPTIONS}
                  onValueChange={(v) => {
                    if (v !== null) chooseArrivingMethod(v)
                  }}
                >
                  <SelectTrigger id="add-arriving-method">
                    <SelectValue placeholder="Kies hoe het dier op het bedrijf kwam" />
                  </SelectTrigger>
                  <SelectContent>
                    {ARRIVING_METHOD_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              {arrivingMethod !== null && !isBorn && (
                <HerdArrivalField value={arrivalDay} onChange={setArrivalDay} />
              )}

              <div className="grid grid-cols-2 gap-3">
                <DatePicker
                  key={isBorn ? "born" : "arrived"}
                  label={isBorn ? "Geboortedatum *" : "Geboortedatum"}
                  description={isBorn ? undefined : "Leeg laten als u die niet weet."}
                  required={isBorn}
                  field={{
                    name: "add_birthdate",
                    value: birthdate,
                    onChange: (val) => setBirthdate(val ? format(new Date(val), "yyyy-MM-dd") : ""),
                    onBlur: () => {},
                    ref: () => {},
                  }}
                  fieldState={{
                    invalid: false,
                    isTouched: false,
                    isDirty: false,
                    isValidating: false,
                  }}
                />
                <Field>
                  <FieldLabel htmlFor="add-sex">Geslacht</FieldLabel>
                  <Select
                    value={sex}
                    items={[
                      { value: "female", label: "Vrouwelijk" },
                      { value: "male", label: "Mannelijk" },
                    ]}
                    onValueChange={(v) => {
                      if (v !== null) setSex(v)
                    }}
                  >
                    <SelectTrigger id="add-sex">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="female">Vrouwelijk</SelectItem>
                      <SelectItem value="male">Mannelijk</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </FieldGroup>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuleren
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              Dier toevoegen
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
