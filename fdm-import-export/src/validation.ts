import z from "zod"
import { makeError } from "./error"

/** Thrown when the backend returns something unexpected. */
const InvalidBackendResponseError = makeError(
  500,
  "invalid_backend_response",
  "The legacy portal export service returned an invalid response.",
)

/** Parses the response from the legacy portal export service with the schema. */
export async function parseResponseBody<T>(schema: z.ZodType<T>, response: Response): Promise<T> {
  if (response.headers.get("Content-Type") !== "application/json") {
    throw new InvalidBackendResponseError()
  }

  let parsedBody: unknown
  try {
    parsedBody = await response.json()
  } catch (err) {
    throw new InvalidBackendResponseError(undefined, { cause: err })
  }

  const body = schema.safeParse(parsedBody)

  if (body.error) {
    throw new InvalidBackendResponseError(undefined, { cause: body.error })
  }

  return body.data
}
