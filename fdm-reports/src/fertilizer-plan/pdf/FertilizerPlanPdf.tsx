import { Document, Image, Page, Text, View } from "@react-pdf/renderer"
import type { FertilizerPlanData } from "../types"
import {
  CoverPage,
  formatNumber,
  Footer,
  PageMarker,
  type PageRecorder,
  SectionHeader,
  TableOfContentsPage,
  type TocPages,
  type TocSection,
} from "../../pdf/layout"
import { PdfCard } from "../../pdf/PdfCard"
import { PdfTable, PdfTableCell, PdfTableHeader, PdfTableRow } from "../../pdf/PdfTable"
import { pdfStyles } from "../../pdf/styles"
import { getApplicationAmountTotalUnitLabel, getApplicationAmountUnitLabel } from "../units"

/**
 * Renders a chemical symbol with subscripts using nested Text components.
 * This is the most reliable way to achieve subscripts in react-pdf with standard fonts.
 */
const Chemical = ({ symbol, style }: { symbol: string; style?: any }) => {
  const parts = symbol.split(/(\d+)/)
  return (
    <Text style={style}>
      {parts.map((part, i) => (
        <Text key={`${part}-${i}`} style={/^\d+$/.test(part) ? { fontSize: 6 } : {}}>
          {part}
        </Text>
      ))}
    </Text>
  )
}

const soilTypeLabels: Record<string, string> = {
  moerige_klei: "Moerige klei",
  rivierklei: "Rivierklei",
  dekzand: "Dekzand",
  zeeklei: "Zeeklei",
  dalgrond: "Dalgrond",
  veen: "Veen",
  loess: "Löss",
  duinzand: "Duinzand",
  maasklei: "Maasklei",
}

/** One line on which fields a plan for a data request of only the matching fields holds. */
function describeScope(scope: NonNullable<FertilizerPlanData["scope"]>): string {
  return `Alleen percelen die aan de doelgroep van de uitvraag voldoen: ${scope.matching_fields} van ${scope.total_fields}. Bedrijfstotalen gelden voor het hele bedrijf.`
}

const FrontPage = ({ data }: { data: FertilizerPlanData }) => (
  <CoverPage
    config={data.config}
    generatedAt={data.generatedAt}
    title="Bemestingsplan"
    subtitle={data.year}
    farmName={data.farm.b_name_farm}
    details={
      <>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
          }}
        >
          <Text style={pdfStyles.frontInfo}>KvK: {data.farm.b_businessid_farm || "-"}</Text>
          <Text style={pdfStyles.frontInfo}>Oppervlakte: {formatNumber(data.totalArea, 1)} ha</Text>
        </View>
        {data.scope ? (
          <Text style={[pdfStyles.frontInfo, { marginTop: 10 }]}>{describeScope(data.scope)}</Text>
        ) : null}
      </>
    }
  />
)

const UsageBar = ({
  planned,
  limit,
  label,
  unit,
}: {
  planned: number
  limit: number
  label: string
  unit: string
}) => {
  let percentage = 0
  if (limit > 0) {
    percentage = Math.min(100, (planned / limit) * 100)
  } else if (planned > 0) {
    percentage = 100
  }

  const safePercentage = Number.isNaN(percentage) ? 0 : percentage

  // Orange if over limit (including if limit is 0 and planned > 0), else Blue
  const color = planned > limit ? "#f97316" : "#3b82f6"

  return (
    <View style={{ marginBottom: 10 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          marginBottom: 2,
        }}
      >
        <Text style={{ fontSize: 8 }}>{label}</Text>
        <Text style={{ fontSize: 8, fontWeight: "bold" }}>
          {Math.round(planned)} / {Math.round(limit)} {unit}
        </Text>
      </View>
      <View
        style={{
          height: 6,
          backgroundColor: "#f1f5f9",
          borderRadius: 3,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: "100%",
            width: `${safePercentage}%`,
            backgroundColor: color,
            borderRadius: 3,
          }}
        />
      </View>
    </View>
  )
}

const TableOfContents = ({ data, pages }: { data: FertilizerPlanData; pages?: TocPages }) => {
  const fields = data.fields.filter((f) => !f.b_bufferstrip)
  // The recorded page, or an estimate of one page per section in the first render
  const pageOf = (target: string, estimate: number) => pages?.[target] ?? estimate
  const sections: TocSection[] = [
    {
      entries: [
        { label: "Samenvatting bedrijf", target: "farm-summary", page: pageOf("farm-summary", 3) },
        {
          label: "Benodigde meststoffen",
          target: "fertilizer-totals",
          page: pageOf("fertilizer-totals", 3),
        },
        {
          label: "Overzicht percelen",
          target: "fields-overview",
          page: pageOf("fields-overview", 4),
        },
      ],
    },
    {
      title: "PERCEELSVERSLAGEN",
      entries: fields.map((field, i) => ({
        label: field.b_name,
        target: `field-${field.b_id}`,
        page: pageOf(`field-${field.b_id}`, 5 + i),
        nested: true,
      })),
    },
    {
      title: "OVERIG",
      entries: data.fields.some((f) => f.b_bufferstrip)
        ? [
            {
              label: "Bufferstroken",
              target: "bufferstrips",
              page: pageOf("bufferstrips", 5 + fields.length),
            },
          ]
        : [],
    },
  ]
  return (
    <TableOfContentsPage
      config={data.config}
      generatedAt={data.generatedAt}
      sections={sections}
      disclaimer={`De berekeningen van de gebruiksruimte en het bemestingsadvies in dit document zijn gebaseerd op de door de gebruiker verstrekte gegevens en de op het moment van genereren geldende wet- en regelgeving. Deze getallen zijn uitsluitend bedoeld voor informatieve doeleinden en dienen als indicatie. Hoewel ${data.config.name} streeft naar maximale nauwkeurigheid, kunnen er geen rechten worden ontleend aan de gepresenteerde waarden. De uiteindelijke verantwoordelijkheid voor de naleving van de mestwetgeving ligt bij de landbouwer. Raadpleeg bij twijfel altijd de officiële publicaties van de Rijksdienst voor Ondernemend Nederland (RVO) en uw adviseur.`}
    />
  )
}

/**
 * The fertilizer plan document. The summary, the overview and a field can run over several pages,
 * so the table of contents takes the real page numbers in `tocPages`, recorded through `onPage` in
 * a first render (see `renderFertilizerPlanPdf`). Without them it shows one page per section.
 */
export const FertilizerPlanPdf = ({
  data,
  tocPages,
  onPage,
}: {
  data: FertilizerPlanData
  tocPages?: TocPages
  onPage?: PageRecorder
}) => (
  <Document title={`Bemestingsplan ${data.year} - ${data.farm.b_name_farm}`}>
    {/* Page 1: Front Page */}
    <FrontPage data={data} />

    {/* Page 2: Table of Contents */}
    <TableOfContents data={data} pages={tocPages} />

    {/* Page 3: Farm Summary */}
    <Page size="A4" style={pdfStyles.page} id="farm-summary">
      <PageMarker target="farm-summary" onPage={onPage} />
      <View style={pdfStyles.header}>
        <View>
          <Text
            style={{
              fontSize: 18,
              fontWeight: "bold",
              color: "#0f172a",
            }}
          >
            {data.config.name}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={pdfStyles.title}>Samenvatting {data.year}</Text>
        </View>
      </View>

      <View style={{ marginTop: 20 }}>
        <SectionHeader>Bedrijfsgegevens</SectionHeader>
        <PdfCard>
          <View style={pdfStyles.grid}>
            <View style={[pdfStyles.gridCol, { width: "40%" }]}>
              <Text style={pdfStyles.label}>Bedrijfsnaam</Text>
              <Text style={pdfStyles.value}>{data.farm.b_name_farm}</Text>
            </View>
            <View style={[pdfStyles.gridCol, { width: "30%" }]}>
              <Text style={pdfStyles.label}>KvK-nummer</Text>
              <Text style={pdfStyles.value}>{data.farm.b_businessid_farm || "-"}</Text>
            </View>
            <View style={[pdfStyles.gridCol, { width: "30%" }]}>
              <Text style={pdfStyles.label}>Oppervlakte</Text>
              <Text style={pdfStyles.value}>{formatNumber(data.totalArea, 1)} ha</Text>
              <Text style={[pdfStyles.label, { marginTop: 4 }]}>productieve opp.</Text>
              <Text style={pdfStyles.value}>{formatNumber(data.productiveArea, 1)} ha</Text>
            </View>
          </View>
        </PdfCard>
      </View>

      <View style={{ marginTop: 10 }}>
        <View style={pdfStyles.grid}>
          <View style={{ width: "50%", paddingRight: 5 }}>
            <SectionHeader>Gebruiksruimte (gepland / ruimte)</SectionHeader>
            <PdfCard style={{ padding: 8 }}>
              <View style={{ paddingVertical: 2 }}>
                <UsageBar
                  label="Stikstof werkzaam (N-w)"
                  planned={data.normsFilling.nitrogen}
                  limit={data.norms.nitrogen}
                  unit="kg N"
                />
                <UsageBar
                  label="Dierlijke mest"
                  planned={data.normsFilling.manure}
                  limit={data.norms.manure}
                  unit="kg N"
                />
                <UsageBar
                  label="Fosfaat"
                  planned={data.normsFilling.phosphate}
                  limit={data.norms.phosphate}
                  unit="kg P2O5"
                />
              </View>
            </PdfCard>
          </View>
          <View style={{ width: "50%", paddingLeft: 5 }}>
            <SectionHeader>Bemestingsadvies (gepland / advies)</SectionHeader>
            <PdfCard style={{ padding: 8 }}>
              <View style={{ paddingVertical: 2 }}>
                <UsageBar
                  label="Stikstof werkzaam (N-w)"
                  planned={data.plannedUsage.p_dose_nw}
                  limit={data.totalAdvice.d_n_req}
                  unit="kg"
                />
                <UsageBar
                  label="Fosfaat (P2O5)"
                  planned={data.plannedUsage.p_dose_p}
                  limit={data.totalAdvice.d_p_req}
                  unit="kg"
                />
                <UsageBar
                  label="Kalium (K2O)"
                  planned={data.plannedUsage.p_dose_k}
                  limit={data.totalAdvice.d_k_req}
                  unit="kg"
                />
              </View>
            </PdfCard>
          </View>
        </View>

        {/* New Section: OS Balans & Crop Summary */}
        <View style={[pdfStyles.grid, { marginTop: 5 }]}>
          <View style={{ width: "50%", paddingRight: 5 }}>
            <SectionHeader>OS Balans (gem. per ha)</SectionHeader>
            <PdfCard style={{ padding: 8 }}>
              <View style={{ paddingVertical: 2, gap: 4 }}>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                  }}
                >
                  <Text style={{ fontSize: 8 }}>Aanvoer (EOS)</Text>
                  <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                    {data.omBalance ? Math.round(data.omBalance.supply) : 0} kg
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                  }}
                >
                  <Text style={{ fontSize: 8 }}>Afbraak (OS)</Text>
                  <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                    {data.omBalance ? Math.round(data.omBalance.degradation) : 0} kg
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    borderTopWidth: 1,
                    borderTopColor: "#f1f5f9",
                    paddingTop: 2,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 8,
                      fontWeight: "bold",
                    }}
                  >
                    Balans
                  </Text>
                  <Text
                    style={[
                      pdfStyles.value,
                      {
                        fontSize: 9,
                        color: (data.omBalance?.balance ?? 0) >= 0 ? "#22c55e" : "#ef4444",
                      },
                    ]}
                  >
                    {data.omBalance ? Math.round(data.omBalance.balance) : 0} kg OS
                  </Text>
                </View>
              </View>
            </PdfCard>
          </View>
          <View style={{ width: "50%", paddingLeft: 5 }}>
            <SectionHeader>Gewasoverzicht</SectionHeader>
            <PdfCard style={{ padding: 8 }}>
              {(() => {
                const productiveFields = data.fields.filter((f) => !f.b_bufferstrip)
                const bufferFields = data.fields.filter((f) => f.b_bufferstrip)

                const getCrops = (fields: typeof data.fields) => {
                  return fields.reduce(
                    (acc, f) => {
                      const crop = f.mainCrop || "Onbekend"
                      acc[crop] = (acc[crop] || 0) + f.b_area
                      return acc
                    },
                    {} as Record<string, number>,
                  )
                }

                const productiveCrops = getCrops(productiveFields)
                const bufferCrops = getCrops(bufferFields)
                const bufferTotal = bufferFields.reduce((sum, f) => sum + f.b_area, 0)
                const farmTotal = data.fields.reduce((sum, f) => sum + f.b_area, 0)

                const renderCropList = (
                  crops: Record<string, number>,
                  total: number,
                  title?: string,
                ) => (
                  <View
                    style={{
                      gap: 2,
                      marginBottom: title ? 6 : 0,
                    }}
                  >
                    {title && (
                      <Text
                        style={{
                          fontSize: 8,
                          fontWeight: "bold",
                          marginBottom: 2,
                          textDecoration: "underline",
                        }}
                      >
                        {title}
                      </Text>
                    )}
                    {Object.entries(crops)
                      .sort((a, b) => b[1] - a[1])
                      .map(([crop, area]) => (
                        <View
                          key={crop}
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                          }}
                        >
                          <Text style={{ fontSize: 8 }}>{crop}</Text>
                          <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                            {formatNumber(area, 1)} ha ({formatNumber((area / farmTotal) * 100, 1)}
                            %)
                          </Text>
                        </View>
                      ))}
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        borderTopWidth: 1,
                        borderTopColor: "#f1f5f9",
                        paddingTop: 2,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 8,
                          fontWeight: "bold",
                        }}
                      >
                        Totaal
                      </Text>
                      <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                        {formatNumber(total, 2)} ha ({formatNumber((total / farmTotal) * 100, 1)}
                        %)
                      </Text>
                    </View>
                  </View>
                )

                return (
                  <View>
                    {renderCropList(
                      productiveCrops,
                      data.productiveArea,
                      Object.keys(bufferCrops).length > 0 ? "Productief" : undefined,
                    )}
                    {Object.keys(bufferCrops).length > 0 && (
                      <>
                        <View
                          style={{
                            height: 1,
                            backgroundColor: "#e2e8f0",
                            marginVertical: 4,
                          }}
                        />
                        {renderCropList(bufferCrops, bufferTotal, "Bufferstroken")}
                      </>
                    )}
                  </View>
                )
              })()}
            </PdfCard>
          </View>
        </View>

        {/* New Section: Fertilizer Totals */}
        <View style={{ marginTop: 5 }} wrap={false} id="fertilizer-totals">
          <PageMarker target="fertilizer-totals" onPage={onPage} />
          <SectionHeader>Benodigde meststoffen (Totaal)</SectionHeader>
          <PdfCard style={{ padding: 0 }}>
            <PdfTable
              style={{
                marginTop: 0,
                borderTopWidth: 0,
                borderRightWidth: 0,
                borderBottomWidth: 0,
                borderLeftWidth: 0,
              }}
            >
              <View
                style={[
                  pdfStyles.tableHeader,
                  {
                    backgroundColor: "#f8fafc",
                    borderBottomWidth: 1,
                    borderBottomColor: "#e2e8f0",
                  },
                ]}
              >
                <PdfTableCell weight={2}>
                  <Text>Product</Text>
                </PdfTableCell>
                <PdfTableCell style={{ textAlign: "right" }}>
                  <Text>Totaal</Text>
                </PdfTableCell>
                <PdfTableCell style={{ textAlign: "right" }}>
                  <Text>N-totaal (kg)</Text>
                </PdfTableCell>
                <PdfTableCell style={{ textAlign: "right" }}>
                  <Text>N-werkzaam (kg)</Text>
                </PdfTableCell>
                <PdfTableCell style={{ textAlign: "right" }}>
                  <Text>P2O5 (kg)</Text>
                </PdfTableCell>
                <PdfTableCell style={{ textAlign: "right" }}>
                  <Text>K2O (kg)</Text>
                </PdfTableCell>
              </View>
              {(() => {
                const fertilizers = data.fields
                  .filter((f) => !f.b_bufferstrip)
                  .reduce(
                    (acc, f) => {
                      f.applications.forEach((app) => {
                        if (app.quantity === null || app.quantity_display === null) {
                          return
                        }

                        if (!acc[app.product]) {
                          acc[app.product] = {
                            amount: 0,
                            amount_display: 0,
                            amount_unit:
                              getApplicationAmountTotalUnitLabel(app.quantity_unit) ?? "kg",
                            n: 0,
                            nw: 0,
                            p: 0,
                            k: 0,
                          }
                        }
                        // app.quantity and app.quantity_display are per ha, so multiply by area
                        acc[app.product].amount += app.quantity * f.b_area
                        acc[app.product].amount_display += app.quantity_display * f.b_area
                        acc[app.product].n += app.p_dose_n * f.b_area
                        acc[app.product].nw += app.p_dose_nw * f.b_area
                        acc[app.product].p += app.p_dose_p * f.b_area
                        acc[app.product].k += app.p_dose_k * f.b_area
                      })
                      return acc
                    },
                    {} as Record<
                      string,
                      {
                        amount: number
                        amount_display: number
                        amount_unit: string
                        n: number
                        nw: number
                        p: number
                        k: number
                      }
                    >,
                  )

                if (Object.keys(fertilizers).length === 0) {
                  return (
                    <View style={{ padding: 10 }}>
                      <Text
                        style={{
                          fontSize: 8,
                          color: "#64748b",
                        }}
                      >
                        Geen bemesting gepland.
                      </Text>
                    </View>
                  )
                }

                return Object.entries(fertilizers)
                  .sort(([, a], [, b]) => b.amount - a.amount)
                  .map(([name, stats], i) => (
                    <View
                      key={name}
                      style={[
                        pdfStyles.tableRow,
                        {
                          borderBottomWidth: i === Object.keys(fertilizers).length - 1 ? 0 : 1,
                        },
                      ]}
                    >
                      <PdfTableCell weight={2}>
                        <Text
                          style={{
                            fontWeight: "bold",
                            fontSize: 8,
                          }}
                        >
                          {name}
                        </Text>
                      </PdfTableCell>
                      <PdfTableCell style={{ textAlign: "right" }}>
                        <Text>
                          {Math.round(stats.amount_display).toLocaleString("nl-NL")}{" "}
                          {stats.amount_unit}
                        </Text>
                      </PdfTableCell>
                      <PdfTableCell style={{ textAlign: "right" }}>
                        <Text>{Math.round(stats.n).toLocaleString("nl-NL")}</Text>
                      </PdfTableCell>
                      <PdfTableCell style={{ textAlign: "right" }}>
                        <Text>{Math.round(stats.nw).toLocaleString("nl-NL")}</Text>
                      </PdfTableCell>
                      <PdfTableCell style={{ textAlign: "right" }}>
                        <Text>{Math.round(stats.p).toLocaleString("nl-NL")}</Text>
                      </PdfTableCell>
                      <PdfTableCell style={{ textAlign: "right" }}>
                        <Text>{Math.round(stats.k).toLocaleString("nl-NL")}</Text>
                      </PdfTableCell>
                    </View>
                  ))
              })()}
            </PdfTable>
          </PdfCard>
        </View>
      </View>
      <Footer config={data.config} generatedAt={data.generatedAt} />
    </Page>

    {/* Page 4: Fields Overview Table */}
    <Page size="A4" orientation="landscape" style={pdfStyles.page}>
      <PageMarker target="fields-overview" onPage={onPage} />
      <View style={pdfStyles.header} id="fields-overview">
        <Text style={pdfStyles.title}>Overzicht percelen {data.year}</Text>
        {data.scope ? (
          <Text style={{ fontSize: 9, color: "#64748b" }}>{describeScope(data.scope)}</Text>
        ) : null}
      </View>
      <PdfTable>
        <View fixed>
          <View
            style={{
              flexDirection: "row",
              borderBottomWidth: 1,
              borderBottomColor: "#e2e8f0",
            }}
          >
            <PdfTableCell weight={2.1}>
              <Text> </Text>
            </PdfTableCell>
            <PdfTableCell
              weight={3}
              style={{
                backgroundColor: "#f1f5f9",
                textAlign: "center",
              }}
            >
              <Text
                style={{
                  fontSize: 8,
                  fontWeight: "bold",
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                }}
              >
                Gebruiksruimte (gepland / ruimte) (kg/ha)
              </Text>
            </PdfTableCell>
            <PdfTableCell
              weight={3}
              style={{
                backgroundColor: "#ecf2ff",
                textAlign: "center",
              }}
            >
              <Text
                style={{
                  fontSize: 8,
                  fontWeight: "bold",
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                }}
              >
                Bemestingsadvies (gepland / advies) (kg/ha)
              </Text>
            </PdfTableCell>
          </View>
          <View style={pdfStyles.tableHeader}>
            <PdfTableCell weight={1.5}>
              <Text>Perceel</Text>
            </PdfTableCell>
            <PdfTableCell weight={0.6} style={{ textAlign: "right" }}>
              <Text>Opp (ha)</Text>
            </PdfTableCell>
            <PdfTableCell style={{ textAlign: "right" }}>
              <Text>N-werkzaam</Text>
            </PdfTableCell>
            <PdfTableCell style={{ textAlign: "right" }}>
              <Text>N-dierlijk</Text>
            </PdfTableCell>
            <PdfTableCell style={{ textAlign: "right" }}>
              <Text>
                <Chemical symbol="P2O5" />
              </Text>
            </PdfTableCell>
            <PdfTableCell style={{ textAlign: "right" }}>
              <Text>N-werkzaam</Text>
            </PdfTableCell>
            <PdfTableCell style={{ textAlign: "right" }}>
              <Text>
                <Chemical symbol="P2O5" />
              </Text>
            </PdfTableCell>
            <PdfTableCell style={{ textAlign: "right" }}>
              <Text>
                <Chemical symbol="K2O" />
              </Text>
            </PdfTableCell>
          </View>
        </View>
        {data.fields
          .filter((f) => !f.b_bufferstrip)
          .map((field) => (
            <View key={field.b_id} wrap={false} style={pdfStyles.tableRow}>
              <PdfTableCell weight={1.5}>
                <Text style={{ fontWeight: "bold" }}>{field.b_name}</Text>
                <Text style={{ fontSize: 7, color: "#64748b" }}>{field.mainCrop}</Text>
              </PdfTableCell>
              <PdfTableCell weight={0.6} style={{ textAlign: "right" }}>
                <Text>{formatNumber(field.b_area, 2)}</Text>
              </PdfTableCell>
              <PdfTableCell style={{ textAlign: "right" }}>
                <Text>
                  {Math.round(field.normsFilling.nitrogen)} / {Math.round(field.norms.nitrogen)}
                </Text>
              </PdfTableCell>
              <PdfTableCell style={{ textAlign: "right" }}>
                <Text>
                  {Math.round(field.normsFilling.manure)} / {Math.round(field.norms.manure)}
                </Text>
              </PdfTableCell>
              <PdfTableCell style={{ textAlign: "right" }}>
                <Text>
                  {Math.round(field.normsFilling.phosphate)} / {Math.round(field.norms.phosphate)}
                </Text>
              </PdfTableCell>
              <PdfTableCell style={{ textAlign: "right" }}>
                <Text>
                  {Math.round(field.planned.p_dose_nw)} / {Math.round(field.advice.d_n_req)}
                </Text>
              </PdfTableCell>
              <PdfTableCell style={{ textAlign: "right" }}>
                <Text>
                  {Math.round(field.planned.p_dose_p)} / {Math.round(field.advice.d_p_req)}
                </Text>
              </PdfTableCell>
              <PdfTableCell style={{ textAlign: "right" }}>
                <Text>
                  {Math.round(field.planned.p_dose_k)} / {Math.round(field.advice.d_k_req)}
                </Text>
              </PdfTableCell>
            </View>
          ))}
      </PdfTable>
      <Footer config={data.config} generatedAt={data.generatedAt} landscape />
    </Page>

    {/* Detailed Field Reports */}
    {data.fields
      .filter((f) => !f.b_bufferstrip)
      .map((field) => (
        <Page key={field.b_id} size="A4" style={pdfStyles.page}>
          <PageMarker target={`field-${field.b_id}`} onPage={onPage} />
          <Text style={pdfStyles.miniHeader} fixed>
            {field.b_name} ({formatNumber(field.b_area, 1)} ha)
          </Text>

          <View style={pdfStyles.header} id={`field-${field.b_id}`}>
            <View>
              <Text style={{ fontSize: 16, fontWeight: "bold" }}>{field.b_name}</Text>
              <Text style={{ color: "#64748b", fontSize: 10 }}>
                {formatNumber(field.b_area, 1)} ha — {field.mainCrop}
              </Text>
            </View>
            {data.config.logo && <Image src={data.config.logo} style={{ width: 40 }} />}
          </View>

          <View style={pdfStyles.grid}>
            <View style={{ width: "50%", paddingRight: 5 }}>
              <SectionHeader>Bodem</SectionHeader>
              <PdfCard style={{ padding: 8 }}>
                <View style={{ gap: 3 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text style={{ fontSize: 8 }}>Organische stof (%)</Text>
                    <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                      {field.soil.a_som_loi !== undefined
                        ? formatNumber(field.soil.a_som_loi, 1)
                        : "-"}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text style={{ fontSize: 8 }}>Bodemtype</Text>
                    <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                      {field.soil.b_soiltype_agr
                        ? soilTypeLabels[field.soil.b_soiltype_agr] || field.soil.b_soiltype_agr
                        : "-"}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text style={{ fontSize: 8 }}>Klei / Silt / Zand (%)</Text>
                    <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                      {field.soil.a_clay_mi ?? "-"} / {field.soil.a_silt_mi ?? "-"} /{" "}
                      {field.soil.a_sand_mi ?? "-"}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text style={{ fontSize: 8 }}>Fosfaat (P-Al / P-CaCl)</Text>
                    <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                      {field.soil.a_p_al ?? "-"} / {field.soil.a_p_cc ?? "-"}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text style={{ fontSize: 8 }}>Kalium (K-CaCl)</Text>
                    <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                      {field.soil.a_k_cc ?? "-"}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text style={{ fontSize: 8 }}>Zuurgraad (pH-CaCl)</Text>
                    <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                      {field.soil.a_ph_cc !== undefined ? formatNumber(field.soil.a_ph_cc, 1) : "-"}
                    </Text>
                  </View>
                </View>
              </PdfCard>
            </View>

            <View style={{ width: "50%", paddingLeft: 5 }}>
              <SectionHeader>Teeltplan</SectionHeader>
              <PdfCard style={{ padding: 8 }}>
                <View style={{ gap: 3 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text style={{ fontSize: 8 }}>Hoofdteelt</Text>
                    <Text
                      style={[
                        pdfStyles.value,
                        {
                          fontSize: 9,
                          textAlign: "right",
                        },
                      ]}
                    >
                      {field.mainCrop}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text style={{ fontSize: 8 }}>Vanggewas</Text>
                    <Text
                      style={[
                        pdfStyles.value,
                        {
                          fontSize: 9,
                          textAlign: "right",
                        },
                      ]}
                    >
                      {field.catchCrop || "-"}
                    </Text>
                  </View>
                </View>
              </PdfCard>

              {field.omBalance && (
                <View style={{ marginTop: 2 }}>
                  <SectionHeader>Organische stofbalans</SectionHeader>
                  <PdfCard style={{ padding: 8 }}>
                    <View style={{ gap: 2 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                        }}
                      >
                        <Text style={{ fontSize: 8 }}>Aanvoer (EOS)</Text>
                        <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                          {Math.round(field.omBalance.supply)} kg/ha
                        </Text>
                      </View>
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                        }}
                      >
                        <Text style={{ fontSize: 8 }}>Afbraak (OS)</Text>
                        <Text style={[pdfStyles.value, { fontSize: 9 }]}>
                          {Math.round(field.omBalance.degradation)} kg/ha
                        </Text>
                      </View>
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          borderTopWidth: 1,
                          borderTopColor: "#f1f5f9",
                          paddingTop: 2,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 8,
                            fontWeight: "bold",
                          }}
                        >
                          Balans
                        </Text>
                        <Text
                          style={[
                            pdfStyles.value,
                            {
                              fontSize: 9,
                              color: field.omBalance.balance >= 0 ? "#22c55e" : "#ef4444",
                            },
                          ]}
                        >
                          {Math.round(field.omBalance.balance)} kg OS/ha
                        </Text>
                      </View>
                    </View>
                  </PdfCard>
                </View>
              )}
            </View>
          </View>

          <View style={{ marginTop: 5 }} wrap={false}>
            <SectionHeader>Gebruiksruimte (kg/ha)</SectionHeader>
            <PdfCard>
              <View style={pdfStyles.grid}>
                <View
                  style={{
                    width: "33.33%",
                    paddingRight: 10,
                  }}
                >
                  <UsageBar
                    label="Stikstof (N-w)"
                    planned={field.normsFilling.nitrogen}
                    limit={field.norms.nitrogen}
                    unit="kg/ha"
                  />
                </View>
                <View
                  style={{
                    width: "33.33%",
                    paddingHorizontal: 5,
                  }}
                >
                  <UsageBar
                    label="Dierl. mest"
                    planned={field.normsFilling.manure}
                    limit={field.norms.manure}
                    unit="kg/ha"
                  />
                </View>
                <View style={{ width: "33.33%", paddingLeft: 10 }}>
                  <UsageBar
                    label="Fosfaat"
                    planned={field.normsFilling.phosphate}
                    limit={field.norms.phosphate}
                    unit="kg/ha"
                  />
                </View>
              </View>
            </PdfCard>
          </View>

          <View style={{ marginTop: 5 }}>
            <SectionHeader>Bemestingsadvies</SectionHeader>

            {/* Primary Nutrients */}
            <View wrap={false}>
              <Text
                style={[
                  pdfStyles.label,
                  {
                    marginBottom: 2,
                    marginTop: 4,
                    fontWeight: "bold",
                  },
                ]}
              >
                Hoofdelementen
              </Text>
              <PdfCard>
                <View style={pdfStyles.grid}>
                  {[
                    {
                      key: "nw",
                      label: "Stikstof werkzaam (N-w)",
                      unit: "kg/ha",
                      factor: 1,
                      plannedKey: "p_dose_nw",
                      adviceKey: "d_n_req",
                    },
                    {
                      key: "p2o5",
                      label: "Fosfaat (P2O5)",
                      unit: "kg/ha",
                      factor: 1,
                      plannedKey: "p_dose_p",
                      adviceKey: "d_p_req",
                    },
                    {
                      key: "k2o",
                      label: "Kalium (K2O)",
                      unit: "kg/ha",
                      factor: 1,
                      plannedKey: "p_dose_k",
                      adviceKey: "d_k_req",
                    },
                  ].map((n, i) => (
                    <View
                      key={n.key}
                      style={{
                        width: "33.33%",
                        paddingLeft: i % 3 === 0 ? 0 : 5,
                        paddingRight: i % 3 === 2 ? 0 : 5,
                      }}
                    >
                      <UsageBar
                        label={n.label}
                        planned={
                          (field.planned[n.plannedKey as keyof typeof field.planned] || 0) *
                          n.factor
                        }
                        limit={
                          (field.advice[n.adviceKey as keyof typeof field.advice] || 0) * n.factor
                        }
                        unit={n.unit}
                      />
                    </View>
                  ))}
                </View>
              </PdfCard>
            </View>

            {/* Secondary Nutrients */}
            <View wrap={false}>
              <Text
                style={[
                  pdfStyles.label,
                  {
                    marginBottom: 2,
                    marginTop: 6,
                    fontWeight: "bold",
                  },
                ]}
              >
                Secundaire elementen
              </Text>
              <PdfCard>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    marginHorizontal: -5,
                  }}
                >
                  {[
                    {
                      key: "om",
                      label: "Organische koolstof (EOC)",
                      unit: "kg/ha",
                      factor: 1,
                      plannedKey: "p_dose_eoc",
                      adviceKey: "d_c_req",
                    },
                    {
                      key: "mg",
                      label: "Magnesium (MgO)",
                      unit: "kg/ha",
                      factor: 1,
                      plannedKey: "p_dose_mg",
                      adviceKey: "d_mg_req",
                    },
                    {
                      key: "s",
                      label: "Zwavel (S)",
                      unit: "kg/ha",
                      factor: 1,
                      plannedKey: "p_dose_s",
                      adviceKey: "d_s_req",
                    },
                    {
                      key: "ca",
                      label: "Calcium (CaO)",
                      unit: "kg/ha",
                      factor: 1,
                      plannedKey: "p_dose_ca",
                      adviceKey: "d_ca_req",
                    },
                    {
                      key: "na",
                      label: "Natrium (Na2O)",
                      unit: "kg/ha",
                      factor: 1,
                      plannedKey: "p_dose_na",
                      adviceKey: "d_na_req",
                    },
                  ].map((n) => (
                    <View
                      key={n.key}
                      style={{
                        width: "33.33%",
                        paddingHorizontal: 5,
                        marginTop: 4,
                        marginBottom: 4,
                      }}
                    >
                      <UsageBar
                        label={n.label}
                        planned={
                          (field.planned[n.plannedKey as keyof typeof field.planned] || 0) *
                          n.factor
                        }
                        limit={
                          (field.advice[n.adviceKey as keyof typeof field.advice] || 0) * n.factor
                        }
                        unit={n.unit}
                      />
                    </View>
                  ))}
                </View>
              </PdfCard>
            </View>

            {/* Trace Elements */}
            <View wrap={false}>
              <Text
                style={[
                  pdfStyles.label,
                  {
                    marginBottom: 2,
                    marginTop: 6,
                    fontWeight: "bold",
                  },
                ]}
              >
                Sporenelementen
              </Text>
              <PdfCard>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    marginHorizontal: -5,
                  }}
                >
                  {[
                    {
                      key: "cu",
                      label: "Koper (Cu)",
                      unit: "g/ha",
                      factor: 1000,
                      plannedKey: "p_dose_cu",
                      adviceKey: "d_cu_req",
                    },
                    {
                      key: "zn",
                      label: "Zink (Zn)",
                      unit: "g/ha",
                      factor: 1000,
                      plannedKey: "p_dose_zn",
                      adviceKey: "d_zn_req",
                    },
                    {
                      key: "co",
                      label: "Kobalt (Co)",
                      unit: "g/ha",
                      factor: 1000,
                      plannedKey: "p_dose_co",
                      adviceKey: "d_co_req",
                    },
                    {
                      key: "mn",
                      label: "Mangaan (Mn)",
                      unit: "g/ha",
                      factor: 1000,
                      plannedKey: "p_dose_mn",
                      adviceKey: "d_mn_req",
                    },
                    {
                      key: "mo",
                      label: "Molybdeen (Mo)",
                      unit: "g/ha",
                      factor: 1000,
                      plannedKey: "p_dose_mo",
                      adviceKey: "d_mo_req",
                    },
                    {
                      key: "b",
                      label: "Borium (B)",
                      unit: "g/ha",
                      factor: 1000,
                      plannedKey: "p_dose_b",
                      adviceKey: "d_b_req",
                    },
                  ].map((n) => (
                    <View
                      key={n.key}
                      style={{
                        width: "33.33%",
                        paddingHorizontal: 5,
                        marginTop: 4,
                        marginBottom: 4,
                      }}
                    >
                      <UsageBar
                        label={n.label}
                        planned={
                          (field.planned[n.plannedKey as keyof typeof field.planned] || 0) *
                          n.factor
                        }
                        limit={
                          (field.advice[n.adviceKey as keyof typeof field.advice] || 0) * n.factor
                        }
                        unit={n.unit}
                      />
                    </View>
                  ))}
                </View>
              </PdfCard>
            </View>
          </View>

          <View style={{ marginTop: 5 }} wrap={false}>
            <SectionHeader>Geplande bemestingen</SectionHeader>
            <PdfTable>
              <PdfTableHeader>
                <PdfTableCell weight={1.2}>
                  <Text>Datum / product</Text>
                </PdfTableCell>
                <PdfTableCell weight={0.8}>
                  <Text>Hoeveelheid</Text>
                </PdfTableCell>
                <PdfTableCell>
                  <Text>N tot. / w. (kg/ha)</Text>
                </PdfTableCell>
                <PdfTableCell>
                  <Text>
                    <Chemical symbol="P2O5" /> (kg/ha)
                  </Text>
                </PdfTableCell>
                <PdfTableCell>
                  <Text>
                    <Chemical symbol="K2O" /> (kg/ha)
                  </Text>
                </PdfTableCell>
              </PdfTableHeader>
              {field.applications.length > 0 ? (
                field.applications.map((app, idx) => (
                  <PdfTableRow key={`${app.date}-${app.product}-${idx}`}>
                    <PdfTableCell weight={1.2}>
                      <Text>{app.date}</Text>
                      <Text
                        style={{
                          fontSize: 7,
                          color: "#64748b",
                        }}
                      >
                        {app.product}
                      </Text>
                    </PdfTableCell>
                    <PdfTableCell weight={0.8}>
                      <Text>
                        {app.quantity_display ? Math.round(app.quantity_display) : "?"}{" "}
                        {getApplicationAmountUnitLabel(app.quantity_unit)}
                      </Text>
                    </PdfTableCell>
                    <PdfTableCell>
                      <Text>
                        {Math.round(app.p_dose_n)} / {Math.round(app.p_dose_nw)}
                      </Text>
                    </PdfTableCell>
                    <PdfTableCell>
                      <Text>{Math.round(app.p_dose_p)}</Text>
                    </PdfTableCell>
                    <PdfTableCell>
                      <Text>{Math.round(app.p_dose_k)}</Text>
                    </PdfTableCell>
                  </PdfTableRow>
                ))
              ) : (
                <PdfTableRow>
                  <PdfTableCell weight={5}>
                    <Text>Geen geplande bemestingen gevonden.</Text>
                  </PdfTableCell>
                </PdfTableRow>
              )}
            </PdfTable>
          </View>
          <Footer config={data.config} generatedAt={data.generatedAt} />
        </Page>
      ))}

    {/* Bufferstrips Section */}
    {data.fields.some((f) => f.b_bufferstrip) && (
      <Page size="A4" style={pdfStyles.page} id="bufferstrips">
        <PageMarker target="bufferstrips" onPage={onPage} />
        <View style={pdfStyles.header}>
          <Text style={pdfStyles.title}>Bufferstroken</Text>
          <View style={{ alignItems: "flex-end" }}>
            {data.config.logo ? (
              <Image src={data.config.logo} style={pdfStyles.logo} />
            ) : (
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "bold",
                  color: "#0f172a",
                }}
              >
                {data.config.name}
              </Text>
            )}
          </View>
        </View>

        <View style={{ marginTop: 20 }}>
          <PdfTable>
            <PdfTableHeader>
              <PdfTableCell weight={2}>
                <Text>Bufferstrook</Text>
              </PdfTableCell>
              <PdfTableCell weight={1}>
                <Text>Opp (ha)</Text>
              </PdfTableCell>
              <PdfTableCell weight={2}>
                <Text>Hoofdteelt</Text>
              </PdfTableCell>
              <PdfTableCell weight={3}>
                <Text>Opmerkingen</Text>
              </PdfTableCell>
            </PdfTableHeader>
            {data.fields
              .filter((f) => f.b_bufferstrip)
              .map((field) => (
                <PdfTableRow key={field.b_id}>
                  <PdfTableCell weight={2}>
                    <Text style={{ fontWeight: "bold" }}>{field.b_name}</Text>
                  </PdfTableCell>
                  <PdfTableCell weight={1}>
                    <Text>{formatNumber(field.b_area, 3)}</Text>
                  </PdfTableCell>
                  <PdfTableCell weight={2}>
                    <Text>{field.mainCrop}</Text>
                  </PdfTableCell>
                  <PdfTableCell weight={3}>
                    {field.applications.length > 0 ? (
                      <Text
                        style={{
                          color: "#ef4444",
                          fontWeight: "bold",
                        }}
                      >
                        Waarschuwing: bemesting op bufferstrook!
                      </Text>
                    ) : (
                      <Text style={{ color: "#64748b" }}>-</Text>
                    )}
                  </PdfTableCell>
                </PdfTableRow>
              ))}
          </PdfTable>
        </View>
        <Footer config={data.config} generatedAt={data.generatedAt} />
      </Page>
    )}
  </Document>
)
