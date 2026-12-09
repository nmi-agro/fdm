import type { NlRvoClassId } from "./classes"

/**
 * How the Dutch method weighs the animals of an RVO animal category:
 *
 * - `class`: every animal of the category falls in one class.
 * - `cattle`: bovine animals, including water buffalo, fall in a class by their age on the day
 *   (under 6 months, 6 months up to the 2nd birthday, from the 2nd birthday). For an animal
 *   without a birth date, `fallback` applies.
 */
export type NlRvoCategory =
  | { kind: "class"; class: NlRvoClassId }
  | {
      kind: "cattle"
      /**
       * Livestock units of an animal of unknown age: the average of the age classes over the
       * typical age span of the category, weighted by the time an animal spends in each class.
       */
      fallback: number
    }

/**
 * The RVO animal categories (`l_id_category` of the RVO catalogue in `@nmi-agro/fdm-data`) and
 * how the Dutch method weighs them. A category that is not listed counts 0 livestock units: mink,
 * meat rabbits and small rodents are in none of the sources.
 */
export const NL_RVO_CATEGORIES: Readonly<Record<string, NlRvoCategory>> = {
  // Cattle and water buffalo: by age. The fallback weights the classes over the category's span.
  rvo_100: { kind: "cattle", fallback: 1 }, // dairy and suckling cows: from the 2nd birthday
  rvo_101: { kind: "cattle", fallback: 0.5 }, // 0–12 months: 6 months at 0.4, 6 at 0.6
  rvo_102: { kind: "cattle", fallback: 0.6 }, // 1 year to first calving at about 2 years
  rvo_104: { kind: "cattle", fallback: 1 }, // breeding bulls ≥1 year, mostly older than 2 years
  rvo_112: { kind: "cattle", fallback: 0.45 }, // ~0.5–8 months: 5.5 months at 0.4, 2 at 0.6
  rvo_115: { kind: "cattle", fallback: 0.4 }, // ~0.5–3 months: all under 6 months
  rvo_116: { kind: "cattle", fallback: 0.48 }, // ~3–8 months: 3 months at 0.4, 2 at 0.6
  rvo_117: { kind: "cattle", fallback: 0.45 }, // ~0.5–8 months: 5.5 months at 0.4, 2 at 0.6
  rvo_120: { kind: "cattle", fallback: 1 }, // grazing and suckler cows: from the 2nd birthday
  rvo_122: { kind: "cattle", fallback: 0.6 }, // ~3 months to slaughter: mostly 6 months–2 years
  rvo_991: { kind: "cattle", fallback: 1 }, // water buffalo cows: from the 2nd birthday
  rvo_992: { kind: "cattle", fallback: 0.55 }, // water buffalo 0–2 years: 6 months at 0.4, 18 at 0.6
  // Sheep and goats
  rvo_550: { kind: "class", class: "sheep_and_goats" },
  rvo_551: { kind: "class", class: "sheep_and_goats" },
  rvo_552: { kind: "class", class: "sheep_and_goats" },
  rvo_600: { kind: "class", class: "sheep_and_goats" },
  rvo_601: { kind: "class", class: "sheep_and_goats" },
  rvo_602: { kind: "class", class: "sheep_and_goats" },
  // Equidae
  rvo_941: { kind: "class", class: "equidae" },
  rvo_943: { kind: "class", class: "equidae" },
  rvo_961: { kind: "class", class: "equidae" },
  // Deer
  rvo_971: { kind: "class", class: "deer" },
  rvo_973: { kind: "class", class: "deer" },
  rvo_974: { kind: "class", class: "deer" },
  rvo_981: { kind: "class", class: "deer" },
  rvo_982: { kind: "class", class: "deer" },
  // Pigs: gilts and young boars (404) are not breeding sows yet
  rvo_400: { kind: "class", class: "breeding_sows" },
  rvo_401: { kind: "class", class: "breeding_sows" },
  rvo_404: { kind: "class", class: "other_pigs" },
  rvo_406: { kind: "class", class: "other_pigs" },
  rvo_407: { kind: "class", class: "other_pigs" },
  rvo_411: { kind: "class", class: "other_pigs" },
  // Poultry: pullets under 18 weeks (300) are not laying hens yet
  rvo_300: { kind: "class", class: "other_poultry" },
  rvo_301: { kind: "class", class: "laying_hens" },
  rvo_310: { kind: "class", class: "other_poultry" },
  rvo_311: { kind: "class", class: "other_poultry" },
  rvo_312: { kind: "class", class: "other_poultry" },
  rvo_200: { kind: "class", class: "other_poultry" },
  rvo_201: { kind: "class", class: "other_poultry" },
  rvo_202: { kind: "class", class: "other_poultry" },
  rvo_210: { kind: "class", class: "other_poultry" },
  rvo_801: { kind: "class", class: "other_poultry" },
  rvo_802: { kind: "class", class: "other_poultry" },
  rvo_803: { kind: "class", class: "other_poultry" },
  rvo_25: { kind: "class", class: "other_poultry" },
  rvo_28: { kind: "class", class: "other_poultry" },
  rvo_35: { kind: "class", class: "other_poultry" },
  rvo_37: { kind: "class", class: "other_poultry" },
  // Rabbits: breeding does and bucks
  rvo_900: { kind: "class", class: "rabbit_does" },
}
