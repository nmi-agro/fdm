import { useEffect, useRef } from "react"
import { data, redirect, useActionData, useSubmit } from "react-router"
import { Spinner } from "~/components/ui/spinner"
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
      return data(importResult, 500)
    }

    const { steps } = importResult.data

    const b_id_farm_source: string | undefined = (
      steps.find((s) => s.functionName === "addFarm" && s.status !== "invalid")?.arguments as any
    )?.b_id_farm_source

    if (typeof b_id_farm_source === "undefined") {
      console.log("ERROR No farm was exported")
      return data({ result: "error", error: "No farm was exported." }, 500)
    }

    const finalSteps = autofixImportFarmSteps(b_id_farm_source, steps)

    // Import the farm
    const runImportStepsResult = await runImportSteps(fdm, session.principal_id, finalSteps)

    if (runImportStepsResult.result === "error") {
      throw runImportStepsResult
    }

    const { b_id_farm } = runImportStepsResult

    return redirect(`/farm/create/${b_id_farm}/${params.calendar}/fields`)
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

  if ((actionData as typeof actionData & { warning: string })?.warning) return null
  else if (actionData && (actionData as any).result === "error") {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle key="error">Er is iets misgegaan.</EmptyTitle>
          <EmptyDescription>{(actionData as any).error}</EmptyDescription>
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
