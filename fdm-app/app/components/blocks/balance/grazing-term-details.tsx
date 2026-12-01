import { NavLink } from "react-router"
import { AccordionContent, AccordionItem, AccordionTrigger } from "~/components/ui/accordion"
import { formatGrazingPeriod } from "./grazing-period"

/** A grazing term of a balance: the total and the contribution per grazing. */
type GrazingTerm = {
  total: number
  grazings: { id: string; value: number; planned: number }[]
}

/**
 * Accordion item of a grazing term in the balance details, with one line per grazing (its period,
 * value and planned part) that links to the grazing page of the field. Rendered only when a grazing
 * contributes, like the grazing segments of the charts, so arable fields and grazings outside the
 * balance period add no empty rows.
 *
 * @param term - The grazing term of the field, or `undefined` for results without grazing.
 * @param sectionKey - Value of the accordion item.
 * @param title - Title of the term (Dutch).
 * @param unit - Unit of the values, e.g. "kg N / ha".
 * @param grazings - The grazings of the field input, for their periods.
 * @param href - Link to the grazing page of the field.
 * @param formatValue - Formats a value for display.
 */
export function GrazingTermDetails({
  term,
  sectionKey,
  title,
  unit,
  grazings,
  href,
  formatValue,
}: {
  term: GrazingTerm | undefined
  sectionKey: string
  title: string
  unit: string
  grazings: { l_id_grazing: string; l_grazing_start: Date; l_grazing_end?: Date | null }[]
  href: string
  formatValue: (value: number) => string
}) {
  if (!term || term.grazings.every((item) => item.value === 0)) return null
  const grazingsById = new Map(grazings.map((grazing) => [grazing.l_id_grazing, grazing]))
  return (
    <AccordionItem value={sectionKey}>
      <AccordionTrigger>
        {title}: {formatValue(term.total)} {unit}
      </AccordionTrigger>
      <AccordionContent>
        <ul className="ml-6 list-outside list-disc space-y-1">
          {term.grazings.map((item) => {
            if (item.value === 0) return null
            const grazing = grazingsById.get(item.id)
            return (
              <li key={item.id} className="text-muted-foreground text-sm">
                <NavLink to={href}>
                  <span>
                    {grazing ? formatGrazingPeriod(grazing) : "Onbekende beweiding"}:{" "}
                    {formatValue(item.value)} {unit}
                  </span>
                  {item.planned ? (
                    <span>{` (waarvan ${formatValue(item.planned)} nog gepland)`}</span>
                  ) : null}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </AccordionContent>
    </AccordionItem>
  )
}
