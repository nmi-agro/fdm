import { getLivestockUnitFactor } from "@nmi-agro/fdm-calculator/browser"
import {
  checkPermission,
  createHerdWithAnimals,
  getAnimalCategoriesForFarm,
  getFarm,
  getFarms,
} from "@nmi-agro/fdm-core"
import { getDefaultHerdName } from "@nmi-agro/fdm-data"
import { cn } from "cn"
import { useState } from "react"
import {
  type ActionFunctionArgs,
  data,
  Form,
  type LoaderFunctionArgs,
  type MetaFunction,
  NavLink,
  useLoaderData,
  useNavigation,
} from "react-router"
import { redirectWithSuccess } from "remix-toast"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { AnimalCategoryCombobox } from "~/components/blocks/livestock/animal-category-combobox"
import { HerdArrivalField } from "~/components/blocks/livestock/herd-arrival-field"
import { RvoAnimalDevCard } from "~/components/blocks/rvo/animal-import-review"
import { RvoConnectCard } from "~/components/blocks/rvo/connect-card"
import { PageContainer } from "~/components/custom/page-container"
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbSeparator } from "~/components/ui/breadcrumb"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardFooter } from "~/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"
import { useKeyedState } from "~/hooks/use-keyed-state"
import { getRvoCredentials, getRvoIenrDevClient } from "~/integrations/rvo.server"
import { getSession } from "~/lib/auth.server"
import { getCalendar } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { formText } from "~/lib/form"
import { herdArrivalDefaultKey } from "~/lib/grazing-dates"
import { filterGrazingCategories, isGrazingCategory } from "~/lib/livestock-categories"
import { parseAnimalCount, parseHerdArrival } from "~/lib/livestock-events.server"
import { RVO_ANIMAL_IMPORT_FLAG } from "~/lib/rvo-animal-import.server"
import { getRvoMaintenance } from "~/lib/rvo-maintenance.server"
import { serverNow } from "~/lib/server-now.server"
import { isFeatureFlagEnabled } from "~/posthog.server"

export const handle: HelpHandle = { help: "veestapel" }

export const meta: MetaFunction = () => {
  return [
    { title: `Melkvee toevoegen | ${clientConfig.name}` },
    {
      name: "description",
      content: "Voeg uw eerste koppel toe om te starten met veestapel- en beweidingsbeheer.",
    },
  ]
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    const calendar = getCalendar(params)
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }

    const session = await getSession(request)

    const [farm, farms, allCategories] = await Promise.all([
      getFarm(fdm, session.principal_id, b_id_farm),
      getFarms(fdm, session.principal_id),
      getAnimalCategoriesForFarm(fdm, session.principal_id, b_id_farm),
    ])
    const categories = filterGrazingCategories(allCategories)

    const farmWritePermission = await checkPermission(
      fdm,
      "farm",
      "write",
      b_id_farm,
      session.principal_id,
      new URL(request.url).pathname,
      false,
    )

    if (!farmWritePermission) {
      throw data("U heeft geen schrijfrechten op dit bedrijf.", { status: 403 })
    }

    const farmOptions = farms.map((f) => ({
      b_id_farm: f.b_id_farm,
      b_name_farm: f.b_name_farm,
    }))

    // With the I&R import on, the page starts from RVO; it needs a year to fetch
    const canImportFromRvo =
      Number.isInteger(Number(calendar)) &&
      (await isFeatureFlagEnabled(session.principal_id, RVO_ANIMAL_IMPORT_FLAG, false))
    const rvoImport = canImportFromRvo
      ? {
          isRvoConfigured: getRvoCredentials() !== undefined,
          isDevMode: getRvoIenrDevClient() !== undefined,
          maintenance: await getRvoMaintenance(session.principal_id, "ienr"),
        }
      : null

    return {
      b_id_farm,
      b_name_farm: farm.b_name_farm,
      b_businessid_farm: farm.b_businessid_farm,
      calendar,
      farmOptions,
      categories,
      defaultArrivalDay: herdArrivalDefaultKey(calendar, serverNow()),
      rvoImport,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export async function action({ request, params }: ActionFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    const calendar = getCalendar(params)
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }

    const session = await getSession(request)

    const farmWritePermission = await checkPermission(
      fdm,
      "farm",
      "write",
      b_id_farm,
      session.principal_id,
      new URL(request.url).pathname,
      false,
    )
    if (!farmWritePermission) {
      throw data("U heeft geen schrijfrechten op dit bedrijf.", { status: 403 })
    }

    const formData = await request.formData()
    const l_id_category = formText(formData, "l_id_category")
    if (!l_id_category) {
      throw data("Diercategorie is verplicht.", { status: 400 })
    }
    // Without a name the herd is named after its category
    const l_herd_name =
      formText(formData, "l_herd_name").trim() || getDefaultHerdName(l_id_category)
    const categories = await getAnimalCategoriesForFarm(fdm, session.principal_id, b_id_farm)
    if (!isGrazingCategory(categories, l_id_category)) {
      throw data("Kies een diercategorie voor weidegang.", { status: 400 })
    }
    // 1 to 5000, also when a request bypasses the input's limits
    const count = parseAnimalCount(formText(formData, "count"))

    await createHerdWithAnimals(
      fdm,
      session.principal_id,
      b_id_farm,
      {
        l_herd_name,
        l_id_category,
      },
      count,
      { l_arriving_method: "born", l_arriving_date: parseHerdArrival(formData) },
    )

    return redirectWithSuccess(
      `/farm/${b_id_farm}/${calendar}/livestock`,
      `Koppel ${l_herd_name} aangemaakt met ${count} dieren.`,
    )
  } catch (error) {
    return handleActionError(error)
  }
}

export default function LivestockOnboarding() {
  const {
    b_id_farm,
    b_name_farm,
    b_businessid_farm,
    calendar,
    farmOptions,
    categories,
    defaultArrivalDay,
    rvoImport,
  } = useLoaderData<typeof loader>()
  // RVO first when it can fetch; during maintenance of I&R the own herd
  const [start, setStart] = useState<"rvo" | "manual">(
    rvoImport && rvoImport.maintenance?.status !== "active" ? "rvo" : "manual",
  )
  // Follows the chosen year until the user picks a day
  const [arrivalDay, setArrivalDay] = useKeyedState(defaultArrivalDay, (day) => day)
  // A second click while the herd is being created would create it twice
  const navigation = useNavigation()
  const startIntent = navigation.state === "idle" ? null : navigation.formData?.get("intent")
  const isStartingRvo = startIntent === "start_import" || startIntent === "start_dev_import"
  const rvoActionPath = `/farm/${b_id_farm}/${calendar}/livestock/rvo`

  const defaultCategory = categories.find((c) => c.l_id_category === "rvo_100") ?? categories[0]
  const [selectedCategory, setSelectedCategory] = useState(defaultCategory?.l_id_category ?? "")
  const hasCategories = categories.length > 0
  const [herdName, setHerdName] = useState(
    defaultCategory
      ? getDefaultHerdName(defaultCategory.l_id_category, defaultCategory.l_category)
      : "Koppel",
  )
  // Starts empty, so changing only the category does not create a number of animals by accident
  const [countText, setCountText] = useState("")
  const count = Number.parseInt(countText, 10)
  const hasCount = Number.isInteger(count) && count > 0

  // The new animals have no birth date, so they count the category's value for an unknown age
  const lsuFactor = getLivestockUnitFactor({ l_id_category: selectedCategory }).factor
  const totalLsu = hasCount
    ? (count * lsuFactor).toLocaleString("nl-NL", { maximumFractionDigits: 1 })
    : "—"

  const handleCategoryChange = (catId: string) => {
    setSelectedCategory(catId)
    const cat = categories.find((c) => c.l_id_category === catId)
    // The same name an import from RVO gives a new herd of this category
    if (cat) setHerdName(getDefaultHerdName(cat.l_id_category, cat.l_category))
  }

  return (
    <PageContainer className="bg-background">
      <Header
        action={{
          to: `/farm/${b_id_farm}/${calendar}/livestock`,
          label: "Terug naar Melkvee",
          disabled: false,
        }}
      >
        <HeaderFarm b_id_farm={b_id_farm} farmOptions={farmOptions} />
        <BreadcrumbSeparator className="hidden xl:block" />
        <BreadcrumbItem className="hidden xl:block">
          <BreadcrumbLink render={<NavLink to={`/farm/${b_id_farm}/${calendar}/livestock`} />}>
            Melkvee
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>Melkvee toevoegen</BreadcrumbItem>
      </Header>

      <div>
        <FarmTitle
          title="Melkvee toevoegen"
          description={
            rvoImport
              ? "Haal uw dieren op bij RVO, of voeg zelf een koppel toe met een aantal dieren. Daarna kunt u beweiding vastleggen en ziet u direct uw weidedagen en veebezetting."
              : "Voeg een koppel toe met een aantal dieren van één diercategorie. Daarna kunt u beweiding vastleggen en ziet u direct uw weidedagen en veebezetting."
          }
        />

        <FarmContent>
          <div className="mx-auto w-full max-w-6xl space-y-6">
            {rvoImport && <StartChoice value={start} onValueChange={setStart} />}
            {rvoImport && start === "rvo" ? (
              <div className="max-w-[40rem]">
                {rvoImport.isDevMode ? (
                  <RvoAnimalDevCard
                    calendar={calendar}
                    isStarting={isStartingRvo}
                    maintenance={rvoImport.maintenance}
                    actionPath={rvoActionPath}
                  />
                ) : (
                  <RvoConnectCard
                    kind="animals"
                    b_name_farm={b_name_farm}
                    b_businessid_farm={b_businessid_farm}
                    calendar={calendar}
                    kvkHref={`/farm/${b_id_farm}/settings/properties`}
                    isImporting={isStartingRvo}
                    isRvoConfigured={rvoImport.isRvoConfigured}
                    maintenance={rvoImport.maintenance}
                    actionPath={rvoActionPath}
                  />
                )}
              </div>
            ) : (
              // The form on the left; on a wide screen what it creates sits next to it
              <div className="grid w-full gap-8 lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] lg:items-start">
                <Card className="shadow-sm">
                  {/* The form is the card's only child, so it carries the card's spacing itself */}
                  {/* A client-side submit: a native form reloads the page and shows its toast twice */}
                  <Form method="post" className="flex flex-col gap-(--card-spacing)">
                    <CardContent className="space-y-6">
                      <FieldGroup>
                        <Field>
                          <FieldLabel htmlFor="category-select">Diercategorie *</FieldLabel>
                          {!hasCategories ? (
                            <p className="text-muted-foreground text-sm">
                              Voor dit bedrijf zijn geen diercategorieën beschikbaar, dus er kan nog
                              geen koppel worden toegevoegd. Neem contact op met de ondersteuning.
                            </p>
                          ) : (
                            <>
                              <AnimalCategoryCombobox
                                id="category-select"
                                categories={categories}
                                value={selectedCategory}
                                onValueChange={handleCategoryChange}
                              />
                              <input type="hidden" name="l_id_category" value={selectedCategory} />
                            </>
                          )}
                        </Field>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor="herd-name">Naam van de koppel *</FieldLabel>
                            <Input
                              id="herd-name"
                              name="l_herd_name"
                              value={herdName}
                              onChange={(e) => setHerdName(e.target.value)}
                              required
                            />
                          </Field>

                          <Field>
                            <FieldLabel htmlFor="animal-count">Aantal dieren *</FieldLabel>
                            <Input
                              id="animal-count"
                              name="count"
                              type="number"
                              min="1"
                              max="5000"
                              placeholder="bijv. 96"
                              value={countText}
                              onChange={(e) => setCountText(e.target.value)}
                              required
                            />
                          </Field>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <HerdArrivalField value={arrivalDay} onChange={setArrivalDay} />
                          <input type="hidden" name="l_arriving_date" value={arrivalDay} />
                        </div>
                      </FieldGroup>
                    </CardContent>

                    <CardFooter className="flex justify-between border-t">
                      <Button
                        variant="outline"
                        nativeButton={false}
                        render={<NavLink to={`/farm/${b_id_farm}/${calendar}/livestock`} />}
                      >
                        Annuleren
                      </Button>
                      <Button
                        type="submit"
                        disabled={
                          !hasCategories || !selectedCategory || navigation.state !== "idle"
                        }
                      >
                        Koppel aanmaken
                      </Button>
                    </CardFooter>
                  </Form>
                </Card>

                {/* What the form creates, without a container of its own; on a wide screen it lines
                up with the first field of the card */}
                <aside className="space-y-3 text-sm lg:pt-6" aria-labelledby="new-herd-result">
                  <h2 id="new-herd-result" className="font-medium">
                    Dit levert op
                  </h2>
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:max-w-xs">
                    <div>
                      <dt className="text-muted-foreground text-xs">Dieren</dt>
                      <dd className="font-semibold tabular-nums">
                        {hasCount ? count.toLocaleString("nl-NL") : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground text-xs">GVE</dt>
                      <dd className="font-semibold tabular-nums">{totalLsu}</dd>
                    </div>
                  </dl>
                  <p className="text-muted-foreground max-w-prose">
                    We maken {hasCount ? `${count} dieren` : "de dieren"} aan zonder oormerk. Vul ze
                    later aan met oormerk en levensnummer, of laat ze zoals ze zijn. Voor beweiding
                    invullen en veebezetting is het aantal genoeg.
                  </p>
                </aside>
              </div>
            )}
          </div>
        </FarmContent>
      </div>
    </PageContainer>
  )
}

const START_OPTIONS = [
  {
    value: "rvo",
    label: "Ophalen bij RVO",
    description:
      "Haal uw runderen, schapen, geiten en paarden op uit de I&R-registratie. Elk dier krijgt zijn levensnummer, en de koppels worden per diercategorie voorgesteld.",
  },
  {
    value: "manual",
    label: "Zelf een koppel invoeren",
    description:
      "Voer een koppel in met een aantal dieren, zonder levensnummers. U kunt de dieren later alsnog bij RVO ophalen.",
  },
] as const

/** How the user starts: from RVO, or with a herd of their own. */
function StartChoice({
  value,
  onValueChange,
}: {
  value: "rvo" | "manual"
  onValueChange: (value: "rvo" | "manual") => void
}) {
  return (
    <fieldset className="max-w-[40rem] space-y-2">
      <legend className="mb-2 text-sm font-medium">Hoe wilt u beginnen?</legend>
      <RadioGroup
        value={value}
        onValueChange={(next) => onValueChange(next as "rvo" | "manual")}
        className="gap-2"
      >
        {START_OPTIONS.map((option) => {
          const optionId = `start-${option.value}`
          const descriptionId = `${optionId}-description`
          return (
            <div
              key={option.value}
              className={cn(
                "relative flex items-start gap-3 rounded-md border p-3 transition-colors",
                "has-data-checked:border-primary has-data-checked:bg-primary/5",
                "has-[:focus-visible]:ring-ring/50 has-[:focus-visible]:ring-[3px]",
              )}
            >
              <RadioGroupItem
                id={optionId}
                value={option.value}
                aria-describedby={descriptionId}
                className="mt-0.5"
              />
              <div className="space-y-1">
                {/* The label stretches over the whole option, so the full row is clickable */}
                <label
                  htmlFor={optionId}
                  className="cursor-pointer text-sm font-medium after:absolute after:inset-0"
                >
                  {option.label}
                </label>
                <p id={descriptionId} className="text-muted-foreground text-sm text-pretty">
                  {option.description}
                </p>
              </div>
            </div>
          )
        })}
      </RadioGroup>
    </fieldset>
  )
}
