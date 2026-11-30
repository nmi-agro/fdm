import type { LoaderFunctionArgs } from "react-router"
import {
  assembleFertilizerPlan,
  buildFertilizerPlanPrompt,
  createFertilizerPlannerAgent,
  type FarmFieldSummary,
  runStreamAgent,
  sanitizeAdditionalContext,
  type SimulatedFieldPlan,
} from "@nmi-agro/fdm-agents"
import {
  type Fertilizer,
  fromKgPerHa,
  getCultivations,
  getCurrentSoilData,
  getFarm,
  getFertilizerParametersDescription,
  getFertilizers,
  getFields,
} from "@nmi-agro/fdm-core"
import type { ParsedPlan } from "~/components/blocks/gerrit/types"
import { captureEvent } from "~/lib/analytics.server"
import { getSession } from "~/lib/auth.server"
import { serverConfig } from "~/lib/config.server"
import { fdm } from "~/lib/fdm.server"
import { countGerritRequestsToday, getGerritDailyLimit } from "~/lib/gerrit-limit.server"
import {
  computePlanMetrics,
  getGerritPostHogTracking,
  getGerritSessionId,
  parseGerritFinalAnswer,
  prefetchGerritFarmData,
} from "~/lib/gerrit.server"
import { getMainCultivation } from "~/lib/hoofdteelt.server"
import PostHogClient from "~/posthog.server"

export async function loader({ request, url }: LoaderFunctionArgs) {
  const session = await getSession(request)

  const b_id_farm = url.searchParams.get("b_id_farm")
  const calendar = url.searchParams.get("calendar")

  if (!b_id_farm || !calendar) {
    return new Response("Missing parameters", { status: 400 })
  }

  const posthog = PostHogClient()
  const flags = posthog ? await posthog.evaluateFlags(session.principal_id) : null
  const isGerritEnabled = flags ? flags.isEnabled("gerrit", { defaultValue: true }) : true
  if (!isGerritEnabled) {
    return new Response("Feature is not enabled for this user", {
      status: 403,
    })
  }

  // Rate-limit check: enforce daily cap before opening the SSE stream.
  // Because EventSource cannot read non-2xx response bodies, over-limit is
  // signalled as an in-stream SSE error event rather than a 429 response.
  const [dailyLimit, usedToday] = await Promise.all([
    getGerritDailyLimit(session.principal_id),
    countGerritRequestsToday(session.principal_id),
  ])

  const strategies = {
    isOrganic: url.searchParams.get("isOrganic") === "true",
    fillManureSpace: url.searchParams.get("fillManureSpace") === "true",
    reduceAmmoniaEmissions: url.searchParams.get("reduceAmmoniaEmissions") === "true",
    keepNitrogenBalanceBelowTarget:
      url.searchParams.get("keepNitrogenBalanceBelowTarget") === "true",
    workOnRotationLevel: url.searchParams.get("workOnRotationLevel") === "true",
    isDerogation: url.searchParams.get("isDerogation") === "true",
    includeRenure: url.searchParams.get("includeRenure") === "true",
  }
  const additionalContext = url.searchParams.get("additionalContext") || ""
  const sessionId = getGerritSessionId(url)

  // Parse selectedFertilizerIds (allow only safe catalogue ID chars: alphanumeric, _, -)
  const SAFE_ID = /^[A-Za-z0-9_-]+$/
  const selectedFertilizerIdsRaw = url.searchParams.get("selectedFertilizerIds")
  let selectedFertilizerIds: string[] | undefined
  if (selectedFertilizerIdsRaw) {
    try {
      const parsed = JSON.parse(selectedFertilizerIdsRaw)
      if (Array.isArray(parsed)) {
        selectedFertilizerIds = parsed
          .filter((id): id is string => typeof id === "string" && SAFE_ID.test(id))
          .slice(0, 200)
      }
    } catch {}
  }
  const allowedFertilizerCatalogueIds = selectedFertilizerIds
  let clarifications: Array<{
    question: string
    selectedOptionLabels: string[]
    other?: string
  }> = []
  const clarificationsRaw = url.searchParams.get("clarifications")
  if (clarificationsRaw) {
    try {
      const parsed = JSON.parse(clarificationsRaw)
      if (Array.isArray(parsed)) {
        clarifications = parsed.map((c: any) => ({
          question: sanitizeAdditionalContext(String(c.question ?? ""), 200),
          selectedOptionLabels: (c.selectedOptionLabels ?? []).map((l: string) =>
            sanitizeAdditionalContext(String(l), 120),
          ),
          other: c.other ? sanitizeAdditionalContext(String(c.other), 200) : undefined,
        }))
      }
    } catch {
      // Ignore malformed clarifications — treat as none
    }
  }

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder()
      let isClosed = false

      request.signal.addEventListener("abort", () => {
        isClosed = true
        try {
          controller.close()
        } catch {}
      })

      const sendEvent = (event: string, data: any) => {
        if (isClosed) return
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
        } catch {
          isClosed = true
        }
      }

      const closeStream = () => {
        if (isClosed) return
        isClosed = true
        try {
          controller.close()
        } catch {}
      }

      // Send start event immediately so the client can show feedback
      // before the (potentially slow) database setup completes.
      sendEvent("start", {
        message: "Verbinding gemaakt, gegevens ophalen...",
      })

      captureEvent(session.principal_id, "gerrit_plan_requested", {
        b_id_farm,
        calendar,
        strategies,
      })

      // Reject if the user has reached their daily limit.
      if (dailyLimit !== Number.POSITIVE_INFINITY && usedToday >= dailyLimit) {
        sendEvent("error", {
          message: `Je hebt het dagelijkse limiet van ${dailyLimit} plannen bereikt. Probeer het morgen opnieuw.`,
          code: "RATE_LIMIT_EXCEEDED",
        })
        closeStream()
        return
      }

      try {
        const timeframe = {
          start: new Date(`${calendar}-01-01`),
          end: new Date(`${calendar}-12-31`),
        }

        const [farm, rawFields] = await Promise.all([
          getFarm(fdm, session.principal_id, b_id_farm),
          getFields(fdm, session.principal_id, b_id_farm, timeframe),
        ])
        if (isClosed) return

        const fieldsData = await Promise.all(
          rawFields.map(async (field) => {
            const [cultivations, soilData] = await Promise.all([
              getCultivations(fdm, session.principal_id, field.b_id, timeframe),
              getCurrentSoilData(fdm, session.principal_id, field.b_id),
            ])
            const mainCultivation = getMainCultivation(cultivations, calendar)
            const getSoilParam = (param: string) =>
              soilData.find((d) => d.parameter === param)?.value ?? null
            return {
              b_id: field.b_id,
              b_name: field.b_name || field.b_id,
              b_area: field.b_area,
              b_bufferstrip: field.b_bufferstrip,
              b_lu_catalogue: mainCultivation?.b_lu_catalogue || "Onbekend",
              b_lu_name: mainCultivation?.b_lu_name || "Onbekend gewas",
              b_lu_croprotation: mainCultivation?.b_lu_croprotation || null,
              b_lu_start: mainCultivation?.b_lu_start
                ? new Date(mainCultivation.b_lu_start).toISOString().split("T")[0]
                : null,
              b_soiltype_agr: getSoilParam("b_soiltype_agr") as string | null,
              b_gwl_class: getSoilParam("b_gwl_class") as string | null,
              a_som_loi: getSoilParam("a_som_loi") as number | null,
            }
          }),
        )
        if (isClosed) return

        const fieldsSummary: FarmFieldSummary[] = fieldsData.map((f) => ({
          b_id: f.b_id,
          b_name: f.b_name,
          b_area: f.b_area ?? 0,
          b_bufferstrip: f.b_bufferstrip ?? false,
          b_lu_catalogue: f.b_lu_catalogue,
          b_lu_name: f.b_lu_name,
          b_lu_croprotation: f.b_lu_croprotation,
          b_lu_start: f.b_lu_start,
          b_soiltype_agr: f.b_soiltype_agr,
          b_gwl_class: f.b_gwl_class,
          a_som_loi: f.a_som_loi,
        }))

        const fertilizers = await getFertilizers(fdm, session.principal_id, b_id_farm)
        if (isClosed) return

        const productiveFields = fieldsSummary.filter((f) => !f.b_bufferstrip && f.b_area)
        if (productiveFields.length === 0) {
          sendEvent("error", {
            message: "Er zijn geen percelen gevonden voor dit bedrijf. Voeg eerst percelen toe.",
          })
          closeStream()
          return
        }

        if (fertilizers.length === 0) {
          sendEvent("error", {
            message:
              "Er zijn geen meststoffen gevonden voor dit bedrijf. Voeg eerst meststoffen toe aan het bedrijf.",
          })
          closeStream()
          return
        }

        const agentContext = {
          principalId: session.principal_id,
          b_id_farm,
          calendar,
          strategies,
          additionalContext: additionalContext ?? "",
          ...(allowedFertilizerCatalogueIds ? { allowedFertilizerCatalogueIds } : {}),
        }

        sendEvent("status", {
          message: "Bedrijfsgegevens ophalen...",
          phase: "planning",
        })
        const prefetchedData = await prefetchGerritFarmData(agentContext, fieldsSummary)
        if (isClosed) return

        sendEvent("status", {
          message: "Gerrit start met het berekenen van het plan...",
          phase: "planning",
        })

        // The model is chosen on the server: the agent's default model.
        let simulatedFields: SimulatedFieldPlan[] | undefined
        const agent = createFertilizerPlannerAgent(
          fdm,
          serverConfig.integrations.gemini?.api_key,
          undefined,
          undefined,
          {
            nmiApiKey: serverConfig.integrations.nmi?.api_key,
            // null when a simulation starts, so a failed simulation leaves no plan
            onPlanSimulated: (fields) => {
              simulatedFields = fields ?? undefined
            },
          },
        )
        const prompt = buildFertilizerPlanPrompt(
          { b_id_farm, b_name_farm: farm.b_name_farm },
          strategies,
          calendar,
          additionalContext,
          fieldsSummary,
          clarifications,
          allowedFertilizerCatalogueIds,
          prefetchedData,
        )

        const agentStream = runStreamAgent(
          agent,
          prompt,
          agentContext,
          getGerritPostHogTracking(posthog, session.principal_id, sessionId, {
            phase: "plan",
            calendar,
            fieldCount: productiveFields.length,
            strategies,
          }),
          undefined,
          undefined,
          "gerrit-plan",
        )

        let rawResult = ""
        let structuredResponse: Record<string, unknown> | undefined

        for await (const event of agentStream) {
          if (isClosed) return
          if (event.event === "on_chain_end") {
            structuredResponse = event.data?.structuredResponse
            rawResult = event.data?.result || ""
          } else if (event.event === "error") {
            sendEvent("error", { message: event.data?.message })
            closeStream()
            return
          } else {
            sendEvent(event.event, event.data)
          }
        }

        if (isClosed) return

        // The applications come from the last simulation; the final answer adds the explanations.
        if (!simulatedFields) {
          sendEvent("error", {
            message: "Gerrit heeft geen plan doorgerekend. Probeer het opnieuw.",
          })
          closeStream()
          return
        }
        const finalAnswer = parseGerritFinalAnswer(structuredResponse, rawResult)
        const parsedPlan: ParsedPlan = assembleFertilizerPlan(finalAnswer, simulatedFields)
        if (!finalAnswer) {
          // The plan was simulated and checked, but its explanation is missing: say so
          console.warn(
            "[api.gerrit.stream] Gerrit gave no valid final answer; showing the plan without explanation",
          )
          parsedPlan.summary =
            "Gerrit heeft bij dit plan geen toelichting gegeven. De giften zijn wel doorgerekend en gecontroleerd."
        }

        const fertilizerParameterDescription = getFertilizerParametersDescription()
        const applicationMethods = fertilizerParameterDescription.find(
          (x: any) => x.parameter === "p_app_method_options",
        )

        const enrichedPlan = fieldsData.map((fd) => {
          const proposedField = parsedPlan.plan?.find((p) => p.b_id === fd.b_id)
          return {
            b_id: fd.b_id,
            b_name: fd.b_name,
            b_lu_catalogue: fd.b_lu_catalogue,
            b_lu_name: fd.b_lu_name,
            b_lu_croprotation: fd.b_lu_croprotation,
            b_area: fd.b_area,
            b_bufferstrip: fd.b_bufferstrip ?? false,
            applications: (proposedField?.applications || [])
              .map((app) => {
                if (
                  allowedFertilizerCatalogueIds &&
                  !allowedFertilizerCatalogueIds.includes(app.p_id_catalogue)
                ) {
                  console.warn(
                    `[api.gerrit.stream] Dropping application with non-allowlisted fertilizer ${app.p_id_catalogue} on field ${fd.b_id}`,
                  )
                  return null
                }
                const fert = fertilizers.find(
                  (f: Fertilizer) => f.p_id_catalogue === app.p_id_catalogue,
                )
                if (!fert) {
                  console.warn(
                    `[api.gerrit.stream] Dropping application with unknown fertilizer ${app.p_id_catalogue} on field ${fd.b_id}`,
                  )
                  return null
                }
                const methodMeta = applicationMethods?.options?.find(
                  (x: any) => x.value === app.p_app_method,
                )
                const p_app_amount_display = fromKgPerHa(
                  app.p_app_amount,
                  fert.p_app_amount_unit,
                  fert.p_density,
                )
                const unitConvertedAmount =
                  p_app_amount_display !== null
                    ? {
                        p_app_amount_display: p_app_amount_display,
                        p_app_amount_unit: fert.p_app_amount_unit,
                      }
                    : {
                        p_app_amount_display: app.p_app_amount,
                        p_app_amount_unit: "kg/ha",
                      }
                return {
                  ...app,
                  p_id_catalogue: app.p_id_catalogue,
                  ...unitConvertedAmount,
                  p_name_nl: fert.p_name_nl || app.p_id_catalogue,
                  p_type: fert.p_type || "other",
                  p_type_rvo: fert.p_type_rvo || null,
                  p_app_method_name: methodMeta?.label ?? app.p_app_method,
                }
              })
              .filter((app): app is NonNullable<typeof app> => app !== null),
            fieldMetrics: (proposedField as any)?.fieldMetrics ?? null,
            fieldSummary: proposedField?.fieldSummary ?? null,
          }
        })

        sendEvent("status", {
          message: "Plan berekenen en doorrekenen...",
          phase: "finalize",
        })

        const serverMetrics = await computePlanMetrics(
          session.principal_id,
          b_id_farm,
          calendar,
          enrichedPlan,
          fertilizers,
          serverConfig.integrations.nmi?.api_key,
        ).catch(() => null)

        if (isClosed) return

        for (const field of enrichedPlan) {
          field.fieldMetrics = serverMetrics?.fieldMetricsMap?.[field.b_id] ?? null
        }

        // Track successful plan generation for rate limiting.
        captureEvent(session.principal_id, "gerrit_plan_generated", {
          b_id_farm,
          calendar,
        })

        sendEvent("complete", {
          plan: {
            summary: parsedPlan.summary,
            plan: enrichedPlan,
            metrics: serverMetrics ? { farmTotals: serverMetrics.farmTotals } : null,
          },
          strategies,
        })
      } catch (error) {
        console.error("[api.gerrit.stream] Streaming error:", error)
        sendEvent("error", {
          message: "Er is een onverwachte fout opgetreden.",
        })
      } finally {
        closeStream()
      }
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}
