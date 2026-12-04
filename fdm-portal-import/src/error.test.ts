import { describe, expect, it } from "vitest"
import { handleError } from "./error"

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
