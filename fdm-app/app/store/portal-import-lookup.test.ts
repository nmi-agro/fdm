import { beforeEach, describe, expect, it } from "vitest"
import { lookupOf, usePortalImportLookupStore } from "./portal-import-lookup"

// Outside a browser the store persists to a no-op storage, so it can be used directly.

const found = {
  result: "found" as const,
  farm: {
    b_name_farm: "Testbedrijf",
    b_years_farm: [2024, 2025],
    counts: { fields: 3, cultivations: 4, fertilizer_applications: 5, measures: 0 },
  },
}

describe("usePortalImportLookupStore", () => {
  beforeEach(() => {
    usePortalImportLookupStore.setState({ principal_id: null, lookup: null })
  })

  it("has no lookup before one is stored", () => {
    expect(lookupOf(usePortalImportLookupStore.getState(), "user-a")).toBeNull()
  })

  it("gives the stored lookup to the user it belongs to", () => {
    usePortalImportLookupStore.getState().setLookup("user-a", found)
    expect(lookupOf(usePortalImportLookupStore.getState(), "user-a")).toEqual(found)
  })

  it("gives no lookup to another or an unknown user", () => {
    usePortalImportLookupStore.getState().setLookup("user-a", found)
    const state = usePortalImportLookupStore.getState()
    expect(lookupOf(state, "user-b")).toBeNull()
    expect(lookupOf(state, undefined)).toBeNull()
  })

  it("replaces the lookup once the farm is imported", () => {
    const store = usePortalImportLookupStore.getState()
    store.setLookup("user-a", found)
    store.setLookup("user-a", { result: "already_imported" })
    expect(lookupOf(usePortalImportLookupStore.getState(), "user-a")).toEqual({
      result: "already_imported",
    })
  })

  it("does not keep a failed lookup or a running import, so they are asked again", () => {
    const store = usePortalImportLookupStore.getState()
    store.setLookup("user-a", { result: "error" })
    store.setLookup("user-a", { result: "in_progress" })
    expect(lookupOf(usePortalImportLookupStore.getState(), "user-a")).toBeNull()
  })

  it("keeps a lookup that no farm was found", () => {
    usePortalImportLookupStore.getState().setLookup("user-a", { result: "none" })
    expect(lookupOf(usePortalImportLookupStore.getState(), "user-a")).toEqual({ result: "none" })
  })
})
