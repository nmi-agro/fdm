import { REPORT_TYPE_CONTENTS } from "./util"

/**
 * What a report of this type contains, as a list, so a farm knows which data an organization gets
 * when it shares or submits the report. Renders nothing for an unknown type.
 */
export function ReportContents({ b_report_type }: { b_report_type: string }) {
  const contents = REPORT_TYPE_CONTENTS[b_report_type]
  if (!contents) return null
  return (
    <div className="space-y-1">
      <h3 className="text-sm font-medium">Wat staat in het rapport</h3>
      <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
        {contents.map((block) => (
          <li key={block.id}>{block.label}</li>
        ))}
      </ul>
    </div>
  )
}
