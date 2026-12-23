import { BookOpenIcon, Bot, KeyIcon, PlusIcon, TrashIcon } from "lucide-react"
import { useCallback, useEffect, useRef, useState, useTransition } from "react"
import {
  type LoaderFunctionArgs,
  type MetaFunction,
  NavLink,
  useLoaderData,
  useSearchParams,
} from "react-router"
import { toast } from "sonner"
import type { HelpHandle } from "~/lib/manual/help-targets"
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
import { Label } from "~/components/ui/label"
import { authClient } from "~/lib/auth-client"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
import { getMcpEndpoint } from "~/lib/mcp-clients"

export const handle: HelpHandle = { help: "api-sleutels" }

export async function loader({ request }: LoaderFunctionArgs) {
  try {
    const session = await getSession(request)
    return { firstname: session.user.firstname ?? session.user.name }
  } catch (error) {
    throw handleLoaderError(error)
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
  updatedAt: Date
  expiresAt: Date | null | undefined
  lastRequest: Date | null | undefined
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
  const { firstname } = useLoaderData<typeof loader>()
  const [searchParams] = useSearchParams()
  // Coming from "AI-assistenten koppelen": open the dialog for a new key at once and offer a way back.
  const mcpAvailable = Boolean(getMcpEndpoint(clientConfig.mcpUrl))
  const fromMcp = mcpAvailable && searchParams.get("from") === "mcp"
  const [keys, setKeys] = useState<ApiKey[]>([])
  const [isLoading, startLoadingKeys] = useTransition()
  const [createOpen, setCreateOpen] = useState(fromMcp)
  const [newKeyName, setNewKeyName] = useState("")
  const [isCreating, setIsCreating] = useState(false)
  const [rawKey, setRawKey] = useState<string | null>(null)
  const [rawKeyOpen, setRawKeyOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState("")
  const [isSaving, setIsSaving] = useState(false)

  const loadKeysAbortController = useRef<AbortController>(undefined)

  /** Starts a transition that loads the API keys and sets `keys.` */
  const loadKeys = useCallback(() => {
    loadKeysAbortController.current?.abort()
    const abortController = new AbortController()
    loadKeysAbortController.current = abortController
    startLoadingKeys(async () => {
      try {
        const result = await authClient.apiKey.list({
          query: { sortBy: "createdAt", sortDirection: "desc" },
          fetchOptions: {
            signal: abortController.signal,
          },
        })
        if (abortController.signal.aborted) return
        if (result.error) {
          toast.error("Kon API-sleutels niet laden.")
          return
        }
        setKeys((result.data?.apiKeys ?? []) as ApiKey[])
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return
        }
        console.error(err)
        toast.error("Kon API-sleutels niet laden.")
      }
    })
  }, [])

  // Call loadKeys initially
  useEffect(() => {
    loadKeys()
  }, [loadKeys])

  // Abort any fetches on unmount
  useEffect(
    () => () => {
      loadKeysAbortController.current?.abort()
    },
    [],
  )

  async function handleCreate() {
    if (!newKeyName.trim()) return
    setIsCreating(true)
    try {
      const result = await authClient.apiKey.create({
        name: newKeyName.trim(),
      })
      if (result.error) {
        toast.error("Aanmaken van API-sleutel mislukt.")
        return
      }
      const key = result.data?.key
      if (key) {
        setRawKey(key)
        setRawKeyOpen(true)
      }
      setCreateOpen(false)
      setNewKeyName("")
      loadKeys()
    } catch {
      toast.error("Aanmaken van API-sleutel mislukt.")
    } finally {
      setIsCreating(false)
    }
  }

  async function handleRevoke(id: string) {
    try {
      const result = await authClient.apiKey.delete({ keyId: id })
      if (result.error) {
        toast.error("Intrekken van API-sleutel mislukt.")
        return
      }
      toast.success("API-sleutel ingetrokken.")
      loadKeys()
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
      loadKeys()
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
            <DialogContent>
              <DialogHeader>
                <DialogTitle>API-sleutel aanmaken</DialogTitle>
                <DialogDescription>
                  Geef de sleutel een beschrijvende naam zodat je hem later herkent.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="key-name">Naam</Label>
                <Input
                  id="key-name"
                  placeholder={fromMcp ? "Claude" : `Dashboard van ${firstname}`}
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleCreate()
                  }}
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateOpen(false)}>
                  Annuleren
                </Button>
                <Button onClick={handleCreate} disabled={isCreating || !newKeyName.trim()}>
                  {isCreating ? "Aanmaken…" : "Aanmaken"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Raw key reveal dialog — shown only once */}
        <Dialog open={rawKeyOpen} onOpenChange={setRawKeyOpen}>
          <DialogContent>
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
            {isLoading ? (
              <p className="text-muted-foreground text-sm">Laden…</p>
            ) : keys.length === 0 ? (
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
