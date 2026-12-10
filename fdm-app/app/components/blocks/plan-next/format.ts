/**
 * Returns the label of the kind of field in the season plan.
 *
 * @param fieldType - The kind of field.
 * @param sequenceCycle - The length of the crop sequence in years, or `null` when none was found.
 * @param continuing - Whether the main cultivation continues into the planned year.
 * @returns The label.
 */
export function getFieldTypeLabel(
  fieldType: "permanent" | "sequence" | "new",
  sequenceCycle: number | null,
  continuing: boolean,
): string {
  if (fieldType === "permanent") {
    return continuing ? "Doorlopende teelt" : "Elk jaar hetzelfde gewas"
  }
  if (fieldType === "new") return "Nieuw perceel"
  return sequenceCycle ? `Rotatie (${sequenceCycle} jaar)` : "Rotatie"
}
