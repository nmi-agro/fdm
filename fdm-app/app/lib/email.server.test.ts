import { describe, expect, it, vi } from "vitest"

vi.mock("~/lib/config.server", () => ({
  serverConfig: {
    name: "TestApp",
    url: "https://app.example.com",
    mail: { postmark: { sender_name: "TestApp", sender_address: "noreply@example.com" } },
  },
}))
vi.mock("~/lib/sign-in-email-limit.server", () => ({ checkSignInEmailLimit: vi.fn() }))

const { renderPortalAdvisorRequestEmail } = await import("./email.server")

describe("renderPortalAdvisorRequestEmail", () => {
  it("names the advisor and the farm, links to the import page and repeats the address", async () => {
    const email = await renderPortalAdvisorRequestEmail(
      "farmer@example.com",
      "Anna Adviseur",
      "Proefbedrijf Zonneveld",
      "/farm/create/2026/import-from-portal",
    )

    expect(email.To).toBe("farmer@example.com")
    expect(email.Tag).toBe("portal-advisor-request")
    expect(email.Subject).toBe("Anna Adviseur vraagt je om je bedrijf over te zetten naar TestApp")
    expect(email.HtmlBody).toContain("Anna Adviseur")
    expect(email.HtmlBody).toContain("Proefbedrijf Zonneveld")
    expect(email.HtmlBody).toContain(
      'href="https://app.example.com/farm/create/2026/import-from-portal"',
    )
    expect(email.HtmlBody).toContain("farmer@example.com")
  })

  it("reads without a farm name", async () => {
    const email = await renderPortalAdvisorRequestEmail(
      "farmer@example.com",
      "Anna Adviseur",
      null,
      "/farm/create/2026/import-from-portal",
    )

    expect(email.HtmlBody).not.toContain("null")
    expect(email.HtmlBody).toContain("je bedrijf")
  })
})
