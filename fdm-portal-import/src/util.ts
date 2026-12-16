const PORTAL_DEFAULT_FARM_NAME = "farm 1"
const FDM_DEFAULT_FARM_NAME = "Mijn Bedrijf"

/** Whether a farm has the default name of the legacy portal ("Farm 1", ignoring case). */
function isPortalDefaultFarmName(b_name_farm: string | null): boolean {
  return b_name_farm?.trim().toLowerCase() === PORTAL_DEFAULT_FARM_NAME
}

/** Overrides the portal default farm name, for a farm that is created. */
export function overrideFarmName(b_name_farm: string | null): string | null {
  return isPortalDefaultFarmName(b_name_farm) ? FDM_DEFAULT_FARM_NAME : b_name_farm
}

/**
 * The name of a legacy farm to show the user: `null` for the portal default name, which the user
 * didn't choose, so the app doesn't present a placeholder as the name of their farm.
 */
export function displayFarmName(b_name_farm: string | null): string | null {
  return isPortalDefaultFarmName(b_name_farm) ? null : b_name_farm
}
