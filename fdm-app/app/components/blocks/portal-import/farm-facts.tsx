import type { PortalImportOfferFarm } from "~/hooks/use-portal-import-offer"

/** "2019–2026" for a range of years, "2026" for one year, or `null` for none. */
function formatYears(years: number[]) {
  if (years.length === 0) return null
  const first = years[0]
  const last = years[years.length - 1]
  return first === last ? String(first) : `${first}–${last}`
}

/**
 * The years and the numbers of fields, cultivations, fertilizer applications and measures of a
 * farm in NMI Portal, as a list of facts.
 */
export function PortalFarmFacts({ farm }: { farm: PortalImportOfferFarm }) {
  const years = formatYears(farm.b_years_farm)
  const counts = [
    { label: "Percelen", value: farm.counts.fields },
    { label: "Gewassen", value: farm.counts.cultivations },
    { label: "Bemestingen", value: farm.counts.fertilizer_applications },
    { label: "Maatregelen", value: farm.counts.measures },
  ]

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-5">
      {years && (
        <div>
          <dt className="text-muted-foreground">Jaren</dt>
          <dd className="text-base font-medium tabular-nums">{years}</dd>
        </div>
      )}
      {counts.map(({ label, value }) => (
        <div key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-base font-medium tabular-nums">{value.toLocaleString("nl-NL")}</dd>
        </div>
      ))}
    </dl>
  )
}
