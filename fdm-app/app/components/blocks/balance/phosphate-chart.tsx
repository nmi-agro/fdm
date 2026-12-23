import type {
  PhosphateBalance,
  PhosphateBalanceField,
  PhosphateFieldInput,
} from "@nmi-agro/fdm-calculator"
import { format } from "date-fns"
import { nl } from "date-fns/locale/nl"
import { type JSX, useId, useState } from "react"
import { Bar, BarChart, XAxis, YAxis, ZIndexLayer } from "recharts"
import { ChartContainer, ChartLegend, ChartTooltip } from "~/components/ui/chart"
import { GRAZING_USE_COLORS } from "~/lib/grazing-status"
import {
  BALANCE_AXIS_WIDTH,
  BALANCE_BAR_GAP,
  BalanceChartTooltip,
  BalanceRowTick,
  toBalanceRows,
} from "./balance-chart-parts"
import { formatGrazingPeriod } from "./grazing-period"
import { formatNumberNl, PHOSPHATE_UNIT } from "./phosphate-format"

/** Colors and labels of the terms, the same as in the nitrogen balance chart. */
const TERMS = {
  deposition: { label: "Depositie", color: "var(--color-yellow-400)" },
  mineralization: { label: "Mineralisatie", color: "var(--color-lime-400)" },
  mineral: { label: "Kunstmest", color: "var(--color-sky-600)" },
  manure: { label: "Dierlijke mest", color: "var(--color-yellow-600)" },
  compost: { label: "Compost", color: "var(--color-green-600)" },
  other: { label: "Overige meststoffen", color: "var(--color-gray-600)" },
  // Harvest and grazing in the colours of mowing and grazing in the grazing calendar
  harvests: { label: "Oogst", color: GRAZING_USE_COLORS.maaien },
  residues: { label: "Gewasresten", color: "var(--color-pink-600)" },
  // Supply (manure dropped on pasture) and removal (grass eaten) share one legend item
  grazing: { label: "Beweiding", color: GRAZING_USE_COLORS.weiden },
  // The colour of the nitrate leaching in the nitrogen balance chart
  leaching: { label: "Fosfaatuitspoeling", color: "var(--color-red-400)" },
} as const

type Term = keyof typeof TERMS
const FERTILIZER_TYPES = ["mineral", "manure", "compost", "other"] as const

/** One block in a stacked bar: a term, or one application / harvest of a term. */
type Segment = { key: string; term: Term; value: number; detail: string[] }

/**
 * Builds the blocks of the supply bar (deposition, mineralisation, fertilizers per type) and the
 * removal bar (harvests, crop residues, grazing, then the leaching). On field level each
 * application and harvest is its own block; on farm level the area-weighted totals per term are
 * used. The leaching is the amount the balance includes for its timeframe (`leaching_in_balance`).
 */
function buildSegments(props: PhosphateBalanceChartProps): {
  supply: Segment[]
  removal: Segment[]
} {
  const supply: Segment[] = []
  const removal: Segment[] = []
  const add = (bar: Segment[], segment: Segment) => {
    if (Math.abs(segment.value) > 0) bar.push({ ...segment, value: Math.abs(segment.value) })
  }

  if (props.type === "farm") {
    const { terms } = props.balance
    add(supply, {
      key: "deposition",
      term: "deposition",
      value: terms.supply.deposition,
      detail: [],
    })
    add(supply, {
      key: "mineralization",
      term: "mineralization",
      value: terms.supply.mineralization,
      detail: [],
    })
    for (const type of FERTILIZER_TYPES) {
      add(supply, { key: type, term: type, value: terms.supply[type], detail: [] })
    }
    add(supply, { key: "grazing", term: "grazing", value: terms.supply.grazing, detail: [] })
    add(removal, { key: "harvests", term: "harvests", value: terms.removal.harvests, detail: [] })
    add(removal, { key: "residues", term: "residues", value: terms.removal.residues, detail: [] })
    add(removal, {
      key: "removalGrazing",
      term: "grazing",
      value: terms.removal.grazing,
      detail: [],
    })
    add(removal, {
      key: "leaching",
      term: "leaching",
      value: props.balance.leaching_in_balance,
      detail: [],
    })
    return { supply, removal }
  }

  const { balance, fieldInput } = props
  add(supply, {
    key: "deposition",
    term: "deposition",
    value: balance.supply.deposition.total,
    detail: [],
  })
  add(supply, {
    key: "mineralization",
    term: "mineralization",
    value: balance.supply.mineralization.total,
    detail: [balance.supply.mineralization.track === "peat" ? "veen" : "organische stof"],
  })
  for (const type of FERTILIZER_TYPES) {
    for (const item of balance.supply.fertilizers[type].applications) {
      const application = fieldInput.fertilizerApplications.find((a) => a.p_app_id === item.id)
      add(supply, {
        key: `${type}_${item.id}`,
        term: type,
        value: item.value,
        detail: application
          ? [
              application.p_name_nl ?? "Naam onbekend",
              format(application.p_app_date, "PP", { locale: nl }),
            ]
          : ["onbekend"],
      })
    }
  }
  for (const item of balance.removal.harvests.harvests) {
    const harvest = fieldInput.harvests.find((h) => h.b_id_harvesting === item.id)
    const cultivation = harvest
      ? fieldInput.cultivations.find((c) => c.b_lu === harvest.b_lu)
      : undefined
    add(removal, {
      key: `harvests_${item.id}`,
      term: "harvests",
      value: item.value,
      detail: [
        cultivation?.b_lu_name ?? "Gewas onbekend",
        harvest?.b_lu_harvest_date
          ? format(harvest.b_lu_harvest_date, "PP", { locale: nl })
          : "Datum onbekend",
      ],
    })
  }
  for (const item of balance.removal.residues.cultivations) {
    const cultivation = fieldInput.cultivations.find((c) => c.b_lu === item.id)
    add(removal, {
      key: `residues_${item.id}`,
      term: "residues",
      value: item.value,
      detail: [cultivation?.b_lu_name ?? "Gewas onbekend"],
    })
  }
  // One block per grazing, with its period
  const grazingsById = new Map((fieldInput.grazing?.grazings ?? []).map((g) => [g.l_id_grazing, g]))
  const addGrazings = (
    bar: Segment[],
    prefix: string,
    term: PhosphateBalanceField["supply"]["grazing"] | undefined,
  ) => {
    // Cached results from before the grazing terms have no grazing
    for (const item of term?.grazings ?? []) {
      const grazing = grazingsById.get(item.id)
      const detail = [grazing ? formatGrazingPeriod(grazing) : "onbekende beweiding"]
      add(bar, { key: `${prefix}_${item.id}`, term: "grazing", value: item.value, detail })
    }
  }
  addGrazings(supply, "grazing", balance.supply.grazing)
  addGrazings(removal, "removalGrazing", balance.removal.grazing)
  add(removal, {
    key: "leaching",
    term: "leaching",
    value: balance.leaching_in_balance,
    detail: ["naar sloot en greppel"],
  })
  return { supply, removal }
}

type PhosphateBalanceChartProps =
  | { type: "farm"; balance: PhosphateBalance }
  | { type: "field"; balance: PhosphateBalanceField; fieldInput: PhosphateFieldInput }

/**
 * Stacked bar chart of the phosphate balance (kg P₂O₅ / ha), like the nitrogen balance chart:
 * the supply bar shows deposition, mineralisation, the fertilizers per type (on field level per
 * application) and the manure dropped during grazing, the removal bar shows the harvests, the
 * removed crop residues, the grass eaten by grazing animals (on field level per grazing) and the
 * leaching, which is part of the phosphate balance.
 */
export function PhosphateBalanceChart(props: PhosphateBalanceChartProps): JSX.Element {
  const [focus, setFocus] = useState<string | undefined>()
  const svgId = useId()
  const { supply, removal } = buildSegments(props)
  const segments = new Map([...supply, ...removal].map((s) => [s.key, s]))

  // One row for the supply and one for the removal; an empty side keeps its labelled row
  const chartData = toBalanceRows(
    Object.fromEntries([...segments.values()].map((s) => [s.key, s.value])),
    supply.map((s) => s.key),
    removal.map((s) => s.key),
  )

  const presentTerms = new Set([...segments.values()].map((s) => s.term))
  const legend = (Object.keys(TERMS) as Term[]).filter((term) => presentTerms.has(term))
  const chartConfig = Object.fromEntries(
    [...segments.values()].map((s) => [
      s.key,
      { label: TERMS[s.term].label, color: TERMS[s.term].color },
    ]),
  )

  const radius = 5
  const renderBar = (bar: Segment[]) =>
    bar.map((segment, i) => {
      let barRadius: number | [number, number, number, number] = 0
      if (bar.length === 1) barRadius = radius
      else if (i === 0) barRadius = [radius, 0, 0, radius]
      else if (i === bar.length - 1) barRadius = [0, radius, radius, 0]
      return (
        <Bar
          key={segment.key}
          id={`${svgId}_${segment.key}`}
          dataKey={segment.key}
          stackId="balance"
          radius={barRadius}
          // The leaching is small next to the harvests, so keep its block visible, as the N₂O
          // emission in the nitrogen balance chart; only in its own row, not in the empty one
          minPointSize={
            segment.term === "leaching"
              ? (_value, index) => (chartData[index]?.[segment.key] ? 3 : 0)
              : 0
          }
          fill={TERMS[segment.term].color}
          onMouseEnter={() => setFocus(segment.key)}
          onMouseLeave={() =>
            setFocus((current) => (current === segment.key ? undefined : current))
          }
        />
      )
    })

  return (
    <ChartContainer
      config={chartConfig}
      className="aspect-auto h-44 w-full"
      onMouseLeave={() => setFocus(undefined)}
    >
      <BarChart
        accessibilityLayer
        data={chartData}
        layout="vertical"
        barCategoryGap={BALANCE_BAR_GAP}
      >
        <XAxis type="number" />
        <YAxis
          dataKey="name"
          type="category"
          tickLine={false}
          axisLine={false}
          width={BALANCE_AXIS_WIDTH}
          tick={<BalanceRowTick labels={{ supply: ["Aanvoer"], removal: ["Afvoer"] }} />}
        />
        <ChartTooltip
          shared={false}
          content={({ payload }) => {
            const item = payload?.find((p) => p && p.type !== "none")
            const segment = item?.name ? segments.get(String(item.name)) : undefined
            if (!segment) return null
            const isSupply = supply.includes(segment)
            return (
              <BalanceChartTooltip
                color={TERMS[segment.term].color}
                title={
                  segment.term === "leaching"
                    ? TERMS.leaching.label
                    : `${isSupply ? "Aanvoer" : "Afvoer"}: ${TERMS[segment.term].label.toLowerCase()}`
                }
                details={segment.detail}
                value={formatNumberNl(segment.value, segment.value < 10 ? 1 : 0)}
                unit={PHOSPHATE_UNIT}
              />
            )
          }}
        />
        <ChartLegend
          content={() => (
            <div className="flex flex-wrap items-center justify-center gap-4">
              {legend.map((term) => (
                <div key={term} className="flex items-center gap-1.5">
                  <div
                    className="h-2 w-2 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: TERMS[term].color }}
                  />
                  {TERMS[term].label}
                </div>
              ))}
            </div>
          )}
        />
        {renderBar(supply)}
        {renderBar(removal)}
        <ZIndexLayer zIndex={2000}>
          {focus && (
            <use
              href={`#${svgId}_${focus}`}
              fill="none"
              stroke="var(--foreground)"
              strokeWidth={5}
              style={{ pointerEvents: "none" }}
            />
          )}
        </ZIndexLayer>
      </BarChart>
    </ChartContainer>
  )
}
