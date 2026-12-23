import { SelectItem } from "~/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"

/** The roles a farm can give, with their Dutch labels. */
export const FARM_ROLES = [
  { value: "owner", label: "Eigenaar" },
  { value: "advisor", label: "Adviseur" },
  { value: "researcher", label: "Onderzoeker" },
] as const

/**
 * The options of a farm role picker. Every role is listed; a role the principal does not accept is
 * shown disabled, with a tooltip and screen reader text that say why.
 *
 * @param acceptedRoles - The roles the principal accepts; `null` when every role is allowed.
 * @param keepRole - A role that stays selectable even when it is not accepted, such as the current role.
 * @param principalName - The name used in the explanation, for example the organization's name.
 */
export function FarmRoleSelectItems({
  acceptedRoles,
  keepRole,
  principalName,
}: {
  acceptedRoles: readonly string[] | null
  keepRole?: string
  principalName: string | null
}) {
  return FARM_ROLES.map((role) => {
    const allowed =
      acceptedRoles === null || acceptedRoles.includes(role.value) || role.value === keepRole
    if (allowed) {
      return (
        <SelectItem key={role.value} value={role.value}>
          {role.label}
        </SelectItem>
      )
    }
    const reason = `${principalName ?? "Deze organisatie"} neemt de rol ${role.label} niet aan.`
    return (
      <Tooltip key={role.value}>
        {/* Disabled items ignore the pointer, so the wrapper receives the hover for the tooltip */}
        <TooltipTrigger render={<div />}>
          <SelectItem value={role.value} disabled>
            {role.label}
            <span className="sr-only">{`, ${reason}`}</span>
          </SelectItem>
        </TooltipTrigger>
        <TooltipContent side="right" className="max-w-xs">
          {reason}
        </TooltipContent>
      </Tooltip>
    )
  })
}
