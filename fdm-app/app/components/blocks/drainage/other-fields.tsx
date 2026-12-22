import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible"
import { Label } from "~/components/ui/label"

/** Another field of the farm that a new record can also be saved for. */
export type OtherField = {
  b_id: string
  b_name: string
  /** The type of its drainage in the selected year, or `null` when unknown. */
  drainage: string | null
}

/**
 * A collapsed list of the other fields of the farm, to save the same record for them as well: a
 * drainage is often laid on several fields at once, and onderbemaling holds for the whole polder.
 * The chosen fields are sent as `b_ids`.
 */
export function OtherFieldsPicker({
  fields,
  showDrainage = false,
}: {
  fields: OtherField[]
  /** Show the drainage of each field, so a field that already has one stands out. */
  showDrainage?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  if (fields.length === 0) return null

  const allSelected = selected.size === fields.length
  const toggle = (b_id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(b_id)) next.delete(b_id)
      else next.add(b_id)
      return next
    })

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      {[...selected].map((b_id) => (
        <input key={b_id} type="hidden" name="b_ids" value={b_id} />
      ))}
      <CollapsibleTrigger className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm font-medium">
        <ChevronDown
          className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
        <span>Ook voor andere percelen</span>
        {selected.size > 0 && (
          <span className="text-foreground tabular-nums">{`(${selected.size} gekozen)`}</span>
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-2 pt-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-muted-foreground text-xs">Dezelfde gegevens gelden dan ook daar.</p>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() =>
              setSelected(allSelected ? new Set() : new Set(fields.map((f) => f.b_id)))
            }
          >
            <span key={allSelected ? "none" : "all"}>
              {allSelected ? "Niets kiezen" : "Alles kiezen"}
            </span>
          </Button>
        </div>
        <ul className="max-h-48 space-y-0.5 overflow-y-auto rounded-md border p-1">
          {fields.map((field) => (
            <li
              key={field.b_id}
              className="hover:bg-accent flex items-center gap-2 rounded-md px-2 py-1.5 pointer-coarse:py-2.5"
            >
              <Checkbox
                id={`other-field-${field.b_id}`}
                checked={selected.has(field.b_id)}
                onCheckedChange={() => toggle(field.b_id)}
              />
              <Label
                htmlFor={`other-field-${field.b_id}`}
                className="flex-1 cursor-pointer font-normal"
              >
                {field.b_name}
              </Label>
              {showDrainage && (
                <span className="text-muted-foreground text-xs">
                  {field.drainage ?? "Drainage onbekend"}
                </span>
              )}
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  )
}
