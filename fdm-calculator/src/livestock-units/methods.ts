import type { LivestockUnitMethod, LivestockUnitMethodDefinition } from "./types"
import { nlRvoMethod } from "./nl-rvo"

/** The method used when none is given. */
export const DEFAULT_LIVESTOCK_UNIT_METHOD: LivestockUnitMethod = "nl-rvo"

/** The available livestock-unit methods, by identifier. */
export const LIVESTOCK_UNIT_METHODS: Readonly<
  Record<LivestockUnitMethod, LivestockUnitMethodDefinition>
> = {
  "nl-rvo": nlRvoMethod,
}

/**
 * The definition of a livestock-unit method.
 *
 * @param method - Identifier of the method; the default is {@link DEFAULT_LIVESTOCK_UNIT_METHOD}.
 * @throws When the method is unknown.
 */
export function getLivestockUnitMethod(
  method: LivestockUnitMethod = DEFAULT_LIVESTOCK_UNIT_METHOD,
): LivestockUnitMethodDefinition {
  const definition = LIVESTOCK_UNIT_METHODS[method]
  if (!definition) {
    throw new Error(`Livestock-unit method ${method} is not recognized`)
  }
  return definition
}
