import type { FdmType, PrincipalId } from "@nmi-agro/fdm-core"
import {
  getCultivationsFromCatalogues,
  getEnabledCultivationCataloguesForFarms,
  getEnabledFertilizerCataloguesForFarms,
  getFertilizersFromCatalogues,
} from "@nmi-agro/fdm-core"

/** The catalogue items of the catalogues that several farms have enabled. */
export interface CataloguesOfFarms {
  /** The enabled cultivation catalogue sources per farm. */
  cultivationSources: Record<string, string[]>
  /** The enabled fertilizer catalogue sources per farm. */
  fertilizerSources: Record<string, string[]>
  /** The items of all enabled cultivation catalogues. */
  cultivations: Awaited<ReturnType<typeof getCultivationsFromCatalogues>>
  /** The items of all enabled fertilizer catalogues. */
  fertilizers: Awaited<ReturnType<typeof getFertilizersFromCatalogues>>
}

/**
 * Collects the catalogues that several farms have enabled: each catalogue is read once, also when
 * more farms enabled it.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal that collects the input. Needs read access to every farm.
 * @param farmIds - The farms.
 * @returns The enabled sources per farm and the items of all these catalogues.
 */
export async function collectCataloguesForFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  farmIds: string[],
): Promise<CataloguesOfFarms> {
  const [cultivationSources, fertilizerSources] = await Promise.all([
    getEnabledCultivationCataloguesForFarms(fdm, principal_id, farmIds),
    getEnabledFertilizerCataloguesForFarms(fdm, principal_id, farmIds),
  ])
  const [cultivations, fertilizers] = await Promise.all([
    getCultivationsFromCatalogues(fdm, [...new Set(Object.values(cultivationSources).flat())]),
    getFertilizersFromCatalogues(fdm, principal_id, [
      ...new Set(Object.values(fertilizerSources).flat()),
    ]),
  ])
  return { cultivationSources, fertilizerSources, cultivations, fertilizers }
}

/**
 * Selects the catalogue details a farm needs: the items of its own enabled catalogues that its
 * cultivations and fertilizer applications refer to.
 *
 * @param catalogues - The catalogues of all farms, from {@link collectCataloguesForFarms}.
 * @param b_id_farm - The farm.
 * @param cultivationIds - The catalogue IDs (`b_lu_catalogue`) of the farm's cultivations.
 * @param fertilizerIds - The catalogue IDs (`p_id_catalogue`) of the farm's fertilizer applications.
 * @returns The cultivation and fertilizer details of the farm.
 */
export function selectCatalogueDetailsForFarm(
  catalogues: CataloguesOfFarms,
  b_id_farm: string,
  cultivationIds: Set<string>,
  fertilizerIds: Set<string>,
): {
  cultivationDetails: CataloguesOfFarms["cultivations"]
  fertilizerDetails: CataloguesOfFarms["fertilizers"]
} {
  const cultivationSources = new Set(catalogues.cultivationSources[b_id_farm] ?? [])
  const fertilizerSources = new Set(catalogues.fertilizerSources[b_id_farm] ?? [])
  return {
    cultivationDetails: catalogues.cultivations.filter(
      (c) => cultivationSources.has(c.b_lu_source) && cultivationIds.has(c.b_lu_catalogue),
    ),
    fertilizerDetails: catalogues.fertilizers.filter(
      (f) => fertilizerSources.has(f.p_source) && fertilizerIds.has(f.p_id_catalogue),
    ),
  }
}
