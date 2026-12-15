import type { DataRequest } from "@nmi-agro/fdm-core"
import { useState } from "react"
import { Form, Link, useNavigation } from "react-router"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Spinner } from "~/components/ui/spinner"
import { RequestSummary } from "./request-summary"

/**
 * The form of an approved data request. Farms agreed to what it asks, so only its title and
 * whether it is reached only through the invitation link change; the rest is shown as it is.
 */
export function ApprovedRequestForm({
  request,
  labels,
  cancelTo,
}: {
  request: DataRequest
  /** The names of the cultivations and animal species the request asks for, by code. */
  labels: { cultivations: Record<string, string>; species: Record<string, string> }
  cancelTo: string
}) {
  const navigation = useNavigation()
  const isSubmitting = navigation.state === "submitting"
  const [linkOnly, setLinkOnly] = useState(request.b_request_link_only)

  return (
    <Form method="post" className="space-y-6">
      {/* Tells the action which form this is: the full form must not save an approved request */}
      <input type="hidden" name="form_mode" value="approved" />
      <Card>
        <CardHeader>
          <CardTitle>Wat u kunt wijzigen</CardTitle>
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
                defaultValue={request.b_request_title}
              />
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
                <FieldDescription className="max-w-prose">
                  De uitvraag staat dan niet bij de rapporten van bedrijven. Bedrijven die al
                  deelnemen, houden haar.
                </FieldDescription>
              </FieldContent>
              <input type="hidden" name="b_request_link_only" value={String(linkOnly)} />
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Wat de uitvraag vraagt</CardTitle>
          <CardDescription className="max-w-prose">
            Wilt u iets anders vragen? Beëindig dan deze uitvraag en plaats een nieuwe.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RequestSummary request={request} labels={labels} />
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" nativeButton={false} render={<Link to={cancelTo} />}>
          <span>Annuleren</span>
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Spinner />}
          <span>Wijziging opslaan</span>
        </Button>
      </div>
    </Form>
  )
}
