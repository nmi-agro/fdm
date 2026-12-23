import { describe, expect, it } from "vitest"
import { type GettingStartedSteps, getChecklistKind } from "./getting-started"

const allDone: GettingStartedSteps = {
  fields: true,
  mainCultivations: true,
  characteristics: true,
  soil: true,
  fertilizer: true,
}

describe("getChecklistKind", () => {
  it("shows the full checklist to a farm without any application or harvest", () => {
    expect(
      getChecklistKind({
        hasHistory: false,
        needsGrazingIntention: false,
        steps: { ...allDone, fertilizer: false },
      }),
    ).toBe("onboarding")
  })

  it("shows nothing to a farm under way that has set up the year", () => {
    expect(
      getChecklistKind({ hasHistory: true, needsGrazingIntention: true, steps: allDone }),
    ).toBeNull()
  })

  it("shows the year checklist to a farm under way in a year without main cultivations", () => {
    // A new year: nothing applied, harvested or analysed yet in it
    const newYear = { ...allDone, mainCultivations: false, soil: false, fertilizer: false }
    expect(
      getChecklistKind({ hasHistory: true, needsGrazingIntention: false, steps: newYear }),
    ).toBe("year")
  })

  it("asks for the grazing intention only of a farm that needs one", () => {
    const steps = { ...allDone, characteristics: false }
    expect(getChecklistKind({ hasHistory: true, needsGrazingIntention: true, steps })).toBe("year")
    expect(getChecklistKind({ hasHistory: true, needsGrazingIntention: false, steps })).toBeNull()
  })

  it("leaves soil analyses and fertilizer out of the year checklist", () => {
    const steps = { ...allDone, soil: false, fertilizer: false }
    expect(getChecklistKind({ hasHistory: true, needsGrazingIntention: true, steps })).toBeNull()
  })
})
