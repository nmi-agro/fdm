import { describe, expect, it } from "vitest"
import { getCropProtectionAreaRules } from "."

const rules = getCropProtectionAreaRules()

describe("getCropProtectionAreaRules", () => {
  it("bans priority hazardous substances in groundwater protection areas", () => {
    expect(
      rules.filter(({ g_area_type }) => g_area_type === "groundwater_protection_area"),
    ).toMatchObject([
      { g_rule_source: "national", g_rule_type: "ban_substances", g_rule_substances: null },
    ])
  })

  it("only gives a notice in water extraction areas", () => {
    expect(
      rules.filter(({ g_area_type }) => g_area_type === "water_extraction_area"),
    ).toMatchObject([{ g_rule_source: "national", g_rule_type: "notice", g_rule_substances: null }])
  })

  it("has a source and a start date for every rule", () => {
    for (const rule of rules) {
      expect(rule.g_rule_url).toMatch(/^https:\/\//)
      expect(rule.g_rule_valid_from).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      if (rule.g_rule_valid_to) {
        expect(rule.g_rule_valid_to >= rule.g_rule_valid_from).toBe(true)
      }
    }
  })
})
