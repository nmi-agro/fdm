import validator from "validator"
import { z } from "zod"

const { isPostalCode } = validator

/**
 * The farm details the user confirms before the NMI Portal import, which replace the farm details
 * of the legacy portal. The rules are those of the farm creation form. An empty optional value
 * becomes `null`.
 */
export const PortalImportFarmDetailsSchema = z.object({
  b_name_farm: z
    .string({
      error: (issue) => (issue.input === undefined ? "Naam van bedrijf is verplicht" : undefined),
    })
    .trim()
    .min(3, { error: "Naam van bedrijf moet minimaal 3 tekens bevatten" }),
  b_businessid_farm: z
    .string()
    .trim()
    .regex(/^(\d{8})?$/, "KvK-nummer moet uit 8 cijfers bestaan")
    .optional()
    .transform((value) => value || null),
  b_address_farm: z
    .string()
    .trim()
    .max(300, { error: "Adres mag maximaal 300 tekens bevatten" })
    .optional()
    .transform((value) => value || null),
  b_postalcode_farm: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || isPostalCode(value, "NL"), {
      error: "Vul een geldige postcode in, zoals 1234 AB",
    })
    .transform((value) => value || null),
})

/** The farm details as the user fills them in. */
export type PortalImportFarmDetailsInput = z.input<typeof PortalImportFarmDetailsSchema>

/** The validated farm details; optional values are `null` when empty. */
export type PortalImportFarmDetails = z.output<typeof PortalImportFarmDetailsSchema>
