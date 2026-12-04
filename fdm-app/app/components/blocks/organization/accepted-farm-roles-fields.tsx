import type React from "react"
import { useState } from "react"
import { FARM_ROLES } from "~/components/blocks/access/farm-role-select-items"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "~/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"

/** What a farm role means for the organization, shown next to each checkbox. */
const ROLE_DESCRIPTIONS: Record<(typeof FARM_ROLES)[number]["value"], string> = {
  owner: "Beheert het bedrijf en bepaalt wie er toegang heeft.",
  advisor: "Kijkt mee en werkt mee aan de gegevens van het bedrijf.",
  researcher: "Kijkt alleen mee met de gegevens van het bedrijf.",
}

/**
 * Checkboxes for the farm roles an organization accepts, and a choice of the role that farms get
 * preselected when they invite the organization. Submitted as `role_owner`, `role_advisor`,
 * `role_researcher` and `default_farm_role` (see `parseAcceptedFarmRoles`). Used when creating an
 * organization and in its settings.
 */
export function AcceptedFarmRolesFields({
  defaultRoles,
  defaultFarmRole,
  disabled,
  children,
}: {
  defaultRoles: readonly string[]
  defaultFarmRole: string | null
  disabled: boolean
  /** Extra content at the end of the group, such as a note for members who cannot edit. */
  children?: React.ReactNode
}) {
  const [checkedRoles, setCheckedRoles] = useState<readonly string[]>(defaultRoles)
  const [chosenDefault, setChosenDefault] = useState<string | null>(defaultFarmRole)
  const defaultOptions = FARM_ROLES.filter((role) => checkedRoles.includes(role.value))
  // A default only counts while its role is accepted; with one accepted role, that role is the
  // default; otherwise farms choose themselves
  const effectiveDefault =
    chosenDefault !== null && checkedRoles.includes(chosenDefault)
      ? chosenDefault
      : checkedRoles.length === 1
        ? checkedRoles[0]
        : null

  return (
    <FieldSet disabled={disabled} className="gap-4">
      <FieldLegend variant="label" className="mb-0">
        Rollen die bedrijven uw organisatie mogen geven
      </FieldLegend>
      <FieldDescription>
        Zet u alle rollen uit, dan kunnen bedrijven uw organisatie geen toegang geven.
      </FieldDescription>
      {FARM_ROLES.map((role) => (
        <Field key={role.value} orientation="horizontal">
          <Checkbox
            id={`accepted-role-${role.value}`}
            name={`role_${role.value}`}
            checked={checkedRoles.includes(role.value)}
            onCheckedChange={(checked) =>
              setCheckedRoles((current) =>
                checked
                  ? [...current, role.value]
                  : current.filter((value) => value !== role.value),
              )
            }
            disabled={disabled}
            aria-describedby={`accepted-role-${role.value}-description`}
          />
          <FieldContent>
            <FieldLabel htmlFor={`accepted-role-${role.value}`}>{role.label}</FieldLabel>
            <FieldDescription id={`accepted-role-${role.value}-description`}>
              {ROLE_DESCRIPTIONS[role.value]}
            </FieldDescription>
          </FieldContent>
        </Field>
      ))}
      <Field>
        <FieldLabel htmlFor="default-farm-role">Standaardrol</FieldLabel>
        <input type="hidden" name="default_farm_role" value={effectiveDefault ?? ""} />
        <Select
          value={effectiveDefault}
          items={FARM_ROLES}
          disabled={disabled || defaultOptions.length === 0}
          onValueChange={(value) => setChosenDefault(typeof value === "string" ? value : null)}
        >
          <SelectTrigger id="default-farm-role" className="w-full sm:w-60">
            <SelectValue placeholder="Geen standaardrol" />
          </SelectTrigger>
          <SelectContent>
            {defaultOptions.map((role) => (
              <SelectItem key={role.value} value={role.value}>
                {role.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldDescription>
          Deze rol staat al gekozen als een bedrijf uw organisatie toegang geeft. Het bedrijf kan
          een andere rol kiezen die uw organisatie aanneemt.
        </FieldDescription>
      </Field>
      {children}
    </FieldSet>
  )
}
