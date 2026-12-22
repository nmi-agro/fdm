import { Text, View } from "@react-pdf/renderer"
import { pdfStyles } from "./styles"

export const PdfTable = ({ children, style }: { children: React.ReactNode; style?: any }) => (
  <View style={[pdfStyles.table, style]}>{children}</View>
)

export const PdfTableHeader = ({
  children,
  style,
  fixed,
}: {
  children: React.ReactNode
  style?: any
  /** Repeats the header on every page the table takes. */
  fixed?: boolean
}) => (
  <View fixed={fixed} style={[pdfStyles.tableHeader, style]}>
    {children}
  </View>
)

export const PdfTableRow = ({
  children,
  style,
  wrap,
}: {
  children: React.ReactNode
  style?: any
  /** `false` keeps the row on one page, for a table that can take several pages. */
  wrap?: boolean
}) => (
  <View wrap={wrap} style={[pdfStyles.tableRow, style]}>
    {children}
  </View>
)

export const PdfTableCell = ({
  children,
  style,
  weight = 1,
}: {
  children: React.ReactNode
  style?: any
  weight?: number
}) => (
  <View style={[pdfStyles.tableCell, { flex: weight }, style]}>
    {typeof children === "string" || typeof children === "number" ? (
      <Text>{children}</Text>
    ) : (
      children
    )}
  </View>
)
