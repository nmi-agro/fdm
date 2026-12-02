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
})
