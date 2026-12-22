import type {
  FieldInput as FdmFieldInput,
  NitrogenBalanceFieldNumeric,
  NitrogenBalanceNumeric,
} from "@nmi-agro/fdm-calculator"
import { nl } from "@daypicker/react/locale"
import { cn } from "cn"
import { format } from "date-fns/format"
import { useId, useState } from "react"
import { Bar, BarChart, XAxis, YAxis, ZIndexLayer } from "recharts"
import { getCultivationColor } from "~/components/custom/cultivation-colors"
import { ChartContainer, ChartLegend, ChartTooltip } from "~/components/ui/chart"
import { formatBalanceValue } from "~/lib/format"
import { GRAZING_USE_COLORS } from "~/lib/grazing-status"
import {
  BALANCE_AXIS_WIDTH,
  BALANCE_BAR_GAP,
  BalanceChartTooltip,
  BalanceRowTick,
  toBalanceRows,
} from "./balance-chart-parts"
import { formatGrazingPeriod } from "./grazing-period"

type FieldInput = FdmFieldInput
type FarmBalanceData = NitrogenBalanceNumeric
type FieldBalanceData = NitrogenBalanceFieldNumeric

type ApplicationChartConfigItem = {
  label: string
  color?: string
  styleId?: string
  unit?: string
  detail?: string[]
  /** Minimum width of the bar in pixels, so that a small value stays visible. */
  minPointSize?: number
}

function buildChartDataAndLegend({
  type,
  balanceData,
  fieldInput,
}:
  | { type: "farm"; balanceData: FarmBalanceData; fieldInput: unknown }
  | {
      type: "field"
      balanceData: FieldBalanceData
      fieldInput: FieldInput
    }) {
  const fertilizerTypes = ["mineral", "manure", "compost", "other"] as const
  type BarDataType = (string | string[])[]
  const fixationBar: BarDataType = []
  const fertilizerSupplyBar: BarDataType = []
  const removalBar: BarDataType = []
  const fertilizerAmmoniaBar: BarDataType = []
  const residueAmmoniaBar: BarDataType = []
  const grazingSupplyBar: BarDataType = []
  const grazingRemovalBar: BarDataType = []
  const grazingAmmoniaBar: BarDataType = []

  // Field results from before the grazing terms have no grazing; treat them as 0. On a field, a
  // grazing item (1 decimal) can be drawn while the whole-number total rounds to 0
  const grazingValues =
    type === "farm"
      ? [
          balanceData.supply.grazing,
          balanceData.removal.grazing,
          balanceData.emission.ammonia.grazing,
        ]
      : [
          balanceData.supply.grazing,
          balanceData.removal.grazing,
          balanceData.emission.ammonia.grazing,
        ].flatMap((term) => [term?.total, ...(term?.grazings ?? []).map((item) => item.value)])
  const hasGrazing = grazingValues.some((value) => !!value)

  const nitrateEmission =
    type === "farm" ? balanceData.emission.nitrate : balanceData.emission.nitrate.total
  const chartData: Record<string, string | number | undefined> = {
    name: "Balans", // Needed for chart to render at y-axis points called "Balans" - see the JSX below
    deposition: Math.abs(
      type === "farm" ? balanceData.supply.deposition : balanceData.supply.deposition.total,
    ),
    mineralization: Math.abs(
      type === "farm" ? balanceData.supply.mineralisation : balanceData.supply.mineralisation.total,
    ),
    emissionAmmonia:
      balanceData.emission.ammonia.total === undefined
        ? undefined
        : Math.abs(balanceData.emission.ammonia.total),
    emissionNitrate: nitrateEmission === undefined ? undefined : Math.abs(nitrateEmission),
    emissionNitrousOxide: Math.abs(balanceData.emission.nitrous_oxide.total),
  }

  const farmFixationLegend = {
    fixation: {
      label: "Fixatie",
      color: "var(--color-slate-400)",
    },
  }

  const farmRemovalLegend = {
    // Harvest and grazing in the colours of mowing and grazing in the grazing calendar
    harvest: {
      label: "Oogsten",
      color: GRAZING_USE_COLORS.maaien,
    },
    residue: {
      label: "Gewasresten",
      color: "var(--color-pink-600)",
    },
  }

  const legend = {
    deposition: {
      label: "Depositie",
      color: "var(--color-yellow-400)",
    },
    ...(type === "farm" ? farmFixationLegend : {}),
    mineralization: {
      label: "Mineralisatie",
      color: "var(--color-lime-400)",
    },
    mineralFertilizer: {
      label: "Kunstmest",
      color: "var(--color-sky-600)",
    },
    manureFertilizer: {
      label: "Dierlijke mest",
      color: "var(--color-yellow-600)",
    },
    compostFertilizer: {
      label: "Compost",
      color: "var(--color-green-600)",
    },
    otherFertilizer: {
      label: "Overige meststoffen",
      color: "var(--color-gray-600)",
    },
    // Only on farms and fields with grazing, so arable balances keep their legend
    ...(hasGrazing ? { grazing: { label: "Beweiding", color: GRAZING_USE_COLORS.weiden } } : {}),
    ...(type === "farm" ? farmRemovalLegend : {}),
    emissionNitrousOxide: {
      label: "Lachgasemissie",
      color: "var(--color-violet-600)",
    },
    emissionNitrate: {
      label: "Nitraatuitspoeling",
      color: "var(--color-red-400)",
    },
  }

  const chartConfig: Record<string, ApplicationChartConfigItem> = {
    ...farmFixationLegend,
    ...farmRemovalLegend,
    ...legend,
    removalHarvest: {
      ...farmRemovalLegend.harvest,
      label: "Afvoer via oogst",
    },
    removalResidue: {
      ...farmRemovalLegend.residue,
      label: "Afvoer via gewasresten",
    },
    grazingSupply: {
      label: "Aanvoer met mest bij beweiding",
      color: GRAZING_USE_COLORS.weiden,
    },
    removalGrazing: {
      label: "Afvoer met grasopname bij beweiding",
      color: GRAZING_USE_COLORS.weiden,
    },
    grazingAmmonia: {
      label: "Ammoniakemissie door beweiding",
      color: GRAZING_USE_COLORS.weiden,
    },
    emissionNitrousOxide: {
      ...legend.emissionNitrousOxide,
      // The N₂O emission is small compared with the other items, so keep its bar visible, but
      // draw no bar when there is no emission
      minPointSize: chartData.emissionNitrousOxide ? 3 : 0,
    },
  }

  const langNL = {
    mineral: "kunstmest",
    manure: "dierlijke mest",
    compost: "compost",
    other: "overige meststoffen",
  }

  for (const fertilizerType of fertilizerTypes) {
    // These styles are inherited by individual fertilizer applications too
    const style = legend[`${fertilizerType}Fertilizer`]
    chartConfig[`${fertilizerType}FertilizerSupply`] = {
      ...style,
      label: `Aanvoer met ${langNL[fertilizerType]}`,
    }
    chartConfig[`${fertilizerType}FertilizerAmmonia`] = {
      ...style,
      label: `Ammoniakemissie door ${langNL[fertilizerType]}`,
    }
  }

  if (type === "farm") {
    chartData.fixation = Math.abs(balanceData.supply.fixation)
    fixationBar.push("fixation")
    chartData.residueAmmonia = Math.abs(balanceData.emission.ammonia.residues)
    residueAmmoniaBar.push("residueAmmonia")
    chartData.removalHarvest = Math.abs(balanceData.removal.harvests)
    removalBar.push("removalHarvest")
    chartData.removalResidue = Math.abs(balanceData.removal.residues)
    removalBar.push("removalResidue")
    fertilizerTypes.forEach((p_type) => {
      fertilizerSupplyBar.push(`${p_type}FertilizerSupply`)
      chartData[`${p_type}FertilizerSupply`] = Math.abs(balanceData.supply.fertilizers[p_type])

      fertilizerAmmoniaBar.push(`${p_type}FertilizerAmmonia`)
      chartData[`${p_type}FertilizerAmmonia`] = Math.abs(
        balanceData.emission.ammonia.fertilizers[p_type],
      )
    })
    if (hasGrazing) {
      chartData.grazingSupply = Math.abs(balanceData.supply.grazing ?? 0)
      grazingSupplyBar.push("grazingSupply")
      chartData.removalGrazing = Math.abs(balanceData.removal.grazing ?? 0)
      grazingRemovalBar.push("removalGrazing")
      chartData.grazingAmmonia = Math.abs(balanceData.emission.ammonia.grazing ?? 0)
      grazingAmmoniaBar.push("grazingAmmonia")
    }
  }

  if (type === "field") {
    type ExtendedChartConfig = Record<string, ApplicationChartConfigItem>

    function addFertilizerApplication(
      fieldInput: FieldInput,
      dataKeyPrefix: string,
      label: string,
      applicationResult: { id: string; value: number },
      unit: string,
      bar: BarDataType,
    ) {
      const dataKey = `${dataKeyPrefix}_${applicationResult.id}`
      const application = fieldInput.fertilizerApplications.find(
        (fa: { p_app_id: string }) => fa.p_app_id === applicationResult.id,
      )
      chartData[dataKey] = Math.abs(applicationResult.value)
      chartConfig[dataKey] = application
        ? {
            styleId: dataKeyPrefix,
            label: label,
            unit: unit,
            detail: [
              application.p_name_nl ?? "Naam onbekend",
              format(application.p_app_date, "PP", {
                locale: nl,
              }),
            ],
          }
        : {
            styleId: dataKeyPrefix,
            label: label,
            unit: unit,
            detail: ["onbekend"],
          }
      bar.push(dataKey)
    }

    function addCultivation(
      fieldInput: FieldInput,
      dataKeyPrefix: string,
      label: string,
      cultivationResult: { id: string; value: number },
      unit: string,
      styles: Record<string, ApplicationChartConfigItem>,
      bar: BarDataType,
    ) {
      const dataKey = `${dataKeyPrefix}_${cultivationResult.id}`
      const cultivation = fieldInput.cultivations.find(
        (lu) => lu.b_lu === cultivationResult.id,
      ) ?? {
        b_lu: "",
        b_lu_name: "onbekend",
        b_lu_croprotation: "",
      }

      const styleId = `${dataKeyPrefix}_${cultivation.b_lu_croprotation}`
      if (!styles[styleId]) {
        styles[styleId] = {
          ...styles[""],
          color: getCultivationColor(cultivation.b_lu_croprotation ?? undefined),
        }
      }
      chartData[dataKey] = Math.abs(cultivationResult.value)
      ;(chartConfig as ExtendedChartConfig)[dataKey] = {
        label: label,
        unit: unit,
        detail: [cultivation.b_lu_name ?? "Naam onbekend"],
        styleId: styleId,
      }
      bar.push(dataKey)
    }
    fertilizerTypes.forEach((p_type) => {
      // Fertilizer Supply
      const fertilizerTypeSupplyBar: string[] = []
      balanceData.supply.fertilizers[p_type].applications.forEach((app) => {
        addFertilizerApplication(
          fieldInput,
          `${p_type}FertilizerSupply`,
          "Aanvoer",
          app,
          "kg N / ha",
          fertilizerTypeSupplyBar,
        )
      })
      fertilizerSupplyBar.push(fertilizerTypeSupplyBar)

      // Fertilizer Ammonia Emission
      const fertilizerTypeAmmoniaBar: string[] = []
      balanceData.emission.ammonia.fertilizers[p_type].applications.forEach((app) => {
        addFertilizerApplication(
          fieldInput,
          `${p_type}FertilizerAmmonia`,
          "Ammoniakemissie",
          app,
          "kg N / ha",
          fertilizerTypeAmmoniaBar,
        )
      })
      fertilizerAmmoniaBar.push(fertilizerTypeAmmoniaBar)
    })

    const fixationStyles: Record<string, ApplicationChartConfigItem> = {
      "": {
        label: "onbekend",
        color: "gray",
      },
    }

    balanceData.supply.fixation.cultivations.forEach((cultivationResult) => {
      addCultivation(
        fieldInput,
        "fixation",
        "Fixatie",
        cultivationResult,
        "kg N / ha",
        fixationStyles,
        fixationBar,
      )
    })

    Object.assign(chartConfig, fixationStyles)

    balanceData.removal.harvests.harvests.forEach((harvestResult) => {
      const dataKey = `removalHarvest_${harvestResult.id}`
      const harvestDetails = fieldInput.harvests.find(
        (harvesting) => harvesting.b_id_harvesting === harvestResult.id,
      )
      const cultivationDetails = harvestDetails
        ? fieldInput.cultivations.find((lu) => lu.b_lu === harvestDetails.b_lu)
        : undefined

      chartData[dataKey] = Math.abs(harvestResult.value)
      ;(chartConfig as ExtendedChartConfig)[dataKey] = harvestDetails
        ? {
            label: "Afvoer met oogst",
            styleId: "removalHarvest",
            detail: cultivationDetails
              ? [
                  cultivationDetails.b_lu_name ?? "Naam onbekend",
                  harvestDetails.b_lu_harvest_date
                    ? format(harvestDetails.b_lu_harvest_date, "PP", {
                        locale: nl,
                      })
                    : "Datum onbekend",
                ]
              : [],
          }
        : {
            label: "Afvoer met oogst",
            styleId: "removalHarvest",
            detail: ["onbekende oogst"],
          }
      removalBar.push(dataKey)
    })

    const removalStyles: Record<string, ApplicationChartConfigItem> = {
      "": {
        label: "onbekend",
        color: "gray",
      },
    }

    balanceData.removal.residues.cultivations.forEach((cultivationResult) => {
      addCultivation(
        fieldInput,
        "removalResidue",
        "Afvoer via gewasresten",
        cultivationResult,
        "kg N / ha",
        removalStyles,
        removalBar,
      )
    })

    Object.assign(chartConfig, removalStyles)

    const residueAmmoniaStyles: Record<string, ApplicationChartConfigItem> = {
      "": {
        label: "onbekend",
        color: "gray",
      },
    }
    balanceData.emission.ammonia.residues.cultivations.forEach((cultivationResult) => {
      addCultivation(
        fieldInput,
        "residueAmmonia",
        "Ammoniakemissie",
        cultivationResult,
        "kg N / ha",
        residueAmmoniaStyles,
        residueAmmoniaBar,
      )
    })

    Object.assign(chartConfig, residueAmmoniaStyles)

    // One segment per grazing, with its period in the tooltip
    const grazingsById = new Map(
      (fieldInput.grazing?.grazings ?? []).map((g) => [g.l_id_grazing, g]),
    )
    function addGrazings(
      dataKeyPrefix: string,
      label: string,
      term: { grazings: { id: string; value: number }[] } | undefined,
      bar: BarDataType,
    ) {
      const items: string[] = []
      for (const item of term?.grazings ?? []) {
        if (!item.value) continue
        const dataKey = `${dataKeyPrefix}_${item.id}`
        const grazing = grazingsById.get(item.id)
        const detail = [grazing ? formatGrazingPeriod(grazing) : "onbekende beweiding"]
        chartData[dataKey] = Math.abs(item.value)
        chartConfig[dataKey] = { styleId: dataKeyPrefix, label, unit: "kg N / ha", detail }
        items.push(dataKey)
      }
      if (items.length > 0) bar.push(items)
    }
    addGrazings(
      "grazingSupply",
      "Aanvoer met mest bij beweiding",
      balanceData.supply.grazing,
      grazingSupplyBar,
    )
    addGrazings(
      "removalGrazing",
      "Afvoer met grasopname bij beweiding",
      balanceData.removal.grazing,
      grazingRemovalBar,
    )
    addGrazings(
      "grazingAmmonia",
      "Ammoniakemissie door beweiding",
      balanceData.emission.ammonia.grazing,
      grazingAmmoniaBar,
    )
  }

  // Bar Graph Layout
  const supplyBar = [
    "deposition",
    ...fixationBar,
    "mineralization",
    ...fertilizerSupplyBar,
    ...grazingSupplyBar,
  ]
  const allRemovalBar = [
    ...removalBar,
    ...grazingRemovalBar,
    ...fertilizerAmmoniaBar,
    ...residueAmmoniaBar,
    ...grazingAmmoniaBar,
    // N₂O is part of the balance, so it comes before the nitrate leaching, which is not
    "emissionNitrousOxide",
    "emissionNitrate",
  ]

  return {
    legend,
    chartData,
    chartConfig,
    supplyBar,
    removalBar: allRemovalBar,
  }
}

export function NitrogenBalanceChart(
  props:
    | { type: "farm"; balanceData: FarmBalanceData; fieldInput: unknown }
    | {
        type: "field"
        balanceData: FieldBalanceData
        fieldInput: FieldInput
      },
) {
  const [barOutlineFocus, setBarOutlineFocus] = useState<string | number | undefined>()

  // Not memoized: the dependency array would otherwise need `props` itself, which is a fresh
  // object every render, defeating memoization anyway.
  const { legend, chartData, chartConfig, supplyBar, removalBar } = buildChartDataAndLegend(props)
  const svgId = useId()
  // One row for the supply and one for the removal and emissions
  const rows = toBalanceRows(chartData, supplyBar.flat(), removalBar.flat())

  const barRadius = 5
  const barRadiusStart: [number, number, number, number] = [barRadius, 0, 0, barRadius]
  const barRadiusEnd: [number, number, number, number] = [0, barRadius, barRadius, 0]
  function pickBarRadius(i: number, arr: unknown[]) {
    if (arr.length === 1) return barRadius
    if (i === 0) return barRadiusStart
    if (i === arr.length - 1) return barRadiusEnd
    return undefined
  }

  /**
   * Renders a list of data keys and data key arrays as an array of <Bar />
   * @param stackId stack id to use for this set of data keys
   * @param bar an array where each item is
   *   - a data key: it will display as a standalone bar rectangle with rounded corners
   *   - an array of data keys: it will display as a list of rectangle bars where only the outer corners are rounded.
   * @returns
   */
  function renderBar(stackId: string, bar: (string | string[])[]) {
    return bar.flatMap((barItem) => {
      if (Array.isArray(barItem)) {
        return barItem.map((dataKey, i) => {
          const styleId = chartConfig[dataKey]?.styleId ?? dataKey
          const barStyle = chartConfig[styleId] ?? {}
          return (
            <Bar
              key={dataKey}
              id={`${svgId}_${dataKey}`}
              dataKey={dataKey}
              radius={pickBarRadius(i, barItem)}
              stackId={stackId}
              fill={barStyle.color}
              onMouseEnter={() => setBarOutlineFocus(dataKey)}
              onMouseLeave={() => {
                if (dataKey === barOutlineFocus) {
                  setBarOutlineFocus(undefined)
                }
              }}
            />
          )
        })
      }

      const dataKey = barItem
      const styleId = chartConfig[dataKey]?.styleId ?? dataKey
      const barStyle = chartConfig[styleId] ?? {}

      return (
        <Bar
          key={dataKey}
          id={`${svgId}_${dataKey}`}
          dataKey={dataKey}
          radius={barRadius}
          stackId={stackId}
          fill={barStyle.color}
          // Both rows share one stack, so every key gets a rectangle in both rows. Apply the minimum
          // size only in the row that holds the key, or an empty 3 px bar shows up in the other row
          minPointSize={
            barStyle.minPointSize
              ? (_value, index) => (rows[index]?.[dataKey] ? (barStyle.minPointSize ?? 0) : 0)
              : undefined
          }
          onMouseEnter={() => setBarOutlineFocus(dataKey)}
          onMouseLeave={() => {
            if (dataKey === barOutlineFocus) {
              setBarOutlineFocus(undefined)
            }
          }}
        />
      )
    })
  }

  return (
    <ChartContainer
      config={chartConfig}
      // On narrow screens the wrapped legend takes most of the 16:9 height; keep room for the bars
      className="min-h-80"
      onMouseLeave={() => {
        setBarOutlineFocus(undefined)
      }}
    >
      <BarChart accessibilityLayer data={rows} layout="vertical" barCategoryGap={BALANCE_BAR_GAP}>
        <XAxis type="number" />
        <YAxis
          dataKey="name"
          type="category"
          tickLine={false}
          axisLine={false}
          width={BALANCE_AXIS_WIDTH}
          tick={
            <BalanceRowTick labels={{ supply: ["Aanvoer"], removal: ["Afvoer en", "emissies"] }} />
          }
        />
        <ChartTooltip
          shared={false}
          content={({ payload }) => {
            const validPayloadItem = payload.find((item) => item && item.type !== "none")
            if (!validPayloadItem) return null
            const { name } = validPayloadItem
            if (!name) return null
            const itemConfig = chartConfig[name]
            if (!itemConfig) return null
            const value = chartData[name]
            return (
              <BalanceChartTooltip
                color={
                  itemConfig.styleId ? chartConfig[itemConfig.styleId].color : itemConfig.color
                }
                title={itemConfig.label}
                details={itemConfig.detail}
                value={typeof value === "number" ? formatBalanceValue(value) : String(value ?? "")}
                unit={itemConfig.unit ?? "kg N / ha"}
              />
            )
          }}
        />
        <ChartLegend
          content={() => (
            <div className={"flex flex-wrap items-center justify-center gap-4"}>
              {Object.entries(legend).map(([dataKey, itemConfig]) => {
                return (
                  <div
                    key={dataKey}
                    className={cn(
                      "[&>svg]:text-muted-foreground flex items-center gap-1.5 [&>svg]:h-3 [&>svg]:w-3",
                    )}
                  >
                    <div
                      className="h-2 w-2 shrink-0 rounded-[2px]"
                      style={{
                        backgroundColor: itemConfig.color,
                      }}
                    />
                    {itemConfig.label}
                  </div>
                )
              })}
            </div>
          )}
        />
        {renderBar("balance", supplyBar)}
        {renderBar("balance", removalBar)}
        <ZIndexLayer zIndex={2000}>
          {barOutlineFocus && (
            <use
              className="recharts-zIndex-layer_2000"
              href={`#${svgId}_${barOutlineFocus}`}
              fill="none"
              stroke="black"
              strokeWidth={5}
              style={{ pointerEvents: "none" }}
            />
          )}
        </ZIndexLayer>
      </BarChart>
    </ChartContainer>
  )
}
