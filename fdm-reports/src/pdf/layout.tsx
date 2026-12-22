import { Image, Link, Page, renderToBuffer, Text, View } from "@react-pdf/renderer"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { Fragment, type ReactElement, type ReactNode } from "react"
import type { ReportBranding } from "./branding"
import { pdfStyles } from "./styles"

/** Formats the generation date of a report, for example "21 december 2026". */
export function formatReportDate(generatedAt: string): string {
  return format(new Date(generatedAt), "d MMMM yyyy", { locale: nl })
}

/**
 * Formats a number with a decimal comma, as in Dutch text: `formatNumber(18.5, 1)` is "18,5".
 * Rounding noise of a sum goes first, so 19.349999999999998 (a sum of areas) gives "19,4", like the
 * 19.35 it stands for.
 */
export function formatNumber(value: number, digits: number): string {
  return Number(value.toPrecision(12)).toFixed(digits).replace(".", ",")
}

/**
 * One line on which fields a report for a data request of only the matching fields holds.
 *
 * @param scope - The number of matching fields and of all fields of the farm.
 * @param farmTotals - What still covers the whole farm, for example "Bedrijfstotalen".
 */
export function describeScope(
  scope: { matching_fields: number; total_fields: number },
  farmTotals: string,
): string {
  return `Alleen percelen die aan de doelgroep van de uitvraag voldoen: ${scope.matching_fields} van ${scope.total_fields}. ${farmTotals} gelden voor het hele bedrijf.`
}

/**
 * The header of a report page: a title, with the logo of the report before it, otherwise the logo
 * or the name of the app.
 */
export const PageHeader = ({ config, title }: { config: ReportBranding; title: string }) => (
  <View style={pdfStyles.header}>
    <View>
      {config.reportLogo ? (
        <Image src={config.reportLogo} style={pdfStyles.reportLogo} />
      ) : config.logo ? (
        <Image src={config.logo} style={pdfStyles.logo} />
      ) : (
        <Text style={{ fontSize: 18, fontWeight: "bold", color: "#0f172a" }}>{config.name}</Text>
      )}
    </View>
    <View style={{ alignItems: "flex-end" }}>
      <Text style={pdfStyles.title}>{title}</Text>
    </View>
  </View>
)

/** The footer of a report page: the app name, the generation date and the page number. */
export const Footer = ({
  config,
  generatedAt,
  landscape = false,
}: {
  config: { name: string }
  generatedAt: string
  /** Whether the page is A4 landscape, which is lower, so the footer moves up. */
  landscape?: boolean
}) => (
  <View style={landscape ? [pdfStyles.footer, pdfStyles.footerLandscape] : pdfStyles.footer} fixed>
    <Text>
      {config.name} - Gegenereerd op {formatReportDate(generatedAt)}
    </Text>
    <Text render={({ pageNumber, totalPages }) => `Pagina ${pageNumber} / ${totalPages}`} />
  </View>
)

/**
 * The heading of a section on a report page. `compact` takes less space above it, for a page that
 * must fit several sections.
 */
export const SectionHeader = ({
  children,
  compact = false,
}: {
  children: string
  compact?: boolean
}) => (
  <Text style={compact ? [pdfStyles.sectionTitle, { marginTop: 12 }] : pdfStyles.sectionTitle}>
    {children}
  </Text>
)

/**
 * The cover page of a report: the cover image with a dark overlay, the app name, the title and
 * year, and at the bottom the farm name, details and the generation date.
 */
export const CoverPage = ({
  config,
  generatedAt,
  title,
  subtitle,
  farmName,
  details,
}: {
  config: ReportBranding
  generatedAt: string
  /** Name of the report, for example "Bemestingsplan"; not shown when `config` has a `reportLogo`. */
  title: string
  /** Shown under the title, usually the year. */
  subtitle: string
  farmName: string
  /** Details of the farm shown above the date. */
  details?: ReactNode
}) => (
  <Page size="A4" style={pdfStyles.frontPage}>
    <View
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
      }}
    >
      {config.coverImage ? (
        <Image
          src={config.coverImage}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      ) : (
        <View
          style={{
            width: "100%",
            height: "100%",
            backgroundColor: "#0f172a",
          }}
        />
      )}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          backgroundColor: "rgba(0,0,0,0.4)",
        }}
      />
    </View>

    <View
      style={{
        flex: 1,
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <View
        style={[
          pdfStyles.frontHeader,
          {
            alignItems: "center",
            flex: 1,
            justifyContent: "center",
          },
        ]}
      >
        <View style={{ marginBottom: 40, alignItems: "center" }}>
          <Text
            style={{
              fontSize: 24,
              fontWeight: "bold",
              color: "#FFFFFF",
              marginTop: 10,
              textAlign: "center",
            }}
          >
            {config.name}
          </Text>
        </View>

        <View style={[pdfStyles.frontTitleContainer, { alignItems: "center" }]}>
          {config.reportLogo ? (
            // On a white panel: the logo has dark parts that would disappear on the photo
            <View style={pdfStyles.frontReportLogoPanel}>
              <Image src={config.reportLogo} style={pdfStyles.frontReportLogo} />
            </View>
          ) : (
            <Text
              style={[
                pdfStyles.frontTitle,
                // A long title such as "BedrijfsBodemWaterPlan" fits on one line at a smaller size
                { textAlign: "center" },
                title.length > 16 ? { fontSize: 40 } : {},
              ]}
            >
              {title}
            </Text>
          )}
          <Text style={[pdfStyles.frontSubtitle, { textAlign: "center", color: "#FFFFFF" }]}>
            {subtitle}
          </Text>
        </View>
      </View>

      <View style={pdfStyles.frontFooter}>
        <Text style={pdfStyles.frontFarmName}>{farmName}</Text>
        <View style={{ marginTop: 10, opacity: 0.8 }}>
          {details}
          <Text style={[pdfStyles.frontInfo, { marginTop: 20 }]}>
            Datum: {formatReportDate(generatedAt)}
          </Text>
        </View>
      </View>
    </View>
  </Page>
)

/** Called with the page a section starts on, when a document is laid out. */
export type PageRecorder = (target: string, pageNumber: number) => void

/**
 * Records on which page a section starts, for a table of contents with real page numbers: render
 * the document once with `onPage` to collect the pages, then again with the collected pages. The
 * marker prints nothing.
 */
export const PageMarker = ({ target, onPage }: { target: string; onPage?: PageRecorder }) =>
  onPage ? (
    <Text
      style={{ fontSize: 1, height: 0 }}
      render={({ pageNumber }) => {
        onPage(target, pageNumber)
        return ""
      }}
    />
  ) : null

/** The page each section starts on, by its link target, from a first render. */
export type TocPages = Record<string, number>

/**
 * Renders a report whose table of contents shows real page numbers. The table of contents, the
 * summary, the overview and a field can each take more than one page, so a first render records
 * through `onPage` on which page each section starts. The second render only changes the page
 * numbers in the table of contents, not its lines, so it keeps the same page breaks.
 *
 * @param document - Builds the document, with `onPage` in the first render and `tocPages` in the
 *   second.
 * @returns The PDF file.
 */
export async function renderWithTocPages(
  document: (pages: { onPage?: PageRecorder; tocPages?: TocPages }) => ReactElement,
): Promise<Buffer> {
  const tocPages: TocPages = {}
  const onPage: PageRecorder = (target, pageNumber) => {
    // The last call counts: a section that may not break is laid out again on the next page
    tocPages[target] = pageNumber
  }
  await renderToBuffer(document({ onPage }) as Parameters<typeof renderToBuffer>[0])
  return renderToBuffer(document({ tocPages }) as Parameters<typeof renderToBuffer>[0])
}

/** One line of the table of contents, linking to a page with an `id`. */
export interface TocEntry {
  label: string
  /** ID of the page or view to link to, without `#`. */
  target: string
  page: number
  /** A smaller line indented under a group, such as one field. */
  nested?: boolean
}

/** A group of lines in the table of contents, with an optional heading. */
export interface TocSection {
  title?: string
  entries: TocEntry[]
}

const TocLine = ({ entry }: { entry: TocEntry }) =>
  entry.nested ? (
    <Link
      src={`#${entry.target}`}
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        paddingVertical: 3,
        paddingLeft: 10,
        textDecoration: "none",
        color: "#020617",
      }}
    >
      <Text style={{ fontSize: 9 }}>{entry.label}</Text>
      <Text style={{ fontSize: 9 }}>{entry.page}</Text>
    </Link>
  ) : (
    <Link
      src={`#${entry.target}`}
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        paddingVertical: 5,
        textDecoration: "none",
        color: "#020617",
      }}
    >
      <Text>{entry.label}</Text>
      <Text>{entry.page}</Text>
    </Link>
  )

/** The table of contents of a report, with a disclaimer at the bottom. */
export const TableOfContentsPage = ({
  config,
  generatedAt,
  sections,
  disclaimer,
}: {
  config: ReportBranding
  generatedAt: string
  sections: TocSection[]
  disclaimer: string
}) => (
  <Page size="A4" style={pdfStyles.page}>
    <PageHeader config={config} title="Inhoudsopgave" />

    <View style={{ marginTop: 20, flex: 1 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          borderBottomWidth: 1,
          borderBottomColor: "#f1f5f9",
          paddingBottom: 5,
          marginBottom: 5,
        }}
      >
        <Text
          style={{
            fontWeight: "bold",
            fontSize: 10,
            color: "#64748b",
          }}
        >
          ONDERDEEL
        </Text>
        <Text
          style={{
            fontWeight: "bold",
            fontSize: 10,
            color: "#64748b",
          }}
        >
          PAGINA
        </Text>
      </View>
      {sections.map((section, i) =>
        section.entries.length === 0 ? null : (
          <Fragment key={section.title ?? `section-${i}`}>
            {section.title ? (
              <View
                style={{
                  marginTop: 15,
                  marginBottom: 5,
                  borderBottomWidth: 1,
                  borderBottomColor: "#f1f5f9",
                  paddingBottom: 2,
                }}
              >
                <Text
                  style={{
                    fontWeight: "bold",
                    fontSize: 10,
                    color: "#64748b",
                  }}
                >
                  {section.title}
                </Text>
              </View>
            ) : null}
            {section.entries.map((entry) => (
              <TocLine key={entry.target} entry={entry} />
            ))}
          </Fragment>
        ),
      )}
    </View>

    <View
      style={{
        marginTop: 20,
        borderTopWidth: 1,
        borderTopColor: "#e2e8f0",
        paddingTop: 10,
      }}
    >
      <Text style={{ fontSize: 10, fontWeight: "bold", marginBottom: 5 }}>Disclaimer</Text>
      <Text
        style={{
          fontSize: 8,
          color: "#64748b",
          lineHeight: 1.4,
        }}
      >
        {disclaimer}
      </Text>
      {config.coverImage && config.coverImageCredit ? (
        <Text style={{ fontSize: 8, color: "#64748b", marginTop: 4 }}>
          {config.coverImageCredit}
        </Text>
      ) : null}
    </View>

    <Footer config={config} generatedAt={generatedAt} />
  </Page>
)
