import type { DataRequest } from "@nmi-agro/fdm-core"
import type { MultiPolygon, Polygon } from "geojson"
import { format } from "date-fns"
import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { Form, Link, useNavigation } from "react-router"
import { DateField } from "~/components/blocks/mineralization/date-field"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { Spinner } from "~/components/ui/spinner"
import { Textarea } from "~/components/ui/textarea"
import { CROPROTATION_LABELS } from "~/lib/measure-labels"
import { MultiSelectField } from "./multi-select-field"
import { RegionField } from "./region-field"
import { RequestSummary } from "./request-summary"
import { describeMatchingFields } from "./util"

type Option = { value: string; label: string }

const CROPROTATION_OPTIONS = Object.entries(CROPROTATION_LABELS).map(([value, label]) => ({
  value,
  label,
}))

/** A date as `YYYY-MM-DD` for the date fields, or empty. */
function toDateValue(date: Date | null | undefined): string {
  return date ? format(date, "yyyy-MM-dd") : ""
}

/** A `YYYY-MM-DD` value of a date field as a date, or `null` when empty. */
function fromDateValue(value: string): Date | null {
  return value ? new Date(`${value}T00:00:00`) : null
}

/** Option labels by value, as the request summary takes them. */
function toLabels(options: Option[]): Record<string, string> {
  return Object.fromEntries(options.map((option) => [option.value, option.label]))
}

/**
 * The form of a new or changed data request ("uitvraag"): what is asked, why, until when, and which
 * farms it is meant for. Next to it, on wide screens, a preview shows what farms will see. Only a
 * request that is not approved yet changes here; an approved one uses `ApprovedRequestForm`.
 */
export function DataRequestForm({
  request,
  organizationName,
  reportTypeOptions,
  yearOptions,
  defaultYear,
  cultivationOptions,
  speciesOptions,
  cancelTo,
}: {
  /** The request as it is now; empty for a new request. */
  request?: DataRequest
  /** The name of the organization that asks, as farms see it. */
  organizationName: string
  reportTypeOptions: Option[]
  yearOptions: string[]
  /** The year chosen for a new request. */
  defaultYear: string
  cultivationOptions: Option[]
  speciesOptions: Option[]
  cancelTo: string
}) {
  const navigation = useNavigation()
  const isSubmitting = navigation.state === "submitting"
  const [title, setTitle] = useState(request?.b_request_title ?? "")
  const [purpose, setPurpose] = useState(request?.b_request_purpose ?? "")
  const [reportType, setReportType] = useState(
    request?.b_report_type ?? reportTypeOptions[0]?.value ?? "",
  )
  const [years, setYears] = useState<string[]>(
    request?.b_request_years.map(String) ?? [defaultYear],
  )
  const [deadline, setDeadline] = useState(toDateValue(request?.b_request_deadline))
  const [accessEnd, setAccessEnd] = useState(toDateValue(request?.b_request_access_end))
  const [region, setRegion] = useState<Polygon | MultiPolygon | null>(
    request?.b_request_region ?? null,
  )
  const [cultivations, setCultivations] = useState(request?.b_request_cultivations ?? [])
  const [croprotations, setCroprotations] = useState(request?.b_request_croprotations ?? [])
  const [species, setSpecies] = useState(request?.b_request_species ?? [])
  const [linkOnly, setLinkOnly] = useState(request?.b_request_link_only ?? false)
  const [matchingFieldsOnly, setMatchingFieldsOnly] = useState(
    request?.b_request_matching_fields_only ?? false,
  )
  // Only fields can match the region and crop criteria; without them the report covers every field
  const hasFieldCriteria = Boolean(region || cultivations.length || croprotations.length)
  // When the last region or crop criterion goes, so does the choice: added again, it starts from
  // the whole farm instead of silently bringing back an earlier choice
  const changeFieldCriteria = (next: {
    region?: Polygon | MultiPolygon | null
    cultivations?: string[]
    croprotations?: string[]
  }) => {
    const criteria = { region, cultivations, croprotations, ...next }
    if (next.region !== undefined) setRegion(next.region)
    if (next.cultivations) setCultivations(next.cultivations)
    if (next.croprotations) setCroprotations(next.croprotations)
    if (!criteria.region && !criteria.cultivations.length && !criteria.croprotations.length) {
      setMatchingFieldsOnly(false)
    }
  }
  // Years that the request asks for but that are no longer in the calendar stay selectable
  const allYears = [...new Set([...yearOptions, ...years])].sort().reverse()
  const hasCriteria = Boolean(
    request?.b_request_region ||
    request?.b_request_cultivations?.length ||
    request?.b_request_croprotations?.length ||
    request?.b_request_species?.length ||
    request?.b_request_businessids?.length,
  )

  return (
    <Form method="post" className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
      {/* Tells the action which form this is: the full form must not save an approved request */}
      <input type="hidden" name="form_mode" value="full" />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Wat vraagt u?</CardTitle>
            <CardDescription>
              Bedrijven zien dit voordat ze besluiten deel te nemen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="b_request_title">Titel</FieldLabel>
                <Input
                  id="b_request_title"
                  name="b_request_title"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Bijvoorbeeld: Bemestingsplannen voor het project Schoon Water"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="b_request_purpose">Doel</FieldLabel>
                <Textarea
                  id="b_request_purpose"
                  name="b_request_purpose"
                  required
                  maxLength={2000}
                  rows={4}
                  value={purpose}
                  onChange={(event) => setPurpose(event.target.value)}
                />
                <FieldDescription className="max-w-prose">
                  Waarvoor gebruikt uw organisatie de rapporten, en wie krijgt ze te zien?
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="b_report_type">Soort rapport</FieldLabel>
                <Select
                  name="b_report_type"
                  value={reportType}
                  items={reportTypeOptions}
                  onValueChange={(value) => {
                    if (typeof value === "string") setReportType(value)
                  }}
                >
                  <SelectTrigger id="b_report_type" className="w-64">
                    <SelectValue placeholder="Kies een rapport" />
                  </SelectTrigger>
                  <SelectContent>
                    {reportTypeOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <FieldSet>
                <FieldLegend variant="label">Jaren</FieldLegend>
                <FieldDescription className="max-w-prose">
                  Per jaar dient een bedrijf één rapport in. Uw organisatie kan per soort rapport en
                  jaar één uitvraag hebben.
                </FieldDescription>
                <div className="flex flex-wrap gap-x-6 gap-y-3">
                  {allYears.map((year) => (
                    <Field key={year} orientation="horizontal" className="w-auto">
                      <Checkbox
                        id={`year-${year}`}
                        checked={years.includes(year)}
                        onCheckedChange={(checked) =>
                          setYears((current) =>
                            checked ? [...current, year] : current.filter((y) => y !== year),
                          )
                        }
                      />
                      <FieldLabel htmlFor={`year-${year}`}>{year}</FieldLabel>
                    </Field>
                  ))}
                </div>
                {years.map((year) => (
                  <input key={year} type="hidden" name="b_request_years" value={year} />
                ))}
              </FieldSet>
            </FieldGroup>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tot wanneer?</CardTitle>
            <CardDescription className="max-w-prose">
              Rapporten die na de deadline binnenkomen, neemt u nog aan; ze zijn gemarkeerd als
              &quot;na de deadline&quot;. Na het einde van de toegang kan uw organisatie de
              rapporten niet meer openen en kunnen bedrijven niet meer deelnemen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <DateField
                  name="deadline-picker"
                  label="Deadline (optioneel)"
                  value={deadline}
                  onChange={setDeadline}
                />
                <input type="hidden" name="b_request_deadline" value={deadline} />
              </div>
              <div>
                <DateField
                  name="access-end-picker"
                  label="Einde van de toegang (optioneel)"
                  value={accessEnd}
                  onChange={setAccessEnd}
                />
                <input type="hidden" name="b_request_access_end" value={accessEnd} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Voor welke bedrijven?</CardTitle>
            <CardDescription className="max-w-prose">
              Zonder doelgroep is de uitvraag voor alle bedrijven. Een bedrijf dat niet bij de
              doelgroep hoort, ziet de uitvraag niet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Collapsible defaultOpen={hasCriteria}>
                <CollapsibleTrigger
                  render={
                    <Button type="button" variant="outline" className="group">
                      <span>Doelgroep beperken</span>
                      <ChevronDown
                        aria-hidden="true"
                        className="transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
                      />
                    </Button>
                  }
                />
                {/* Kept mounted, so the hidden inputs of a closed panel are still submitted */}
                <CollapsibleContent keepMounted className="data-closed:hidden">
                  <FieldGroup className="pt-6">
                    <FieldDescription className="max-w-prose">
                      Een bedrijf hoort bij de doelgroep als het aan alle onderdelen voldoet die u
                      invult. Wilt u alleen bepaalde bedrijven? Vul dan de KvK-nummers in.
                    </FieldDescription>
                    <RegionField
                      defaultRegion={request?.b_request_region ?? null}
                      onChange={(next) => changeFieldCriteria({ region: next })}
                    />
                    <MultiSelectField
                      name="b_request_cultivations"
                      label="Gewassen"
                      description="Bedrijven die in een gevraagd jaar een van deze gewassen telen."
                      placeholder="Zoek een gewas"
                      options={cultivationOptions}
                      defaultValues={request?.b_request_cultivations ?? null}
                      onChange={(next) => changeFieldCriteria({ cultivations: next })}
                    />
                    <MultiSelectField
                      name="b_request_croprotations"
                      label="Gewasgroepen"
                      description="Bedrijven die in een gevraagd jaar een gewas uit een van deze groepen telen."
                      placeholder="Zoek een gewasgroep"
                      options={CROPROTATION_OPTIONS}
                      defaultValues={request?.b_request_croprotations ?? null}
                      onChange={(next) => changeFieldCriteria({ croprotations: next })}
                    />
                    <MultiSelectField
                      name="b_request_species"
                      label="Diersoorten"
                      description="Bedrijven die in een gevraagd jaar dieren van een van deze soorten houden."
                      placeholder="Zoek een diersoort"
                      options={speciesOptions}
                      defaultValues={request?.b_request_species ?? null}
                      onChange={setSpecies}
                    />
                    <Field>
                      <FieldLabel htmlFor="b_request_businessids">KvK-nummers</FieldLabel>
                      <Textarea
                        id="b_request_businessids"
                        name="b_request_businessids"
                        rows={3}
                        defaultValue={request?.b_request_businessids?.join("\n")}
                        placeholder="Eén KvK-nummer per regel"
                      />
                      <FieldDescription className="max-w-prose">
                        Alleen beheerders van uw organisatie zien deze lijst; bedrijven zien niet
                        dat de uitvraag een lijst gebruikt. Een bedrijf hoort erbij als het
                        KvK-nummer dat het zelf bij zijn gegevens invulde, in de lijst staat.
                      </FieldDescription>
                    </Field>
                    {/* What the report contains, after the criteria it refers to */}
                    {hasFieldCriteria && (
                      <FieldSet>
                        <FieldLegend id="scope-legend" variant="label">
                          Welke percelen?
                        </FieldLegend>
                        <RadioGroup
                          aria-labelledby="scope-legend"
                          value={matchingFieldsOnly ? "matching" : "farm"}
                          onValueChange={(value) => setMatchingFieldsOnly(value === "matching")}
                        >
                          <Field orientation="horizontal">
                            <RadioGroupItem value="farm" id="scope-farm" />
                            <FieldLabel htmlFor="scope-farm" className="font-normal">
                              Alle percelen van het bedrijf
                            </FieldLabel>
                          </Field>
                          <Field orientation="horizontal">
                            <RadioGroupItem
                              value="matching"
                              id="scope-matching"
                              aria-describedby="scope-matching-description"
                            />
                            <FieldContent>
                              <FieldLabel htmlFor="scope-matching" className="font-normal">
                                Alleen passende percelen
                              </FieldLabel>
                              <FieldDescription
                                id="scope-matching-description"
                                className="max-w-prose"
                              >
                                {`Het rapport bevat dan alleen ${describeMatchingFields({
                                  b_request_region: region,
                                  b_request_cultivations: cultivations,
                                  b_request_croprotations: croprotations,
                                })}. Totalen van het bedrijf gaan wel over alle percelen.`}
                              </FieldDescription>
                            </FieldContent>
                          </Field>
                        </RadioGroup>
                      </FieldSet>
                    )}
                    <input
                      type="hidden"
                      name="b_request_matching_fields_only"
                      value={String(hasFieldCriteria && matchingFieldsOnly)}
                    />
                  </FieldGroup>
                </CollapsibleContent>
              </Collapsible>
              <Field orientation="horizontal">
                <Checkbox
                  id="b_request_link_only"
                  checked={linkOnly}
                  onCheckedChange={(checked) => setLinkOnly(checked === true)}
                />
                <FieldContent>
                  <FieldLabel htmlFor="b_request_link_only">
                    Alleen via de uitnodigingslink
                  </FieldLabel>
                  <FieldDescription className="max-w-prose">
                    De uitvraag staat dan niet bij de rapporten van bedrijven. De link is voor alle
                    bedrijven dezelfde: wie hem doorgestuurd krijgt en bij de doelgroep hoort, kan
                    ook deelnemen. Wilt u alleen bepaalde bedrijven, vul dan ook de KvK-nummers in.
                  </FieldDescription>
                </FieldContent>
                <input type="hidden" name="b_request_link_only" value={String(linkOnly)} />
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button variant="outline" nativeButton={false} render={<Link to={cancelTo} />}>
            <span>Annuleren</span>
          </Button>
          <Button type="submit" disabled={isSubmitting || years.length === 0}>
            {isSubmitting && <Spinner />}
            <span>
              {!request
                ? "Uitvraag plaatsen"
                : request.b_request_status === "rejected"
                  ? "Opslaan en opnieuw aanbieden"
                  : "Wijziging opslaan"}
            </span>
          </Button>
        </div>
      </div>

      <aside aria-label="Voorbeeld" className="hidden xl:sticky xl:top-4 xl:block">
        <Card>
          <CardHeader>
            <CardTitle>Zo zien bedrijven de uitvraag</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-0.5">
              {/* Keyed, so the placeholder and the typed title are separate elements */}
              {title.trim() ? (
                <h3 key="title" className="font-semibold wrap-break-word">
                  {title.trim()}
                </h3>
              ) : (
                <h3 key="placeholder" className="text-muted-foreground font-semibold">
                  Titel van de uitvraag
                </h3>
              )}
              <p className="text-muted-foreground text-sm">{`Van ${organizationName}`}</p>
            </div>
            <RequestSummary
              preview
              audience="farm"
              request={{
                b_request_purpose: purpose.trim(),
                b_report_type: reportType,
                b_request_years: years.map(Number),
                b_request_deadline: fromDateValue(deadline),
                b_request_access_end: fromDateValue(accessEnd),
                b_request_region: region,
                b_request_cultivations: cultivations,
                b_request_croprotations: croprotations,
                b_request_species: species,
                b_request_businessids: null,
                b_request_matching_fields_only: hasFieldCriteria && matchingFieldsOnly,
                b_request_link_only: linkOnly,
              }}
              labels={{
                cultivations: toLabels(cultivationOptions),
                species: toLabels(speciesOptions),
              }}
            />
          </CardContent>
        </Card>
      </aside>
    </Form>
  )
}
