import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  claimFarmWarmup,
  FARM_WARMUP_FLAG,
  FARM_WARMUP_INTERVAL_MS,
  releaseFarmWarmup,
  useFarmWarmup,
} from "./use-farm-warmup"

const flags = vi.hoisted(() => ({ value: undefined as boolean | undefined, asked: [] as string[] }))

// Run the hook as a plain function: the effect runs at once and the flag comes from `flags`
vi.mock("react", () => ({ useEffect: (effect: () => void) => effect() }))
vi.mock("posthog-js/react", () => ({
  useFeatureFlagEnabled: (flag: string) => {
    flags.asked.push(flag)
    return flags.value
  },
}))

const KEY = "fdm-farm-warmup:farm-1:2026"

describe("useFarmWarmup", () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    flags.value = undefined
    flags.asked = []
    const store = new Map<string, string>()
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
      },
    })
    fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal("fetch", fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("does not warm the farm while the feature flag is not loaded or not set", () => {
    useFarmWarmup("farm-1", "2026", true)
    expect(flags.asked).toEqual([FARM_WARMUP_FLAG])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("does not warm the farm when the feature flag is off", () => {
    flags.value = false
    useFarmWarmup("farm-1", "2026", true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("warms the farm when the feature flag is on", () => {
    flags.value = true
    useFarmWarmup("farm-1", "2026", true)
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/farm/farm-1/warm",
      expect.objectContaining({ method: "POST", keepalive: true }),
    )
  })

  it("does not warm the farm when the caller disables it, also with the flag on", () => {
    flags.value = true
    useFarmWarmup("farm-1", "2026", false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("claimFarmWarmup", () => {
  let store: Map<string, string>

  beforeEach(() => {
    store = new Map()
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
      },
    })
  })

  it("claims again after a failed warm-up released its claim", () => {
    claimFarmWarmup(KEY, 1_000)
    releaseFarmWarmup(KEY, 1_000)
    expect(claimFarmWarmup(KEY, 2_000)).toBe(true)
  })

  it("keeps a later claim when an earlier warm-up fails", () => {
    claimFarmWarmup(KEY, 1_000)
    const later = 1_000 + FARM_WARMUP_INTERVAL_MS
    claimFarmWarmup(KEY, later)
    releaseFarmWarmup(KEY, 1_000)
    expect(store.get(KEY)).toBe(String(later))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("claims a farm and year that were not warmed yet, and records the moment", () => {
    expect(claimFarmWarmup(KEY, 1_000)).toBe(true)
    expect(store.get(KEY)).toBe("1000")
  })

  it("skips a farm and year that were warmed recently", () => {
    claimFarmWarmup(KEY, 1_000)
    expect(claimFarmWarmup(KEY, 1_000 + FARM_WARMUP_INTERVAL_MS - 1)).toBe(false)
    expect(store.get(KEY)).toBe("1000")
  })

  it("claims again once the interval has passed", () => {
    claimFarmWarmup(KEY, 1_000)
    expect(claimFarmWarmup(KEY, 1_000 + FARM_WARMUP_INTERVAL_MS)).toBe(true)
  })

  it("claims again when the stored moment is in the future or not a number", () => {
    store.set(KEY, String(10_000))
    expect(claimFarmWarmup(KEY, 1_000)).toBe(true)
    store.set(KEY, "not a number")
    expect(claimFarmWarmup(KEY, 1_000)).toBe(true)
  })

  it("claims when the storage is not available", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("SecurityError")
        },
      },
    })
    expect(claimFarmWarmup(KEY, 1_000)).toBe(true)
  })
})
