/**
 * Short Dutch names for a herd of one animal category, as a farmer calls such a group. The
 * category labels of the catalogue are the official descriptions, with a code and conditions such
 * as age or production, and are too long to name a herd by.
 */
const herdNames: Record<string, string> = {
  rvo_100: "Melkkoeien",
  rvo_101: "Jongvee < 1 jaar",
  rvo_102: "Jongvee ≥ 1 jaar",
  rvo_104: "Fokstieren",
  rvo_112: "Witvleeskalveren",
  rvo_115: "Startkalveren",
  rvo_116: "Rosévleeskalveren ≥ 3 maanden",
  rvo_117: "Rosévleeskalveren",
  rvo_120: "Weide- en zoogkoeien",
  rvo_122: "Roodvleesstieren",
  rvo_550: "Schapen",
  rvo_551: "Vleeslammeren",
  rvo_552: "Opfokooien en weideschapen",
  rvo_600: "Melkgeiten",
  rvo_601: "Jonge geiten",
  rvo_602: "Opfokgeiten",
  rvo_941: "Pony's",
  rvo_943: "Paarden",
  rvo_961: "Ezels",
  rvo_971: "Hinden (edelhert)",
  rvo_973: "Edelherten 6 tot 12 maanden",
  rvo_974: "Edelherten ≥ 12 maanden",
  rvo_981: "Hinden (damhert)",
  rvo_982: "Damherten",
  rvo_991: "Waterbuffelkoeien",
  rvo_992: "Waterbuffeljongvee",
}

/**
 * Returns the name a new herd of an animal category gets unless the user chooses another, such
 * as "Melkkoeien" for `rvo_100`. A category without a short name gets its label without the
 * leading code ("411 - Vleesvarkens" becomes "Vleesvarkens").
 *
 * @param l_id_category - The identifier of the animal category.
 * @param l_category - The label of the category, for a category without a short name.
 * @returns The default name of a herd of that category.
 */
export function getDefaultHerdName(l_id_category: string, l_category?: string | null): string {
  const name = herdNames[l_id_category]
  if (name) return name
  const label = l_category?.replace(/^\s*\d+\s*-\s*/, "").trim()
  return label || "Koppel"
}
