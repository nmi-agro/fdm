import {
  buildApiKeyPermissions,
  getFarms,
  listFarmGroupsOfOrganizations,
  parseApiKeyScope,
  type ApiKeyScope,
} from "@nmi-agro/fdm-core"
import { BookOpenIcon, Bot, KeyIcon, PencilIcon, PlusIcon, TrashIcon } from "lucide-react"
import { useMemo, useState } from "react"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  NavLink,
  useFetcher,
  useLoaderData,
  useRevalidator,
  useSearchParams,
} from "react-router"
import { dataWithSuccess } from "remix-toast"
import { toast } from "sonner"
import z from "zod"
import type { HelpHandle } from "~/lib/manual/help-targets"
import {
  ApiKeyForm,
  ApiKeyFormSchema,
  scopeToFormValues,
} from "~/components/blocks/api-keys/api-key-form"
import {
  type ApiKeyScopeTargets,
  ApiKeyScopeSummary,
  resolveScopeTargets,
  type ScopeNames,
} from "~/components/blocks/api-keys/api-key-scope-summary"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { CopyButton } from "~/components/custom/copy-button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { useKeyedState } from "~/hooks/use-keyed-state"
import { authClient } from "~/lib/auth-client"
import { auth, getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { FormValidationError, handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { formText } from "~/lib/form"
import { getMcpEndpoint } from "~/lib/mcp-clients"

export const handle: HelpHandle = { help: "api-sleutels" }

/**
 * The farm groups of the user's organizations, named with their organization, as choices for the
 * scope of a key.
 */
async function getFarmGroupOptions(
  principal_id: string,
  organizations: { id: string; name: string }[],
) {
  const groups = await listFarmGroupsOfOrganizations(
    fdm,
    principal_id,
    organizations.map((org) => org.id),
  )
  return organizations.flatMap((org) =>
    (groups.get(org.id) ?? []).map((group) => ({
      id: group.b_id_group,
      name: `${group.b_name_group} (${org.name})`,
    })),
  )
}

/**
 * Reads the scope of a key. A stored scope that cannot be read grants nothing, as in the API, so
 * the key still shows and its scope can be set again.
 */
function readScope(key: Parameters<typeof parseApiKeyScope>[0]): ApiKeyScope {
  try {
    return parseApiKeyScope(key)
  } catch {
    return { write: false, resources: { farm_ids: [], farm_group_ids: [], organization_ids: [] } }
  }
}

/**
 * Reads the user's API keys with their scope, and the farms, farm groups and organizations a key
 * can be restricted to. The scope is parsed here, because fdm-core is not available in the browser.
 */
export async function loader({ request }: LoaderFunctionArgs) {
  try {
    const session = await getSession(request)
    const [keyList, farms, organizations] = await Promise.all([
      auth.api.listApiKeys({
        headers: request.headers,
        query: { sortBy: "createdAt", sortDirection: "desc" },
      }),
      getFarms(fdm, session.principal_id),
      auth.api.listOrganizations({ headers: request.headers }),
    ])

    const farmOptions = farms.map((farm) => ({
      id: farm.b_id_farm,
      name: farm.b_name_farm ?? farm.b_id_farm,
    }))
    const organizationOptions = organizations.map((org) => ({ id: org.id, name: org.name }))
    const farmGroupOptions = await getFarmGroupOptions(session.principal_id, organizationOptions)
    const names: ScopeNames = {
      farms: Object.fromEntries(farmOptions.map((f) => [f.id, f.name])),
      farm_groups: Object.fromEntries(farmGroupOptions.map((g) => [g.id, g.name])),
      organizations: Object.fromEntries(organizationOptions.map((o) => [o.id, o.name])),
    }

    const keys: ApiKey[] = keyList.apiKeys.map((key) => {
      const scope = readScope(key)
      return {
        id: key.id,
        name: key.name,
        start: key.start,
        prefix: key.prefix,
        enabled: key.enabled,
        createdAt: key.createdAt,
        expiresAt: key.expiresAt,
        lastRequest: key.lastRequest,
        scope,
        // The names of the farms, farm groups or organizations of the key, for the overview
        targets: resolveScopeTargets(scope, names),
      }
    })

    return {
      firstname: session.user.firstname ?? session.user.name,
      keys,
      farms: farmOptions,
      farmGroups: farmGroupOptions,
      organizations: organizationOptions,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

const ApiKeyActionSchema = z.discriminatedUnion("intent", [
  ApiKeyFormSchema.extend({ intent: z.literal("create") }),
  ApiKeyFormSchema.extend({ intent: z.literal("update"), keyId: z.string().min(1) }),
])

/** Reads a field that the form sends as a JSON array; anything else is left for the schema. */
function formJson(formData: FormData, name: string): unknown {
  const value = formText(formData, name, "[]")
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

/**
 * Reads the form of the create and edit dialogs, which `useRemixForm` sends without stringifying
 * text. The text fields are read as plain text, so a name such as "O'Brien" or "true" is kept as
 * typed; only the selections are JSON.
 */
async function readApiKeyForm(request: Request) {
  const formData = await request.formData()
  const parsed = ApiKeyActionSchema.safeParse({
    intent: formText(formData, "intent"),
    keyId: formText(formData, "keyId") || undefined,
    name: formText(formData, "name"),
    access: formText(formData, "access"),
    resources: formText(formData, "resources"),
    farm_ids: formJson(formData, "farm_ids"),
    farm_group_ids: formJson(formData, "farm_group_ids"),
    organization_ids: formJson(formData, "organization_ids"),
  })
  if (!parsed.success) {
    throw new FormValidationError(
      parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
    )
  }
  return parsed.data
}

/**
 * Creates an API key, or changes the name and scope of an existing one. better-auth only accepts
 * `permissions` from the server, so the key is written here without the request headers; on an
 * update better-auth still checks that the key belongs to the user. Only farms the user can read,
 * farm groups of the user's organizations and organizations the user is a member of can be chosen.
 */
export async function action({ request }: ActionFunctionArgs) {
  try {
    const session = await getSession(request)
    const values = await readApiKeyForm(request)

    const ids = [
      ...new Set(
        values.resources === "farms"
          ? values.farm_ids
          : values.resources === "farm_groups"
            ? values.farm_group_ids
            : values.organization_ids,
      ),
    ]
    if (values.resources !== "all") {
      const organizations = (await auth.api.listOrganizations({ headers: request.headers })).map(
        (org) => ({ id: org.id, name: org.name }),
      )
      const allowed =
        values.resources === "farms"
          ? (await getFarms(fdm, session.principal_id)).map((farm) => farm.b_id_farm)
          : values.resources === "farm_groups"
            ? (await getFarmGroupOptions(session.principal_id, organizations)).map((g) => g.id)
            : organizations.map((org) => org.id)
      if (ids.length === 0 || ids.some((id) => !allowed.includes(id))) {
        throw data("Ongeldige selectie van bedrijven, bedrijfsgroepen of organisaties", {
          status: 400,
        })
      }
    }

    const scope: ApiKeyScope = {
      write: values.access === "read_write",
      resources:
        values.resources === "all"
          ? null
          : {
              farm_ids: values.resources === "farms" ? ids : [],
              farm_group_ids: values.resources === "farm_groups" ? ids : [],
              organization_ids: values.resources === "organizations" ? ids : [],
            },
    }

    if (values.intent === "create") {
      const created = await auth.api.createApiKey({
        body: {
          userId: session.user.id,
          name: values.name,
          permissions: buildApiKeyPermissions(scope),
        },
      })

      // The raw key is returned once, to show it to the user; it is never stored in the app
      return dataWithSuccess({ key: created.key, scope }, { message: "API-sleutel aangemaakt." })
    }

    if (values.intent === "update") {
      // Reading the key with the request headers also checks that it belongs to the user
      const current = readScope(
        await auth.api.getApiKey({ query: { id: values.keyId }, headers: request.headers }),
      )
      const permissions = buildApiKeyPermissions(scope)
      const changed =
        JSON.stringify(permissions) !== JSON.stringify(buildApiKeyPermissions(current))

      await auth.api.updateApiKey({
        body: {
          keyId: values.keyId,
          userId: session.user.id,
          name: values.name,
          // Leave the permissions alone when only the name changes
          ...(changed ? { permissions } : {}),
        },
      })
      return dataWithSuccess({ updated: values.keyId }, { message: "API-sleutel bijgewerkt." })
    }

    throw data("Ongeldige actie", { status: 400 })
  } catch (error) {
    return handleActionError(error)
  }
}

// Meta
export const meta: MetaFunction = () => {
  return [
    { title: `API-sleutels - Instellingen | ${clientConfig.name}` },
    {
      name: "description",
      content: "Beheer je API-sleutels voor programmatische toegang.",
    },
  ]
}

/** A date in the overview of keys, such as "14 dec. 2026". */
function formatDate(date: Date | string) {
  return new Date(date).toLocaleDateString("nl-NL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

interface ApiKey {
  id: string
  name: string | null | undefined
  start: string | null | undefined
  prefix: string | null | undefined
  enabled: boolean | null | undefined
  createdAt: Date
  expiresAt: Date | null | undefined
  lastRequest: Date | null | undefined
  scope: ApiKeyScope
  targets: ApiKeyScopeTargets | null
}

/**
 * Renders the API keys management page.
 *
 * Allows users to list, create, update, and revoke their personal API keys.
 * The raw key value is shown only once upon creation and never stored or displayed again.
 * With `?from=mcp` the dialog for a new key opens at once, and the dialog that shows the key
 * links back to step 2 of the page "AI-assistenten koppelen".
 */
export default function UserSettingsApiKeys() {
  const { firstname, keys, farms, farmGroups, organizations } = useLoaderData<typeof loader>()
  const [searchParams] = useSearchParams()
  const revalidator = useRevalidator()
  const createFetcher = useFetcher<typeof action>()
  // Coming from "AI-assistenten koppelen": open the dialog for a new key at once and offer a way back.
  const mcpAvailable = Boolean(getMcpEndpoint(clientConfig.mcpUrl))
  const fromMcp = mcpAvailable && searchParams.get("from") === "mcp"
  // The raw key of the key that was just created, shown once
  const created = createFetcher.data && "key" in createFetcher.data ? createFetcher.data : null
  const rawKey = created?.key ?? null
  // Both dialogs follow the created key: a new key closes the create dialog and shows the key
  const [createOpen, setCreateOpen] = useKeyedState(rawKey, (key) =>
    key === null ? fromMcp : false,
  )
  const [rawKeyOpen, setRawKeyOpen] = useKeyedState(rawKey, (key) => key !== null)
  // The key being edited stays set while the dialog closes, so its form does not vanish during the
  // animation. A successful update returns a new result, which closes the dialog.
  const updateFetcher = useFetcher<typeof action>()
  const updated = updateFetcher.data && "updated" in updateFetcher.data ? updateFetcher.data : null
  const [editId, setEditId] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useKeyedState(updated, () => false)
  const editKey = keys.find((k) => k.id === editId) ?? null
  function openEdit(id: string) {
    setEditId(id)
    setEditOpen(true)
  }

  // The new key's farms, farm groups or organizations come from the form, so their names are on hand
  const createdTargets = useMemo(
    () =>
      created?.scope
        ? resolveScopeTargets(created.scope, {
            farms: Object.fromEntries(farms.map((f) => [f.id, f.name])),
            farm_groups: Object.fromEntries(farmGroups.map((g) => [g.id, g.name])),
            organizations: Object.fromEntries(organizations.map((o) => [o.id, o.name])),
          })
        : null,
    [created, farms, farmGroups, organizations],
  )

  async function handleRevoke(id: string) {
    try {
      const result = await authClient.apiKey.delete({ keyId: id })
      if (result.error) {
        toast.error("Intrekken van API-sleutel mislukt.")
        return
      }
      toast.success("API-sleutel ingetrokken.")
      void revalidator.revalidate()
    } catch {
      toast.error("Intrekken van API-sleutel mislukt.")
    }
  }

  return (
    <>
      <FarmTitle
        title="API-sleutels"
        description={`Gebruik API-sleutels voor programmatische toegang tot ${clientConfig.name}. Behandel sleutels als wachtwoorden — deel ze nooit en sla ze veilig op.`}
      />
      <div className="space-y-6 px-4 pb-8 md:px-8">
        <div className="flex flex-wrap justify-end gap-2">
          {mcpAvailable && (
            <NavLink
              to="/user/settings/mcp"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Bot className="h-4 w-4" />
              <span>AI-assistenten koppelen</span>
            </NavLink>
          )}
          {clientConfig.apiUrl && (
            <a
              href={`${clientConfig.apiUrl}/docs`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <BookOpenIcon className="mr-2 h-4 w-4" />
              API-documentatie
            </a>
          )}
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger
              render={
                <Button size="sm">
                  <PlusIcon className="mr-2 h-4 w-4" />
                  Nieuwe sleutel
                </Button>
              }
            />
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>API-sleutel aanmaken</DialogTitle>
                <DialogDescription>
                  Geef de sleutel niet meer toegang dan nodig. Hij kan nooit meer dan jij zelf.
                  Toegang en bereik kun je later wijzigen.
                </DialogDescription>
              </DialogHeader>
              <ApiKeyForm
                farms={farms}
                farmGroups={farmGroups}
                organizations={organizations}
                namePlaceholder={fromMcp ? "Bijv. Claude" : `Bijv. Dashboard van ${firstname}`}
                submitLabel="Aanmaken"
                submittingLabel="Aanmaken…"
                fetcher={createFetcher}
                submitData={{ intent: "create" }}
                onCancel={() => setCreateOpen(false)}
              />
            </DialogContent>
          </Dialog>
        </div>

        {/* Raw key reveal dialog — shown only once */}
        {/* Only the buttons close it: a click outside or Escape would lose the key */}
        <Dialog
          open={rawKeyOpen}
          onOpenChange={(open) => {
            if (open) setRawKeyOpen(true)
          }}
          // Forget the key once it is out of view. Otherwise a later failed attempt would replace
          // it with the error, which resets the create dialog and closes it with the user's input.
          // The create dialog is closed explicitly first, so that going back to no key does not
          // restore the open state it had before this key was created.
          onOpenChangeComplete={(open) => {
            if (open) return
            setCreateOpen(false)
            createFetcher.reset()
          }}
          disablePointerDismissal
        >
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>Kopieer je API-sleutel</DialogTitle>
              <DialogDescription>
                Deze sleutel wordt <strong>slechts één keer</strong> getoond. Sla hem op een veilige
                plek op. Na het sluiten van dit venster is de sleutel niet meer op te vragen.
              </DialogDescription>
            </DialogHeader>
            <div className="bg-muted rounded-md px-3 py-2 font-mono text-sm break-all select-all">
              {rawKey}
            </div>
            {created?.scope && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground text-sm">Deze sleutel mag:</span>
                <ApiKeyScopeSummary scope={created.scope} targets={createdTargets} />
              </div>
            )}
            <DialogFooter>
              {rawKey && <CopyButton value={rawKey} context="API-sleutel" className="h-9" />}
              {fromMcp ? (
                <NavLink to="/user/settings/mcp#adres" className={buttonVariants()}>
                  Terug naar AI-assistenten koppelen
                </NavLink>
              ) : (
                <Button onClick={() => setRawKeyOpen(false)}>Sluiten</Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={editOpen && editKey !== null}
          onOpenChange={(open) => {
            // Do not close if the submission is not done yet.
            if (!open && updateFetcher.state !== "idle") return
            setEditOpen(open)
          }}
          // Forget the last result once closed, so that a failed save later on keeps the dialog
          // open. Closed explicitly first, as for the create dialog above.
          onOpenChangeComplete={(open) => {
            if (open) return
            setEditOpen(false)
            updateFetcher.reset()
          }}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>API-sleutel bewerken</DialogTitle>
              <DialogDescription>
                {editKey?.start && (
                  <span className="font-mono">
                    {editKey.prefix ? `${editKey.prefix}_` : ""}
                    {editKey.start}…{" "}
                  </span>
                )}
                <span>
                  Wijzigingen gelden direct voor alle koppelingen die deze sleutel gebruiken. De
                  sleutel zelf blijft hetzelfde.
                </span>
              </DialogDescription>
            </DialogHeader>
            {editKey && (
              <ApiKeyForm
                key={editKey.id}
                farms={farms}
                farmGroups={farmGroups}
                organizations={organizations}
                initial={scopeToFormValues(editKey.name ?? "", editKey.scope)}
                namePlaceholder={`Bijv. Dashboard van ${firstname}`}
                submitLabel="Opslaan"
                submittingLabel="Opslaan…"
                fetcher={updateFetcher}
                submitData={{ intent: "update", keyId: editKey.id }}
                onCancel={() => setEditOpen(false)}
              />
            )}
          </DialogContent>
        </Dialog>

        <Card>
          <CardHeader>
            <CardTitle>Jouw sleutels</CardTitle>
            <CardDescription>Overzicht van al je API-sleutels.</CardDescription>
          </CardHeader>
          <CardContent>
            {keys.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <KeyIcon className="text-muted-foreground h-8 w-8" />
                <p className="text-muted-foreground text-sm">
                  Geen API-sleutels gevonden. Maak er een aan om te beginnen.
                </p>
              </div>
            ) : (
              <ul className="divide-y">
                {keys.map((k) => (
                  <li key={k.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate text-sm font-medium" title={k.name ?? undefined}>
                          {k.name ?? "(naamloos)"}
                        </p>
                        {/* Only the exception is marked: a key is active unless disabled */}
                        {!k.enabled && (
                          <Badge variant="secondary" className="shrink-0 text-xs">
                            Inactief
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <ApiKeyScopeSummary scope={k.scope} targets={k.targets} />
                      </div>
                      <p className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                        {k.start && (
                          <span className="font-mono">
                            {k.prefix ? `${k.prefix}_` : ""}
                            {k.start}…
                          </span>
                        )}
                        <span>Aangemaakt op {formatDate(k.createdAt)}</span>
                        <span>
                          {k.lastRequest
                            ? `Laatst gebruikt op ${formatDate(k.lastRequest)}`
                            : "Nog niet gebruikt"}
                        </span>
                        {k.expiresAt && <span>Verloopt op {formatDate(k.expiresAt)}</span>}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground h-8 w-8"
                              aria-label={`Sleutel ${k.name ?? "(naamloos)"} bewerken`}
                              onClick={() => openEdit(k.id)}
                            >
                              <PencilIcon className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          }
                        />
                        <TooltipContent>Sleutel bewerken</TooltipContent>
                      </Tooltip>

                      <AlertDialog>
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <AlertDialogTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="text-muted-foreground hover:text-destructive h-8 w-8"
                                    aria-label={`Sleutel ${k.name ?? "(naamloos)"} intrekken`}
                                  >
                                    <TrashIcon className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                }
                              />
                            }
                          />
                          <TooltipContent>Sleutel intrekken</TooltipContent>
                        </Tooltip>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Sleutel intrekken?</AlertDialogTitle>
                            <AlertDialogDescription>
                              De sleutel <strong>{k.name ?? k.id}</strong> wordt permanent
                              verwijderd. Alle automatisering die deze sleutel gebruikt, zal stoppen
                              met werken. Dit kan niet ongedaan worden gemaakt.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Annuleren</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleRevoke(k.id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Intrekken
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
