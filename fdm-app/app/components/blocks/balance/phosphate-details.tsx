import type { PhosphateBalanceField, PhosphateFieldInput } from "@nmi-agro/fdm-calculator"
import { format } from "date-fns"
import { nl } from "date-fns/locale/nl"
import { NavLink, useParams } from "react-router"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion"
import { useCalendarStore } from "~/store/calendar"
import { GrazingTermDetails } from "./grazing-term-details"
import { formatNumberNl, PHOSPHATE_UNIT } from "./phosphate-format"

type Item = { id: string; value: number }

/**
 * Accordion with the terms of the phosphate balance of a field: supply per fertilizer type and
 * application, mineralisation, deposition and grazing; removal per harvest, per cultivation whose
 * crop residues are removed, per grazing and by leaching. The removal total includes the leaching,
 * as the balance does.
 *
 * @param balanceData - The phosphate balance of the field.
 * @param fieldInput - The input of the field (for names and dates).
 */
export function PhosphateBalanceDetails({
  balanceData,
  fieldInput,
}: {
  balanceData: PhosphateBalanceField
  fieldInput: PhosphateFieldInput
}) {
  const calendar = useCalendarStore((state) => state.calendar)
  const { b_id_farm } = useParams()
  const b_id = fieldInput.field.b_id
  const { fertilizers } = balanceData.supply
  const fertilizerHref = `/farm/${b_id_farm}/${calendar}/field/${b_id}/fertilizer`
  const cultivationHref = (b_lu: string) =>
    `/farm/${b_id_farm}/${calendar}/field/${b_id}/cultivation/${b_lu}`
  const grazingHref = `/farm/${b_id_farm}/${calendar}/field/${b_id}/grazing`
  const grazings = fieldInput.grazing?.grazings ?? []
  // Small values with one decimal, like the chart
  const formatSmall = (value: number) => formatNumberNl(value, Math.abs(value) < 10 ? 1 : 0)

  const renderApplications = (items: Item[]) => (
    <ul className="ml-6 list-outside list-disc space-y-1">
      {items.map((item) => {
        if (item.value === 0) return null
        const application = fieldInput.fertilizerApplications.find((a) => a.p_app_id === item.id)
        if (!application) return null
        return (
          <li key={item.id} className="text-muted-foreground text-sm hover:underline">
            <NavLink to={fertilizerHref}>
              {application.p_name_nl ?? "Meststof"} op{" "}
              {format(application.p_app_date, "PP", { locale: nl })}: {formatNumberNl(item.value)}{" "}
              {PHOSPHATE_UNIT}
            </NavLink>
          </li>
        )
      })}
    </ul>
  )

  const renderHarvests = (items: Item[]) => (
    <ul className="ml-6 list-outside list-disc space-y-1">
      {items.map((item) => {
        const harvest = fieldInput.harvests.find((h) => h.b_id_harvesting === item.id)
        const cultivation = harvest
          ? fieldInput.cultivations.find((c) => c.b_lu === harvest.b_lu)
          : undefined
        if (!harvest || !cultivation) return null
        return (
          <li key={item.id} className="text-muted-foreground text-sm hover:underline">
            <NavLink to={cultivationHref(cultivation.b_lu)}>
              {cultivation.b_lu_name ?? "Gewas"}
              {harvest.b_lu_harvest_date
                ? `, oogst op ${format(harvest.b_lu_harvest_date, "PP", { locale: nl })}`
                : ""}
              : {formatNumberNl(item.value)} {PHOSPHATE_UNIT}
            </NavLink>
          </li>
        )
      })}
    </ul>
  )

  const renderResidues = (items: Item[]) => (
    <ul className="ml-6 list-outside list-disc space-y-1">
      {items
        .filter((item) => item.value !== 0)
        .map((item) => {
          const cultivation = fieldInput.cultivations.find((c) => c.b_lu === item.id)
          if (!cultivation) return null
          return (
            <li key={item.id} className="text-muted-foreground text-sm hover:underline">
              <NavLink to={cultivationHref(cultivation.b_lu)}>
                {cultivation.b_lu_name ?? "Gewas"}: {formatNumberNl(item.value)} {PHOSPHATE_UNIT}
              </NavLink>
            </li>
          )
        })}
    </ul>
  )

  const { harvests, residues } = balanceData.removal
  const { mineralization, deposition } = balanceData.supply
  const { leaching } = balanceData
  // The leaching is a removal term of the balance, like the harvest
  const removalTotal = balanceData.removal.total + balanceData.leaching_in_balance
  // Mean concentration in the discharged water as P2O5: kg P2O5 / ha × 100 ÷ mm = mg P2O5 / L
  const concentration =
    leaching.water_discharge > 0 ? (Math.abs(leaching.total) * 100) / leaching.water_discharge : 0
  const leachingMessage =
    leaching.inputs === null
      ? (leaching.warnings[0] ?? "Uitspoeling niet berekend.")
      : // With the assumptions the calculation made, so the figures keep their reason
        [
          `Berekend met een neerslagoverschot van ${formatNumberNl(leaching.water_discharge, 0)} mm en gemiddeld ${formatNumberNl(concentration, 2)} mg P₂O₅ per liter in het uitspoelende water.`,
          ...leaching.warnings,
        ].join(" ")
  const typeTotals = (
    [
      ["mineral", "Kunstmest"],
      ["manure", "Dierlijke mest"],
      ["compost", "Compost"],
      ["other", "Overige meststoffen"],
    ] as const
  ).filter(([type]) => fertilizers[type].total !== 0)
  const rowClass = "flex border-b py-4 text-sm font-medium"

  return (
    <Accordion multiple className="w-full">
      <AccordionItem value="supply">
        <AccordionTrigger>
          Aanvoer (Totaal): {formatSmall(balanceData.supply.total)} {PHOSPHATE_UNIT}
        </AccordionTrigger>
        <AccordionContent>
          <Accordion multiple className="ml-4">
            {typeTotals.length > 0 ? (
              typeTotals.map(([type, label]) => (
                <AccordionItem key={type} value={`supply.fertilizers.${type}`}>
                  <AccordionTrigger>
                    {label}: {formatNumberNl(fertilizers[type].total)} {PHOSPHATE_UNIT}
                  </AccordionTrigger>
                  <AccordionContent>
                    {renderApplications(fertilizers[type].applications)}
                  </AccordionContent>
                </AccordionItem>
              ))
            ) : (
              <p className={rowClass}>Geen bemesting met fosfaat.</p>
            )}
            <p className={rowClass}>
              Mineralisatie
              {mineralization.track === "peat" ? " (veen)" : " (organische stof)"}:{" "}
              {formatSmall(mineralization.total)} {PHOSPHATE_UNIT}
            </p>
            <p className={rowClass}>
              Depositie: {formatNumberNl(deposition.total, 1)} {PHOSPHATE_UNIT}
            </p>
            <GrazingTermDetails
              term={balanceData.supply.grazing}
              sectionKey="supply.grazing"
              title="Mest bij beweiding"
              unit={PHOSPHATE_UNIT}
              grazings={grazings}
              href={grazingHref}
              formatValue={formatSmall}
            />
          </Accordion>
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="removal">
        <AccordionTrigger>
          Afvoer (Totaal): {formatSmall(removalTotal)} {PHOSPHATE_UNIT}
        </AccordionTrigger>
        <AccordionContent>
          <Accordion multiple className="ml-4">
            <AccordionItem value="removal.harvests">
              <AccordionTrigger>
                Oogst: {formatNumberNl(harvests.total)} {PHOSPHATE_UNIT}
              </AccordionTrigger>
              <AccordionContent>
                {harvests.harvests.length > 0 ? (
                  renderHarvests(harvests.harvests)
                ) : (
                  <p className="text-muted-foreground text-sm">Geen oogsten in dit jaar.</p>
                )}
              </AccordionContent>
            </AccordionItem>
            {residues.total !== 0 ? (
              <AccordionItem value="removal.residues">
                <AccordionTrigger>
                  Afgevoerde gewasresten: {formatNumberNl(residues.total)} {PHOSPHATE_UNIT}
                </AccordionTrigger>
                <AccordionContent>{renderResidues(residues.cultivations)}</AccordionContent>
              </AccordionItem>
            ) : null}
            <GrazingTermDetails
              term={balanceData.removal.grazing}
              sectionKey="removal.grazing"
              title="Grasopname bij beweiding"
              unit={PHOSPHATE_UNIT}
              grazings={grazings}
              href={grazingHref}
              formatValue={formatSmall}
            />
            <AccordionItem value="removal.leaching">
              <AccordionTrigger>
                Uitspoeling: {formatSmall(balanceData.leaching_in_balance)} {PHOSPHATE_UNIT}
              </AccordionTrigger>
              <AccordionContent>
                {/* Keyed by the message, so React replaces a translated node when the text changes */}
                <p key={leachingMessage} className="text-muted-foreground text-sm">
                  {leachingMessage}
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
