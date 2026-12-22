import { getScoreTier, scoreToDisplay } from "@nmi-agro/fdm-calculator"
import { Document, Image, Page, Text, View } from "@react-pdf/renderer"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import type { BbwpData, BbwpReport } from "../types"
import {
  CoverPage,
  Footer,
  formatNumber,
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
import { BBWP_INDICATOR_IDS, BBWP_INDICATOR_LABELS, type BbwpIndicatorId } from "../labels"

type IndicatorScore = BbwpReport["scores"]["farm"]["indicators"][number]
type ScoredField = BbwpReport["scores"]["fields"][number]

/** Rows shown in the summary tables; the rest is in the fields overview and the field pages. */
const SUMMARY_ROWS = 3

/** Text colours of the score tiers, dark enough to read on white. */
const tierColors = {
  green: "#15803d",
  yellow: "#a16207",
  red: "#b91c1c",
} as const

/** Background colours of the score tiers. */
const tierBackgrounds = {
  green: "#dcfce7",
  yellow: "#fef9c3",
  red: "#fee2e2",
} as const

const soilStatusLabels: Record<ScoredField["soil_status"], string> = {
  measured: "Gemeten",
  estimated: "Geschat",
  missing: "Ontbreekt",
}

const exclusionLabels: Record<
  BbwpReport["scores"]["excluded"][number]["exclusion_reason"],
  string
> = {
  bufferstrip: "Bufferstrook",
  nature: "Natuur",
  no_main_cultivation: "Geen hoofdteelt",
}

/**
 * Short names of the indicators, for the narrow overview columns and the attention list: the
 * full name without "Weerstand tegen".
 */
const shortLabels: Record<BbwpIndicatorId, string> = {
  GW_GWR: "Grondwateraanvulling",
  GW_NLEA: "Stikstofuitspoeling",
  GW_WHC: "Waterberging",
  P_DS: "Droogte",
  P_WS: "Wateroverlast",
  NUT_N: "Stikstofbenutting",
  NUT_P: "Fosfaatbenutting",
  SW_NLEA: "Stikstofafspoeling",
  SW_PLEA: "Fosfaatafspoeling",
}

/** Where the short names may break over two lines, at Dutch compound boundaries. */
const wordParts: Record<string, string[]> = {
  Grondwateraanvulling: ["Grond", "water", "aanvulling"],
  Stikstofuitspoeling: ["Stikstof", "uitspoeling"],
  Waterberging: ["Water", "berging"],
  Wateroverlast: ["Water", "overlast"],
  Stikstofbenutting: ["Stikstof", "benutting"],
  Fosfaatbenutting: ["Fosfaat", "benutting"],
  Stikstofafspoeling: ["Stikstof", "afspoeling"],
  Fosfaatafspoeling: ["Fosfaat", "afspoeling"],
}

/** Breaks a word only at the boundaries in `wordParts`, never inside a part. */
const hyphenateDutch = (word: string) => wordParts[word] ?? [word]

/**
 * The red indicators of a field, lowest first: at most three by name, so a row stays short, for
 * example "Droogte, Waterberging, Stikstofuitspoeling en 4 andere".
 */
function describeRedIndicators(ids: BbwpIndicatorId[]): string {
  const names = ids
    .slice(0, 3)
    .map((id) => shortLabels[id])
    .join(", ")
  return ids.length > 3 ? `${names} en ${ids.length - 3} andere` : names
}

/** A score (0–1) on the 0–100 scale, or "-" when there is none. */
function display(score: number | undefined): string {
  return score === undefined ? "-" : String(scoreToDisplay(score))
}

/** The tier colour of a score (0–1), or grey when there is none. */
function tierColor(score: number | undefined): string {
  return score === undefined ? "#64748b" : tierColors[getScoreTier(scoreToDisplay(score))]
}

function tierBackground(score: number | undefined): string {
  return score === undefined ? "#f1f5f9" : tierBackgrounds[getScoreTier(scoreToDisplay(score))]
}

/** Whether a score (0–1) is in the red tier: it is underlined too, so it shows without colour. */
function isRedTier(score: number | undefined): boolean {
  return score !== undefined && getScoreTier(scoreToDisplay(score)) === "red"
}

/** Explains the tiers in words, for readers who don't see the colours. */
const TIER_LEGEND =
  "Onder 40 (rood, onderstreept) vraagt aandacht; 40 tot 70 (geel) is matig; vanaf 70 (groen) is op orde."

function byIndicator(indicators: IndicatorScore[]): Map<BbwpIndicatorId, IndicatorScore> {
  return new Map(indicators.map((indicator) => [indicator.indicator_id, indicator]))
}

/** One line on which fields a report for a data request of only the matching fields holds. */
function describeScope(scope: NonNullable<BbwpReport["scope"]>): string {
  return `Alleen percelen die aan de doelgroep van de uitvraag voldoen: ${scope.matching_fields} van ${scope.total_fields}. Bedrijfsscores en maatregelen gelden voor het hele bedrijf.`
}

/** The period of a measure, for example "1 mrt 2026 – doorlopend". */
function describePeriod(m_start: string | null, m_end: string | null): string {
  const start = m_start ? format(new Date(m_start), "d MMM yyyy", { locale: nl }) : "onbekend"
  const end = m_end ? format(new Date(m_end), "d MMM yyyy", { locale: nl }) : "doorlopend"
  return `${start} – ${end}`
}

/** A score on the 0–100 scale in its tier colour. */
const ScoreBadge = ({ score, size = 9 }: { score: number | undefined; size?: number }) => (
  <Text
    style={{
      fontSize: size,
      fontWeight: "bold",
      color: tierColor(score),
      backgroundColor: tierBackground(score),
      textDecoration: isRedTier(score) ? "underline" : "none",
      paddingHorizontal: 4,
      borderRadius: 3,
      textAlign: "center",
    }}
  >
    {display(score)}
  </Text>
)

/** A BBWP score in large type with its scale underneath. */
const BigScore = ({ score, size }: { score: number | undefined; size: number }) => (
  <View style={{ alignItems: "center" }}>
    <View style={{ height: size * 1.1, justifyContent: "center" }}>
      <Text style={{ fontSize: size, lineHeight: 1, fontWeight: "bold", color: tierColor(score) }}>
        {display(score)}
      </Text>
    </View>
    <View style={{ marginTop: 4 }}>
      <Text style={{ fontSize: 8, color: "#64748b", textAlign: "center" }}>
        met maatregelen, van 100
      </Text>
    </View>
  </View>
)

/** The score without and with measures, for example "45 » 52". */
const IndexToScore = ({ indicator }: { indicator: IndicatorScore | undefined }) => (
  <Text>
    <Text style={{ color: "#64748b" }}>{display(indicator?.index)}</Text>
    <Text style={{ color: "#94a3b8" }}> » </Text>
    <Text
      style={{
        fontWeight: "bold",
        color: tierColor(indicator?.score),
        backgroundColor: tierBackground(indicator?.score),
        textDecoration: isRedTier(indicator?.score) ? "underline" : "none",
      }}
    >
      {` ${display(indicator?.score)} `}
    </Text>
  </Text>
)

/** A bar of a score (0–100) in its tier colour, with the score without measures as a mark. */
const ScoreBar = ({ indicator }: { indicator: IndicatorScore }) => {
  const score = scoreToDisplay(indicator.score)
  const index = indicator.index === undefined ? undefined : scoreToDisplay(indicator.index)
  return (
    <View style={{ height: 6, backgroundColor: "#f1f5f9", borderRadius: 3, position: "relative" }}>
      <View
        style={{
          height: "100%",
          width: `${score}%`,
          backgroundColor: tierColor(indicator.score),
          borderRadius: 3,
        }}
      />
      {index === undefined ? null : (
        <View
          style={{
            position: "absolute",
            top: -1,
            left: `${index}%`,
            width: 1.5,
            height: 8,
            backgroundColor: "#0f172a",
          }}
        />
      )}
    </View>
  )
}

/** The header of a content page: the app name or logo and a title. */
const PageHeader = ({ data, title }: { data: BbwpData; title: string }) => (
  <View style={pdfStyles.header}>
    <View>
      {data.config.logo ? (
        <Image src={data.config.logo} style={pdfStyles.logo} />
      ) : (
        <Text style={{ fontSize: 18, fontWeight: "bold", color: "#0f172a" }}>
          {data.config.name}
        </Text>
      )}
    </View>
    <View style={{ alignItems: "flex-end" }}>
      <Text style={pdfStyles.title}>{title}</Text>
    </View>
  </View>
)

const FrontPage = ({ data }: { data: BbwpData }) => (
  <CoverPage
    config={data.config}
    generatedAt={data.generatedAt}
    title="BedrijfsBodemWaterPlan"
    subtitle={data.year}
    farmName={data.farm.b_name_farm}
    details={
      <>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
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

const TableOfContents = ({ data, pages }: { data: BbwpData; pages?: TocPages }) => {
  const fields = data.scores.fields
  // The recorded page, or an estimate of one page per section in the first render
  const pageOf = (target: string, estimate: number) => pages?.[target] ?? estimate
  const sections: TocSection[] = [
    {
      entries: [
        { label: "Samenvatting bedrijf", target: "farm-summary", page: pageOf("farm-summary", 3) },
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
      entries:
        data.scores.excluded.length > 0
          ? [
              {
                label: "Niet meegenomen percelen",
                target: "excluded",
                page: pageOf("excluded", 5 + fields.length),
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
      disclaimer={`De scores in dit document volgen de Open Bodem Index en zijn berekend met de door de gebruiker verstrekte gegevens. Waar een bodemanalyse ontbreekt, is de score gebaseerd op geschatte bodemwaarden; een recente laboratoriumanalyse en een BodemConditieScore maken de score betrouwbaarder. Een score loopt van 0 tot 100: onder 40 vraagt een indicator aandacht, vanaf 70 is hij op orde. De scores zijn bedoeld als indicatie. Hoewel ${data.config.name} streeft naar maximale nauwkeurigheid, kunnen er geen rechten worden ontleend aan de gepresenteerde waarden.`}
    />
  )
}

const SummaryPage = ({ data, onPage }: { data: BbwpData; onPage?: PageRecorder }) => {
  const farmIndicators = byIndicator(data.scores.farm.indicators)
  // A report for a data request has no field pages of the other fields, which hold the rest of
  // the measures: list them all
  const measures = data.scope ? data.measures : data.measures.slice(0, SUMMARY_ROWS)
  const attention = data.fieldsAttention.slice(0, SUMMARY_ROWS)
  return (
    <Page size="A4" style={pdfStyles.page} id="farm-summary">
      <PageMarker target="farm-summary" onPage={onPage} />
      <PageHeader data={data} title={`Samenvatting ${data.year}`} />

      <SectionHeader compact>Bedrijfsgegevens</SectionHeader>
      <PdfCard style={{ paddingVertical: 10 }}>
        <View style={pdfStyles.grid}>
          <View style={[pdfStyles.gridCol, { width: "34%" }]}>
            <Text style={pdfStyles.label}>Bedrijfsnaam</Text>
            <Text style={pdfStyles.value}>{data.farm.b_name_farm}</Text>
          </View>
          <View style={[pdfStyles.gridCol, { width: "22%" }]}>
            <Text style={pdfStyles.label}>KvK-nummer</Text>
            <Text style={pdfStyles.value}>{data.farm.b_businessid_farm || "-"}</Text>
          </View>
          <View style={[pdfStyles.gridCol, { width: "22%" }]}>
            <Text style={pdfStyles.label}>Oppervlakte</Text>
            <Text style={pdfStyles.value}>{formatNumber(data.totalArea, 1)} ha</Text>
          </View>
          <View style={[pdfStyles.gridCol, { width: "22%" }]}>
            <Text style={pdfStyles.label}>met score</Text>
            <Text style={pdfStyles.value}>{formatNumber(data.scoredArea, 1)} ha</Text>
          </View>
        </View>
      </PdfCard>

      <SectionHeader compact>BBWP-score van het bedrijf</SectionHeader>
      <PdfCard style={{ paddingVertical: 10 }}>
        <View style={{ flexDirection: "row" }}>
          <View style={{ width: "26%", alignItems: "center", justifyContent: "center" }}>
            <Text style={pdfStyles.label}>BBWP-score</Text>
            <BigScore score={data.scores.farm.bbwp} size={36} />
          </View>
          <View style={{ width: "74%", paddingLeft: 10, gap: 1 }}>
            <View style={{ flexDirection: "row" }}>
              <Text style={[pdfStyles.label, { width: "48%" }]}>Indicator</Text>
              <Text style={[pdfStyles.label, { width: "22%", textAlign: "right" }]}>
                Zonder » met
              </Text>
              <View style={{ width: "30%" }} />
            </View>
            {BBWP_INDICATOR_IDS.map((indicator_id) => {
              const indicator = farmIndicators.get(indicator_id)
              return (
                <View key={indicator_id} style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text style={{ width: "48%", fontSize: 8 }}>
                    {BBWP_INDICATOR_LABELS[indicator_id]}
                  </Text>
                  <View style={{ width: "22%", alignItems: "flex-end", fontSize: 8 }}>
                    <IndexToScore indicator={indicator} />
                  </View>
                  <View style={{ width: "30%", paddingLeft: 8 }}>
                    {indicator ? <ScoreBar indicator={indicator} /> : null}
                  </View>
                </View>
              )
            })}
          </View>
        </View>
        {/* One line, so the summary stays on one page */}
        <Text style={{ fontSize: 8, color: "#64748b", marginTop: 6 }}>
          Balk: met maatregelen; streepje: zonder. Onder 40 rood en onderstreept, 40 tot 70 geel,
          vanaf 70 groen.
        </Text>
      </PdfCard>

      {/* A heading never ends a page on its own: it moves on with the first rows of its table */}
      <View minPresenceAhead={60}>
        <SectionHeader compact>{`Maatregelen ${data.year}`}</SectionHeader>
      </View>
      {data.measures.length === 0 ? (
        <Text style={{ color: "#64748b", fontSize: 9 }}>
          Er zijn in {data.year} geen maatregelen vastgelegd op de percelen met een score.
        </Text>
      ) : (
        <PdfTable style={{ marginTop: 0 }}>
          <PdfTableHeader>
            <PdfTableCell weight={3}>
              <Text>Maatregel</Text>
            </PdfTableCell>
            <PdfTableCell weight={0.8} style={{ textAlign: "right" }}>
              <Text>Percelen</Text>
            </PdfTableCell>
            {data.scope ? null : (
              <PdfTableCell weight={2}>
                <Text>Periode</Text>
              </PdfTableCell>
            )}
          </PdfTableHeader>
          {measures.map((measure) => (
            <PdfTableRow key={measure.m_id} style={{ fontSize: 8 }}>
              <PdfTableCell weight={3} style={{ paddingVertical: 3 }}>
                <Text>{measure.m_name}</Text>
              </PdfTableCell>
              <PdfTableCell weight={0.8} style={{ paddingVertical: 3, textAlign: "right" }}>
                <Text>{measure.fieldCount}</Text>
              </PdfTableCell>
              {/* A report for a data request has no periods: they span all fields of the farm */}
              {data.scope ? null : (
                <PdfTableCell weight={2} style={{ paddingVertical: 3 }}>
                  <Text>{describePeriod(measure.m_start ?? null, measure.m_end ?? null)}</Text>
                </PdfTableCell>
              )}
            </PdfTableRow>
          ))}
        </PdfTable>
      )}
      {data.measures.length > measures.length ? (
        <Text style={{ fontSize: 8, color: "#64748b", marginTop: 4 }}>
          En {data.measures.length - measures.length} andere maatregelen; zie de perceelsverslagen.
        </Text>
      ) : null}

      <View minPresenceAhead={60}>
        <SectionHeader compact>Percelen die aandacht vragen</SectionHeader>
      </View>
      {data.fieldsAttention.length === 0 ? (
        <Text style={{ color: "#64748b", fontSize: 9 }}>
          Geen perceel heeft een indicator met een score onder 40.
        </Text>
      ) : (
        <PdfTable style={{ marginTop: 0 }}>
          <PdfTableHeader>
            <PdfTableCell weight={2}>
              <Text>Perceel</Text>
            </PdfTableCell>
            <PdfTableCell weight={0.7} style={{ textAlign: "right" }}>
              <Text>Opp (ha)</Text>
            </PdfTableCell>
            <PdfTableCell weight={0.7} style={{ textAlign: "center" }}>
              <Text>BBWP</Text>
            </PdfTableCell>
            <PdfTableCell weight={4}>
              <Text>Indicatoren onder 40</Text>
            </PdfTableCell>
          </PdfTableHeader>
          {attention.map((field) => (
            <PdfTableRow key={field.b_id} style={{ fontSize: 8 }}>
              <PdfTableCell weight={2} style={{ paddingVertical: 3 }}>
                <Text style={{ fontWeight: "bold" }}>{field.b_name}</Text>
              </PdfTableCell>
              <PdfTableCell weight={0.7} style={{ paddingVertical: 3, textAlign: "right" }}>
                <Text>{formatNumber(field.b_area, 2)}</Text>
              </PdfTableCell>
              <PdfTableCell weight={0.7} style={{ paddingVertical: 3 }}>
                <ScoreBadge score={field.bbwp} size={8} />
              </PdfTableCell>
              <PdfTableCell weight={4} style={{ paddingVertical: 3 }}>
                <Text>{describeRedIndicators(field.indicators)}</Text>
              </PdfTableCell>
            </PdfTableRow>
          ))}
        </PdfTable>
      )}
      {data.fieldsAttention.length > SUMMARY_ROWS ? (
        <Text style={{ fontSize: 8, color: "#64748b", marginTop: 4 }}>
          En {data.fieldsAttention.length - SUMMARY_ROWS} andere percelen; zie het overzicht
          percelen.
        </Text>
      ) : null}

      <Footer config={data.config} generatedAt={data.generatedAt} />
    </Page>
  )
}

const OverviewRow = ({
  name,
  detail,
  area,
  indicators,
  bbwp,
  data,
  bold,
}: {
  name: string
  detail: string
  area: number
  indicators: IndicatorScore[]
  bbwp: number | undefined
  data: string
  bold?: boolean
}) => {
  const scores = byIndicator(indicators)
  return (
    <View
      wrap={false}
      style={[pdfStyles.tableRow, { fontSize: 8 }, bold ? { backgroundColor: "#f8fafc" } : {}]}
    >
      <PdfTableCell weight={1.6} style={{ padding: 5 }}>
        <Text style={{ fontWeight: "bold" }}>{name}</Text>
        <Text style={{ fontSize: 7, color: "#64748b" }}>{detail}</Text>
      </PdfTableCell>
      <PdfTableCell weight={0.55} style={{ padding: 5, textAlign: "right" }}>
        <Text>{formatNumber(area, 2)}</Text>
      </PdfTableCell>
      {BBWP_INDICATOR_IDS.map((indicator_id) => (
        <PdfTableCell key={indicator_id} style={{ padding: 5, alignItems: "center" }}>
          <IndexToScore indicator={scores.get(indicator_id)} />
        </PdfTableCell>
      ))}
      <PdfTableCell weight={0.65} style={{ padding: 5 }}>
        <ScoreBadge score={bbwp} size={8} />
      </PdfTableCell>
      <PdfTableCell weight={0.85} style={{ padding: 5 }}>
        <Text style={{ fontSize: 7, color: "#64748b" }}>{data}</Text>
      </PdfTableCell>
    </View>
  )
}

/** The data a field's score rests on, in a few words: the soil values and a BCS. */
function describeInputData(field: ScoredField): string {
  return `${soilStatusLabels[field.soil_status]}${field.has_bcs ? " + BCS" : ""}`
}

const OverviewPage = ({ data, onPage }: { data: BbwpData; onPage?: PageRecorder }) => (
  <Page size="A4" orientation="landscape" style={pdfStyles.page}>
    <PageMarker target="fields-overview" onPage={onPage} />
    <View style={pdfStyles.header} id="fields-overview">
      <Text style={pdfStyles.title}>Overzicht percelen {data.year}</Text>
      <Text style={{ fontSize: 8, color: "#64748b" }}>
        Scores zonder » met maatregelen, van 0 tot 100
      </Text>
    </View>
    <Text style={{ fontSize: 8, color: "#64748b", marginBottom: 6 }}>{TIER_LEGEND}</Text>
    {data.scope ? (
      <Text style={{ fontSize: 8, color: "#64748b", marginBottom: 6 }}>
        {describeScope(data.scope)}
      </Text>
    ) : null}
    <PdfTable>
      <View fixed style={[pdfStyles.tableHeader, { fontSize: 7 }]}>
        <PdfTableCell weight={1.6} style={{ padding: 5 }}>
          <Text>Perceel</Text>
        </PdfTableCell>
        <PdfTableCell weight={0.55} style={{ padding: 5, textAlign: "right" }}>
          <Text>Opp (ha)</Text>
        </PdfTableCell>
        {BBWP_INDICATOR_IDS.map((indicator_id) => (
          <PdfTableCell key={indicator_id} style={{ padding: 5, textAlign: "center" }}>
            <Text hyphenationCallback={hyphenateDutch}>{shortLabels[indicator_id]}</Text>
          </PdfTableCell>
        ))}
        <PdfTableCell weight={0.65} style={{ padding: 5, textAlign: "center" }}>
          <Text>BBWP</Text>
        </PdfTableCell>
        <PdfTableCell weight={0.85} style={{ padding: 5 }}>
          <Text>Bodem</Text>
        </PdfTableCell>
      </View>
      {data.scores.fields.map((field) => (
        <OverviewRow
          key={field.b_id}
          name={field.b_name}
          detail={field.mainCrop}
          area={field.b_area}
          indicators={field.indicators}
          bbwp={field.bbwp}
          data={describeInputData(field)}
        />
      ))}
      <OverviewRow
        name="Bedrijf"
        detail={data.scope ? "Gewogen gemiddelde, hele bedrijf" : "Gewogen gemiddelde"}
        area={data.scoredArea}
        indicators={data.scores.farm.indicators}
        bbwp={data.scores.farm.bbwp}
        data=""
        bold
      />
    </PdfTable>
    <Footer config={data.config} generatedAt={data.generatedAt} landscape />
  </Page>
)

const FieldPage = ({
  data,
  field,
  onPage,
}: {
  data: BbwpData
  field: ScoredField
  onPage?: PageRecorder
}) => {
  const scores = byIndicator(field.indicators)
  return (
    <Page size="A4" style={pdfStyles.page}>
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
        <View style={{ width: "30%", paddingHorizontal: 5 }}>
          <SectionHeader>BBWP-score</SectionHeader>
          <PdfCard style={{ alignItems: "center", paddingVertical: 12 }}>
            <BigScore score={field.bbwp} size={30} />
          </PdfCard>
        </View>
        <View style={{ width: "70%", paddingHorizontal: 5 }}>
          <SectionHeader>Gegevens</SectionHeader>
          <PdfCard style={{ padding: 10 }}>
            <View style={{ gap: 3, fontSize: 9 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ color: "#64748b" }}>Bodemgegevens</Text>
                <Text style={{ fontWeight: "bold" }}>
                  {field.soil_status === "estimated"
                    ? "Geschat (geen analyse)"
                    : soilStatusLabels[field.soil_status]}
                </Text>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ color: "#64748b" }}>BodemConditieScore</Text>
                <Text style={{ fontWeight: "bold" }}>{field.has_bcs ? "Ja" : "Nee"}</Text>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ color: "#64748b" }}>Maatregelen {data.year}</Text>
                <Text style={{ fontWeight: "bold" }}>{field.measures.length}</Text>
              </View>
            </View>
          </PdfCard>
        </View>
      </View>

      <SectionHeader>Indicatoren</SectionHeader>
      <PdfTable style={{ marginTop: 0 }}>
        <PdfTableHeader>
          <PdfTableCell weight={3}>
            <Text>Indicator</Text>
          </PdfTableCell>
          <PdfTableCell weight={1} style={{ textAlign: "center" }}>
            <Text>Zonder</Text>
          </PdfTableCell>
          <PdfTableCell weight={1} style={{ textAlign: "center" }}>
            <Text>Met</Text>
          </PdfTableCell>
          <PdfTableCell weight={2}>
            <Text> </Text>
          </PdfTableCell>
        </PdfTableHeader>
        {BBWP_INDICATOR_IDS.map((indicator_id) => {
          const indicator = scores.get(indicator_id)
          return (
            <PdfTableRow key={indicator_id} style={{ fontSize: 9 }}>
              <PdfTableCell weight={3} style={{ paddingVertical: 6 }}>
                <Text>{BBWP_INDICATOR_LABELS[indicator_id]}</Text>
              </PdfTableCell>
              <PdfTableCell
                weight={1}
                style={{ paddingVertical: 6, textAlign: "center", color: "#64748b" }}
              >
                <Text>{display(indicator?.index)}</Text>
              </PdfTableCell>
              <PdfTableCell weight={1} style={{ paddingVertical: 6 }}>
                <ScoreBadge score={indicator?.score} />
              </PdfTableCell>
              <PdfTableCell weight={2} style={{ paddingVertical: 8, justifyContent: "center" }}>
                {indicator ? <ScoreBar indicator={indicator} /> : null}
              </PdfTableCell>
            </PdfTableRow>
          )
        })}
      </PdfTable>
      <Text style={{ fontSize: 8, color: "#64748b", marginTop: 4 }}>
        Scores van 0 tot 100, zonder en met de maatregelen van {data.year}. De balk toont de score
        met maatregelen; het streepje de score zonder maatregelen. {TIER_LEGEND}
      </Text>

      <SectionHeader>{`Maatregelen ${data.year}`}</SectionHeader>
      {field.measures.length === 0 ? (
        <Text style={{ color: "#64748b", fontSize: 9 }}>
          Geen maatregelen vastgelegd op dit perceel.
        </Text>
      ) : (
        <View style={{ gap: 2 }}>
          {field.measures.map((measure) => (
            <Text key={measure.m_id} style={{ fontSize: 9 }}>
              • {measure.m_name}
            </Text>
          ))}
        </View>
      )}

      <Footer config={data.config} generatedAt={data.generatedAt} />
    </Page>
  )
}

const ExcludedPage = ({ data, onPage }: { data: BbwpData; onPage?: PageRecorder }) => (
  <Page size="A4" style={pdfStyles.page} id="excluded">
    <PageMarker target="excluded" onPage={onPage} />
    <PageHeader data={data} title="Niet meegenomen percelen" />
    <Text style={{ fontSize: 9, color: "#64748b", marginBottom: 10 }}>
      Deze percelen hebben geen score en tellen niet mee in de scores van het bedrijf.
    </Text>
    <PdfTable>
      <PdfTableHeader>
        <PdfTableCell weight={3}>
          <Text>Perceel</Text>
        </PdfTableCell>
        <PdfTableCell weight={1} style={{ textAlign: "right" }}>
          <Text>Opp (ha)</Text>
        </PdfTableCell>
        <PdfTableCell weight={2}>
          <Text>Reden</Text>
        </PdfTableCell>
      </PdfTableHeader>
      {data.scores.excluded.map((field) => (
        <PdfTableRow key={field.b_id}>
          <PdfTableCell weight={3}>
            <Text style={{ fontWeight: "bold" }}>{field.b_name}</Text>
          </PdfTableCell>
          <PdfTableCell weight={1} style={{ textAlign: "right" }}>
            <Text>{formatNumber(field.b_area, 2)}</Text>
          </PdfTableCell>
          <PdfTableCell weight={2}>
            <Text>{exclusionLabels[field.exclusion_reason]}</Text>
          </PdfTableCell>
        </PdfTableRow>
      ))}
    </PdfTable>
    <Footer config={data.config} generatedAt={data.generatedAt} />
  </Page>
)

/**
 * The BBWP document. The overview can run over several pages, so the table of contents takes the
 * real page numbers in `tocPages`, recorded through `onPage` in a first render (see
 * `renderBbwpPdf`). Without them it shows one page per section.
 */
export const BbwpPdf = ({
  data,
  tocPages,
  onPage,
}: {
  data: BbwpData
  tocPages?: TocPages
  onPage?: PageRecorder
}) => (
  <Document title={`BedrijfsBodemWaterPlan ${data.year} - ${data.farm.b_name_farm}`}>
    <FrontPage data={data} />
    <TableOfContents data={data} pages={tocPages} />
    <SummaryPage data={data} onPage={onPage} />
    <OverviewPage data={data} onPage={onPage} />
    {data.scores.fields.map((field) => (
      <FieldPage key={field.b_id} data={data} field={field} onPage={onPage} />
    ))}
    {data.scores.excluded.length > 0 ? <ExcludedPage data={data} onPage={onPage} /> : null}
  </Document>
)
