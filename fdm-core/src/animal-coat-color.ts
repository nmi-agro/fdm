import { toFdmDateString } from "./date"
import { animalCoatColorOptions } from "./db/schema"

/** A coat colour: `rvo_` and the code of the RVO reference list, e.g. `rvo_ZB`. */
export type AnimalCoatColor = (typeof animalCoatColorOptions)[number]["value"]

/** A coat colour with its label, species and the period in which RVO accepts it. */
export type AnimalCoatColorOption = (typeof animalCoatColorOptions)[number]

/** The species of the reference list that an FDM species registers its coat colour under. */
function getCoatColorSpecies(l_specie: string): "cattle" | "horse" | null {
  if (l_specie === "cattle") return "cattle"
  if (l_specie === "horse" || l_specie === "pony") return "horse"
  return null
}

/**
 * The coat colours RVO accepts for a species on a day: the colours of that species whose period
 * includes the day. Species without coat colours in the reference list (such as sheep and goats)
 * get none.
 *
 * @param l_specie - The species of the animal.
 * @param date - The day to check; today when not given.
 * @returns The coat colours, in the order of the reference list.
 */
export function getAnimalCoatColorOptions(
  l_specie: string,
  date: Date = new Date(),
): AnimalCoatColorOption[] {
  const species = getCoatColorSpecies(l_specie)
  if (!species) return []
  const day = toFdmDateString(date)
  return animalCoatColorOptions.filter(
    (option) =>
      option.l_specie === species &&
      (!("start" in option) || option.start <= day) &&
      (!("end" in option) || day < option.end),
  )
}

/**
 * Checks that a coat colour is one of the species, in any period: an animal registered earlier
 * keeps a colour that RVO no longer accepts.
 *
 * @param l_coatcolor - The coat colour.
 * @param l_specie - The species of the animal.
 * @throws Error when the coat colour is not one of the species.
 */
export function assertCoatColorMatchesSpecies(l_coatcolor: string, l_specie: string): void {
  const species = getCoatColorSpecies(l_specie)
  const option = animalCoatColorOptions.find((o) => o.value === l_coatcolor)
  if (!option || option.l_specie !== species) {
    throw new Error(`Coat colour ${l_coatcolor} does not belong to species ${l_specie}`)
  }
}
