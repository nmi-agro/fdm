import { getDefaultHerdName } from "@nmi-agro/fdm-data"
import { useState } from "react"
import { useFetcher } from "react-router"
import {
  type AnimalCategoryOption,
  AnimalCategoryCombobox,
} from "~/components/blocks/livestock/animal-category-combobox"
import { HerdArrivalField } from "~/components/blocks/livestock/herd-arrival-field"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { useKeyedState } from "~/hooks/use-keyed-state"

/**
 * Dialog to add a herd with a number of animals of one category. It posts the intent `add_herd`
 * to the action of the current route.
 */
export function AddHerdDialog({
  open,
  onOpenChange,
  categories,
  defaultArrivalDay,
  allowEmpty = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: AnimalCategoryOption[]
  /** The day the animals arrive unless the user picks another, as `YYYY-MM-DD`. */
  defaultArrivalDay: string
  /**
   * Whether the herd may start empty: on a farm that keeps its animals one by one, with life
   * numbers (as from RVO). A farm that counts its animals adds at least one.
   */
  allowEmpty?: boolean
}) {
  const fetcher = useFetcher()
  // Dairy cows when the farm has that category, else its first category; none when it has none
  const initialCategory = categories.find((c) => c.l_id_category === "rvo_100") ?? categories[0]
  const [categoryId, setCategoryId] = useState(initialCategory?.l_id_category ?? "")
  const hasCategories = categories.length > 0
  // The name follows the category until the user types one
  const [name, setName] = useState(
    initialCategory
      ? getDefaultHerdName(initialCategory.l_id_category, initialCategory.l_category)
      : "",
  )
  const [isNameTyped, setIsNameTyped] = useState(false)
  const handleCategoryChange = (l_id_category: string) => {
    setCategoryId(l_id_category)
    if (isNameTyped) return
    const category = categories.find((c) => c.l_id_category === l_id_category)
    setName(getDefaultHerdName(l_id_category, category?.l_category))
  }
  // The typed text, so the field can be cleared while typing. Where allowed, empty starts an empty
  // herd, e.g. for animals that come from RVO
  const [countText, setCountText] = useState("")
  const count = countText.trim() === "" ? 0 : Number.parseInt(countText, 10)
  const isCountValid = Number.isInteger(count) && (allowEmpty ? count >= 0 : count > 0)
  // Follows the chosen year until the user picks a day
  const [arrivalDay, setArrivalDay] = useKeyedState(defaultArrivalDay, (day) => day)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const formData = new FormData()
    formData.set("intent", "add_herd")
    formData.set("l_id_category", categoryId)
    formData.set("l_herd_name", name.trim())
    formData.set("count", String(count))
    formData.set("l_arriving_date", arrivalDay)
    void fetcher.submit(formData, { method: "post" })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Nieuwe koppel toevoegen</DialogTitle>
            <DialogDescription>Voeg een nieuwe groep dieren toe aan uw bedrijf.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="cat-select">Diercategorie *</FieldLabel>
                {!hasCategories ? (
                  <p className="text-muted-foreground text-sm">
                    Voor dit bedrijf zijn geen diercategorieën beschikbaar, dus er kan nog geen
                    koppel worden toegevoegd. Neem contact op met de ondersteuning.
                  </p>
                ) : (
                  <AnimalCategoryCombobox
                    id="cat-select"
                    categories={categories}
                    value={categoryId}
                    onValueChange={handleCategoryChange}
                  />
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="add-herd-name">Naam van de koppel</FieldLabel>
                <Input
                  id="add-herd-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    setIsNameTyped(true)
                  }}
                  placeholder="Bijv. Droogstaande koeien"
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="add-herd-count">
                  {allowEmpty ? "Aantal dieren" : "Aantal dieren *"}
                </FieldLabel>
                <Input
                  id="add-herd-count"
                  type="number"
                  min={allowEmpty ? "0" : "1"}
                  max="5000"
                  placeholder="bijv. 96"
                  value={countText}
                  onChange={(e) => setCountText(e.target.value)}
                  required={!allowEmpty}
                  aria-describedby={allowEmpty ? "add-herd-count-description" : undefined}
                />
                {allowEmpty && (
                  <FieldDescription id="add-herd-count-description">
                    Laat leeg voor een lege koppel, bijvoorbeeld voor dieren die u ophaalt bij RVO.
                  </FieldDescription>
                )}
              </Field>

              <HerdArrivalField value={arrivalDay} onChange={setArrivalDay} />
            </FieldGroup>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuleren
            </Button>
            <Button type="submit" disabled={!hasCategories || !categoryId || !isCountValid}>
              Koppel aanmaken
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
