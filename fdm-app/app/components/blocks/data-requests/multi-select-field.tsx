import { useId, useState } from "react"
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "~/components/ui/combobox"
import { Field, FieldDescription, FieldLabel } from "~/components/ui/field"

type Option = { value: string; label: string }

/**
 * A field to choose several options by searching, shown as chips. The chosen values are submitted
 * as repeated hidden inputs named `name`.
 */
export function MultiSelectField({
  name,
  label,
  description,
  placeholder,
  options,
  defaultValues,
  onChange,
}: {
  name: string
  label: string
  description?: string
  placeholder: string
  options: Option[]
  defaultValues: string[] | null
  /** Called with the chosen values when the choice changes. */
  onChange?: (values: string[]) => void
}) {
  const id = useId()
  const anchor = useComboboxAnchor()
  // A saved value that is no longer among the options stays, under its code, so saving the form
  // does not drop it unnoticed
  const [selected, setSelected] = useState<Option[]>(() =>
    (defaultValues ?? []).map(
      (value) => options.find((option) => option.value === value) ?? { value, label: value },
    ),
  )

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Combobox
        multiple
        autoHighlight
        items={options}
        value={selected}
        // The loader sends new option objects on revalidation, so options compare by value
        isItemEqualToValue={(item: Option, value: Option) => item.value === value.value}
        onValueChange={(value: Option[]) => {
          setSelected(value)
          onChange?.(value.map((option) => option.value))
        }}
      >
        <ComboboxChips ref={anchor}>
          <ComboboxValue>
            {(values: Option[]) => (
              <>
                {values.map((option) => (
                  <ComboboxChip key={option.value}>
                    <span>{option.label}</span>
                  </ComboboxChip>
                ))}
                <ComboboxChipsInput
                  id={id}
                  placeholder={values.length === 0 ? placeholder : undefined}
                  className="placeholder:text-muted-foreground"
                />
              </>
            )}
          </ComboboxValue>
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
          <ComboboxEmpty>Niets gevonden.</ComboboxEmpty>
          <ComboboxList>
            {(option: Option) => (
              <ComboboxItem key={option.value} value={option}>
                <span>{option.label}</span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {description && <FieldDescription>{description}</FieldDescription>}
      {selected.map((option) => (
        <input key={option.value} type="hidden" name={name} value={option.value} />
      ))}
    </Field>
  )
}
