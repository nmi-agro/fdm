import { describe, expect, it } from "vitest"
import { handleError, handleErrorResponse, ResponseError } from "./error"

describe("handleError", () => {
  it("should pass through fdm-core authorization errors", () => {
    const err = handleError(
      new Error("Principal does not have permission to perform this action"),
      "Exception for handleError tests",
    )

    expect(err.message).toBe("Principal does not have permission to perform this action")
    expect(err.status).toBe(403)
    expect(err.code).toBe("forbidden")
  })

  it("should wrap exceptions that are not Error objects, with a warning", () => {
    const err = handleError({}, "Exception for handleError tests")

    expect(err.message).toBe("Exception for handleError tests")
    expect(err.cause).toBeInstanceOf(Error)
    expect((err.cause as Error)?.message).toBe(
      `This value was thrown as is, not through an Error: {}`,
    )
  })

  it("should wrap exceptions that are not Error objects and not JSONable, with a warning", () => {
    const err = handleError(BigInt(31415926536), "Exception for handleError tests")

    expect(err.message).toBe("Exception for handleError tests")
    expect(err.cause).toBeInstanceOf(Error)
    expect((err.cause as Error)?.message).toBe(
      `This value was thrown as is, not through an Error: [Unable to stringify the thrown value]`,
    )
  })
})

describe("handleErrorResponse", () => {
  it("should wrap with a message that includes the status and the status text", () => {
    const response = new Response(null, {
      status: 429,
      statusText: "Rate Limit Exceeded",
    })

    const err = handleErrorResponse(response)

    expect(err).toBeInstanceOf(ResponseError)
    const responseError = err as InstanceType<typeof ResponseError>
    expect(responseError.message).toBe("Received error response: 429 Rate Limit Exceeded")
    expect(responseError.code).toBe("too_many_requests")
    expect(responseError.status).toBe(429)
  })

  it("should handle unknown error status codes", () => {
    const response = new Response(null, {
      status: 502,
    })

    const err = handleErrorResponse(response)

    expect(err).toBeInstanceOf(ResponseError)
    const responseError = err as InstanceType<typeof ResponseError>
    expect(responseError.message).toBe("Received error response: 502 Unknown Error")
    expect(responseError.code).toBe("unknown_error")
    expect(responseError.status).toBe(502)
  })

  it("should produce a status text when the status code is known to ease debugging a bit", () => {
    const response = new Response(null, {
      status: 404,
    })

    const err = handleErrorResponse(response)

    expect(err).toBeInstanceOf(ResponseError)
    const responseError = err as InstanceType<typeof ResponseError>
    expect(responseError.message).toBe("Received error response: 404 Not Found")
    expect(responseError.code).toBe("not_found")
    expect(responseError.status).toBe(404)
  })
})
