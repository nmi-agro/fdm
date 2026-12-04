import { Button, Heading, Section, Text } from "react-email"
import BaseEmailLayout from "./layout"

/** What happened to a data request the farm takes part in. */
export type DataRequestUpdateKind = "changed" | "removed" | "ended"

interface DataRequestUpdateEmailProps {
  kind: DataRequestUpdateKind
  farmName: string
  organizationName: string
  requestTitle: string
  /** The page the button opens: the request, or the farm's Rapporten when the request is gone. */
  link: string
  appName: string
  appBaseUrl: string
  senderName?: string
  logoFileName?: string
}

const HEADINGS: Record<DataRequestUpdateKind, string> = {
  changed: "Uitvraag gewijzigd",
  removed: "Uitvraag verwijderd",
  ended: "Deelname beëindigd",
}

/**
 * The e-mail to the owners of a farm when the organization changes or deletes a data request the
 * farm takes part in, or ends the participation of the farm.
 */
export const DataRequestUpdateEmail = ({
  kind,
  farmName,
  organizationName,
  requestTitle,
  link,
  appName,
  appBaseUrl,
  senderName,
  logoFileName = "/fdm-high-resolution-logo-transparent-no-text.png",
}: DataRequestUpdateEmailProps) => {
  "use no memo"
  const summary = {
    changed: `${organizationName} heeft de uitvraag "${requestTitle}" gewijzigd.`,
    removed: `${organizationName} heeft de uitvraag "${requestTitle}" verwijderd.`,
    ended: `${organizationName} heeft de deelname van ${farmName} aan de uitvraag "${requestTitle}" beëindigd.`,
  }[kind]
  const consequence = {
    changed:
      "Tot u de wijziging accepteert, dient u in volgens de versie die u eerder accepteerde. Op de pagina van de uitvraag ziet u wat er is gewijzigd.",
    removed:
      "De organisatie kan de rapporten die u voor deze uitvraag indiende niet meer openen. Uw rapporten blijven bij uw bedrijf.",
    ended:
      "Ingediende rapporten blijven gedeeld tot u ze intrekt of de toegang eindigt. U kunt opnieuw deelnemen zolang de uitvraag open is.",
  }[kind]

  return (
    <BaseEmailLayout
      appName={appName}
      appBaseUrl={appBaseUrl}
      senderName={senderName}
      logoFileName={logoFileName}
      reasonText={`U ontvangt deze e-mail omdat u eigenaar bent van ${farmName} in ${appName}.`}
      preview={summary}
      showFooter={false}
    >
      <Heading className="mx-0 my-7.5 p-0 text-center text-[24px] font-normal text-black">
        {HEADINGS[kind]}
      </Heading>
      <Text className="text-[14px] leading-6 text-black">Beste eigenaar van {farmName},</Text>
      <Text className="text-[14px] leading-6 text-black">{summary}</Text>
      <Text className="text-[14px] leading-6 text-black">{consequence}</Text>
      <Section className="mt-8 mb-2 text-center">
        <Button
          href={link}
          className="bg-primary border-primary mx-6 min-w-37.5 rounded border-2 border-solid px-5 py-3 text-[14px] font-semibold text-white no-underline"
        >
          {kind === "removed" ? "Bekijk uw rapporten" : "Bekijk de uitvraag"}
        </Button>
      </Section>
    </BaseEmailLayout>
  )
}
