import type { ReactNode } from "react"
import { Trash2 } from "lucide-react"
import { useState } from "react"
import { useFetcher } from "react-router"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { FieldGroup } from "~/components/ui/field"
import { Spinner } from "~/components/ui/spinner"

/** Classes for the edit and delete icon buttons in a list: larger on touch screens. */
export const ROW_ICON_BUTTON = "text-muted-foreground size-8 pointer-coarse:size-11"

/**
 * Classes for a `CardAction` that moves below the title and description when the card is narrow,
 * so the description keeps the full width. Give the `CardDescription` `col-start-1`, so it stays
 * in the first column when the action no longer takes the second.
 */
export const STACKING_CARD_ACTION =
  "@max-lg/card-header:col-start-1 @max-lg/card-header:row-span-1 @max-lg/card-header:row-start-3 @max-lg/card-header:mt-2 @max-lg/card-header:justify-self-start"

/** What the action of the drainage page returns to a dialog. */
type DialogResult = {
  /** The submission that was saved. */
  submission?: string
  /** Why the change was refused. */
  warning?: string
  validationErrors?: { path: string; message: string }[]
} | null

/**
 * A dialog with a form that posts to the action of the drainage page. It stays open until the
 * change is saved; when the change is refused, it shows why and keeps the input. The fields are
 * mounted only while the dialog is open, so they start from their defaults every time it opens.
 */
export function FetcherDialog({
  open,
  onOpenChange,
  title,
  description,
  intent,
  hidden = {},
  submitLabel = "Opslaan",
  validate,
  action,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  /** The `intent` field the action branches on. */
  intent: string
  /** Other fields sent with the form, such as the id of the record. */
  hidden?: Record<string, string>
  submitLabel?: string
  /** Checks the form before it is sent; returns a message to show, or `null` to send it. */
  validate?: (form: FormData) => string | null
  /** The route whose action receives the form; the current route when left out. */
  action?: string
  children: ReactNode
}) {
  const fetcher = useFetcher<DialogResult>()
  // Each submission gets an id that the action returns when it is saved, so the result of an
  // earlier submission never closes the dialog
  const [submission, setSubmission] = useState<string | null>(null)
  const [clientError, setClientError] = useState<string | null>(null)
  const busy = fetcher.state !== "idle"
  const result = submission !== null && !busy ? fetcher.data : undefined
  const saved = result?.submission !== undefined && result.submission === submission
  const serverError =
    result && !saved
      ? result.validationErrors?.length
        ? result.validationErrors.map((issue) => issue.message).join(" ")
        : (result.warning ?? "Opslaan is niet gelukt. Probeer het opnieuw.")
      : null
  const error = clientError ?? serverError

  const close = () => {
    setSubmission(null)
    setClientError(null)
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open && !saved}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      // After a save the dialog closes itself; the parent learns it once the animation is done
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen && saved) close()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {open && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              const formData = new FormData(event.currentTarget)
              const message = validate?.(formData) ?? null
              setClientError(message)
              if (message) return
              const id = crypto.randomUUID()
              setSubmission(id)
              formData.set("submission", id)
              void fetcher.submit(formData, { method: "post", action })
            }}
          >
            <input type="hidden" name="intent" value={intent} />
            {Object.entries(hidden).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <fieldset disabled={busy} className="contents">
              <FieldGroup className="py-2">{children}</FieldGroup>
            </fieldset>
            {error && (
              <p role="alert" className="text-destructive pt-2 text-sm">
                {error}
              </p>
            )}
            {/* Stays in view when the form scrolls */}
            <DialogFooter className="bg-popover sticky -bottom-6 -mx-6 mt-2 -mb-6 px-6 pt-2 pb-6">
              <Button type="button" variant="outline" onClick={close}>
                Annuleren
              </Button>
              <Button type="submit" disabled={busy}>
                {busy && <Spinner aria-hidden />}
                <span>{submitLabel}</span>
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** A dialog that asks for confirmation and then deletes a record through the action. */
export function DeleteDialog({
  open,
  onOpenChange,
  intent,
  hidden,
  title,
  description,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  intent: string
  hidden: Record<string, string>
  title: string
  description: ReactNode
}) {
  const fetcher = useFetcher()
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuleren</AlertDialogCancel>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value={intent} />
            {Object.entries(hidden).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <AlertDialogAction
              type="submit"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 w-full"
              disabled={fetcher.state !== "idle"}
            >
              Definitief verwijderen
            </AlertDialogAction>
          </fetcher.Form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * An icon button that asks for confirmation and then deletes a record through the action of the
 * drainage page.
 */
export function ConfirmDelete({
  label,
  ...dialog
}: {
  intent: string
  hidden: Record<string, string>
  /** Accessible name of the button, for example "Peil van 1 april 2025 verwijderen". */
  label: string
  title: string
  description: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={`${ROW_ICON_BUTTON} hover:text-destructive`}
        title="Verwijderen"
        aria-label={label}
        onClick={() => setOpen(true)}
      >
        <Trash2 className="h-4 w-4" aria-hidden />
      </Button>
      <DeleteDialog open={open} onOpenChange={setOpen} {...dialog} />
    </>
  )
}
