import { describe, expect, it, vi } from "vitest"
import { isPermissionDenied, tryCollectPerFarm } from "./per-farm"

const denied = () =>
  new Error("Exception for getFieldsForFarms", {
    cause: new Error("Principal does not have permission to perform this action"),
  })

describe("tryCollectPerFarm", () => {
  it("collects all farms in one batch when it succeeds", async () => {
    const collect = vi.fn(async (ids: string[]) => ids.map((id) => ({ id })))
    const onFarmError = vi.fn()

    const result = await tryCollectPerFarm(["a", "b"], collect, onFarmError)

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

    const result = await tryCollectPerFarm(["a", "b", "c"], collect, onFarmError)

    expect(result).toEqual([{ id: "a" }, { id: "c" }])
    expect(collect).toHaveBeenCalledTimes(4)
    expect(onFarmError).toHaveBeenCalledTimes(1)
    expect(onFarmError).toHaveBeenCalledWith(expect.any(Error), "b")
  })

  it("reports every farm and returns an empty list when every farm fails", async () => {
    const collect = vi.fn(async () => {
      throw new Error("Database unavailable")
    })
    const onFarmError = vi.fn()

    const result = await tryCollectPerFarm(["a", "b"], collect, onFarmError)

    expect(result).toEqual([])
    expect(onFarmError).toHaveBeenCalledTimes(2)
    expect(onFarmError).toHaveBeenCalledWith(expect.any(Error), "a")
    expect(onFarmError).toHaveBeenCalledWith(expect.any(Error), "b")
  })

  it("reports a single farm that fails without retrying it", async () => {
    const collect = vi.fn(async () => {
      throw new Error("Database error")
    })
    const onFarmError = vi.fn()

    const result = await tryCollectPerFarm(["a"], collect, onFarmError)

    expect(result).toEqual([])
    expect(collect).toHaveBeenCalledTimes(1)
    expect(onFarmError).toHaveBeenCalledWith(expect.any(Error), "a")
  })

  it("does not retry a permission denial of the batch", async () => {
    const collect = vi.fn(async () => {
      throw denied()
    })
    const onFarmError = vi.fn()

    await expect(tryCollectPerFarm(["a", "b"], collect, onFarmError)).rejects.toThrow(
      "Exception for getFieldsForFarms",
    )
    expect(collect).toHaveBeenCalledTimes(1)
    expect(onFarmError).not.toHaveBeenCalled()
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

    await expect(tryCollectPerFarm(["a", "b"], collect, onFarmError)).rejects.toSatisfy(
      isPermissionDenied,
    )
    expect(onFarmError).not.toHaveBeenCalled()
  })
})
