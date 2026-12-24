import type {
  CtgbAuthorisation,
  CtgbCropNode,
  CtgbDose,
  CtgbLabelGroup,
  CtgbOrganismNode,
  CtgbUse,
} from "./ctgb-api.types"

const API_URL = "https://public.mst.ctgb.nl/public-api/1.0"
const FETCH_TIMEOUT_MS = 30_000

/**
 * Fetches one product from the Ctgb API, reduced to the fields that FDM reads.
 *
 * @param id - Ctgb id of the product; not the authorisation number, which is not unique
 * @returns The product, see {@link reduceAuthorisation}
 */
export async function fetchCtgbAuthorisation(id: string): Promise<CtgbAuthorisation> {
  let res: Response
  try {
    res = await fetch(`${API_URL}/authorisations/${id}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new Error(`Fetching Ctgb product ${id} timed out after ${FETCH_TIMEOUT_MS}ms`)
    }
    throw err
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch Ctgb product ${id}: ${res.status} ${res.statusText}`)
  }
  const product = (await res.json())?.data
  if (product?.id !== id || !product.authorisation || !Array.isArray(product.uses)) {
    throw new Error(`Unexpected response for Ctgb product ${id}`)
  }
  return reduceAuthorisation(product)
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
    if (!node.selected && !items?.length) return []
    const { cropNL, groupNL, eppo, selected } = node
    return [{ cropNL, groupNL, eppo, selected, items: items?.length ? items : undefined }]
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
