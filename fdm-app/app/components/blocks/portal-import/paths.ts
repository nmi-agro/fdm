/**
 * Path of the NMI Portal import page.
 *
 * The new farm starts in the calendar year the user is looking at. When they look at all years,
 * or the calendar is not a year, it starts in this year.
 *
 * @param calendar - The selected calendar: a year or "all".
 */
export function portalImportPath(calendar: string | undefined) {
  const year = calendar && /^\d{4}$/.test(calendar) ? calendar : String(new Date().getFullYear())
  return `/farm/create/${year}/import-from-portal`
}
