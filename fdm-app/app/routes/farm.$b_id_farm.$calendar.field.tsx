import { calculateNlv } from "@nmi-agro/fdm-calculator"
import {
  type Cultivation,
  type CurrentSoilData,
  checkPermission,
  getCultivationsForFarm,
  getCultivationsFromCatalogue,
  getCurrentSoilDataForFarm,
  getDrainagesForFarm,
  getFarms,
  getFertilizerApplicationsForFarm,
  getFertilizers,
  getFields,
  getSoilAnalysesForFarm,
  updateField,
} from "@nmi-agro/fdm-core"
import { getLastCultivationAvailabilityYear } from "@nmi-agro/fdm-data"
import { format } from "date-fns"
import { useEffect, useMemo } from "react"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  Outlet,
  redirect,
  useFetcher,
  useLoaderData,
} from "react-router"
import { dataWithSuccess } from "remix-toast"
import type { CultivationSuggestion } from "~/lib/cultivation-suggestion.server"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { optionLabel } from "~/components/blocks/drainage/format"
import { AddFieldsButtons } from "~/components/blocks/farm-dashboard/add-fields-menu"
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { buildColumns, type FieldExtended } from "~/components/blocks/fields/columns"
import { DataTable } from "~/components/blocks/fields/table"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { PageContainer } from "~/components/custom/page-container"
import { BreadcrumbItem, BreadcrumbSeparator } from "~/components/ui/breadcrumb"
import { getRvoCredentials } from "~/integrations/rvo.server"
import { getSession } from "~/lib/auth.server"
import { isBcsAnalysis } from "~/lib/bcs"
import { bcsRawInputsFromData, deriveBcsContextFromRawInputs } from "~/lib/bcs-derived.server"
import { computeBcs } from "~/lib/bcs.server"
import { getContextualDate, getTimeframe } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { isCultivationUnavailableInPeriod } from "~/lib/cultivation-availability"
import { getDrainageOptions } from "~/lib/drainage-options.server"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { getMainCultivation } from "~/lib/hoofdteelt.server"
import { useFieldFilterStore } from "~/store/field-filter"

export const handle: HelpHandle = { help: "percelen" }

export const meta: MetaFunction = () => {
  return [
    { title: `Percelen | ${clientConfig.name}` },
    {
      name: "description",
      content:
        "Beheer al uw percelen op één plek. Bekijk een overzicht van alle percelen binnen uw bedrijf met hun belangrijkste kenmerken.",
    },
  ]
}

/**
 * Retrieves and processes farm and field options for the specified farm ID based on the current user session.
 *
 * This loader function extracts the active farm ID from the route parameters and uses the user's session to:
 * - Fetch all farms associated with the user, redirecting to the farms overview if none exist.
 * - Validate and map the farms into selectable options.
 * - Retrieve and validate the fields for the active farm, rounding each field's area and sorting the fields alphabetically.
 *
 * @throws {Response} When the required farm ID is missing from the route parameters.
 * @throws {Error} When a farm or field lacks the necessary data structure.
 *
 * @returns An object containing:
 * - b_id_farm: The active farm ID.
 * - farmOptions: An array of validated farm options.
 * - fieldOptions: A sorted array of processed field options.
 * - userName: The name of the current user.
 * - farmWritePermission: A Boolean indicating if the user is able to add fields to the farm. Set to true if the information could not be obtained.
 */
export async function loader({ request, params, url }: LoaderFunctionArgs) {
  try {
    // This route renders the fields table only on its own path; child routes are full pages,
    // so an empty layout is rendered for them
    if (params.b_id_farm && params.calendar) {
      const base = `/farm/${params.b_id_farm}/${params.calendar}/field`

      const toTest = url.pathname.endsWith("/")
        ? url.pathname.substring(0, url.pathname.length - 1)
        : url.pathname
      if (toTest !== base) {
        return {
          shouldShowLayout: false,
          b_id_farm: params.b_id_farm,
          calendar: params.calendar,
          farmOptions: [],
          fieldOptions: [],
          fieldsExtended: [],
          loadCultivationSuggestions: false,
          userName: "",
          farmWritePermission: false,
          isRvoConfigured: false,
        }
      }
    }

    // Get the active farm
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("missing: b_id_farm", {
        status: 400,
        statusText: "missing: b_id_farm",
      })
    }

    // Get the session
    const session = await getSession(request)

    // Get timeframe from calendar store
    const timeframe = getTimeframe(params)

    // Get a list of possible farms of the user
    const farms = await getFarms(fdm, session.principal_id)

    // Redirect to farms overview if user has no farm
    if (farms.length === 0) {
      return redirect("./farm")
    }

    // Get farms to be selected
    const farmOptions = farms.map((farm) => {
      if (!farm?.b_id_farm || !farm?.b_name_farm) {
        throw new Error("Invalid farm data structure")
      }
      return {
        b_id_farm: farm.b_id_farm,
        b_name_farm: farm.b_name_farm,
      }
    })

    const calendar = params.calendar ?? new Date().getFullYear().toString()

    // Read everything the table needs at farm level, in parallel, so the number of queries
    // does not grow with the number of fields
    const [
      fields,
      fertilizers,
      cultivationsForFarm,
      cultivationsCatalogue,
      lastCultivationAvailabilityYear,
      fertilizerApplicationsForFarm,
      currentSoilDataForFarm,
      soilAnalysesForFarm,
      drainagesForFarm,
      farmWritePermission,
    ] = await Promise.all([
      getFields(fdm, session.principal_id, b_id_farm, timeframe),
      getFertilizers(fdm, session.principal_id, b_id_farm),
      getCultivationsForFarm(fdm, session.principal_id, b_id_farm, timeframe),
      getCultivationsFromCatalogue(fdm, session.principal_id, b_id_farm),
      getLastCultivationAvailabilityYear(),
      getFertilizerApplicationsForFarm(fdm, session.principal_id, b_id_farm, timeframe),
      getCurrentSoilDataForFarm(fdm, session.principal_id, b_id_farm, timeframe),
      getSoilAnalysesForFarm(fdm, session.principal_id, b_id_farm, {
        start: undefined,
        end: timeframe?.end,
      }),
      getDrainagesForFarm(fdm, session.principal_id, b_id_farm, timeframe),
      // A field inherits its permissions from its farm, so this also answers the write
      // permission of each field
      checkPermission(fdm, "farm", "write", b_id_farm, session.principal_id, url.pathname, false),
    ])

    const drainageOptions = getDrainageOptions()

    const fieldOptions = fields.map((field) => {
      if (!field?.b_id || !field?.b_name) {
        throw new Error("Invalid field data structure")
      }
      return {
        b_id: field.b_id,
        b_name: field.b_name,
        b_area: Math.round((field.b_area ?? 0) * 10) / 10,
      }
    })

    // The catalogue holds the years in which each RVO crop code is available.
    const availabilityYearsByCatalogue = new Map(
      cultivationsCatalogue.map((item) => [item.b_lu_catalogue, item.b_lu_ya]),
    )

    // The latest BCS assessment of each field, up to the end of this calendar year
    const latestBcsByField = new Map(
      fields.map((field) => {
        const latestBcs = (soilAnalysesForFarm.get(field.b_id) ?? [])
          .filter(isBcsAnalysis)
          .sort((a, b) => {
            const da = a.b_sampling_date?.getTime() ?? 0
            const db = b.b_sampling_date?.getTime() ?? 0
            return db - da
          })[0]
        return [field.b_id, latestBcs] as const
      }),
    )

    // The BCS lab context uses all soil data and cultivations of a field, without the
    // calendar's timeframe. Read them once for the farm, and only when a field has a BCS.
    const hasBcs = [...latestBcsByField.values()].some((latestBcs) => latestBcs !== undefined)
    const [allSoilDataForFarm, allCultivationsForFarm] = hasBcs
      ? await Promise.all([
          getCurrentSoilDataForFarm(fdm, session.principal_id, b_id_farm),
          // Like the per-field read before, a failed cultivation read only narrows the BCS context
          getCultivationsForFarm(fdm, session.principal_id, b_id_farm).catch(
            () => new Map<string, Cultivation[]>(),
          ),
        ])
      : [new Map<string, CurrentSoilData>(), new Map<string, Cultivation[]>()]

    const fieldsExtended = fields.map((field) => {
      const cultivations = (cultivationsForFarm.get(field.b_id) ?? []).map((cultivation) => ({
        ...cultivation,
        availabilityWarning: isCultivationUnavailableInPeriod(
          cultivation,
          availabilityYearsByCatalogue.get(cultivation.b_lu_catalogue),
          lastCultivationAvailabilityYear,
        ),
      }))

      const fertilizerApplications = fertilizerApplicationsForFarm.get(field.b_id) ?? []

      const fertilizersFiltered = fertilizers.filter((fertilizer) => {
        return fertilizerApplications.some((application) => {
          return application.p_id === fertilizer.p_id
        })
      })

      const currentSoilData = currentSoilDataForFarm.get(field.b_id) ?? []
      const a_som_loi = Number(currentSoilData.find((x) => x.parameter === "a_som_loi")?.value ?? 0)
      const existingNlv = currentSoilData.find(
        (x) => x.parameter === "d_n_supply_base" && x.value != null,
      )?.value
      const clayVal = currentSoilData.find((x) => x.parameter === "a_clay_mi")?.value
      const cnVal = currentSoilData.find((x) => x.parameter === "a_cn_fr")?.value
      const somVal = currentSoilData.find((x) => x.parameter === "a_som_loi")?.value
      const d_n_supply_base =
        typeof existingNlv === "number"
          ? existingNlv
          : typeof somVal === "number" && typeof clayVal === "number" && typeof cnVal === "number"
            ? Math.round(
                calculateNlv({
                  a_clay_mi: clayVal,
                  a_cn_fr: cnVal,
                  a_som_loi: somVal,
                }) * 10,
              ) / 10
            : null
      const b_soiltype_agr = String(
        currentSoilData.find((x) => x.parameter === "b_soiltype_agr")?.value ?? "",
      )

      const latestBcs = latestBcsByField.get(field.b_id)
      const bcs = latestBcs
        ? (() => {
            const { labContext } = deriveBcsContextFromRawInputs(
              bcsRawInputsFromData(
                allSoilDataForFarm.get(field.b_id) ?? [],
                allCultivationsForFarm.get(field.b_id) ?? [],
              ),
              new Date(latestBcs.b_sampling_date ?? latestBcs.a_date ?? new Date()),
            )
            const { d_bcs, scoreColor, scoreLabel } = computeBcs(
              {
                a_ss_bcs: latestBcs.a_ss_bcs,
                a_sc_bcs: latestBcs.a_sc_bcs,
                a_rd_bcs: latestBcs.a_rd_bcs,
                a_ew_bcs: latestBcs.a_ew_bcs,
                a_cc_bcs: latestBcs.a_cc_bcs,
                a_gs_bcs: latestBcs.a_gs_bcs,
                a_p_bcs: latestBcs.a_p_bcs,
                a_c_bcs: latestBcs.a_c_bcs,
                a_rt_bcs: latestBcs.a_rt_bcs,
              },
              labContext ?? undefined,
            )
            return {
              a_id: latestBcs.a_id,
              d_bcs,
              scoreColor,
              scoreLabel,
            }
          })()
        : null

      return {
        b_id: field.b_id,
        b_name: field.b_name,
        cultivations: cultivations,
        fertilizers: fertilizersFiltered,
        d_n_supply_base: d_n_supply_base,
        a_som_loi: a_som_loi,
        b_soiltype_agr: b_soiltype_agr,
        b_area: Math.round((field.b_area ?? 0) * 10) / 10,
        b_bufferstrip: field.b_bufferstrip,
        // The newest drainage in the period
        drainage: optionLabel(
          drainageOptions.types,
          drainagesForFarm.get(field.b_id)?.[0]?.b_drain_type ?? null,
        ),
        has_write_permission: farmWritePermission,
        bcs,
        missingMainCultivation: !getMainCultivation(cultivations, calendar),
      }
    })

    // The cultivation suggestions come from the NMI API, so the page loads them separately
    // (see `farm.$b_id_farm.$calendar.cultivation-suggestions.ts`). That keeps this loader to
    // database reads, so the sidebar can prefetch it.
    const loadCultivationSuggestions = fieldsExtended.some((field) => field.missingMainCultivation)

    // Return user information from loader
    return {
      shouldShowLayout: true,
      b_id_farm: b_id_farm,
      calendar,
      farmOptions: farmOptions,
      fieldOptions: fieldOptions,
      fieldsExtended: fieldsExtended,
      loadCultivationSuggestions,
      userName: session.userName,
      farmWritePermission: farmWritePermission,
      isRvoConfigured: getRvoCredentials() !== undefined,
      // For adding a drainage to the selected fields
      drainage: {
        options: drainageOptions,
        defaultDate: format(getContextualDate(calendar, 1, 1), "yyyy-MM-dd"),
      },
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/**
 * Renders a user interface for selecting or creating a field within a farm.
 *
 * This component retrieves loader data to access the available farm options, field options, and user information.
 * Depending on whether fields exist, it either displays:
 * - A welcome screen prompting the user to create a new field if no fields are present.
 * - A list of existing fields with selection controls and a time-based greeting for navigation.
 *
 * @example
 * <FarmFieldIndex />
 */
export default function FarmFieldIndex() {
  const loaderData = useLoaderData<typeof loader>()
  const { showProductiveOnly } = useFieldFilterStore()

  const columns = useMemo(
    () => buildColumns(loaderData.b_id_farm, loaderData.calendar ?? ""),
    [loaderData.b_id_farm, loaderData.calendar],
  )

  // The cultivation suggestions come from the NMI API, so they load after the table renders. The
  // fetcher has its own key per farm and year, so the suggestions of another farm or year never
  // show while new ones load.
  const suggestionsUrl = loaderData.loadCultivationSuggestions
    ? `/farm/${loaderData.b_id_farm}/${loaderData.calendar}/cultivation-suggestions`
    : null
  const suggestionsFetcher = useFetcher<{ suggestions: Record<string, CultivationSuggestion> }>({
    key: `cultivation-suggestions:${loaderData.b_id_farm}:${loaderData.calendar}`,
  })
  const { load: loadSuggestions } = suggestionsFetcher
  useEffect(() => {
    if (suggestionsUrl) void loadSuggestions(suggestionsUrl)
  }, [suggestionsUrl, loadSuggestions])
  const suggestions = suggestionsUrl ? suggestionsFetcher.data?.suggestions : undefined

  const filteredFields = loaderData.fieldsExtended
    .filter((field) => {
      if (!showProductiveOnly) {
        return true
      }
      return field.b_bufferstrip === false
    })
    .map((field) => ({
      ...field,
      // Only for fields that still lack a main cultivation: after a suggestion is accepted, the
      // table reloads before the suggestions do
      cultivationSuggestion: field.missingMainCultivation ? suggestions?.[field.b_id] : undefined,
    }))

  const currentFarmName =
    loaderData.farmOptions.find((farm) => farm.b_id_farm === loaderData.b_id_farm)?.b_name_farm ??
    ""

  if (!loaderData.shouldShowLayout) {
    return <Outlet />
  }

  return (
    <PageContainer>
      <Header
        action={{
          to: `/farm/${loaderData.b_id_farm}`,
          label: "Terug naar bedrijf",
          disabled: false,
        }}
      >
        <HeaderFarm b_id_farm={loaderData.b_id_farm} farmOptions={loaderData.farmOptions} />

        <BreadcrumbSeparator />
        <BreadcrumbItem className="hidden md:block">Percelen</BreadcrumbItem>
      </Header>
      <div>
        {loaderData.fieldOptions.length === 0 ? (
          <>
            <FarmTitle
              title={`Percelen van ${currentFarmName}`}
              description="Dit bedrijf heeft nog geen percelen"
            />
            <FarmContent>
              <div className="max-w-3xl space-y-4 pb-10">
                <p className="text-muted-foreground text-sm">
                  {loaderData.farmWritePermission
                    ? "Voeg de percelen van dit bedrijf toe op een van deze manieren."
                    : "Alleen gebruikers met schrijfrechten kunnen percelen toevoegen."}
                </p>
                {loaderData.farmWritePermission && loaderData.calendar && (
                  <AddFieldsButtons
                    b_id_farm={loaderData.b_id_farm}
                    calendar={loaderData.calendar}
                    isRvoConfigured={loaderData.isRvoConfigured}
                  />
                )}
              </div>
            </FarmContent>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <FarmTitle
                title={`Percelen van ${currentFarmName}`}
                description="Selecteer een perceel voor details of voeg een nieuw perceel toe."
              />
            </div>
            <FarmContent>
              <div className="flex flex-col space-y-8 pb-10 lg:flex-row lg:space-y-0 lg:space-x-12">
                <DataTable
                  columns={columns}
                  data={filteredFields as FieldExtended[]}
                  canAddItem={loaderData.farmWritePermission}
                  isRvoConfigured={loaderData.isRvoConfigured}
                  drainage={loaderData.drainage}
                />
              </div>
            </FarmContent>
          </>
        )}
        <Outlet />
      </div>
    </PageContainer>
  )
}

export async function action({ request }: ActionFunctionArgs) {
  try {
    const session = await getSession(request)
    const formData = await request.formData()
    const b_id = formData.get("b_id")
    if (!b_id || typeof b_id !== "string") {
      throw data("missing: b_id", {
        status: 400,
        statusText: "missing: b_id",
      })
    }
    const b_bufferstrip = formData.get("b_bufferstrip") === "true"

    await updateField(
      fdm,
      session.principal_id,
      b_id,
      undefined, // b_name
      undefined, // b_id_source
      undefined, // b_geometry
      undefined, // b_start
      undefined, // b_acquiring_method
      undefined, // b_end
      b_bufferstrip,
    )

    return dataWithSuccess(null, {
      message: "Bufferstrook status bijgewerkt.",
    })
  } catch (error) {
    return handleActionError(error)
  }
}
