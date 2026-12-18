import { getFarm, identifyPrincipal, isAllowedToShareFarm } from "@nmi-agro/fdm-core"
import { cn } from "cn"
import { TriangleAlert } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import {
  data,
  Link,
  type MetaFunction,
  NavLink,
  useActionData,
  useLocation,
  useNavigation,
  useSubmit,
} from "react-router"
import { redirectWithSuccess } from "remix-toast"
import isEmail from "validator/lib/isEmail"
import { z } from "zod"
import type { PortalImportInvitation } from "~/components/blocks/portal-import/run-import"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { FARM_ROLES, FarmRoleSelectItems } from "~/components/blocks/access/farm-role-select-items"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarmCreate } from "~/components/blocks/header/create-farm"
import { PortalImportWizardSteps } from "~/components/blocks/portal-import/wizard-steps"
import { PageContainer } from "~/components/custom/page-container"
import { Button, buttonVariants } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Select, SelectContent, SelectTrigger, SelectValue } from "~/components/ui/select"
import { Spinner } from "~/components/ui/spinner"
import { captureEvent } from "~/lib/analytics.server"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import {
  containsErrorMessage,
  handleActionError,
  handleLoaderError,
  reportError,
} from "~/lib/error"
import { type FarmRole, inviteToFarm } from "~/lib/farm-invitation.server"
import { fdm } from "~/lib/fdm.server"
import {
  usePortalImportStoreHydrated,
  usePortalImportSummaryStore,
} from "~/store/portal-import-summary"
import type { Route } from "./+types/farm.create.$b_id_farm.$calendar.import-advisors"

export const handle: HelpHandle = { help: "nmi-portal" }

export const meta: MetaFunction = () => {
  return [
    { title: `Adviseurs uitnodigen - Importeren uit NMI Portal | ${clientConfig.name}` },
    {
      name: "description",
      content: "Nodig de adviseurs van uw bedrijf in NMI Portal uit voor uw nieuwe bedrijf.",
    },
  ]
}

/** Slug of the organization of the BodemUp project, which participants give access to their farm. */
const BODEMUP_SLUG = "bodemup"

/** What each role may do with the farm, shown with each advisor and the BodemUp option. */
const ROLE_RIGHTS: Record<FarmRole, string> = {
  owner: "Kan de gegevens van uw bedrijf inzien, wijzigen en delen.",
  advisor: "Kan de gegevens van uw bedrijf inzien en wijzigen.",
  researcher: "Kan de gegevens van uw bedrijf inzien, maar niet wijzigen.",
}

/** The most advisors that can be invited at once. */
const MAX_INVITATIONS = 50

/**
 * The role BodemUp gets on a farm: the default farm role of the organization, or researcher when
 * it has none and accepts that role. `null` when the organization doesn't exist or has neither.
 */
async function getBodemUpRole(): Promise<FarmRole | null> {
  const bodemup = await identifyPrincipal(fdm, BODEMUP_SLUG)
  if (bodemup?.type !== "organization") return null
  if (bodemup.defaultFarmRole) return bodemup.defaultFarmRole
  return bodemup.acceptedFarmRoles.includes("researcher") ? "researcher" : null
}

/**
 * Loads whether the user may share the farm, and the role that the BodemUp organization gets.
 * Without the organization, as in a test environment, the option is not shown.
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const { b_id_farm, calendar } = params
    const { principal_id } = await getSession(request)
    const [farm, canShare, bodemUpRole] = await Promise.all([
      getFarm(fdm, principal_id, b_id_farm),
      isAllowedToShareFarm(fdm, principal_id, b_id_farm),
      getBodemUpRole(),
    ])
    return { b_id_farm, calendar, b_name_farm: farm.b_name_farm, canShare, bodemUpRole }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

const RoleSchema = z.enum(["owner", "advisor", "researcher"])

const InviteSchema = z.object({
  invitations: z
    .array(
      z.object({
        email: z.string().trim().toLowerCase().refine(isEmail),
        role: RoleSchema,
      }),
    )
    .max(MAX_INVITATIONS),
  /** The role for BodemUp that the page showed when the user chose it; `null` when not chosen. */
  bodemup: RoleSchema.nullable(),
  suggested: z.number().int().min(0),
})

/** The JSON in a form value, or `undefined` when it is missing or not JSON. */
function parseJson(value: FormDataEntryValue | null): unknown {
  if (typeof value !== "string") return undefined
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

/**
 * Why an invitation failed, in Dutch, from the error that `inviteToFarm` threw, and when inviting
 * again can work (see {@link FailedInvitation}).
 */
function invitationFailure(error: unknown): Pick<FailedInvitation, "reason" | "retry"> {
  if (containsErrorMessage(error, "already a member")) {
    return { reason: "Heeft al toegang tot het bedrijf.", retry: null }
  }
  if (containsErrorMessage(error, "Rate limit exceeded")) {
    return {
      reason:
        "U heeft in het afgelopen uur te veel uitnodigingen verstuurd. Probeer het over een uur opnieuw.",
      retry: "later",
    }
  }
  if (containsErrorMessage(error, "too many pending invitations")) {
    return {
      reason: "Heeft te veel openstaande uitnodigingen. Probeer het over een paar dagen opnieuw.",
      retry: "later",
    }
  }
  const errorId = reportInvitationError(error)
  return { reason: `Er ging iets mis (foutcode ${errorId}).`, retry: "now" }
}

/**
 * Reports an unexpected invitation error with only the messages of the error and its causes,
 * without email addresses: the errors of fdm-core carry the invited address in their context.
 */
function reportInvitationError(error: unknown) {
  const messages: string[] = []
  for (let cause: unknown = error; cause instanceof Error; cause = cause.cause) {
    messages.push(cause.message)
  }
  const message = messages.join(" <- ").replace(/[^\s@<>]+@[^\s@<>]+/g, "[e-mailadres]")
  return reportError(new Error(`Invitation failed: ${message}`), {
    page: "farm/create/import-advisors",
    operation: "inviteToFarm",
  })
}

/** An invitation that was not sent, or whose email was not sent, with the reason. */
interface FailedInvitation {
  target: string
  reason: string
  /** The role the user chose, for an advisor. */
  role?: FarmRole
  /** Whether the invitation exists and only its email could not be sent. */
  pending: boolean
  /**
   * When inviting again can work: `now`, `later` (after a limit, so the page offers no retry yet)
   * or `null` (not by inviting again). Advisors with `now` or `later` are kept to try again.
   */
  retry: "now" | "later" | null
}

/** What the action returns when not every invitation went out. */
interface InvitationResult {
  failed: FailedInvitation[]
  /** The invitations that went out, and all that were chosen (BodemUp included). */
  invited: number
  total: number
}

/**
 * Invites the advisors the user selected and, when chosen, the BodemUp organization with its role,
 * one after the other. When all invitations are sent, the user goes to the farm; otherwise the
 * page lists the ones that failed. Skipping goes to the farm without inviting anyone.
 *
 * Analytics get counts only, never the email addresses.
 */
export async function action({ request, params }: Route.ActionArgs) {
  try {
    const { b_id_farm } = params
    const session = await getSession(request)
    const formData = await request.formData()
    const intent = formData.get("intent")
    const suggested = Number(formData.get("suggested")) || 0

    if (intent === "skip") {
      captureEvent(session.principal_id, "portal_import_advisors_skipped", {
        b_id_farm,
        suggested,
      })
      return redirectWithSuccess(`/farm/${b_id_farm}`, { message: "Uw bedrijf staat klaar." })
    }
    if (intent !== "invite") {
      throw data("Ongeldige actie", { status: 400 })
    }

    const parsed = InviteSchema.safeParse({
      invitations: parseJson(formData.get("invitations")),
      bodemup: formData.get("bodemup") || null,
      suggested,
    })
    if (!parsed.success) {
      throw data("Ongeldige uitnodigingen", { status: 400 })
    }
    if (!(await isAllowedToShareFarm(fdm, session.principal_id, b_id_farm))) {
      throw data("U mag dit bedrijf niet delen.", { status: 403 })
    }

    const failed: FailedInvitation[] = []
    const targets: { target: string; label: string; role: FarmRole; isAdvisor: boolean }[] =
      parsed.data.invitations.map(({ email, role }) => ({
        target: email,
        label: email,
        role,
        isAdvisor: true,
      }))
    // Only with the role the page showed: when BodemUp's role changed since, or it can't get one
    // any more, nothing is sent, so a changed role never goes out without the user seeing it
    const bodemup = parsed.data.bodemup !== null
    if (parsed.data.bodemup !== null) {
      const currentRole = await getBodemUpRole()
      if (currentRole === parsed.data.bodemup) {
        targets.push({
          target: BODEMUP_SLUG,
          label: "BodemUp",
          role: parsed.data.bodemup,
          isAdvisor: false,
        })
      } else {
        const roleLabel = FARM_ROLES.find((option) => option.value === currentRole)?.label
        failed.push({
          target: "BodemUp",
          reason: roleLabel
            ? `BodemUp krijgt inmiddels de rol ${roleLabel.toLowerCase()}, niet de rol die hier stond. Daarom is BodemUp niet uitgenodigd. Wilt u BodemUp toch toegang geven, doe dat dan bij Toegang beheren.`
            : "BodemUp kan op dit moment geen toegang tot bedrijven krijgen. Daarom is BodemUp niet uitgenodigd.",
          pending: false,
          retry: null,
        })
      }
    }

    // One after the other, so the order of the emails and of a rate limit is predictable
    for (const { target, label, role, isAdvisor } of targets) {
      const advisorRole = isAdvisor ? { role } : {}
      try {
        const outcome = await inviteToFarm(
          session.principal_id,
          session.userName,
          b_id_farm,
          target,
          role,
        )
        if (outcome === "inactive_recipient") {
          failed.push({
            target: label,
            reason: "Dit e-mailadres kan geen e-mail ontvangen.",
            pending: false,
            retry: null,
          })
        } else if (outcome === "email_failed") {
          // The invitation is pending; inviting again sends the email again
          failed.push({
            target: label,
            reason: "De e-mail met de uitnodiging kon niet worden verstuurd.",
            ...advisorRole,
            pending: true,
            retry: isAdvisor ? "now" : null,
          })
        }
      } catch (error) {
        const { reason, retry } = invitationFailure(error)
        failed.push({
          target: label,
          reason,
          ...advisorRole,
          pending: false,
          retry: isAdvisor ? retry : null,
        })
      }
    }

    const total = parsed.data.invitations.length + (bodemup ? 1 : 0)
    const invited = total - failed.length
    captureEvent(session.principal_id, "portal_import_advisors_invited", {
      b_id_farm,
      suggested: parsed.data.suggested,
      selected: parsed.data.invitations.length,
      bodemup,
      invited,
      failed: failed.length,
    })

    if (failed.length === 0) {
      return redirectWithSuccess(`/farm/${b_id_farm}`, {
        message:
          invited === 1
            ? "Uw bedrijf staat klaar. De uitnodiging is verstuurd."
            : `Uw bedrijf staat klaar. ${invited} uitnodigingen verstuurd.`,
      })
    }
    // No toast: the page itself shows the outcome, and moves the focus to it
    return { failed, invited, total } satisfies InvitationResult
  } catch (error) {
    return handleActionError(error)
  }
}

/**
 * Last step of the NMI Portal import: the user invites the advisors of the farm in NMI Portal,
 * each with a role, and, when they take or took part in the BodemUp project, gives BodemUp access
 * with its default role. The advisors come from the import and are kept in sessionStorage until the
 * user invited them or skipped the step. The export service doesn't export a farm again once it was
 * imported, so in another tab or browser the list is no longer there; the page then says so and
 * points to the access settings of the farm.
 */
export default function PortalImportAdvisorsPage({ loaderData }: Route.ComponentProps) {
  const { b_id_farm, b_name_farm, calendar, canShare, bodemUpRole } = loaderData
  const actionData = useActionData<typeof action>()
  const hasHydrated = usePortalImportStoreHydrated()
  // `undefined` when this browser tab doesn't know the advisors (any more), `[]` when there were none
  const invitations = usePortalImportSummaryStore((state) => state.invitations[b_id_farm])
  const keepInvitations = usePortalImportSummaryStore((state) => state.keepInvitations)
  const result =
    actionData && typeof actionData === "object" && "failed" in actionData
      ? (actionData as InvitationResult)
      : undefined
  const pagePath = `/farm/create/${b_id_farm}/${calendar}/import-advisors`

  // The advisors are personal data: once the invitations went out, only the advisors whose
  // invitation can be tried again stay in sessionStorage, with the role the user chose
  useEffect(() => {
    if (!result) return
    keepInvitations(
      b_id_farm,
      result.failed.flatMap(({ target, role, retry }) =>
        retry && role ? [{ email: target, role }] : [],
      ),
    )
  }, [b_id_farm, keepInvitations, result])

  return (
    <PageContainer>
      <Header action={undefined} help="nmi-portal">
        <HeaderFarmCreate b_name_farm={b_name_farm} />
      </Header>
      <div className="flex-1 overflow-y-auto">
        <FarmTitle
          title="Adviseurs uitnodigen"
          description={`Geef de adviseurs die in NMI Portal aan uw bedrijf gekoppeld waren toegang tot uw bedrijf in ${clientConfig.name}.`}
        >
          <PortalImportWizardSteps current="advisors" />
        </FarmTitle>
        <div className="p-4 pb-8 md:px-8">
          <div className="max-w-3xl">
            {result ? (
              <FailedInvitations b_id_farm={b_id_farm} result={result} retryPath={pagePath} />
            ) : !canShare ? (
              <NoSharePermission b_id_farm={b_id_farm} />
            ) : hasHydrated ? (
              <AdvisorsForm
                b_id_farm={b_id_farm}
                overviewPath={`/farm/create/${b_id_farm}/${calendar}/import-overview`}
                invitations={invitations}
                bodemUpRole={bodemUpRole}
              />
            ) : (
              <Spinner aria-label="Adviseurs laden" className="motion-reduce:animate-none" />
            )}
          </div>
        </div>
      </div>
    </PageContainer>
  )
}

/** The same empty value on every render. */
const NO_INVITATIONS: PortalImportInvitation[] = []

function AdvisorsForm({
  b_id_farm,
  overviewPath,
  invitations: storedInvitations,
  bodemUpRole,
}: {
  b_id_farm: string
  /** The previous step, for the way back. */
  overviewPath: string
  /** The advisors to invite; `undefined` when this browser tab doesn't know them. */
  invitations: PortalImportInvitation[] | undefined
  /** The role BodemUp gets; `null` hides the option. */
  bodemUpRole: FarmRole | null
}) {
  const submit = useSubmit()
  const navigation = useNavigation()
  const location = useLocation()
  const keepInvitations = usePortalImportSummaryStore((state) => state.keepInvitations)
  const bodemUpId = useId()
  const capNoteId = useId()
  const invitations = storedInvitations ?? NO_INVITATIONS
  // Opened again from the list of failed invitations, with only those advisors
  const isRetry = (location.state as { retry?: boolean } | null)?.retry === true

  // The advisors are selected, up to the most that can be invited at once, each with the role from
  // the import (or the one the user chose before an invitation failed)
  const [selected, setSelected] = useState(
    () => new Set(invitations.slice(0, MAX_INVITATIONS).map(({ email }) => email)),
  )
  const [roles, setRoles] = useState<Record<string, FarmRole>>(() =>
    Object.fromEntries(invitations.map(({ email, role }) => [email, role])),
  )
  const [bodemUp, setBodemUp] = useState(false)

  const submittedIntent = navigation.formData?.get("intent")
  const isSubmitting = navigation.state === "submitting"
  const count = selected.size + (bodemUp ? 1 : 0)
  const isFull = selected.size >= MAX_INVITATIONS

  // The advisors are personal data: once the user skipped the step, or the invitations went out and
  // the action moved on to the farm, they are removed from sessionStorage. When the action failed,
  // the user stays here with the list and can try again.
  const send = async (intent: "invite" | "skip") => {
    const formData = new FormData()
    formData.set("intent", intent)
    formData.set("suggested", String(invitations.length))
    if (intent === "invite") {
      formData.set(
        "invitations",
        JSON.stringify(
          invitations
            .filter(({ email }) => selected.has(email))
            .map(({ email }) => ({ email, role: roles[email] })),
        ),
      )
      // The role shown, so a role that changed since is not used without the user seeing it
      formData.set("bodemup", bodemUp && bodemUpRole ? bodemUpRole : "")
    }
    await submit(formData, { method: "POST" })
    if (intent === "skip" || window.location.pathname !== location.pathname) {
      keepInvitations(b_id_farm, [])
    }
  }

  const toggle = (email: string, checked: boolean) => {
    const next = new Set(selected)
    if (checked) next.add(email)
    else next.delete(email)
    setSelected(next)
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void send(count > 0 ? "invite" : "skip")
      }}
      className="space-y-8"
    >
      <fieldset disabled={isSubmitting} className="space-y-8">
        <section aria-labelledby="advisors-heading" className="space-y-3">
          <div className="space-y-1">
            <h3 id="advisors-heading" className="text-lg font-semibold">
              Adviseurs uit NMI Portal
            </h3>
            <p
              key={
                storedInvitations === undefined
                  ? "unknown"
                  : invitations.length > 0
                    ? "list"
                    : "none"
              }
              className="text-muted-foreground text-sm"
            >
              {storedInvitations === undefined
                ? "De adviseurs uit NMI Portal zijn alleen direct na het importeren te zien, in hetzelfde browsertabblad. Nodig ze uit bij Toegang in de instellingen van uw bedrijf."
                : invitations.length > 0
                  ? "Ze krijgen een e-mail met de uitnodiging. Wie nog geen account heeft, kan er daarmee een aanmaken."
                  : "In NMI Portal waren geen adviseurs aan uw bedrijf gekoppeld."}
            </p>
            {isRetry && invitations.length > 0 && (
              <p className="text-muted-foreground text-sm">
                Deze adviseurs zijn de vorige keer niet uitgenodigd of hebben de e-mail niet
                gekregen. Ze staan klaar met de rol die u koos.
              </p>
            )}
          </div>
          {invitations.length > 0 && (
            <ul className="divide-y rounded-lg border">
              {invitations.map(({ email }) => {
                const isLocked = isFull && !selected.has(email)
                return (
                  <li key={email} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 has-[:disabled]:cursor-not-allowed sm:min-h-9">
                      <Checkbox
                        checked={selected.has(email)}
                        onCheckedChange={(checked) => toggle(email, checked === true)}
                        disabled={isLocked}
                        aria-describedby={isLocked ? capNoteId : undefined}
                      />
                      <span className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">
                        {email}
                      </span>
                    </label>
                    <div className="space-y-1 sm:w-56">
                      <Select
                        value={roles[email]}
                        items={FARM_ROLES}
                        onValueChange={(value) =>
                          setRoles({ ...roles, [email]: RoleSchema.parse(value) })
                        }
                        disabled={!selected.has(email)}
                      >
                        <SelectTrigger aria-label={`Rol voor ${email}`} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <FarmRoleSelectItems acceptedRoles={null} principalName={null} />
                        </SelectContent>
                      </Select>
                      <p
                        key={roles[email]}
                        aria-hidden={!selected.has(email)}
                        className={cn(
                          "text-muted-foreground h-8 text-xs",
                          !selected.has(email) && "invisible",
                        )}
                      >
                        {ROLE_RIGHTS[roles[email]]}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {/* Only with enough advisors to reach the limit; announced when it is reached */}
          {invitations.length >= MAX_INVITATIONS && (
            <p id={capNoteId} aria-live="polite" className="flex items-start gap-2 text-sm">
              {isFull && (
                <>
                  <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {`U heeft ${MAX_INVITATIONS} adviseurs aangevinkt, het maximum per keer. Vink een adviseur uit om een ander te kiezen.`}
                  </span>
                </>
              )}
            </p>
          )}
          {storedInvitations === undefined && (
            <NavLink
              to={`/farm/${b_id_farm}/settings/access`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Naar Toegang
            </NavLink>
          )}
        </section>

        {bodemUpRole && (
          <section aria-labelledby="bodemup-heading" className="space-y-3">
            <h3 id="bodemup-heading" className="text-lg font-semibold">
              Doet u mee aan BodemUp?
            </h3>
            {/* The label wraps the checkbox, as in the list above, so the whole box toggles it */}
            <label className="hover:bg-accent/40 flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors">
              <Checkbox
                checked={bodemUp}
                onCheckedChange={(checked) => setBodemUp(checked === true)}
                aria-describedby={`${bodemUpId}-description`}
                className="mt-0.5"
              />
              <span className="space-y-1">
                <span className="block text-sm font-medium">
                  {`BodemUp toegang geven als ${FARM_ROLES.find((option) => option.value === bodemUpRole)?.label.toLowerCase()}`}
                </span>
                <span
                  id={`${bodemUpId}-description`}
                  className="text-muted-foreground block text-sm"
                >
                  {`Vink dit aan als u nu of eerder meedoet aan het project BodemUp: deelnemers geven BodemUp toegang tot hun bedrijf. ${ROLE_RIGHTS[bodemUpRole]}`}
                </span>
              </span>
            </label>
          </section>
        )}

        <div className="space-y-4 border-t pt-6">
          <p key={count > 0 ? "count" : "none"} className="text-muted-foreground text-sm">
            {count > 0
              ? `${count === 1 ? "Er gaat 1 uitnodiging" : `Er gaan ${count} uitnodigingen`} per e-mail de deur uit. Later meer mensen uitnodigen kan bij Toegang in de instellingen van uw bedrijf.`
              : "Later mensen uitnodigen kan bij Toegang in de instellingen van uw bedrijf."}
          </p>
          {/* Stacked at full width on a phone, in a row from sm up */}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Button type="submit" className="w-full sm:w-auto">
              {isSubmitting && submittedIntent !== "skip" && (
                <Spinner aria-hidden="true" role="presentation" />
              )}
              <span key={count > 0 ? "invite" : "finish"}>
                {count > 0 ? "Uitnodigen en voltooien" : "Voltooien"}
              </span>
            </Button>
            {count > 0 && (
              <Button
                type="button"
                variant="ghost"
                className="w-full sm:w-auto"
                onClick={() => void send("skip")}
              >
                {isSubmitting && submittedIntent === "skip" && (
                  <Spinner aria-hidden="true" role="presentation" />
                )}
                <span>Overslaan</span>
              </Button>
            )}
            <NavLink
              to={overviewPath}
              className={buttonVariants({ variant: "ghost", className: "w-full sm:w-auto" })}
            >
              Terug naar het overzicht
            </NavLink>
          </div>
        </div>
      </fieldset>
    </form>
  )
}

/**
 * The end of the import when not every invitation went out: the farm is ready, how many invitations
 * were sent, and per advisor what went wrong, in two groups: invited without an email, and not
 * invited. When some can be tried again now, the user can go back to the form with those advisors
 * and the roles they chose; leaving to the farm or the access settings removes them. The heading
 * gets the focus, so a screen reader reads the outcome once.
 */
function FailedInvitations({
  b_id_farm,
  result,
  retryPath,
}: {
  b_id_farm: string
  result: InvitationResult
  /** This step, to show the form again with the advisors that can be tried again. */
  retryPath: string
}) {
  const { failed, invited, total } = result
  const keepInvitations = usePortalImportSummaryStore((state) => state.keepInvitations)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => headingRef.current?.focus(), [])

  const unsent = failed.filter(({ pending }) => pending)
  const notInvited = failed.filter(({ pending }) => !pending)
  const retryNow = failed.filter(({ retry, role }) => retry === "now" && role).length
  const isKept = failed.some(({ retry, role }) => retry && role)
  const leave = () => keepInvitations(b_id_farm, [])
  const fullWidth = "w-full sm:w-auto"

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h3 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
          Uw bedrijf staat klaar
        </h3>
        <p key={invited > 0 ? "some" : "none"} className="text-muted-foreground text-sm">
          {invited > 0
            ? `${invited} van de ${total} uitnodigingen zijn verstuurd. Hieronder staat wat niet is gelukt.`
            : "Er zijn geen uitnodigingen verstuurd. Hieronder staat waarom."}
        </p>
      </div>

      {unsent.length > 0 && (
        <section aria-labelledby="unsent-heading" className="space-y-2">
          <h4 id="unsent-heading" className="text-sm font-medium">
            Uitgenodigd, maar de e-mail is niet verstuurd
          </h4>
          <p className="text-muted-foreground text-sm">
            De uitnodiging staat klaar, maar zonder e-mail weet de adviseur er niet van. Nodig
            opnieuw uit om de e-mail nog eens te sturen.
          </p>
          <FailedList rows={unsent} showReason={false} />
        </section>
      )}

      {notInvited.length > 0 && (
        <section aria-labelledby="not-invited-heading" className="space-y-2">
          <h4 id="not-invited-heading" className="text-sm font-medium">
            Niet uitgenodigd
          </h4>
          <FailedList rows={notInvited} showReason />
        </section>
      )}

      <div className="space-y-3">
        {isKept && (
          <p className="text-muted-foreground text-sm">
            Wie u opnieuw kunt uitnodigen, onthoudt deze pagina tot u verdergaat. Wilt u ze later
            uitnodigen, noteer dan hun e-mailadres.
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <NavLink
            to={`/farm/${b_id_farm}`}
            onClick={leave}
            className={buttonVariants({ className: fullWidth })}
          >
            Naar het bedrijf
          </NavLink>
          {retryNow > 0 && (
            <Link
              to={retryPath}
              state={{ retry: true }}
              className={buttonVariants({ variant: "outline", className: fullWidth })}
            >
              {`${retryNow} ${retryNow === 1 ? "adviseur" : "adviseurs"} opnieuw uitnodigen`}
            </Link>
          )}
          <NavLink
            to={`/farm/${b_id_farm}/settings/access`}
            onClick={leave}
            className={buttonVariants({
              variant: retryNow > 0 ? "ghost" : "outline",
              className: fullWidth,
            })}
          >
            Toegang beheren
          </NavLink>
        </div>
      </div>
    </div>
  )
}

/** The advisors of one group of failed invitations, with the reason when it differs per row. */
function FailedList({ rows, showReason }: { rows: FailedInvitation[]; showReason: boolean }) {
  return (
    <ul className="divide-y rounded-lg border">
      {rows.map(({ target, reason }) => (
        <li key={target} className="space-y-0.5 p-3">
          <p className="text-sm font-medium [overflow-wrap:anywhere]">{target}</p>
          {showReason && <p className="text-muted-foreground text-sm">{reason}</p>}
        </li>
      ))}
    </ul>
  )
}

/** For a user who may not share the farm: nothing to invite, only the way on. */
function NoSharePermission({ b_id_farm }: { b_id_farm: string }) {
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">
        U mag dit bedrijf niet delen. Vraag de eigenaar van het bedrijf om adviseurs uit te nodigen.
      </p>
      <NavLink to={`/farm/${b_id_farm}`} className={buttonVariants({})}>
        Naar het bedrijf
      </NavLink>
    </div>
  )
}
