import { Button, Heading, Section, Text } from "react-email"
import BaseEmailLayout from "./layout"

interface ReportSharedEmailProps {
  sharerName: string
  farmName: string
  organizationName: string
  organizationSlug: string
  /** E.g. "Bemestingsplan teeltjaar 2026". */
  reportName: string
  /** The date of the snapshot, e.g. "12 mrt. 2026". */
  snapshotDate: string
  /** Whether the report replaces an earlier report of the same type and year. */
  replaced: boolean
  appName: string
  appBaseUrl: string
  senderName?: string
  logoFileName?: string
}

export const ReportSharedEmail = ({
  sharerName,
  farmName,
  organizationName,
  organizationSlug,
  reportName,
  snapshotDate,
  replaced,
  appName,
  appBaseUrl,
  senderName,
  logoFileName = "/fdm-high-resolution-logo-transparent-no-text.png",
}: ReportSharedEmailProps) => {
  "use no memo"
  const previewText = replaced
    ? `${farmName} heeft een nieuwere versie van ${reportName} gedeeld met ${organizationName}.`
    : `${farmName} heeft ${reportName} gedeeld met ${organizationName}.`

  return (
    <BaseEmailLayout
      appName={appName}
      appBaseUrl={appBaseUrl}
      senderName={senderName}
      logoFileName={logoFileName}
      reasonText={`Je ontvangt deze e-mail omdat je eigenaar of beheerder bent van ${organizationName} in ${appName}.`}
      preview={previewText}
      showFooter={false}
    >
      <Heading className="mx-0 my-7.5 p-0 text-center text-[24px] font-normal text-black">
        {replaced ? "Rapport bijgewerkt door " : "Rapport gedeeld door "}
        <b>{farmName}</b>
      </Heading>
      <Text className="text-[14px] leading-6 text-black">Hallo,</Text>
      <Text className="text-[14px] leading-6 text-black">
        {sharerName} heeft het rapport <b>{reportName}</b> van bedrijf <b>{farmName}</b> gedeeld met{" "}
        {organizationName}.
        {replaced
          ? " Het vervangt het rapport van hetzelfde soort en teeltjaar dat eerder is gedeeld."
          : ""}
      </Text>
      <Text className="text-[14px] leading-6 text-black">
        Het rapport is een momentopname van {snapshotDate}. Latere wijzigingen op het bedrijf zijn
        er niet in te zien.
      </Text>
      <Section className="mt-8 mb-2 text-center">
        <Button
          href={`${appBaseUrl}/organization/${organizationSlug}/reports`}
          className="bg-primary border-primary mx-6 min-w-37.5 rounded border-2 border-solid px-5 py-3 text-[14px] font-semibold text-white no-underline"
        >
          Bekijk rapporten
        </Button>
      </Section>
    </BaseEmailLayout>
  )
}
