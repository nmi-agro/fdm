const PORTAL_DEFAULT_FARM_NAME = "farm 1"
const FDM_DEFAULT_FARM_NAME = "Mijn Bedrijf"

/** Overrides the portal default farm name. */
export function overrideFarmName(b_name_farm: string | null): string | null {
  if (b_name_farm?.trim().toLowerCase() === PORTAL_DEFAULT_FARM_NAME) {
    return FDM_DEFAULT_FARM_NAME
  }

  return b_name_farm
}
