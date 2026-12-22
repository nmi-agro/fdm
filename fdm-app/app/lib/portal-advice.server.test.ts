import type { AdvisedFarmer, AdvisorRequestResult } from "@nmi-agro/fdm-portal-import"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@nmi-agro/fdm-portal-import", () => ({
  lookupAdvisedFarmersOfUser: vi.fn(),
  requestFarmerInvitationOfUser: vi.fn(),
  releaseFarmerInvitationOfUser: vi.fn(),
}))
vi.mock("@nmi-agro/fdm-core", () => ({ getFarms: vi.fn() }))
vi.mock("./email.server", () => ({
  isInactiveRecipientError: (e: any) => e?.code === 406,
  renderPortalAdvisorRequestEmail: vi.fn(),
  sendEmail: vi.fn(),
}))
vi.mock("./analytics.server", () => ({ captureEvent: vi.fn() }))
vi.mock("./error", () => ({
  handleActionError: vi.fn(),
  handleLoaderError: vi.fn(),
}))
vi.mock("./portal-import.server", () => ({
  TIMEOUT_MS: 30000,
  NOT_ENABLED_MESSAGE: "not enabled",
  isPortalImportEnabledForUser: vi.fn(),
  getErrorCode: (err: any) => err?.code ?? "unknown",
  getErrorMessage: (err: any) => `message for ${err?.code ?? "unknown"}`,
}))

const { getFarms } = await import("@nmi-agro/fdm-core")
const service = await import("@nmi-agro/fdm-portal-import")
const email = await import("./email.server")
const { captureEvent } = await import("./analytics.server")
const { handleActionError, handleLoaderError } = await import("./error")
const { isPortalImportEnabledForUser } = await import("./portal-import.server")
const {
  captureAdvisorRequests,
  inviteAdvisedFarmers,
  lookupAdvisedFarmersOfUser,
  toAdvisedFarmerRow,
} = await import("./portal-advice.server")

const fdm = {} as never
const principal_id = "user-1"

function farmer(overrides: Partial<AdvisedFarmer> = {}): AdvisedFarmer {
  return {
    name: "Jan Testboer",
    b_name_farm: "Proefbedrijf Zonneveld",
    status: "not_invited",
    b_id_farm: null,
    invited_at: null,
    can_invite: true,
    invite_limit: null,
    next_invite_at: null,
    lookup_reference: "ref-1",
    looked_up_at: "2026-12-18T10:00:00.000Z",
    ...overrides,
  }
}

function requestResult(overrides: Partial<AdvisorRequestResult> = {}): AdvisorRequestResult {
  return {
    result: "success",
    request_id: "request-1",
    looked_up_at: "2026-12-18T10:00:00.000Z",
    email: "farmer@example.com",
    b_name_farm: null,
    ...overrides,
  }
}

function serviceError(code: string, fields: Record<string, unknown> = {}) {
  return Object.assign(new Error(code), { code, ...fields })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(isPortalImportEnabledForUser).mockResolvedValue(true)
  vi.mocked(email.renderPortalAdvisorRequestEmail).mockImplementation(
    async (to) =>
      ({
        To: to,
      }) as never,
  )
})

describe("toAdvisedFarmerRow", () => {
  it("can invite a farmer whom the service allows to invite", () => {
    expect(toAdvisedFarmerRow(farmer())).toMatchObject({
      blocked: null,
      lookup_reference: "ref-1",
      invite_limit: null,
      next_invite_at: null,
    })
  })

  it("can invite a farmer again when the service allows it", () => {
    expect(
      toAdvisedFarmerRow(farmer({ status: "invited", invited_at: "2026-12-01T09:00:00.000Z" })),
    ).toMatchObject({ blocked: null, lookup_reference: "ref-1" })
  })

  it("blocks an imported farm and drops its reference", () => {
    expect(
      toAdvisedFarmerRow(farmer({ status: "imported", can_invite: false, lookup_reference: null })),
    ).toMatchObject({ blocked: "imported", lookup_reference: null })
  })

  it("blocks a farmer without a known address", () => {
    expect(toAdvisedFarmerRow(farmer({ can_invite: false, lookup_reference: null }))).toMatchObject(
      { blocked: "no_address" },
    )
  })

  it.each([
    ["farm_week", "2026-12-22T09:00:00.000Z"],
    ["farm_total", null],
    ["advisor_day", "2026-12-19T08:00:00.000Z"],
  ] as const)(
    "blocks a farmer under the %s limit and drops the reference",
    (invite_limit, next_invite_at) => {
      expect(
        toAdvisedFarmerRow(farmer({ can_invite: false, invite_limit, next_invite_at })),
      ).toEqual(
        expect.objectContaining({
          blocked: "limited",
          lookup_reference: null,
          invite_limit,
          next_invite_at,
        }),
      )
    },
  )
})

describe("lookupAdvisedFarmersOfUser", () => {
  it("returns not_enabled without calling the service when the flag is off", async () => {
    vi.mocked(isPortalImportEnabledForUser).mockResolvedValue(false)

    expect(await lookupAdvisedFarmersOfUser(fdm, principal_id)).toEqual({ result: "not_enabled" })
    expect(service.lookupAdvisedFarmersOfUser).not.toHaveBeenCalled()
  })

  it("returns the new farm only when the user has access to it", async () => {
    const imported = { status: "imported", can_invite: false, lookup_reference: null } as const
    vi.mocked(service.lookupAdvisedFarmersOfUser).mockResolvedValue([
      farmer({ ...imported, b_id_farm: "farm-1" }),
      farmer({ ...imported, b_id_farm: "farm-hidden" }),
      farmer(),
    ])
    vi.mocked(getFarms).mockResolvedValue([
      { b_id_farm: "farm-1", b_name_farm: "Nieuwe naam", b_businessid_farm: "12345678" },
    ] as never)

    const lookup = await lookupAdvisedFarmersOfUser(fdm, principal_id)

    expect(getFarms).toHaveBeenCalledWith(fdm, principal_id)
    expect(lookup.result === "found" && lookup.farmers.map((row) => row.farm)).toEqual([
      { b_id_farm: "farm-1", b_name_farm: "Nieuwe naam" },
      null,
      null,
    ])
    expect(JSON.stringify(lookup)).not.toContain("farm-hidden")
  })

  it("returns the farmers as rows", async () => {
    vi.mocked(service.lookupAdvisedFarmersOfUser).mockResolvedValue([farmer()])

    const lookup = await lookupAdvisedFarmersOfUser(fdm, principal_id)

    expect(lookup).toMatchObject({
      result: "found",
      farmers: [{ name: "Jan Testboer", blocked: null, lookup_reference: "ref-1" }],
    })
    expect(lookup.result === "found" && lookup.farmers[0]).not.toHaveProperty("looked_up_at")
  })

  it("reports a failure and returns a Dutch message", async () => {
    const err = serviceError("too_many_requests")
    vi.mocked(service.lookupAdvisedFarmersOfUser).mockRejectedValue(err)

    expect(await lookupAdvisedFarmersOfUser(fdm, principal_id)).toEqual({
      result: "error",
      error: "message for too_many_requests",
    })
    expect(handleLoaderError).toHaveBeenCalledWith(err)
  })
})

describe("inviteAdvisedFarmers", () => {
  it("records each invitation before it emails the address of the service", async () => {
    const order: string[] = []
    vi.mocked(service.requestFarmerInvitationOfUser).mockImplementation(async () => {
      order.push("request")
      return requestResult({ b_name_farm: "Proefbedrijf Zonneveld" })
    })
    vi.mocked(email.sendEmail).mockImplementation(async () => {
      order.push("send")
    })

    const results = await inviteAdvisedFarmers(fdm, principal_id, "Anna Adviseur", ["ref-1"])

    expect(results).toEqual([{ lookup_reference: "ref-1", outcome: "sent" }])
    expect(order).toEqual(["request", "send"])
    expect(service.requestFarmerInvitationOfUser).toHaveBeenCalledWith(
      fdm,
      principal_id,
      "ref-1",
      expect.anything(),
    )
    expect(email.renderPortalAdvisorRequestEmail).toHaveBeenCalledWith(
      "farmer@example.com",
      "Anna Adviseur",
      "Proefbedrijf Zonneveld",
      expect.stringMatching(/^\/farm\/create\/\d{4}\/import-from-portal$/),
    )
    expect(email.sendEmail).toHaveBeenCalledWith(expect.anything(), { hideRecipient: true })
    expect(service.releaseFarmerInvitationOfUser).not.toHaveBeenCalled()
    expect(JSON.stringify(results)).not.toContain("farmer@example.com")
    expect(JSON.stringify(results)).not.toContain("request-1")
  })

  it("invites each reference once", async () => {
    vi.mocked(service.requestFarmerInvitationOfUser).mockResolvedValue(requestResult())

    const results = await inviteAdvisedFarmers(fdm, principal_id, "Anna", ["ref-1", "ref-1"])

    expect(results).toHaveLength(1)
    expect(service.requestFarmerInvitationOfUser).toHaveBeenCalledTimes(1)
  })

  it.each(["lookup_reference_expired", "farmer_already_imported"])(
    "refuses without sending an email for %s",
    async (code) => {
      vi.mocked(service.requestFarmerInvitationOfUser).mockRejectedValue(serviceError(code))

      expect(await inviteAdvisedFarmers(fdm, principal_id, "Anna", ["ref-1"])).toEqual([
        {
          lookup_reference: "ref-1",
          outcome: "refused",
          error: `message for ${code}`,
          ...(code === "lookup_reference_expired" && { expired: true }),
        },
      ])
      expect(email.sendEmail).not.toHaveBeenCalled()
      expect(handleActionError).not.toHaveBeenCalled()
    },
  )

  it("refuses with the limit and its retry time when an invitation limit applies", async () => {
    vi.mocked(service.requestFarmerInvitationOfUser).mockRejectedValue(
      serviceError("advisor_request_limited", {
        limit: "advisor_day",
        retry_at: "2026-12-19T08:00:00.000Z",
      }),
    )

    expect(await inviteAdvisedFarmers(fdm, principal_id, "Anna", ["ref-1"])).toEqual([
      {
        lookup_reference: "ref-1",
        outcome: "refused",
        error: "message for advisor_request_limited",
        invite_limit: "advisor_day",
        next_invite_at: "2026-12-19T08:00:00.000Z",
      },
    ])
    expect(email.sendEmail).not.toHaveBeenCalled()
    expect(handleActionError).not.toHaveBeenCalled()
  })

  it("fails and reports other errors of the service, and goes on with the next farmer", async () => {
    vi.mocked(service.requestFarmerInvitationOfUser)
      .mockRejectedValueOnce(serviceError("unknown_error"))
      .mockResolvedValueOnce(requestResult())

    const results = await inviteAdvisedFarmers(fdm, principal_id, "Anna", ["ref-1", "ref-2"])

    expect(results.map((r) => r.outcome)).toEqual(["failed", "sent"])
    expect(handleActionError).toHaveBeenCalledTimes(1)
  })

  it("is undeliverable, with a helpdesk hint, and releases the request when the address can't receive email", async () => {
    vi.mocked(service.requestFarmerInvitationOfUser).mockResolvedValue(requestResult())
    vi.mocked(email.sendEmail).mockRejectedValue({ code: 406 })

    const [result] = await inviteAdvisedFarmers(fdm, principal_id, "Anna", ["ref-1"])

    expect(result.outcome).toBe("undeliverable")
    expect(result.error).toContain("helpdesk")
    expect(handleActionError).not.toHaveBeenCalled()
    expect(service.releaseFarmerInvitationOfUser).toHaveBeenCalledWith(
      fdm,
      principal_id,
      "request-1",
      expect.anything(),
    )
  })

  it("fails and releases the request when the email can't be sent", async () => {
    vi.mocked(service.requestFarmerInvitationOfUser).mockResolvedValue(requestResult())
    vi.mocked(email.sendEmail).mockRejectedValue(new Error("postmark down"))

    const [result] = await inviteAdvisedFarmers(fdm, principal_id, "Anna", ["ref-1"])

    expect(result).toMatchObject({ outcome: "failed" })
    expect(handleActionError).toHaveBeenCalled()
    expect(service.releaseFarmerInvitationOfUser).toHaveBeenCalledWith(
      fdm,
      principal_id,
      "request-1",
      expect.anything(),
    )
  })

  it("reports a failed release without changing the outcome", async () => {
    const releaseError = serviceError("unknown_error")
    vi.mocked(service.requestFarmerInvitationOfUser).mockResolvedValue(requestResult())
    vi.mocked(email.sendEmail).mockRejectedValue({ code: 406 })
    vi.mocked(service.releaseFarmerInvitationOfUser).mockRejectedValue(releaseError)

    const [result] = await inviteAdvisedFarmers(fdm, principal_id, "Anna", ["ref-1"])

    expect(result.outcome).toBe("undeliverable")
    expect(handleActionError).toHaveBeenCalledWith(releaseError)
  })

  it("doesn't report a request that can no longer be released", async () => {
    vi.mocked(service.requestFarmerInvitationOfUser).mockResolvedValue(requestResult())
    vi.mocked(email.sendEmail).mockRejectedValue({ code: 406 })
    vi.mocked(service.releaseFarmerInvitationOfUser).mockRejectedValue(
      serviceError("advisor_request_not_releasable"),
    )

    const [result] = await inviteAdvisedFarmers(fdm, principal_id, "Anna", ["ref-1"])

    expect(result.outcome).toBe("undeliverable")
    expect(handleActionError).not.toHaveBeenCalled()
  })

  it("refuses all without calling the service when the flag is off", async () => {
    vi.mocked(isPortalImportEnabledForUser).mockResolvedValue(false)

    expect(await inviteAdvisedFarmers(fdm, principal_id, "Anna", ["ref-1"])).toEqual([
      { lookup_reference: "ref-1", outcome: "refused", error: "not enabled" },
    ])
    expect(service.requestFarmerInvitationOfUser).not.toHaveBeenCalled()
  })
})

describe("captureAdvisorRequests", () => {
  it("sends counts per outcome only", () => {
    captureAdvisorRequests(
      principal_id,
      [
        { lookup_reference: "ref-1", outcome: "sent" },
        { lookup_reference: "ref-2", outcome: "sent" },
        { lookup_reference: "ref-3", outcome: "refused", error: "x" },
        { lookup_reference: "ref-4", outcome: "failed", error: "y" },
      ],
      "all",
    )

    expect(captureEvent).toHaveBeenCalledWith(principal_id, "portal_advisor_requests", {
      method: "all",
      requested: 4,
      sent: 2,
      refused: 1,
      undeliverable: 0,
      failed: 1,
    })
  })
})
