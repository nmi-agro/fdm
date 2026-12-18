import {
  checkPermission,
  getFarm,
  getGrazingIntentions,
  listDerogations,
  listOrganicCertifications,
  listPrincipalsForFarm,
} from "@nmi-agro/fdm-core"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { data, type LoaderFunctionArgs, type MetaFunction, useLoaderData } from "react-router"
import type { FarmSettingsHandle } from "~/components/blocks/farm-settings/page"
import { FarmSettingsRow, FarmSettingsSection } from "~/components/blocks/farm-settings/overview"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"

// Meta
export const handle: FarmSettingsHandle = {
  settingsPage: {
    title: "Instellingen",
    description: "De gegevens en kenmerken van het bedrijf, en wie er toegang heeft.",
  },
}

export const meta: MetaFunction = () => {
  return [
    { title: `Instellingen - Bedrijf | ${clientConfig.name}` },
    {
      name: "description",
      content: "Bekijk en bewerk de instellingen van uw bedrijf.",
    },
  ]
}

/**
 * Loads the current value of each farm setting for the settings overview. Reads only the
 * database, so the sidebar link can be prefetched.
 */
export async function loader({ request, params, url }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("invalid: b_id_farm", { status: 400, statusText: "invalid: b_id_farm" })
    }

    const session = await getSession(request)

    const [farm, organicCertifications, grazingIntentions, derogations, principals, canWrite] =
      await Promise.all([
        getFarm(fdm, session.principal_id, b_id_farm),
        listOrganicCertifications(fdm, session.principal_id, b_id_farm),
        getGrazingIntentions(fdm, session.principal_id, b_id_farm),
        listDerogations(fdm, session.principal_id, b_id_farm),
        listPrincipalsForFarm(fdm, session.principal_id, b_id_farm),
        checkPermission(fdm, "farm", "write", b_id_farm, session.principal_id, url.pathname, false),
      ])

    // The grazing intention of the current year: the setting that counts for the norms now
    const currentYear = new Date().getFullYear()
    const grazingThisYear = grazingIntentions.find(
      (intention) => intention.b_grazing_intention_year === currentYear,
    )

    // Show the certificate that is valid now; without one, the one that runs longest (an upcoming
    // or the last expired one). A certificate without an expiry date is open-ended, as on the
    // dashboard.
    const now = new Date()
    const expiresAt = (expires: Date | string | null | undefined) =>
      expires ? new Date(expires).getTime() : Number.POSITIVE_INFINITY
    const isValidNow = (certificate: (typeof organicCertifications)[number]) =>
      (!certificate.b_organic_issued || new Date(certificate.b_organic_issued) <= now) &&
      expiresAt(certificate.b_organic_expires) >= now.getTime()
    const certification =
      organicCertifications.find(isValidNow) ??
      organicCertifications
        .slice()
        .sort((a, b) => expiresAt(b.b_organic_expires) - expiresAt(a.b_organic_expires))[0]

    const activePrincipals = principals.filter((principal) => principal.status === "active")
    const pendingInvitations = principals.length - activePrincipals.length

    return {
      b_id_farm,
      canWrite: !!canWrite,
      farm: {
        b_name_farm: farm.b_name_farm,
        b_businessid_farm: farm.b_businessid_farm,
        b_address_farm: farm.b_address_farm,
        b_postalcode_farm: farm.b_postalcode_farm,
      },
      certification: certification
        ? {
            b_organic_issued: certification.b_organic_issued,
            b_organic_expires: certification.b_organic_expires,
            status:
              certification.b_organic_expires && new Date(certification.b_organic_expires) < now
                ? ("expired" as const)
                : certification.b_organic_issued && new Date(certification.b_organic_issued) > now
                  ? ("upcoming" as const)
                  : ("valid" as const),
          }
        : null,
      grazing: {
        year: currentYear,
        /** `null` when nothing is filled in for the year. */
        intention: grazingThisYear ? grazingThisYear.b_grazing_intention : null,
      },
      derogationYears: derogations
        .map((derogation) => derogation.b_derogation_year)
        .sort((a, b) => a - b),
      access: {
        names: activePrincipals.map((principal) => principal.displayUserName ?? principal.username),
        pendingInvitations,
      },
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

const listFormat = new Intl.ListFormat("nl", { type: "conjunction" })

/** The certificate as one line; without an expiry date it runs open-ended. */
function certificationLabel(
  certification: Awaited<ReturnType<typeof loader>>["certification"],
): string {
  if (!certification) return "Geen bio-certificaat"
  const date = (value: Date | string) => format(new Date(value), "d MMMM yyyy", { locale: nl })
  const { status, b_organic_issued, b_organic_expires } = certification
  if (status === "expired" && b_organic_expires) return `Verlopen op ${date(b_organic_expires)}`
  if (status === "upcoming" && b_organic_issued) return `Biologisch vanaf ${date(b_organic_issued)}`
  return b_organic_expires ? `Biologisch, geldig tot ${date(b_organic_expires)}` : "Biologisch"
}

/** Names the first few people and organizations with access, and how many more there are. */
function formatAccess(names: string[]) {
  if (names.length === 0) return "Nog niemand anders heeft toegang."
  const shown = names.slice(0, 3)
  const rest = names.length - shown.length
  if (rest > 0) return `${shown.join(", ")} en ${rest} ${rest === 1 ? "ander" : "anderen"}`
  return listFormat.format(shown)
}

/**
 * The settings overview: the current value of every farm setting, grouped by what it is for,
 * with a link to the page where it is changed.
 */
export default function FarmSettingsOverview() {
  const loaderData = useLoaderData<typeof loader>()
  const base = `/farm/${loaderData.b_id_farm}/settings`
  const actionLabel = loaderData.canWrite ? "Wijzigen" : "Bekijken"
  const { farm, certification, grazing, derogationYears, access } = loaderData

  const farmDetails = [
    farm.b_businessid_farm ? `KvK ${farm.b_businessid_farm}` : "Nog geen KvK-nummer",
    [farm.b_address_farm, farm.b_postalcode_farm].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join(" · ")

  const certificateText = certificationLabel(certification)
  const grazingText = `Beweiding in ${grazing.year}: ${grazing.intention === null ? "niet ingevuld" : grazing.intention ? "ja" : "nee"}`
  const accessText = formatAccess(access.names)
  const invitationsText =
    access.pendingInvitations === 1
      ? "1 openstaande uitnodiging"
      : `${access.pendingInvitations} openstaande uitnodigingen`
  const derogationText =
    derogationYears.length > 0
      ? `Derogatie in ${listFormat.format(derogationYears.map(String))}`
      : "Geen derogatie vastgelegd"

  // Values are keyed by their text, and the whole overview by farm, so a translated text is
  // replaced instead of patched when the value or the farm changes
  return (
    <div key={loaderData.b_id_farm} className="space-y-8">
      <FarmSettingsSection id="bedrijf" title="Bedrijf">
        <FarmSettingsRow
          to={`${base}/properties`}
          title="Gegevens"
          value={
            <>
              <span key={farm.b_name_farm} className="text-foreground block">
                {farm.b_name_farm}
              </span>
              <span key={farmDetails} className="block">
                {farmDetails}
              </span>
            </>
          }
          actionLabel={actionLabel}
        />
      </FarmSettingsSection>

      <FarmSettingsSection
        id="kenmerken"
        title="Kenmerken die de normen bepalen"
        description="Deze kenmerken bepalen mee hoeveel u mag bemesten."
      >
        <FarmSettingsRow
          to={`${base}/organic-certification`}
          title="Bio-certificaat"
          value={<span key={certificateText}>{certificateText}</span>}
          actionLabel={actionLabel}
        />
        <FarmSettingsRow
          to={`${base}/grazing-intention`}
          title="Beweiding"
          value={<span key={grazingText}>{grazingText}</span>}
          actionLabel={actionLabel}
        />
      </FarmSettingsSection>

      <FarmSettingsSection id="samenwerken" title="Samenwerken">
        <FarmSettingsRow
          to={`${base}/access`}
          title="Toegang"
          value={
            <>
              <span key={accessText} className="block">
                {accessText}
              </span>
              {access.pendingInvitations > 0 ? (
                <span key={invitationsText} className="block">
                  {invitationsText}
                </span>
              ) : null}
            </>
          }
          actionLabel={actionLabel}
        />
      </FarmSettingsSection>

      <FarmSettingsSection
        id="eerdere-jaren"
        title="Eerdere jaren"
        description="Instellingen die alleen gelden voor jaren die voorbij zijn."
      >
        <FarmSettingsRow
          to={`${base}/derogation`}
          title="Derogatie"
          badge="t/m 2025"
          value={<span key={derogationText}>{derogationText}</span>}
          actionLabel={actionLabel}
        />
      </FarmSettingsSection>

      {loaderData.canWrite ? (
        <FarmSettingsSection id="gevarenzone" title="Gevarenzone">
          <FarmSettingsRow
            to={`${base}/delete`}
            title="Bedrijf verwijderen"
            value="Verwijdert het bedrijf met alle percelen en gegevens. Dit kunt u niet ongedaan maken."
            actionLabel="Verwijderen"
            destructive
          />
        </FarmSettingsSection>
      ) : null}
    </div>
  )
}
