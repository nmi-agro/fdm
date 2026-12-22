import { Button, Heading, Section, Text } from "react-email"
import BaseEmailLayout from "./layout"

interface PortalAdvisorRequestEmailProps {
  /** Name of the advisor who sends the invitation. */
  advisorName: string
  /** Name of the farm in NMI Portal, `null` when it has none of its own. */
  farmName: string | null
  /** Address the email goes to; the farmer must sign up with it to find the farm. */
  targetEmail: string
  /** Absolute URL of the import page. */
  importUrl: string
  appName: string
  appBaseUrl: string
  senderName?: string
  logoFileName?: string
}

/**
 * Email to a farmer whose advisor in NMI Portal asks them to import their farm. It names the
 * advisor and the farm, and holds no other farm data.
 */
export const PortalAdvisorRequestEmail = ({
  advisorName,
  farmName,
  targetEmail,
  importUrl,
  appName,
  appBaseUrl,
  senderName,
  logoFileName = "/fdm-high-resolution-logo-transparent-no-text.png",
}: PortalAdvisorRequestEmailProps) => {
  "use no memo"
  const farm = farmName ? (
    <>
      je bedrijf <b>{farmName}</b>
    </>
  ) : (
    "je bedrijf"
  )
  const previewText = `${advisorName} vraagt je om je bedrijf over te zetten naar ${appName}.`

  return (
    <BaseEmailLayout
      appName={appName}
      appBaseUrl={appBaseUrl}
      senderName={senderName}
      logoFileName={logoFileName}
      reasonText={`Je ontvangt deze e-mail omdat ${advisorName}, je adviseur in NMI Portal, je heeft uitgenodigd.`}
      preview={previewText}
      showFooter={false}
    >
      <Heading className="mx-0 my-7.5 p-0 text-center text-[24px] font-normal text-black">
        Zet je bedrijf over naar {appName}
      </Heading>
      <Text className="text-[14px] leading-6 text-black">Hallo,</Text>
      <Text className="text-[14px] leading-6 text-black">
        {advisorName}, je adviseur in NMI Portal, vraagt je om {farm} over te zetten naar {appName}.
        Je neemt dan je percelen, bemestingen en bodemanalyses uit NMI Portal mee, zodat je verder
        kunt waar je gebleven was. De gewassen komen uit de BRP.
      </Text>
      <Section className="mt-8 mb-2 text-center">
        <Button
          href={importUrl}
          className="bg-primary border-primary mx-6 min-w-37.5 rounded border-2 border-solid px-5 py-3 text-[14px] font-semibold text-white no-underline"
        >
          Bedrijf importeren
        </Button>
      </Section>
      <Text className="text-[14px] leading-6 text-black">
        Heb je nog geen account? Maak er dan een aan met dit e-mailadres: <b>{targetEmail}</b>.
        Alleen met dit adres vindt {appName} je bedrijf in NMI Portal.
      </Text>
      <Text className="text-[14px] leading-6 text-black">
        Na het importeren kun je {advisorName} toegang geven tot je bedrijf, zodat je adviseur kan
        meekijken.
      </Text>
      <Text className="text-[14px] leading-6 text-black">
        Wil je niet overstappen, dan kun je deze e-mail negeren.
      </Text>
    </BaseEmailLayout>
  )
}
