import {
  buildApiKeyPermissions,
  getFarms,
  parseApiKeyScope,
  type ApiKeyScope,
} from "@nmi-agro/fdm-core"
import { BookOpenIcon, Bot, KeyIcon, PlusIcon, TrashIcon } from "lucide-react"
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
import { ApiKeyScopeSummary } from "~/components/blocks/api-keys/api-key-scope-summary"
import {
  type CreateApiKeyValues,
  CreateApiKeyForm,
} from "~/components/blocks/api-keys/create-api-key-form"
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
import { Input } from "~/components/ui/input"
import { useKeyedState } from "~/hooks/use-keyed-state"
import { authClient } from "~/lib/auth-client"
import { auth, getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { extractFormValuesFromRequest } from "~/lib/form"
import { getMcpEndpoint } from "~/lib/mcp-clients"

export const handle: HelpHandle = { help: "api-sleutels" }

/**
 * Reads the user's API keys with their scope, and the farms and organizations a new key can be
 * restricted to. The scope is parsed here, because fdm-core is not available in the browser.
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

    const keys: ApiKey[] = keyList.apiKeys.map((key) => ({
      id: key.id,
      name: key.name,
      start: key.start,
      prefix: key.prefix,
      enabled: key.enabled,
      createdAt: key.createdAt,
      expiresAt: key.expiresAt,
      lastRequest: key.lastRequest,
      scope: parseApiKeyScope(key),
    }))

    return {
      firstname: session.user.firstname ?? session.user.name,
      keys,
      farms: farms.map((farm) => ({
        id: farm.b_id_farm,
        name: farm.b_name_farm ?? farm.b_id_farm,
      })),
      organizations: organizations.map((org) => ({ id: org.id, name: org.name })),
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

const CreateApiKeySchema = z.object({
  intent: z.literal("create"),
  name: z.string().trim().min(1).max(100),
  access: z.enum(["read", "read_write"]),
  resources: z.enum(["all", "farms", "organizations"]),
  ids: z.array(z.string().min(1)).default([]),
})

/**
 * Creates an API key with the chosen scope. better-auth only accepts `permissions` from the
 * server, so the key is created here without the request headers. Only farms the user can read
 * and organizations the user is a member of can be chosen.
 */
export async function action({ request }: ActionFunctionArgs) {
  try {
    const session = await getSession(request)
    const values = await extractFormValuesFromRequest(request, CreateApiKeySchema)

    const ids = [...new Set(values.ids)]
    if (values.resources !== "all") {
      const allowed =
        values.resources === "farms"
          ? (await getFarms(fdm, session.principal_id)).map((farm) => farm.b_id_farm)
          : (await auth.api.listOrganizations({ headers: request.headers })).map((org) => org.id)
      if (ids.length === 0 || ids.some((id) => !allowed.includes(id))) {
        throw data("Ongeldige selectie van bedrijven of organisaties", { status: 400 })
      }
    }

    const scope: ApiKeyScope = {
      actions: values.access === "read" ? ["read"] : ["read", "write"],
      farm_ids: values.resources === "farms" ? ids : null,
      organization_ids: values.resources === "organizations" ? ids : null,
    }
    const created = await auth.api.createApiKey({
      body: {
        userId: session.user.id,
        name: values.name,
        permissions: buildApiKeyPermissions(scope),
      },
    })

    // The raw key is returned once, to show it to the user; it is never stored in the app
    return dataWithSuccess({ key: created.key, scope }, { message: "API-sleutel aangemaakt." })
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
  const { firstname, keys, farms, organizations } = useLoaderData<typeof loader>()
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
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const isCreating = createFetcher.state !== "idle"

  const farmNames = useMemo(() => Object.fromEntries(farms.map((f) => [f.id, f.name])), [farms])
  const organizationNames = useMemo(
    () => Object.fromEntries(organizations.map((o) => [o.id, o.name])),
    [organizations],
  )

  function handleCreate(values: CreateApiKeyValues) {
    void createFetcher.submit(
      {
        intent: "create",
        name: values.name,
        access: values.access,
        resources: values.resources,
        ids: JSON.stringify(values.ids),
      },
      { method: "post" },
    )
  }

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

  async function handleSaveName(id: string) {
    if (!editName.trim()) return
    setIsSaving(true)
    try {
      const result = await authClient.apiKey.update({
        keyId: id,
        name: editName.trim(),
      })
      if (result.error) {
        toast.error("Bijwerken mislukt.")
        return
      }
      toast.success("Naam bijgewerkt.")
      setEditId(null)
      void revalidator.revalidate()
    } catch {
      toast.error("Bijwerken mislukt.")
    } finally {
      setIsSaving(false)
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
                  Toegang en bereik kun je later niet wijzigen; maak dan een nieuwe sleutel.
                </DialogDescription>
              </DialogHeader>
              <CreateApiKeyForm
                farms={farms}
                organizations={organizations}
                namePlaceholder={fromMcp ? "Bijv. Claude" : `Bijv. Dashboard van ${firstname}`}
                isSubmitting={isCreating}
                onSubmit={handleCreate}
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
                <ApiKeyScopeSummary
                  scope={created.scope}
                  farmNames={farmNames}
                  organizationNames={organizationNames}
                />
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

        <Card>
          <CardHeader>
            <CardTitle>Jouw sleutels</CardTitle>
            <CardDescription>Overzicht van al je actieve API-sleutels.</CardDescription>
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
                    <div className="min-w-0 flex-1 space-y-0.5">
                      {editId === k.id ? (
                        <div className="flex items-center gap-2">
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-7 text-sm"
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleSaveName(k.id)
                              if (e.key === "Escape") {
                                setEditId(null)
                              }
                            }}
                            autoFocus
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleSaveName(k.id)}
                            disabled={isSaving}
                          >
                            {isSaving ? "Opslaan…" : "Opslaan"}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>
                            Annuleren
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="max-w-xs truncate text-left text-sm font-medium hover:underline"
                          onClick={() => {
                            setEditId(k.id)
                            setEditName(k.name ?? "")
                          }}
                          title="Klik om naam te bewerken"
                        >
                          {k.name ?? "(naamloos)"}
                        </button>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {k.start && (
                          <span className="text-muted-foreground font-mono text-xs">
                            {k.prefix ? `${k.prefix}_` : ""}
                            {k.start}…
                          </span>
                        )}
                        <Badge variant={k.enabled ? "default" : "secondary"} className="text-xs">
                          {k.enabled ? "Actief" : "Inactief"}
                        </Badge>
                        <ApiKeyScopeSummary
                          scope={k.scope}
                          farmNames={farmNames}
                          organizationNames={organizationNames}
                        />
                        {k.expiresAt && (
                          <span className="text-muted-foreground text-xs">
                            Verloopt: {new Date(k.expiresAt).toLocaleDateString("nl-NL")}
                          </span>
                        )}
                        <span className="text-muted-foreground text-xs">
                          Aangemaakt: {new Date(k.createdAt).toLocaleDateString("nl-NL")}
                        </span>
                        {k.lastRequest && (
                          <span className="text-muted-foreground text-xs">
                            Laatste gebruik: {new Date(k.lastRequest).toLocaleDateString("nl-NL")}
                          </span>
                        )}
                      </div>
                    </div>

                    <AlertDialog>
                      <AlertDialogTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive shrink-0"
                            title="Sleutel intrekken"
                            aria-label={`Sleutel ${k.name ?? "(naamloos)"} intrekken`}
                          >
                            <TrashIcon className="h-4 w-4" />
                          </Button>
                        }
                      />
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Sleutel intrekken?</AlertDialogTitle>
                          <AlertDialogDescription>
                            De sleutel <strong>{k.name ?? k.id}</strong> wordt permanent verwijderd.
                            Alle automatisering die deze sleutel gebruikt, zal stoppen met werken.
                            Dit kan niet ongedaan worden gemaakt.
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
