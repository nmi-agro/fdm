import type { DataRequest } from "@nmi-agro/fdm-core"
import { format } from "date-fns"
import { useState } from "react"
import { Form, Link, useNavigation } from "react-router"
import { DateField } from "~/components/blocks/mineralization/date-field"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { Spinner } from "~/components/ui/spinner"
import { Textarea } from "~/components/ui/textarea"
import { MultiSelectField } from "./multi-select-field"
import { RegionField } from "./region-field"
import { CROPROTATION_LABELS } from "./util"

type Option = { value: string; label: string }

const CROPROTATION_OPTIONS = Object.entries(CROPROTATION_LABELS).map(([value, label]) => ({
  value,
  label,
}))

/** A date as `YYYY-MM-DD` for the date fields, or empty. */
function toDateValue(date: Date | null | undefined): string {
  return date ? format(date, "yyyy-MM-dd") : ""
}

/**
 * The form of a new or changed data request ("uitvraag"): what is asked, why, until when, and which
 * farms it is meant for. Changing a request makes a new version that farms accept again.
 */
export function DataRequestForm({
  request,
  reportTypeOptions,
  yearOptions,
  cultivationOptions,
  speciesOptions,
  cancelTo,
}: {
  /** The request as it is now; empty for a new request. */
  request?: DataRequest
  reportTypeOptions: Option[]
  yearOptions: string[]
  cultivationOptions: Option[]
  speciesOptions: Option[]
  cancelTo: string
}) {
  const navigation = useNavigation()
  const isSubmitting = navigation.state === "submitting"
  const [reportType, setReportType] = useState(
    request?.b_report_type ?? reportTypeOptions[0]?.value ?? "",
  )
  const [years, setYears] = useState<string[]>(
    request?.b_request_years.map(String) ?? [yearOptions[0]],
  )
  const [deadline, setDeadline] = useState(toDateValue(request?.b_request_deadline))
  const [accessEnd, setAccessEnd] = useState(toDateValue(request?.b_request_access_end))
  const [linkOnly, setLinkOnly] = useState(request?.b_request_link_only ?? false)
  // Years that the request asks for but that are no longer in the calendar stay selectable
  const allYears = [...new Set([...yearOptions, ...years])].sort().reverse()

  return (
    <Form method="post" className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Wat vraag je?</CardTitle>
          <CardDescription>Bedrijven zien dit voordat ze besluiten deel te nemen.</CardDescription>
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
                defaultValue={request?.b_request_title}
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
                defaultValue={request?.b_request_purpose}
              />
              <FieldDescription>
                Waarvoor gebruikt je organisatie de rapporten, en wie krijgt ze te zien?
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
              <FieldDescription>
                Per jaar dient een bedrijf één rapport in. Je organisatie kan per soort rapport en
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
          <CardDescription>
            Rapporten die na de deadline binnenkomen, neem je nog aan; ze zijn gemarkeerd als
            &quot;na de deadline&quot;. Na het einde van de toegang kan je organisatie de rapporten
            niet meer openen en kunnen bedrijven niet meer deelnemen.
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
          <CardDescription>
            Een bedrijf hoort bij de doelgroep als het aan alle onderdelen voldoet die je invult.
            Laat je alles leeg, dan is de uitvraag voor alle bedrijven. Een bedrijf dat niet bij de
            doelgroep hoort, ziet de uitvraag niet. Wil je alleen bepaalde bedrijven? Vul dan de
            KvK-nummers in.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <RegionField defaultRegion={request?.b_request_region ?? null} />
            <MultiSelectField
              name="b_request_cultivations"
              label="Gewassen"
              description="Bedrijven die in een gevraagd jaar een van deze gewassen telen."
              placeholder="Zoek een gewas"
              options={cultivationOptions}
              defaultValues={request?.b_request_cultivations ?? null}
            />
            <MultiSelectField
              name="b_request_croprotations"
              label="Gewasgroepen"
              description="Bedrijven die in een gevraagd jaar een gewas uit een van deze groepen telen."
              placeholder="Zoek een gewasgroep"
              options={CROPROTATION_OPTIONS}
              defaultValues={request?.b_request_croprotations ?? null}
            />
            <MultiSelectField
              name="b_request_species"
              label="Diersoorten"
              description="Bedrijven die in een gevraagd jaar dieren van een van deze soorten houden."
              placeholder="Zoek een diersoort"
              options={speciesOptions}
              defaultValues={request?.b_request_species ?? null}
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
              <FieldDescription>
                Alleen beheerders van je organisatie zien deze lijst. Bedrijven zien niet dat de
                uitvraag een lijst gebruikt.
              </FieldDescription>
            </Field>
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
                <FieldDescription>
                  De uitvraag staat dan niet bij de rapporten van bedrijven. De link is voor alle
                  bedrijven dezelfde: wie hem doorgestuurd krijgt en bij de doelgroep hoort, kan ook
                  deelnemen. Wil je alleen bepaalde bedrijven, vul dan ook de KvK-nummers in.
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
          <span>{request ? "Wijziging opslaan" : "Uitvraag plaatsen"}</span>
        </Button>
      </div>
    </Form>
  )
}
