import type {
  CtgbAuthorisation,
  CtgbCropNode,
  CtgbDose,
  CtgbLabelGroup,
  CtgbOrganismNode,
  CtgbUse,
} from "./ctgb-api.types"
import { toDutchDate } from "./ctgb-map"

const API_URL = "https://public.mst.ctgb.nl/public-api/1.0"
const FETCH_TIMEOUT_MS = 30_000
/** Waiting times before the second and the third attempt */
const RETRY_WAITS_MS = [1_000, 5_000]
const PAGE_SIZE = 500
const PARALLEL_REQUESTS = 6

interface CtgbListItem {
  id: string
  expirationDate?: string
}

/**
 * Fetches the plant protection products from the Ctgb API, reduced to the fields that FDM reads.
 *
 * @param earliestExpiry - Products that expired before this day (`YYYY-MM-DD`) are left out
 * @returns The products, in the order of the Ctgb list
 * @throws Error when one product cannot be fetched, so a part never looks like the whole catalogue
 */
export async function fetchCtgbAuthorisations(
  earliestExpiry: string,
): Promise<CtgbAuthorisation[]> {
  const list = (await fetchCtgbList()).filter(({ expirationDate }) => {
    const expiry = toDutchDate(expirationDate)
    return !expiry || expiry >= earliestExpiry
  })

  const products: CtgbAuthorisation[] = []
  let next = 0
  const fetchRemaining = async () => {
    while (next < list.length) {
      const index = next++
      products[index] = await fetchCtgbAuthorisation(list[index].id)
    }
  }
  await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, fetchRemaining))
  return products
}

/** Fetches the id and expiry date of all plant protection products, also the expired ones. */
async function fetchCtgbList(): Promise<CtgbListItem[]> {
  const list = new Map<string, CtgbListItem>()
  let total = 1
  for (let offset = 0; offset < total; offset += PAGE_SIZE) {
    const query = new URLSearchParams({
      "filter[categoryType]": "PPP",
      "page[offset]": String(offset),
      "page[limit]": String(PAGE_SIZE),
    })
    const page = await fetchJson(`/authorisations?${query}`, "Ctgb product list")
    if (!Array.isArray(page?.data) || !page.meta?.total) {
      throw new Error("Unexpected response for Ctgb product list")
    }
    total = page.meta.total
    for (const item of page.data) list.set(item.id, item)
  }
  if (list.size !== total) {
    throw new Error(`Ctgb product list has ${list.size} products instead of ${total}`)
  }
  return [...list.values()]
}

/**
 * Fetches one product from the Ctgb API, reduced to the fields that FDM reads.
 *
 * @param id - Ctgb id of the product; not the authorisation number, which is not unique
 * @returns The product, see {@link reduceAuthorisation}
 */
export async function fetchCtgbAuthorisation(id: string): Promise<CtgbAuthorisation> {
  const product = (await fetchJson(`/authorisations/${id}`, `Ctgb product ${id}`))?.data
  if (product?.id !== id || !product.authorisation || !Array.isArray(product.uses)) {
    throw new Error(`Unexpected response for Ctgb product ${id}`)
  }
  return reduceAuthorisation(product)
}

/** Fetches JSON from the Ctgb API, and tries again when the error may be temporary. */
async function fetchJson(path: string, name: string) {
  for (let attempt = 0; ; attempt++) {
    let error: unknown
    try {
      const res = await fetch(API_URL + path, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
      if (res.ok) return await res.json()
      error = new Error(`Failed to fetch ${name}: ${res.status} ${res.statusText}`)
      if (res.status < 500 && res.status !== 429) attempt = RETRY_WAITS_MS.length
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === "TimeoutError"
      error = isTimeout ? new Error(`Fetching ${name} timed out after ${FETCH_TIMEOUT_MS}ms`) : err
    }
    if (attempt >= RETRY_WAITS_MS.length) throw error
    await new Promise((resolve) => setTimeout(resolve, RETRY_WAITS_MS[attempt]))
  }
}

/**
 * Keeps only the fields of a product that FDM reads, and only the crops and targets that are
 * selected, with the groups they belong to. Values are not changed.
 *
 * @param product - Product as the Ctgb API returns it
 * @returns A new object; `product` is not changed
 */
export function reduceAuthorisation(product: CtgbAuthorisation): CtgbAuthorisation {
  const { authorisation } = product
  return {
    id: product.id,
    name: product.name,
    userType: reduceUserType(product.userType),
    authorisationType: { type: product.authorisationType.type },
    outcomeTypes: product.outcomeTypes?.map(({ descriptionNL }) => ({ descriptionNL })),
    authorisation: {
      registrationNumber: authorisation.registrationNumber && {
        nl: authorisation.registrationNumber.nl,
        authorisationStartDate: authorisation.registrationNumber.authorisationStartDate,
      },
      expirationDate: authorisation.expirationDate,
      actual: authorisation.actual?.map(reduceLabelGroup),
      previous: authorisation.previous?.map(reduceLabelGroup),
    },
    compositions: product.compositions && {
      substances: product.compositions.substances?.map((item) => ({
        substance: {
          id: item.substance.id,
          nameNL: item.substance.nameNL,
          casNumber: item.substance.casNumber,
        },
        function: item.function && { isActiveSubstance: item.function.isActiveSubstance },
        concentration: item.concentration,
        concentrationUnit: item.concentrationUnit && { unitNL: item.concentrationUnit.unitNL },
      })),
    },
    uses: product.uses?.map(reduceUse),
  }
}

function reduceUserType(userType: CtgbAuthorisation["userType"]) {
  return userType && { type: userType.type }
}

function reduceLabelGroup(group: CtgbLabelGroup): CtgbLabelGroup {
  return {
    userType: reduceUserType(group.userType),
    wCodings: group.wCodings?.map((label) => ({
      authorisationStartDate: label.authorisationStartDate,
      graceUsageDate: label.graceUsageDate,
      instructionOfUse: label.instructionOfUse?.document?.link
        ? { document: { link: label.instructionOfUse.document.link } }
        : undefined,
    })),
  }
}

function reduceDose(dose: CtgbDose | undefined): CtgbDose | undefined {
  return dose && { ratio: dose.ratio, measure: dose.measure && { unitNL: dose.measure.unitNL } }
}

function reduceUse(use: CtgbUse): CtgbUse {
  return {
    nameOfUse: { name: use.nameOfUse.name, usesSummaryNL: use.nameOfUse.usesSummaryNL },
    userType: reduceUserType(use.userType),
    targetLocations: use.targetLocations?.map(({ id, descriptionNL }) => ({ id, descriptionNL })),
    targetCrops: reduceCrops(use.targetCrops),
    targetOrganisms: reduceOrganisms(use.targetOrganisms),
    growthStage: use.growthStage && { from: use.growthStage.from, to: use.growthStage.to },
    applicationTiming: use.applicationTiming && {
      fromMonth: use.applicationTiming.fromMonth,
      toMonth: use.applicationTiming.toMonth,
    },
    amountOfApplications: use.amountOfApplications && {
      perUse: use.amountOfApplications.perUse,
      perCropSeason: use.amountOfApplications.perCropSeason,
    },
    maximumProductDose: reduceDose(use.maximumProductDose),
    maximumProductDosePerCropSeason: reduceDose(use.maximumProductDosePerCropSeason),
    minimumIntervalBetweenApplications: use.minimumIntervalBetweenApplications,
    watervolumeScale: use.watervolumeScale && {
      min: use.watervolumeScale.min,
      max: use.watervolumeScale.max,
    },
    phiDays: use.phiDays,
    remarks: use.remarks,
    restrictions: use.restrictions?.map(({ category, parameters }) => ({
      category,
      parameters: parameters?.map(({ code, value }) => ({ code, value })),
    })),
  }
}

function reduceCrops(nodes: CtgbCropNode[] | undefined): CtgbCropNode[] | undefined {
  return nodes?.flatMap((node) => {
    const items = reduceCrops(node.items)
    if (!node.selected && !node.complete && !items?.length) return []
    const { cropNL, groupNL, eppo, selected, complete } = node
    return [{ cropNL, groupNL, eppo, selected, complete, items: items?.length ? items : undefined }]
  })
}

function reduceOrganisms(nodes: CtgbOrganismNode[] | undefined): CtgbOrganismNode[] | undefined {
  return nodes?.flatMap((node) => {
    const items = reduceOrganisms(node.items)
    if (!node.selected && !items?.length) return []
    const { organismNL, organismScientific, groupNL, groupScientific, eppo, selected } = node
    return [
      {
        organismNL,
        organismScientific,
        groupNL,
        groupScientific,
        eppo,
        selected,
        items: items?.length ? items : undefined,
      },
    ]
  })
}
