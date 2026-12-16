import { getFarm, identifyPrincipal, isAllowedToShareFarm } from "@nmi-agro/fdm-core"
import { TriangleAlert } from "lucide-react"
import { useId, useState } from "react"
import {
  data,
  type MetaFunction,
  NavLink,
  redirect,
  useActionData,
  useNavigation,
  useSubmit,
} from "react-router"
import { dataWithWarning, redirectWithSuccess } from "remix-toast"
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
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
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

/** What each role may do with the farm, for the explanation of the BodemUp option. */
const ROLE_RIGHTS: Record<FarmRole, string> = {
  owner: "kan de gegevens van uw bedrijf inzien, wijzigen en delen",
  advisor: "kan de gegevens van uw bedrijf inzien en wijzigen",
  researcher: "kan de gegevens van uw bedrijf inzien, maar niet wijzigen",
}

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
    const { b_id_farm } = params
    const { principal_id } = await getSession(request)
    const [farm, canShare, bodemUpRole] = await Promise.all([
      getFarm(fdm, principal_id, b_id_farm),
      isAllowedToShareFarm(fdm, principal_id, b_id_farm),
      getBodemUpRole(),
    ])
    return { b_id_farm, b_name_farm: farm.b_name_farm, canShare, bodemUpRole }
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
    .max(50),
  bodemup: z.boolean(),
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

/** Why an invitation failed, in Dutch, from the error that `inviteToFarm` threw. */
function invitationFailureReason(error: unknown) {
  if (containsErrorMessage(error, "already a member")) {
    return "Heeft al toegang tot het bedrijf."
  }
  if (containsErrorMessage(error, "Rate limit exceeded")) {
    return "U heeft in het afgelopen uur te veel uitnodigingen verstuurd. Nodig later opnieuw uit."
  }
  if (containsErrorMessage(error, "too many pending invitations")) {
    return "Heeft te veel openstaande uitnodigingen. Nodig later opnieuw uit."
  }
  const errorId = reportError(error, { page: "farm/create/import-advisors" })
  return `Er ging iets mis (foutcode ${errorId}).`
}

/** An invitation that was not sent, with the reason. */
interface FailedInvitation {
  target: string
  reason: string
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
      return redirect(`/farm/${b_id_farm}`)
    }
    if (intent !== "invite") {
      throw data("Ongeldige actie", { status: 400 })
    }

    const parsed = InviteSchema.safeParse({
      invitations: parseJson(formData.get("invitations")),
      bodemup: formData.get("bodemup") === "true",
      suggested,
    })
    if (!parsed.success) {
      throw data("Ongeldige uitnodigingen", { status: 400 })
    }
    if (!(await isAllowedToShareFarm(fdm, session.principal_id, b_id_farm))) {
      throw data("U mag dit bedrijf niet delen.", { status: 403 })
    }

    const targets: { target: string; label: string; role: FarmRole }[] =
      parsed.data.invitations.map(({ email, role }) => ({ target: email, label: email, role }))
    // Only when the page could offer it, with the role it showed
    const bodemUpRole = parsed.data.bodemup ? await getBodemUpRole() : null
    const bodemup = bodemUpRole !== null
    if (bodemUpRole) {
      targets.push({ target: BODEMUP_SLUG, label: "BodemUp", role: bodemUpRole })
    }

    // One after the other, so the order of the emails and of a rate limit is predictable
    const failed: FailedInvitation[] = []
    for (const { target, label, role } of targets) {
      try {
        const outcome = await inviteToFarm(
          session.principal_id,
          session.userName,
          b_id_farm,
          target,
          role,
        )
        if (outcome === "inactive_recipient") {
          failed.push({ target: label, reason: "Dit e-mailadres kan geen e-mail ontvangen." })
        }
      } catch (error) {
        failed.push({ target: label, reason: invitationFailureReason(error) })
      }
    }

    const invited = targets.length - failed.length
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
          invited === 1 ? "De uitnodiging is verstuurd." : `${invited} uitnodigingen verstuurd.`,
      })
    }
    return dataWithWarning(
      { failed },
      invited > 0
        ? `${invited} van de ${targets.length} uitnodigingen verstuurd.`
        : "Er zijn geen uitnodigingen verstuurd.",
    )
  } catch (error) {
    return handleActionError(error)
  }
}

/**
 * Last step of the NMI Portal import: the user invites the advisors of the farm in NMI Portal,
 * each with a role, and, when they take or took part in the BodemUp project, gives BodemUp access
 * with its default role. The advisors come from the import and are kept in sessionStorage until the user
 * invites them or skips the step.
 */
export default function PortalImportAdvisorsPage({ loaderData }: Route.ComponentProps) {
  const { b_id_farm, b_name_farm, canShare, bodemUpRole } = loaderData
  const actionData = useActionData<typeof action>()
  const hasHydrated = usePortalImportStoreHydrated()
  const invitations = usePortalImportSummaryStore(
    (state) => state.invitations[b_id_farm] ?? NO_INVITATIONS,
  )
  const failed =
    actionData && typeof actionData === "object" && "failed" in actionData
      ? (actionData.failed as FailedInvitation[])
      : undefined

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
            {failed ? (
              <FailedInvitations b_id_farm={b_id_farm} failed={failed} />
            ) : !canShare ? (
              <NoSharePermission b_id_farm={b_id_farm} />
            ) : hasHydrated ? (
              <AdvisorsForm
                b_id_farm={b_id_farm}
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

/** The same empty value on every render, so the store selector stays stable. */
const NO_INVITATIONS: PortalImportInvitation[] = []

function AdvisorsForm({
  b_id_farm,
  invitations,
  bodemUpRole,
}: {
  b_id_farm: string
  invitations: PortalImportInvitation[]
  /** The role BodemUp gets; `null` hides the option. */
  bodemUpRole: FarmRole | null
}) {
  const submit = useSubmit()
  const navigation = useNavigation()
  const clearInvitations = usePortalImportSummaryStore((state) => state.clearInvitations)
  const bodemUpId = useId()

  // Every advisor is selected, with the role they had in NMI Portal
  const [selected, setSelected] = useState(() => new Set(invitations.map(({ email }) => email)))
  const [roles, setRoles] = useState<Record<string, FarmRole>>(() =>
    Object.fromEntries(invitations.map(({ email, role }) => [email, role])),
  )
  const [bodemUp, setBodemUp] = useState(false)

  const submittedIntent = navigation.formData?.get("intent")
  const isSubmitting = navigation.state === "submitting"
  const count = selected.size + (bodemUp ? 1 : 0)

  // The advisors are personal data: once the user invited them or skipped the step, they are
  // removed from sessionStorage, also when some invitations failed (the page lists those).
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
      formData.set("bodemup", String(bodemUp))
    }
    await submit(formData, { method: "POST" })
    clearInvitations(b_id_farm)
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
            <p className="text-muted-foreground text-sm">
              {invitations.length > 0
                ? "Wie nog geen account heeft, krijgt een e-mail om er een aan te maken."
                : "In NMI Portal waren geen adviseurs aan uw bedrijf gekoppeld."}
            </p>
          </div>
          {invitations.length > 0 && (
            <ul className="divide-y rounded-lg border">
              {invitations.map(({ email }) => (
                <li key={email} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <Checkbox
                      checked={selected.has(email)}
                      onCheckedChange={(checked) => toggle(email, checked === true)}
                    />
                    <span className="min-w-0 text-sm font-medium break-all">{email}</span>
                  </label>
                  <Select
                    value={roles[email]}
                    items={FARM_ROLES}
                    onValueChange={(value) =>
                      setRoles({ ...roles, [email]: RoleSchema.parse(value) })
                    }
                    disabled={!selected.has(email)}
                  >
                    <SelectTrigger aria-label={`Rol voor ${email}`} className="w-full sm:w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <FarmRoleSelectItems acceptedRoles={null} principalName={null} />
                    </SelectContent>
                  </Select>
                </li>
              ))}
            </ul>
          )}
        </section>

        {bodemUpRole && (
          <section aria-labelledby="bodemup-heading" className="space-y-3">
            <h3 id="bodemup-heading" className="text-lg font-semibold">
              Project BodemUp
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
                  {`Verplicht als u nu of eerder meedoet aan het project BodemUp. BodemUp ${ROLE_RIGHTS[bodemUpRole]}.`}
                </span>
              </span>
            </label>
          </section>
        )}

        <div className="space-y-4 border-t pt-6">
          <p className="text-muted-foreground text-sm">
            Later meer mensen uitnodigen kan bij Toegang in de instellingen van uw bedrijf.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">
              {isSubmitting && submittedIntent !== "skip" && (
                <Spinner aria-hidden="true" role="presentation" />
              )}
              <span key={count > 0 ? "invite" : "finish"}>
                {count > 0 ? "Uitnodigen en afronden" : "Afronden"}
              </span>
            </Button>
            {count > 0 && (
              <Button type="button" variant="ghost" onClick={() => void send("skip")}>
                Overslaan
              </Button>
            )}
          </div>
        </div>
      </fieldset>
    </form>
  )
}

/** The invitations that were not sent, with the reason, and the way on to the farm. */
function FailedInvitations({
  b_id_farm,
  failed,
}: {
  b_id_farm: string
  failed: FailedInvitation[]
}) {
  return (
    <div className="space-y-6">
      <Alert>
        <TriangleAlert aria-hidden="true" className="size-4" />
        <AlertTitle>Niet iedereen is uitgenodigd</AlertTitle>
        <AlertDescription>
          <ul className="mt-2 space-y-2">
            {failed.map(({ target, reason }) => (
              <li key={target}>
                <span className="text-foreground font-medium break-all">{target}</span>
                <span>{`: ${reason}`}</span>
              </li>
            ))}
          </ul>
        </AlertDescription>
      </Alert>
      <div className="flex flex-wrap gap-2">
        <NavLink to={`/farm/${b_id_farm}`} className={buttonVariants({})}>
          Naar het bedrijf
        </NavLink>
        <NavLink
          to={`/farm/${b_id_farm}/settings/access`}
          className={buttonVariants({ variant: "outline" })}
        >
          Toegang beheren
        </NavLink>
      </div>
    </div>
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
