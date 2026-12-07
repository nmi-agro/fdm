import { addSoilAnalysis, getFields } from "@nmi-agro/fdm-core"
import { useEffect, useRef } from "react"
import { data, redirect, useActionData, useSubmit } from "react-router"
import { Spinner } from "~/components/ui/spinner"
import { getNmiApiKey, getSoilParameterEstimatesForGeometry } from "~/integrations/nmi.server"
import { getSession } from "~/lib/auth.server"
import { handleActionError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  autofixImportFarmSteps,
  importLegacyFarmOfUser,
  runImportSteps,
} from "~/lib/portal-import.server"
import { Empty, EmptyTitle, EmptyDescription, EmptyHeader } from "../components/ui/empty"
import { Route } from "./+types/farm.create.$calendar.import-from-portal.review"

export async function action({ params, request }: Route.ActionArgs) {
  try {
    const session = await getSession(request)
    const importResult = await importLegacyFarmOfUser(fdm, session.principal_id)

    if (importResult.result === "error") {
      return data(importResult.error, 500)
    }

    const { steps } = importResult.data

    console.log(steps.slice(0, 20))

    const b_id_farm_source: string | undefined = (
      steps.find((s) => s.functionName === "addFarm" && s.status !== "invalid")?.arguments as any
    )?.b_id_farm_source

    if (typeof b_id_farm_source === "undefined") {
      console.log("ERROR No farm was exported")
      return data("No farm was exported.", 500)
    }

    const finalSteps = autofixImportFarmSteps(b_id_farm_source, steps)

    return await fdm
      .transaction(async (tx) => {
        const runImportStepsResult = await runImportSteps(tx, session.principal_id, finalSteps)

        if (runImportStepsResult.result === "error") {
          throw runImportStepsResult
        }

        const { b_id_farm, fieldsRequiringSoilEstimates } = runImportStepsResult

        const nmiApiKey = getNmiApiKey()
        if (fieldsRequiringSoilEstimates.length > 0 && nmiApiKey) {
          const fields = new Map(
            fieldsRequiringSoilEstimates.length > 0
              ? await getFields(tx, session.principal_id, b_id_farm).then((fs) =>
                  fs.map((f) => [f.b_id, f]),
                )
              : [],
          )

          const batchSize = 50
          for (
            let batchStart = 0;
            batchStart < fieldsRequiringSoilEstimates.length;
            batchStart += batchSize
          ) {
            const batch = fieldsRequiringSoilEstimates.slice(batchStart, batchStart + batchSize)
            console.log("running for batch", batch)
            await Promise.all(
              batch.map(async (b_id) => {
                try {
                  const field = fields.get(b_id)
                  if (!field || field.b_geometry === null) return
                  const estimatesResponse = await getSoilParameterEstimatesForGeometry(
                    fdm,
                    field.b_geometry,
                    nmiApiKey,
                  )
                  await addSoilAnalysis(
                    fdm,
                    session.principal_id,
                    null,
                    "nl-other-nmi",
                    b_id,
                    null,
                    null,
                    estimatesResponse,
                  )
                } catch (err) {
                  handleActionError(err)
                }
              }),
            )
          }
        }

        return redirect(`/farm/create/${b_id_farm}/${params.calendar}/fields`)
      })
      .catch((err) => err)
  } catch (err) {
    return handleActionError(err)
  }
}

export default function PortalImportWizard() {
  const submit = useSubmit()
  const actionData = useActionData<typeof action>()

  const alreadyRequested = useRef(false)
  useEffect(() => {
    if (!alreadyRequested.current) {
      alreadyRequested.current = true

      submit({}, { method: "POST" })
    }
  }, [submit])

  if (actionData && actionData.result === "error") {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle key="error">Er is iets misgegaan.</EmptyTitle>
          <EmptyDescription>{actionData.error}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  } else {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle key="loading">
            <Spinner />
            Bezig met importeren...
          </EmptyTitle>
        </EmptyHeader>
      </Empty>
    )
  }
}
