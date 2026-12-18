import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("~/lib/fdm.server", () => ({ fdm: {} }))
vi.mock("@nmi-agro/fdm-core", () => ({
  addAnimal: vi.fn(),
  addAnimalsToHerd: vi.fn(),
  createHerdWithAnimals: vi.fn(),
  getAnimalCategoriesForFarm: vi.fn(),
  getAnimalsForFarm: vi.fn(),
  reassignHerdAnimals: vi.fn(),
  removeAnimalsFromHerd: vi.fn(),
  removeHerd: vi.fn(),
  updateHerd: vi.fn(),
}))

const {
  addAnimal,
  createHerdWithAnimals,
  getAnimalCategoriesForFarm,
  getAnimalsForFarm,
  removeHerd,
} = await import("@nmi-agro/fdm-core")
const { handleLivestockEvent, isLivestockIntent, parseAnimalCount, parseArrivingMethod } =
  await import("./livestock-events.server")

const context = { principal_id: "user-1", b_id_farm: "0123456789abcdef" }

function form(fields: Record<string, string>) {
  const formData = new FormData()
  for (const [key, value] of Object.entries(fields)) formData.append(key, value)
  return formData
}

describe("handleLivestockEvent", () => {
  beforeEach(() => {
    vi.mocked(getAnimalCategoriesForFarm).mockResolvedValue([])
    vi.mocked(removeHerd).mockResolvedValue(undefined as never)
  })

  it("rejects an add_herd without an animal category", async () => {
    await expect(handleLivestockEvent(form({ intent: "add_herd" }), context)).rejects.toMatchObject(
      { data: "Kies een diercategorie", init: { status: 400 } },
    )
  })

  it("rejects a non-grazing animal category", async () => {
    await expect(
      handleLivestockEvent(form({ intent: "add_herd", l_id_category: "rvo_400" }), context),
    ).rejects.toMatchObject({
      data: "Kies een diercategorie voor weidegang.",
      init: { status: 400 },
    })
  })

  it("rejects an empty herd on a farm without animals with a life number", async () => {
    vi.mocked(getAnimalCategoriesForFarm).mockResolvedValue([
      { l_id_category: "rvo_100", l_specie: "cattle" },
    ] as never)
    vi.mocked(getAnimalsForFarm).mockResolvedValue([{ l_id_eartag: null }] as never)
    await expect(
      handleLivestockEvent(
        form({ intent: "add_herd", l_id_category: "rvo_100", l_herd_name: "Melkkoeien" }),
        context,
      ),
    ).rejects.toMatchObject({ init: { status: 400 } })
  })

  it("creates an empty herd on a farm with animals with a life number", async () => {
    vi.mocked(getAnimalCategoriesForFarm).mockResolvedValue([
      { l_id_category: "rvo_100", l_specie: "cattle" },
    ] as never)
    vi.mocked(getAnimalsForFarm).mockResolvedValue([{ l_id_eartag: "NL123456789" }] as never)
    await handleLivestockEvent(
      form({ intent: "add_herd", l_id_category: "rvo_100", l_herd_name: "Melkkoeien" }),
      context,
    )
    expect(createHerdWithAnimals).toHaveBeenLastCalledWith(
      expect.anything(),
      context.principal_id,
      context.b_id_farm,
      { l_herd_name: "Melkkoeien", l_id_category: "rvo_100" },
      0,
      expect.anything(),
    )
  })

  it("rejects an unknown intent", async () => {
    await expect(handleLivestockEvent(form({ intent: "nope" }), context)).rejects.toMatchObject({
      data: "Ongeldige actie",
      init: { status: 400 },
    })
  })

  it("removes a herd", async () => {
    await handleLivestockEvent(form({ intent: "remove_herd", l_id_herd: "herd-1" }), context)
    expect(removeHerd).toHaveBeenCalledWith({}, "user-1", "herd-1")
  })

  it("rejects an animal born on the farm without a birth date", async () => {
    await expect(
      handleLivestockEvent(
        form({ intent: "add_animal", l_id_herd: "herd-1", l_arriving_method: "born" }),
        context,
      ),
    ).rejects.toMatchObject({ init: { status: 400 } })
  })

  it("adds an animal born on the farm on its birth date", async () => {
    vi.mocked(addAnimal).mockResolvedValue("animal-1")
    await handleLivestockEvent(
      form({
        intent: "add_animal",
        l_id_herd: "herd-1",
        l_arriving_method: "born",
        l_birth_date: "2025-03-01",
      }),
      context,
    )
    expect(addAnimal).toHaveBeenLastCalledWith(
      {},
      "user-1",
      context.b_id_farm,
      "herd-1",
      expect.objectContaining({
        l_arriving_method: "born",
        l_birth_date: new Date("2025-03-01"),
        l_arriving_date: undefined,
      }),
    )
  })

  it("keeps the birth date of a transferred animal unknown when none is given", async () => {
    vi.mocked(addAnimal).mockResolvedValue("animal-2")
    await handleLivestockEvent(
      form({
        intent: "add_animal",
        l_id_herd: "herd-1",
        l_arriving_method: "transferred",
        l_arriving_date: "2025-03-01",
      }),
      context,
    )
    expect(addAnimal).toHaveBeenLastCalledWith(
      {},
      "user-1",
      context.b_id_farm,
      "herd-1",
      expect.objectContaining({
        l_arriving_method: "transferred",
        l_birth_date: undefined,
        l_arriving_date: new Date("2025-03-01T00:00:00.000Z"),
      }),
    )
  })

  it("rejects a transferred animal that arrived before its birth date", async () => {
    vi.mocked(addAnimal).mockClear()
    await expect(
      handleLivestockEvent(
        form({
          intent: "add_animal",
          l_id_herd: "herd-1",
          l_arriving_method: "transferred",
          l_birth_date: "2025-03-01",
          l_arriving_date: "2025-01-01",
        }),
        context,
      ),
    ).rejects.toMatchObject({ init: { status: 400 } })
    expect(addAnimal).not.toHaveBeenCalled()
  })

  it.each(["+002025-03-01", "foo", "2025-02-30x", "2025-02-30"])(
    "rejects the invalid birth date %s",
    async (l_birth_date) => {
      vi.mocked(addAnimal).mockClear()
      await expect(
        handleLivestockEvent(
          form({
            intent: "add_animal",
            l_id_herd: "herd-1",
            l_arriving_method: "transferred",
            l_birth_date,
            // After the day a rolled-over 30 February would become, so only the parser can reject it
            l_arriving_date: "2025-03-05",
          }),
          context,
        ),
      ).rejects.toMatchObject({ init: { status: 400 } })
      expect(addAnimal).not.toHaveBeenCalled()
    },
  )

  it("rejects an arrival day that does not exist", async () => {
    vi.mocked(addAnimal).mockClear()
    await expect(
      handleLivestockEvent(
        form({
          intent: "add_animal",
          l_id_herd: "herd-1",
          l_arriving_method: "transferred",
          l_arriving_date: "2025-02-30",
        }),
        context,
      ),
    ).rejects.toMatchObject({ init: { status: 400 } })
    expect(addAnimal).not.toHaveBeenCalled()
  })

  it("adds a transferred animal that arrived on its birth date", async () => {
    vi.mocked(addAnimal).mockResolvedValue("animal-3")
    await handleLivestockEvent(
      form({
        intent: "add_animal",
        l_id_herd: "herd-1",
        l_arriving_method: "transferred",
        l_birth_date: "2025-03-01",
        l_arriving_date: "2025-03-01",
      }),
      context,
    )
    expect(addAnimal).toHaveBeenLastCalledWith(
      {},
      "user-1",
      context.b_id_farm,
      "herd-1",
      expect.objectContaining({
        l_birth_date: new Date("2025-03-01"),
        l_arriving_date: new Date("2025-03-01T00:00:00.000Z"),
      }),
    )
  })

  it("does nothing when the count did not change", async () => {
    const result = await handleLivestockEvent(
      form({ intent: "update_count", l_id_herd: "herd-1", target_count: "5", previous_count: "5" }),
      context,
    )
    expect(result).toEqual({ success: true })
  })
})

describe("parseAnimalCount", () => {
  it("accepts whole numbers from 1 to 5000", () => {
    expect(parseAnimalCount("1")).toBe(1)
    expect(parseAnimalCount("5000")).toBe(5000)
  })

  it.each(["0", "5001", "1.5", "abc", ""])("rejects %j", (value) => {
    expect(() => parseAnimalCount(value)).toThrowError()
  })
})

describe("parseArrivingMethod", () => {
  it("accepts the arriving methods of the form", () => {
    expect(parseArrivingMethod("born")).toBe("born")
    expect(parseArrivingMethod("transferred")).toBe("transferred")
    expect(parseArrivingMethod("imported")).toBe("imported")
  })

  it.each(["", "stolen"])("rejects %j", (value) => {
    expect(() => parseArrivingMethod(value)).toThrowError()
  })
})

describe("isLivestockIntent", () => {
  it("recognises livestock intents only", () => {
    expect(isLivestockIntent("add_herd")).toBe(true)
    expect(isLivestockIntent("delete_everything")).toBe(false)
    expect(isLivestockIntent(undefined)).toBe(false)
  })
})
