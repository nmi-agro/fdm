/**
 * The part of the Ctgb API response that FDM reads. The API gives much more, such as hazard
 * statements, decisions and the holder of the authorisation; those fields are left out.
 *
 * Fields are optional when the API leaves them out for some products. Dates are UTC timestamps of
 * midnight in the Netherlands, so the calendar date is one day later than the text shows.
 *
 * See https://public.mst.ctgb.nl/public-api/1.0/swagger-ui/index.html
 */

/** Type of user of a product, label or use. */
export interface CtgbUserType {
  /** "Professional", "NonProfessional" or "Both" */
  type: string
}

/** One version of the label ("wettelijk gebruiksvoorschrift"). */
export interface CtgbLabel {
  authorisationStartDate?: string
  /** Last day on which stocks may be used under an old version of the label */
  graceUsageDate?: string
  instructionOfUse?: { document?: { link?: string } }
}

/** The labels for one type of user. */
export interface CtgbLabelGroup {
  userType?: CtgbUserType
  wCodings?: CtgbLabel[]
}

/** A substance in the product, active or not. */
export interface CtgbSubstance {
  substance: { id: number; nameNL?: string; casNumber?: string }
  function?: { isActiveSubstance?: boolean }
  /** Text with a decimal comma, or a range or power for micro-organisms, e.g. "1x10^7" */
  concentration?: string
  concentrationUnit?: { unitNL?: string }
}

/** A crop or crop group. The use applies to the nodes with `selected` or `complete`. */
export interface CtgbCropNode {
  cropNL?: string
  groupNL?: string
  eppo?: string[]
  selected?: boolean
  /** Whether the label names the group; crops that the label excludes are not in `items` */
  complete?: boolean
  items?: CtgbCropNode[]
}

/** A target organism or group. The use applies to the nodes with `selected`. */
export interface CtgbOrganismNode {
  organismNL?: string
  organismScientific?: string
  groupNL?: string
  groupScientific?: string
  eppo?: string
  selected?: boolean
  items?: CtgbOrganismNode[]
}

/** An amount with its unit. */
export interface CtgbDose {
  ratio?: number
  measure?: { unitNL?: string }
}

/**
 * One or more restriction sentences, split into the parameters `{locatie}`, `{start}`, `{eind}` and
 * `{zin}`. With several sentences each code is repeated: the first of each code belong together, then
 * the second of each code, and so on. The order of the codes differs per product.
 */
export interface CtgbRestriction {
  category?: string
  parameters?: { code: string; value?: string }[]
}

/** One use on the label. */
export interface CtgbUse {
  nameOfUse: { name: string; usesSummaryNL?: string }
  userType?: CtgbUserType
  /** Id 2 is "Onbedekt": the open field */
  targetLocations?: { id: number; descriptionNL?: string }[]
  targetCrops?: CtgbCropNode[]
  targetOrganisms?: CtgbOrganismNode[]
  growthStage?: { from?: string; to?: string }
  applicationTiming?: { fromMonth?: number; toMonth?: number }
  amountOfApplications?: { perUse?: number; perCropSeason?: number }
  maximumProductDose?: CtgbDose
  maximumProductDosePerCropSeason?: CtgbDose
  minimumIntervalBetweenApplications?: number
  watervolumeScale?: { min?: number; max?: number }
  phiDays?: number
  remarks?: string
  restrictions?: CtgbRestriction[]
}

/** A product with its authorisation, substances and uses. */
export interface CtgbAuthorisation {
  id: string
  name: string
  userType?: CtgbUserType
  authorisationType: { type: string }
  outcomeTypes?: { descriptionNL?: string }[]
  authorisation: {
    registrationNumber?: { nl?: string; authorisationStartDate?: string }
    expirationDate?: string
    /** Current labels */
    actual?: CtgbLabelGroup[]
    /** Earlier labels */
    previous?: CtgbLabelGroup[]
  }
  compositions?: { substances?: CtgbSubstance[] }
  uses?: CtgbUse[]
}
