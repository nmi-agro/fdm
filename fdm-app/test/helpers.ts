/**
 * Helpers for the loader and action tests of the `integration` Vitest project.
 */
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router"
import { randomUUID } from "node:crypto"
import { afterAll, beforeAll } from "vitest"
import { serverConfig } from "~/lib/config.server"
import { fdm } from "~/lib/fdm.server"
import type { DemoFarmIds } from "../e2e/seed/demo-farm"
import type { TestUser } from "./session"
import { seedFarm } from "../e2e/seed"

/** The origin of the requests that the helpers build. */
export const TEST_ORIGIN = "http://localhost"

/**
 * Sets the NMI API key that `getNmiApiKey` returns, or removes it with `undefined`.
 *
 * Don't mock `~/integrations/nmi.server` for this: the files share a worker (`isolate: false`),
 * so a module that an earlier test file loaded keeps the real `getNmiApiKey`. The server config
 * is one shared object, so changing it reaches every module.
 *
 * @param apiKey - The key, or `undefined` for no key.
 */
export function setNmiApiKey(apiKey: string | undefined): void {
  serverConfig.integrations.nmi = apiKey ? { api_key: apiKey } : undefined
}

/**
 * Gives the tests of the calling file an NMI API key, and restores the configured key after
 * them. Pair it with a `fetch` stub, so no request leaves for the NMI API.
 *
 * @param apiKey - The key (default `test-key`).
 */
export function withNmiApiKey(apiKey = "test-key"): void {
  const configured = serverConfig.integrations.nmi
  beforeAll(() => setNmiApiKey(apiKey))
  afterAll(() => {
    serverConfig.integrations.nmi = configured
  })
}

/** The soil parameters of an NMI estimates answer; the stubs give each the value 1. */
const ESTIMATED_SOIL_PARAMETERS = [
  "a_al_ox",
  "a_ca_co",
  "a_ca_co_po",
  "a_caco3_if",
  "a_cec_co",
  "a_clay_mi",
  "a_cn_fr",
  "a_com_fr",
  "a_cu_cc",
  "a_fe_ox",
  "a_k_cc",
  "a_k_co",
  "a_k_co_po",
  "a_mg_cc",
  "a_mg_co",
  "a_mg_co_po",
  "a_n_pmn",
  "a_n_rt",
  "a_p_al",
  "a_p_cc",
  "a_p_ox",
  "a_p_rt",
  "a_p_sg",
  "a_p_wa",
  "a_ph_cc",
  "a_s_rt",
  "a_sand_mi",
  "a_silt_mi",
  "a_som_loi",
  "a_zn_cc",
  "b_gwl_ghg",
  "b_gwl_glg",
  "b_c_st03",
  "b_som_potential",
  "b_c_st03_potential",
  "b_c_delta",
]

/**
 * A small valid answer of the NMI estimates endpoint, for a `fetch` stub.
 *
 * @param cultivations - The BRP crop per year at the location; none for no crop.
 */
export function nmiEstimatesBody(cultivations: { year: number; b_lu_brp: number }[]) {
  return {
    data: {
      ...Object.fromEntries(ESTIMATED_SOIL_PARAMETERS.map((key) => [key, 1])),
      b_soiltype_agr: "dekzand",
      b_gwl_class: "IIb",
      cultivations,
      cultivations_advanced: [],
    },
  }
}

/**
 * A small square at a random location in the Netherlands, so its NMI estimates are not cached
 * yet by an earlier test run.
 */
export function randomSquare() {
  const lon = 5 + Math.random()
  const lat = 52 + Math.random()
  const d = 0.001
  return {
    type: "Polygon" as const,
    coordinates: [
      [
        [lon, lat],
        [lon + d, lat],
        [lon + d, lat + d],
        [lon, lat + d],
        [lon, lat],
      ],
    ],
  }
}

/** A seeded user with a `minimal` farm. */
export interface SeededUser {
  user: TestUser
  ids: DemoFarmIds
}

/**
 * Creates a user with a `minimal` farm (two fields with crops, fertilisation and a soil
 * analysis). Every call creates a new user, so tests do not share data.
 *
 * @param label - A short word for the e-mail address, which helps when reading the database.
 * @returns The user and the ids of its farm.
 */
export async function seedUserWithFarm(label = "user"): Promise<SeededUser> {
  const suffix = randomUUID().slice(0, 8)
  const user = {
    email: `${label}-${suffix}@example.com`,
    // The username plugin accepts only letters, digits, "_" and "."
    username: `${label.replace(/[^a-zA-Z0-9_.]/g, "_")}_${suffix}`,
    firstname: "Test",
    surname: label,
  }
  const ids = await seedFarm(fdm as unknown as Parameters<typeof seedFarm>[0], {
    variant: "minimal",
    user,
    requireEmptyDatabase: false,
  })
  return {
    user: {
      id: ids.principalId,
      email: user.email,
      firstname: user.firstname,
      surname: user.surname,
    },
    ids,
  }
}

/**
 * Builds the arguments of a route loader, as React Router passes them.
 *
 * @param path - The path of the request, such as `/farm/abc`.
 * @param params - The route params.
 * @returns The arguments for `loader(...)`.
 */
export function loaderArgs(path: string, params: Record<string, string>): LoaderFunctionArgs {
  const url = new URL(path, TEST_ORIGIN)
  return {
    request: new Request(url),
    url,
    params,
    context: {},
    unstable_pattern: "",
  } as unknown as LoaderFunctionArgs
}

/**
 * Builds the arguments of a route action for a submitted form.
 *
 * @param path - The path of the request.
 * @param params - The route params.
 * @param form - The form fields.
 * @returns The arguments for `action(...)`.
 */
export function actionArgs(
  path: string,
  params: Record<string, string>,
  form: Record<string, string>,
): ActionFunctionArgs {
  const url = new URL(path, TEST_ORIGIN)
  return {
    request: new Request(url, { method: "POST", body: new URLSearchParams(form) }),
    url,
    params,
    context: {},
    unstable_pattern: "",
  } as unknown as ActionFunctionArgs
}

/** What a loader or action returned or threw, in a form that is easy to assert on. */
export interface RouteResult {
  /** The HTTP status: 200 for plain data. */
  status: number
  /** The redirect target, for redirects. */
  location?: string
  /** The data, for `data(...)` and plain objects. */
  data?: unknown
}

/**
 * Runs a loader or action and normalises its outcome: plain data, `data(...)`, a `Response`
 * (such as a redirect), or any of these thrown.
 *
 * @param run - Calls the loader or action.
 * @returns The status, redirect target and data.
 */
export async function runRoute(run: () => Promise<unknown>): Promise<RouteResult> {
  let value: unknown
  try {
    value = await run()
  } catch (error) {
    value = error
    if (!(error instanceof Response) && !isDataWithInit(error)) throw error
  }
  if (value instanceof Response) {
    return { status: value.status, location: value.headers.get("Location") ?? undefined }
  }
  if (isDataWithInit(value)) {
    const location = new Headers(value.init?.headers).get("Location") ?? undefined
    return { status: value.init?.status ?? 200, location, data: value.data }
  }
  return { status: 200, data: value }
}

interface DataWithInit {
  type: "DataWithResponseInit"
  data: unknown
  init: ResponseInit | null
}

function isDataWithInit(value: unknown): value is DataWithInit {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    value.type === "DataWithResponseInit"
  )
}
