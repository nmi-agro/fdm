import { format } from "date-fns/format"
import { nl } from "date-fns/locale/nl"

/**
 * The period of a grazing as short Dutch text for the balance chart and details, without repeating
 * the month or year: "1 – 10 mei 2025", "28 apr. – 10 mei 2025", "28 dec. 2024 – 3 jan. 2025", or
 * "vanaf 1 mei 2025" when the grazing has no end.
 *
 * @param grazing - The start and optional end of the grazing.
 * @returns The period as text.
 */
export function formatGrazingPeriod(grazing: {
  l_grazing_start: Date
  l_grazing_end?: Date | null
}): string {
  const start = grazing.l_grazing_start
  const end = grazing.l_grazing_end
  const full = (date: Date) => format(date, "d MMM yyyy", { locale: nl })
  if (!end) return `vanaf ${full(start)}`

  const sameYear = start.getFullYear() === end.getFullYear()
  const sameMonth = sameYear && start.getMonth() === end.getMonth()
  if (sameMonth && start.getDate() === end.getDate()) return full(start)
  const startText = format(start, sameMonth ? "d" : sameYear ? "d MMM" : "d MMM yyyy", {
    locale: nl,
  })
  return `${startText} – ${full(end)}`
}
