import { useSearchParams } from "react-router"
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs"

/** One choice of a {@link SearchParamTabs}. */
export interface SearchParamTabOption<T extends string> {
  value: T
  label: string
}

/**
 * The value of a search parameter that a {@link SearchParamTabs} sets, or the default when the
 * parameter is missing or holds an unknown value.
 *
 * @param param - Name of the search parameter.
 * @param options - The allowed values.
 * @param defaultValue - The value without the parameter.
 */
export function useSearchParamChoice<T extends string>(
  param: string,
  options: readonly SearchParamTabOption<T>[],
  defaultValue: T,
): T {
  const [searchParams] = useSearchParams()
  const value = searchParams.get(param)
  return options.find((option) => option.value === value)?.value ?? defaultValue
}

/**
 * A view choice shown as tabs, stored in a search parameter of the URL, so the choice is kept on
 * reload and when the page is shared, and loaders can read it. The default value removes the
 * parameter.
 *
 * @param props.param - Name of the search parameter.
 * @param props.options - The choices, in display order.
 * @param props.defaultValue - The choice without the parameter.
 * @param props.label - Text before the tabs, which also labels them.
 * @param props.labelId - Unique id of the label on the page.
 */
export function SearchParamTabs<T extends string>({
  param,
  options,
  defaultValue,
  label,
  labelId,
}: {
  param: string
  options: readonly SearchParamTabOption<T>[]
  defaultValue: T
  label: string
  labelId: string
}) {
  const [, setSearchParams] = useSearchParams()
  const value = useSearchParamChoice(param, options, defaultValue)

  const onValueChange = (next: string) => {
    if (!options.some((option) => option.value === next)) return
    setSearchParams(
      (previous) => {
        const params = new URLSearchParams(previous)
        if (next === defaultValue) {
          params.delete(param)
        } else {
          params.set(param, next)
        }
        return params
      },
      { preventScrollReset: true },
    )
  }

  return (
    <div className="flex items-center gap-2">
      <span id={labelId} className="text-muted-foreground text-sm">
        {label}
      </span>
      <Tabs value={value} onValueChange={(next) => onValueChange(String(next))}>
        <TabsList aria-labelledby={labelId}>
          {options.map((option) => (
            <TabsTrigger
              key={option.value}
              value={option.value}
              // Drop the focus after a mouse or touch click, so the focus ring only shows when
              // navigating with the keyboard
              onPointerUp={(event) => event.currentTarget.blur()}
            >
              {option.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  )
}
