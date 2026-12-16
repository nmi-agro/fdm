import { describe, expect, it, vi } from "vitest"
import { collectPerFarmOnFailure, isPermissionDenied } from "./per-farm"

const denied = () =>
  new Error("Exception for getFieldsForFarms", {
    cause: new Error("Principal does not have permission to perform this action"),
  })

describe("collectPerFarmOnFailure", () => {
  it("collects all farms in one batch when it succeeds", async () => {
    const collect = vi.fn(async (ids: string[]) => ids.map((id) => ({ id })))
    const onFarmError = vi.fn()

    const result = await collectPerFarmOnFailure(["a", "b"], collect, onFarmError)

    expect(result).toEqual([{ id: "a" }, { id: "b" }])
    expect(collect).toHaveBeenCalledTimes(1)
    expect(onFarmError).not.toHaveBeenCalled()
  })

  it("leaves out a farm that fails and keeps the others", async () => {
    const collect = vi.fn(async (ids: string[]) => {
      if (ids.includes("b")) throw new Error("Database error for farm b")
      return ids.map((id) => ({ id }))
    })
    const onFarmError = vi.fn()

    const result = await collectPerFarmOnFailure(["a", "b", "c"], collect, onFarmError)

    expect(result).toEqual([{ id: "a" }, { id: "c" }])
    expect(collect).toHaveBeenCalledTimes(4)
    expect(onFarmError).toHaveBeenCalledTimes(1)
    expect(onFarmError).toHaveBeenCalledWith(expect.any(Error), "b")
  })

  it("throws the batch error when every farm fails", async () => {
    const batchError = new Error("Database unavailable")
    const collect = vi.fn(async () => {
      throw batchError
    })

    await expect(collectPerFarmOnFailure(["a", "b"], collect, vi.fn())).rejects.toBe(batchError)
  })

  it("does not retry a permission denial of the batch", async () => {
    const collect = vi.fn(async () => {
      throw denied()
    })

    await expect(collectPerFarmOnFailure(["a", "b"], collect, vi.fn())).rejects.toThrow(
      "Exception for getFieldsForFarms",
    )
    expect(collect).toHaveBeenCalledTimes(1)
  })

  it("fails the whole collection when one farm is denied on its own", async () => {
    let call = 0
    const collect = vi.fn(async (ids: string[]) => {
      call++
      if (call === 1) throw new Error("Database error")
      if (ids[0] === "b") throw denied()
      return ids.map((id) => ({ id }))
    })
    const onFarmError = vi.fn()

    await expect(collectPerFarmOnFailure(["a", "b"], collect, onFarmError)).rejects.toSatisfy(
      isPermissionDenied,
    )
    expect(onFarmError).not.toHaveBeenCalled()
  })

  it("does not retry a single farm", async () => {
    const collect = vi.fn(async () => {
      throw new Error("Database error")
    })

    await expect(collectPerFarmOnFailure(["a"], collect, vi.fn())).rejects.toThrow("Database error")
    expect(collect).toHaveBeenCalledTimes(1)
  })
})
