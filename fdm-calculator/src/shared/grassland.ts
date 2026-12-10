/**
 * Determines if a cultivation is a type of grassland based on its catalogue entry, as the Dutch
 * phosphate application standards do.
 *
 * @param b_lu_catalogue - The cultivation catalogue code.
 * @returns `true` if the catalogue code represents a grassland cultivation, otherwise `false`.
 */
export function isCultivationGrasland(b_lu_catalogue: string): boolean {
  const graslandCodes = ["nl_265", "nl_266", "nl_331", "nl_332", "nl_335"]
  return graslandCodes.includes(b_lu_catalogue)
}
