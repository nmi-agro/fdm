import { createContextKey, ROOT_CONTEXT } from "@opentelemetry/api"
import { describe, expect, it } from "vitest"
import { FdmContextManager } from "./context-manager"

const KEY = createContextKey("test")
const ctx = ROOT_CONTEXT.setValue(KEY, "value")

describe("FdmContextManager", () => {
  it("runs a function in a context, with its this and arguments", () => {
    const manager = new FdmContextManager()
    const owner = { name: "owner" }
    const result = manager.with(
      ctx,
      function (this: typeof owner, suffix: string) {
        return `${this.name}${suffix}:${String(manager.active().getValue(KEY))}`
      },
      owner,
      "!",
    )
    expect(result).toBe("owner!:value")
    expect(manager.active()).toBe(ROOT_CONTEXT)
  })

  it("binds a function to a context and leaves other values as they are", () => {
    const manager = new FdmContextManager()
    const bound = manager.bind(ctx, function (this: { n: number }, add: number) {
      return [this.n + add, manager.active().getValue(KEY)]
    })
    expect(bound.call({ n: 1 }, 2)).toEqual([3, "value"])
    const target = { not: "a function" }
    expect(manager.bind(ctx, target)).toBe(target)
  })

  it("has no active context after it is disabled", () => {
    const manager = new FdmContextManager().enable()
    manager.with(ctx, () => {
      manager.disable()
      expect(manager.active()).toBe(ROOT_CONTEXT)
    })
  })
})
