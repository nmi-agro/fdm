import { addAnimal, addHerd, removeAnimals, updateAnimal } from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RvoAnimalRecord } from "./animals"
import {
  AnimalImportChoiceError,
  applyRvoAnimalImport,
  compareAnimals,
  getAllowedAnimalImportActions,
  getAnimalReviewHash,
  getDefaultAnimalImportChoices,
  type ImportAnimalCategory,
  type ImportHerd,
  type LocalAnimal,
  resolveAnimalImportChoices,
  RvoAnimalReviewStatus,
  type RvoImportAnimal,
  RvoImportAnimalSchema,
  toRvoImportAnimals,
} from "./animal-import"

vi.mock("@nmi-agro/fdm-core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@nmi-agro/fdm-core")>()),
  addAnimal: vi.fn(),
  addHerd: vi.fn(),
  removeAnimals: vi.fn(),
  updateAnimal: vi.fn(),
}))

// Synthetic data only: made-up life numbers, herds and animals.

/** A calendar day as FDM stores it: midnight UTC. */
function day(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`)
}

const REFERENCE = day("2026-12-15")

function record(overrides: Partial<RvoAnimalRecord> = {}): RvoAnimalRecord {
  return {
    l_id_eartag: "NL100000016",
    l_id_worknumber: "00001",
    speciesCode: "1",
    l_specie: "cattle",
    l_sex: "female",
    l_birth_date: day("2020-03-01"),
    l_coatcolor: "rvo_ZB",
    l_id_eartag_mother: null,
    stays: [{ arrival: day("2020-03-01"), departure: null }],
    importDate: null,
    endDate: null,
    endReasonCode: null,
    offspringBirthDates: [],
    detailsRequested: true,
    ...overrides,
  }
}

function remote(overrides: Partial<RvoImportAnimal> = {}): RvoImportAnimal {
  const l_id_eartag = overrides.l_id_eartag ?? "NL100000016"
  const l_arriving_date = overrides.l_arriving_date ?? day("2024-05-01")
  return {
    remote_id: `${l_id_eartag}@${l_arriving_date.toISOString().slice(0, 10)}`,
    speciesCode: "1",
    l_id_eartag,
    l_id_worknumber: "00001",
    l_specie: "cattle",
    l_sex: "female",
    l_birth_date: day("2022-01-10"),
    l_coatcolor: null,
    l_id_eartag_mother: null,
    l_arriving_date,
    l_arriving_method: "transferred",
    l_leaving_date: null,
    l_leaving_method: null,
    suggestedCategory: "rvo_100",
    ...overrides,
  }
}

function local(overrides: Partial<LocalAnimal> = {}): LocalAnimal {
  return {
    l_id_animal: "local-1",
    l_id_eartag: "NL100000016",
    l_id_worknumber: "00001",
    l_specie: "cattle",
    l_sex: "female",
    l_birth_date: day("2022-01-10"),
    l_coatcolor: null,
    l_id_eartag_mother: null,
    l_arriving_date: day("2024-05-01"),
    l_arriving_method: "transferred",
    l_leaving_date: null,
    l_leaving_method: null,
    l_id_herd: "herd-cows",
    l_id_category: "rvo_100",
    l_sex_options: ["female"],
    ...overrides,
  }
}

const COWS: ImportHerd = {
  l_id_herd: "herd-cows",
  l_herd_name: "Melkkoeien",
  l_id_category: "rvo_100",
  l_specie: "cattle",
  l_sex_options: ["female"],
  l_start: null,
  l_end: null,
}

const CATEGORIES: ImportAnimalCategory[] = [
  {
    l_id_category: "rvo_100",
    l_category: "100 - Melk- en kalfkoeien",
    l_specie: "cattle",
    l_sex_options: ["female"],
  },
  {
    l_id_category: "rvo_101",
    l_category: "101 - Jongvee < 1 jaar",
    l_specie: "cattle",
    l_sex_options: ["female", "male"],
  },
  {
    l_id_category: "rvo_104",
    l_category: "104 - Stieren",
    l_specie: "cattle",
    l_sex_options: ["male"],
  },
]

describe("toRvoImportAnimals", () => {
  it("maps a calf born on the farm and slaughtered", () => {
    const { animals, warnings } = toRvoImportAnimals(
      {
        animals: [
          record({
            l_birth_date: day("2026-02-01"),
            stays: [{ arrival: day("2026-02-01"), departure: day("2026-10-20") }],
            endDate: day("2026-10-20"),
            endReasonCode: "SL",
          }),
        ],
      },
      REFERENCE,
    )
    expect(warnings).toEqual([])
    expect(animals[0]).toMatchObject({
      remote_id: "NL100000016@2026-02-01",
      l_arriving_method: "born",
      l_leaving_method: "slaughtered",
      // The end of 20 October in the Netherlands (summer time)
      l_leaving_date: new Date("2026-10-20T21:59:59.999Z"),
      suggestedCategory: "rvo_101",
    })
  })

  it("maps an imported animal that went to another holding", () => {
    const { animals } = toRvoImportAnimals(
      {
        animals: [
          record({
            stays: [{ arrival: day("2025-04-01"), departure: day("2026-01-15") }],
            importDate: day("2025-04-01"),
            endDate: day("2026-02-01"),
            endReasonCode: "SL",
          }),
        ],
      },
      REFERENCE,
    )
    expect(animals[0]).toMatchObject({
      l_arriving_method: "imported",
      l_leaving_method: "transferred",
      l_leaving_date: new Date("2026-01-15T22:59:59.999Z"),
    })
  })

  it("maps each end reason code, and warns about an unknown one", () => {
    const codes = { ND: "died", EX: "exported", RM: "culled", VM: "missing", XX: null }
    for (const [code, method] of Object.entries(codes)) {
      const { animals, warnings } = toRvoImportAnimals(
        {
          animals: [
            record({
              stays: [{ arrival: day("2024-01-01"), departure: day("2026-05-05") }],
              endDate: day("2026-05-05"),
              endReasonCode: code,
            }),
          ],
        },
        REFERENCE,
      )
      expect(animals[0].l_arriving_method).toBe("transferred")
      expect(animals[0].l_leaving_method).toBe(method)
      expect(warnings).toEqual(
        method
          ? []
          : [
              {
                code: "unknown_end_reason",
                ienrCode: "XX",
                l_id_eartag: "NL100000016",
                speciesCode: "1",
              },
            ],
      )
    }
  })

  it("leaves the methods empty that need the details, and gives one record per stay", () => {
    const { animals } = toRvoImportAnimals(
      {
        animals: [
          record({
            detailsRequested: false,
            stays: [{ arrival: day("2023-01-01"), departure: day("2026-03-01") }],
          }),
          record({
            l_id_eartag: "NL100000023",
            stays: [
              { arrival: day("2025-01-01"), departure: day("2025-06-01") },
              { arrival: day("2026-02-01"), departure: null },
            ],
          }),
        ],
      },
      REFERENCE,
    )
    expect(animals[0]).toMatchObject({ l_arriving_method: null, l_leaving_method: null })
    expect(animals.slice(1).map((a) => a.remote_id)).toEqual([
      "NL100000023@2025-01-01",
      "NL100000023@2026-02-01",
    ])
  })
})

describe("compareAnimals", () => {
  it("finds matches, conflicts, new animals and left-over local animals", () => {
    const items = compareAnimals(
      [
        local(),
        local({ l_id_animal: "local-2", l_id_eartag: "NL100000023" }),
        local({ l_id_animal: "local-3", l_id_eartag: "NL100000030" }),
      ],
      [
        remote(),
        remote({
          l_id_eartag: "NL100000023",
          l_leaving_date: new Date("2026-06-01T21:59:59.999Z"),
          l_leaving_method: "transferred",
        }),
        remote({ l_id_eartag: "NL100000047", l_arriving_date: day("2026-03-01") }),
      ],
      [COWS],
    )
    const byId = Object.fromEntries(items.map((item) => [item.item_id, item]))

    expect(byId["rvo:NL100000016@2024-05-01"].status).toBe(RvoAnimalReviewStatus.MATCH)
    expect(byId["rvo:NL100000023@2024-05-01"]).toMatchObject({
      status: RvoAnimalReviewStatus.CONFLICT,
      matchReason: "life_number",
      diffs: ["l_leaving_date", "l_leaving_method"],
    })
    expect(byId["rvo:NL100000047@2026-03-01"]).toMatchObject({
      status: RvoAnimalReviewStatus.NEW_REMOTE,
      suggestedHerd: "herd-cows",
    })
    expect(byId["local:local-3"].status).toBe(RvoAnimalReviewStatus.NEW_LOCAL)
  })

  it("counts a coat colour that the farm lacks or has differently, not one that I&R lacks", () => {
    const items = compareAnimals(
      [
        local(),
        local({ l_id_animal: "local-2", l_id_eartag: "NL100000023", l_coatcolor: "rvo_RB" }),
        local({ l_id_animal: "local-3", l_id_eartag: "NL100000030", l_coatcolor: "rvo_RB" }),
      ],
      [
        remote({ l_coatcolor: "rvo_ZB" }),
        remote({ l_id_eartag: "NL100000023", l_coatcolor: "rvo_ZB" }),
        remote({ l_id_eartag: "NL100000030", l_coatcolor: null }),
      ],
      [COWS],
    )
    const byId = Object.fromEntries(items.map((item) => [item.item_id, item]))

    expect(byId["rvo:NL100000016@2024-05-01"].diffs).toEqual(["l_coatcolor"])
    expect(byId["rvo:NL100000023@2024-05-01"].diffs).toEqual(["l_coatcolor"])
    expect(byId["rvo:NL100000030@2024-05-01"].status).toBe(RvoAnimalReviewStatus.MATCH)
  })

  it("does not suggest a herd that starts after the arrival", () => {
    const [item] = compareAnimals([], [remote()], [{ ...COWS, l_start: day("2025-01-01") }])
    expect(item.suggestedHerd).toBeNull()
  })

  it("links each stay of a returning animal to its own local record", () => {
    const items = compareAnimals(
      [
        local({ l_id_animal: "second", l_arriving_date: day("2026-02-01") }),
        local({
          l_id_animal: "first",
          l_arriving_date: day("2025-01-01"),
          l_leaving_date: new Date("2025-06-01T21:59:59.999Z"),
        }),
      ],
      [
        remote({
          l_arriving_date: day("2025-01-01"),
          l_leaving_date: new Date("2025-06-01T21:59:59.999Z"),
          l_leaving_method: "transferred",
        }),
        remote({ l_arriving_date: day("2026-02-01") }),
      ],
      [COWS],
    )
    expect(items.map((item) => [item.item_id, item.local?.l_id_animal])).toEqual([
      ["rvo:NL100000016@2025-01-01", "first"],
      ["rvo:NL100000016@2026-02-01", "second"],
    ])
  })

  it("links counted animals and proposes to delete the ones left over", () => {
    const counted = Array.from({ length: 50 }, (_, i) =>
      local({
        l_id_animal: `counted-${String(i).padStart(2, "0")}`,
        l_id_eartag: null,
        l_id_worknumber: String(10001 + i),
        l_birth_date: null,
        l_arriving_date: day("2026-01-01"),
        l_arriving_method: "born",
      }),
    )
    const fromIenr = Array.from({ length: 48 }, (_, i) =>
      remote({
        l_id_eartag: `NL1${String(i).padStart(8, "0")}`,
        l_id_worknumber: String(i),
        l_arriving_date: day("2024-03-01"),
      }),
    )
    const items = compareAnimals(counted, fromIenr, [COWS])

    expect(items.filter((i) => i.status === RvoAnimalReviewStatus.LINK_SUGGESTED)).toHaveLength(48)
    const leftOver = items.filter((i) => i.status === RvoAnimalReviewStatus.NEW_LOCAL)
    expect(leftOver).toHaveLength(2)
    expect(getAllowedAnimalImportActions(leftOver[0])[0]).toBe("REMOVE_LOCAL")

    const plan = resolveAnimalImportChoices(items, getDefaultAnimalImportChoices(items), {
      herds: [COWS],
      categories: CATEGORIES,
    })
    expect(plan.animalsToAdd).toEqual([])
    expect(plan.animalsToRemove).toHaveLength(2)
    expect(plan.animalsToUpdate).toHaveLength(48)
    expect(new Set(plan.animalsToUpdate.map((u) => u.l_id_animal)).size).toBe(48)
    expect(plan.animalsToUpdate[0]).toMatchObject({
      l_id_eartag: expect.stringMatching(/^NL1/),
      l_arriving_date: day("2024-03-01"),
      l_arriving_method: "transferred",
      l_birth_date: day("2022-01-10"),
    })
  })

  it("keeps the local arrival when the herd starts later or the animal moved before it", () => {
    const counted = local({
      l_id_eartag: null,
      l_birth_date: null,
      l_arriving_date: day("2026-01-01"),
      l_arriving_method: "born",
    })
    const herd = { ...COWS, l_start: day("2026-01-01") }
    const items = compareAnimals([counted], [remote()], [herd])
    expect(items[0]).toMatchObject({
      status: RvoAnimalReviewStatus.LINK_SUGGESTED,
      localArrivalKept: "herd_start",
    })

    // The counted animal keeps 1 January, so with its birth date it is no longer born here
    const plan = resolveAnimalImportChoices(items, getDefaultAnimalImportChoices(items), {
      herds: [herd],
      categories: CATEGORIES,
    })
    expect(plan.animalsToUpdate[0]).not.toHaveProperty("l_arriving_date")
    expect(plan.animalsToUpdate[0]).toMatchObject({
      l_birth_date: day("2022-01-10"),
      l_arriving_method: "transferred",
    })

    const moved = compareAnimals(
      [{ ...counted, l_arriving_date: day("2024-01-01") }],
      [remote()],
      [COWS],
      { firstMoveDates: new Map([[counted.l_id_animal, day("2024-03-01")]]) },
    )
    expect(moved[0].localArrivalKept).toBe("later_move")
  })

  it("prefers a herd of the suggested category, and never links a sex the herd does not allow", () => {
    const heifer = local({ l_id_animal: "heifer", l_id_eartag: null, l_id_category: "rvo_102" })
    const cow = local({ l_id_animal: "cow", l_id_eartag: null })
    const items = compareAnimals(
      [heifer, cow],
      [
        remote(),
        remote({ l_id_eartag: "NL100000047", l_sex: "male", suggestedCategory: "rvo_104" }),
      ],
      [COWS],
    )
    expect(items.find((i) => i.remote?.l_id_eartag === "NL100000016")?.local?.l_id_animal).toBe(
      "cow",
    )
    expect(items.find((i) => i.remote?.l_id_eartag === "NL100000047")?.status).toBe(
      RvoAnimalReviewStatus.NEW_REMOTE,
    )
  })

  it("shows only matches when the same data is imported twice", () => {
    const remotes = [
      remote(),
      remote({
        l_id_eartag: "NL100000023",
        l_birth_date: day("2026-02-01"),
        l_arriving_date: day("2026-02-01"),
        l_arriving_method: "born",
        l_leaving_date: new Date("2026-10-20T21:59:59.999Z"),
        l_leaving_method: "slaughtered",
      }),
    ]
    const locals = remotes.map((r, i) =>
      local({
        ...r,
        l_arriving_method: r.l_arriving_method ?? "transferred",
        l_id_animal: `imported-${i}`,
      }),
    )
    const items = compareAnimals(locals, remotes, [COWS])
    expect(items.map((i) => i.status)).toEqual([
      RvoAnimalReviewStatus.MATCH,
      RvoAnimalReviewStatus.MATCH,
    ])
  })
})

describe("resolveAnimalImportChoices", () => {
  const context = { herds: [COWS], categories: CATEGORIES }

  it("rejects an unknown item and an action that does not fit", () => {
    const items = compareAnimals([local()], [remote()], [COWS])
    expect(() =>
      resolveAnimalImportChoices(
        items,
        { "rvo:unknown": { action: "ADD_REMOTE" }, [items[0].item_id]: { action: "REMOVE_LOCAL" } },
        context,
      ),
    ).toThrowError(AnimalImportChoiceError)
  })

  it("refuses a local animal that is linked twice, also through a manual choice", () => {
    const items = compareAnimals(
      [
        local({ l_id_animal: "a", l_id_eartag: null }),
        local({ l_id_animal: "b", l_id_eartag: null }),
      ],
      [remote(), remote({ l_id_eartag: "NL100000023" })],
      [COWS],
    )
    const [first, second] = items
    const choices = {
      [first.item_id]: { action: "UPDATE_FROM_REMOTE" as const },
      [second.item_id]: {
        action: "UPDATE_FROM_REMOTE" as const,
        values: { l_id_animal: first.local?.l_id_animal },
      },
    }
    try {
      resolveAnimalImportChoices(items, choices, context)
      expect.unreachable()
    } catch (error) {
      expect((error as AnimalImportChoiceError).issues.map((i) => i.code)).toEqual([
        "linked_twice",
        "linked_twice",
      ])
    }

    // Swapping the two links is fine
    const plan = resolveAnimalImportChoices(
      items,
      {
        [first.item_id]: {
          action: "UPDATE_FROM_REMOTE",
          values: { l_id_animal: second.local?.l_id_animal },
        },
        [second.item_id]: {
          action: "UPDATE_FROM_REMOTE",
          values: { l_id_animal: first.local?.l_id_animal },
        },
      },
      context,
    )
    expect(plan.animalsToUpdate.map((u) => [u.l_id_animal, u.l_id_eartag])).toEqual([
      [second.local?.l_id_animal, first.remote?.l_id_eartag],
      [first.local?.l_id_animal, second.remote?.l_id_eartag],
    ])
  })

  it("adds new animals to one new herd per category", () => {
    const items = compareAnimals(
      [],
      [
        remote({ l_id_eartag: "NL100000047", l_sex: "male", suggestedCategory: "rvo_104" }),
        remote({ l_id_eartag: "NL100000054", l_sex: "male", suggestedCategory: "rvo_104" }),
        remote({ l_id_eartag: "NL100000061" }),
      ],
      [COWS],
    )
    const plan = resolveAnimalImportChoices(items, getDefaultAnimalImportChoices(items), context)
    // A short name, not the category label
    expect(plan.herdsToAdd).toEqual([
      { key: "rvo_104", l_id_category: "rvo_104", l_herd_name: "Fokstieren" },
    ])
    expect(plan.animalsToAdd.map((a) => a.l_id_herd ?? a.new_herd)).toEqual([
      "rvo_104",
      "rvo_104",
      "herd-cows",
    ])
  })

  it("refuses a herd whose category does not allow the animal's sex", () => {
    const items = compareAnimals([], [remote({ l_sex: "male", suggestedCategory: null })], [COWS])
    expect(() =>
      resolveAnimalImportChoices(
        items,
        { [items[0].item_id]: { action: "ADD_REMOTE", values: { l_id_herd: "herd-cows" } } },
        context,
      ),
    ).toThrowError(/does not allow the sex/)
  })

  it("keeps the local dates when asked", () => {
    const items = compareAnimals(
      [local({ l_arriving_date: day("2024-01-01"), l_id_worknumber: "99" })],
      [remote()],
      [COWS],
    )
    const plan = resolveAnimalImportChoices(
      items,
      { [items[0].item_id]: { action: "UPDATE_FROM_REMOTE", values: { keepLocalDates: true } } },
      context,
    )
    expect(plan.animalsToUpdate).toEqual([{ l_id_animal: "local-1", l_id_worknumber: "00001" }])
  })
})

describe("getAnimalReviewHash", () => {
  it("does not depend on the order of the items, but on their status", () => {
    const items = compareAnimals(
      [local()],
      [remote(), remote({ l_id_eartag: "NL100000023" })],
      [COWS],
    )
    expect(getAnimalReviewHash([...items].reverse())).toBe(getAnimalReviewHash(items))
    const changed = items.map((item, i) =>
      i === 0 ? { ...item, status: RvoAnimalReviewStatus.CONFLICT } : item,
    )
    expect(getAnimalReviewHash(changed)).not.toBe(getAnimalReviewHash(items))
  })

  it("changes when a compared value changes, not when a date goes through JSON", () => {
    const items = compareAnimals(
      [local({ l_id_worknumber: "0001" })],
      [remote({ l_id_worknumber: "0099" })],
      [COWS],
    )
    expect(items[0].diffs).toContain("l_id_worknumber")
    const otherLocal = compareAnimals(
      [local({ l_id_worknumber: "0002" })],
      [remote({ l_id_worknumber: "0099" })],
      [COWS],
    )
    expect(otherLocal[0].diffs).toEqual(items[0].diffs)
    expect(getAnimalReviewHash(otherLocal)).not.toBe(getAnimalReviewHash(items))

    const viaJson = compareAnimals(
      [local({ l_id_worknumber: "0001" })],
      [
        RvoImportAnimalSchema.parse(
          JSON.parse(JSON.stringify(remote({ l_id_worknumber: "0099" }))),
        ),
      ],
      [COWS],
    )
    expect(getAnimalReviewHash(viaJson)).toBe(getAnimalReviewHash(items))
  })
})

describe("applyRvoAnimalImport", () => {
  const mockFdm = {
    transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(mockFdm)),
  } as never

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(addHerd).mockResolvedValue("new-herd")
    vi.mocked(addAnimal).mockResolvedValue("new-animal")
  })

  it("removes, adds herds, updates and adds animals in one transaction", async () => {
    const result = await applyRvoAnimalImport(mockFdm, "user-1", "farm-1", {
      herdsToAdd: [{ key: "rvo_104", l_id_category: "rvo_104", l_herd_name: "104 - Stieren" }],
      animalsToAdd: [
        {
          new_herd: "rvo_104",
          l_id_eartag: "NL100000047",
          l_id_worknumber: "00004",
          l_specie: "cattle",
          l_sex: "male",
          l_birth_date: day("2024-01-01"),
          l_coatcolor: null,
          l_id_eartag_mother: null,
          l_arriving_date: day("2024-01-01"),
          l_arriving_method: "born",
          l_leaving_date: null,
          l_leaving_method: null,
        },
      ],
      animalsToUpdate: [{ l_id_animal: "local-1", l_id_eartag: "NL100000016" }],
      animalsToRemove: ["local-2"],
    })

    expect(removeAnimals).toHaveBeenCalledWith(mockFdm, "user-1", ["local-2"])
    expect(addHerd).toHaveBeenCalledWith(mockFdm, "user-1", "farm-1", {
      l_herd_name: "104 - Stieren",
      l_id_category: "rvo_104",
    })
    expect(updateAnimal).toHaveBeenCalledWith(mockFdm, "user-1", "local-1", {
      l_id_eartag: "NL100000016",
    })
    expect(addAnimal).toHaveBeenCalledWith(
      mockFdm,
      "user-1",
      "farm-1",
      "new-herd",
      expect.objectContaining({ l_id_eartag: "NL100000047", l_arriving_method: "born" }),
    )
    expect(vi.mocked(removeAnimals).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(updateAnimal).mock.invocationCallOrder[0],
    )
    expect(result).toEqual({
      herdsAdded: ["new-herd"],
      added: ["new-animal"],
      updated: ["local-1"],
      removed: ["local-2"],
    })
  })

  it("fails as a whole when one animal fails", async () => {
    vi.mocked(addAnimal).mockRejectedValue(new Error("herd does not run"))
    await expect(
      applyRvoAnimalImport(mockFdm, "user-1", "farm-1", {
        herdsToAdd: [],
        animalsToAdd: [
          {
            l_id_herd: "herd-cows",
            l_id_eartag: "NL100000016",
            l_id_worknumber: null,
            l_specie: "cattle",
            l_sex: "female",
            l_birth_date: null,
            l_coatcolor: null,
            l_id_eartag_mother: null,
            l_arriving_date: day("2024-01-01"),
            l_arriving_method: "transferred",
            l_leaving_date: null,
            l_leaving_method: null,
          },
        ],
        animalsToUpdate: [],
        animalsToRemove: [],
      }),
    ).rejects.toThrowError("herd does not run")
  })
})
