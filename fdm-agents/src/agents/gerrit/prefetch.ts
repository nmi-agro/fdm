import type { FdmType } from "@nmi-agro/fdm-core"
import { createFertilizerPlannerTools } from "../../tools/fertilizer-planner"

/** The fields and crops to fetch the farm data for. */
export interface PrefetchFields {
  /** IDs of the productive fields. */
  b_ids: string[]
  /** Unique crop catalogue codes of those fields. */
  b_lu_catalogues: string[]
}

/** Fertilizer types fetched one by one, as the agent does, so each list stays within the limit of `searchFertilizers`. */
const FERTILIZER_TYPES = ["manure", "mineral", "compost"] as const

/**
 * Fetches the farm data that Gerrit and the clarify agent otherwise request in their first tool
 * round: the crop guide, the nutrient advice, the legal norms and the fertilizers per type. The
 * data comes from the same tools the agents use, so it has exactly the same form.
 *
 * @param fdm The FDM instance.
 * @param context The run context the agent gets as `configurable` (principalId, b_id_farm, calendar and, when set, allowedFertilizerCatalogueIds and includeRenure).
 * @param fields The productive fields and their crops.
 * @param nmiApiKey The NMI API key for the nutrient advice.
 * @returns A Dutch prompt block "VOORAF OPGEHAALDE GEGEVENS" with one section per tool result,
 *   or an empty string when nothing could be fetched. A tool that fails is left out; the agent
 *   can still call it.
 */
export async function prefetchFarmData(
  fdm: FdmType,
  context: Record<string, unknown>,
  fields: PrefetchFields,
  nmiApiKey?: string,
): Promise<string> {
  const tools = createFertilizerPlannerTools(fdm, { nmiApiKey })
  const invoke = (name: string, args: Record<string, unknown>) => {
    const found = tools.find((t) => t.name === name)
    if (!found) return Promise.reject(new Error(`Tool ${name} not found`))
    return found.invoke(args, { configurable: context })
  }
  const b_id_farm = context.b_id_farm

  const calls: { label: string; run: () => Promise<unknown> }[] = [
    {
      label: "getCropFertilizerGuide",
      run: () => invoke("getCropFertilizerGuide", { b_lu_catalogues: fields.b_lu_catalogues }),
    },
    {
      label: "getFarmNutrientAdvice",
      run: () => invoke("getFarmNutrientAdvice", { b_ids: fields.b_ids }),
    },
    {
      label: "getFarmLegalNorms",
      run: () => invoke("getFarmLegalNorms", { b_id_farm, b_ids: fields.b_ids }),
    },
    ...FERTILIZER_TYPES.map((p_type) => ({
      label: `searchFertilizers (p_type: ${p_type})`,
      run: () => invoke("searchFertilizers", { b_id_farm, p_type }),
    })),
  ]

  const results = await Promise.allSettled(calls.map((call) => call.run()))
  const sections: string[] = []
  for (const [i, result] of results.entries()) {
    if (result.status === "fulfilled") {
      sections.push(`### ${calls[i].label}\n${JSON.stringify(result.value)}`)
    } else {
      console.warn(`[fdm-agents] Prefetching ${calls[i].label} failed:`, result.reason)
    }
  }
  if (sections.length === 0) return ""
  return `\nVOORAF OPGEHAALDE GEGEVENS (resultaten van de tools, al opgehaald; roep deze tools niet opnieuw aan):\n${sections.join("\n\n")}\n`
}
