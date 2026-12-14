/**
 * Sending sign-in emails: at most one email per address per `MAGIC_LINK_EMAIL_INTERVAL`, counted
 * per address, not per network, for every way of requesting one (`signin._index`,
 * `signin.check-your-email` and a direct request to better-auth).
 *
 * The tests run better-auth's real magic-link flow with local email logging, so a sent email is a
 * logged "[LOCAL DEV MAGIC LINK]" block. Every test uses its own synthetic addresses, and their
 * counters are removed afterwards.
 */
import { rateLimit } from "@nmi-agro/fdm-core"
import { inArray } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest"
import { serverConfig } from "~/lib/config.server"
import { fdm } from "~/lib/fdm.server"
import { magicLinkCookie } from "~/lib/magic-link-cookie.server"
import { signInEmailKey } from "~/lib/sign-in-email-limit.server"
import { action as authAction } from "~/routes/api.auth.$"
import { action as signInAction } from "~/routes/signin._index"
import {
  action as resendAction,
  loader as checkYourEmailLoader,
} from "~/routes/signin.check-your-email"
import { actionArgs, loaderArgs, runRoute } from "../helpers"

const INTERVAL = serverConfig.auth.magic_link_email_interval
/** One address shared by every user of the same network. */
const SHARED_IP = "198.18.0.1"
const SENT_MARKER = "[LOCAL DEV MAGIC LINK]"

const usedEmails = new Set<string>()
let consoleLog: MockInstance<typeof console.log>
let previousEmailLogging: string | undefined

function newEmail(): string {
  const email = `signin-${crypto.randomUUID()}@example.com`
  usedEmails.add(email)
  return email
}

/** The number of sign-in emails sent (logged) since the test started. */
function sentEmails(): number {
  // A call that threw stands for a failed send
  return consoleLog.mock.calls.filter(
    ([first], index) =>
      typeof first === "string" &&
      first.includes(SENT_MARKER) &&
      consoleLog.mock.results[index]?.type === "return",
  ).length
}

function submitSignInForm(email: string) {
  const args = actionArgs("/signin?redirectTo=/farm", {}, { email })
  args.request.headers.set("x-forwarded-for", SHARED_IP)
  return signInAction(args as Parameters<typeof signInAction>[0])
}

async function cookieFor(email: string): Promise<string> {
  const setCookie = await magicLinkCookie.serialize(email)
  return setCookie.split(";")[0]
}

async function loadCheckYourEmail(email: string) {
  const args = loaderArgs("/signin/check-your-email", {})
  args.request.headers.set("cookie", await cookieFor(email))
  return checkYourEmailLoader(args as Parameters<typeof checkYourEmailLoader>[0])
}

async function resend(email: string) {
  const args = actionArgs("/signin/check-your-email", {}, { redirectTo: "/farm" })
  args.request.headers.set("cookie", await cookieFor(email))
  return resendAction(args as Parameters<typeof resendAction>[0])
}

/** A request to better-auth's own endpoint, as a script outside the app would send it. */
function requestDirectly(email: string) {
  const url = new URL("/api/auth/sign-in/magic-link", "http://localhost")
  return authAction({
    request: new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: JSON.stringify({ email, callbackURL: "/farm" }),
    }),
    url,
    params: { "*": "sign-in/magic-link" },
    context: {},
  } as unknown as Parameters<typeof authAction>[0])
}

describe("sending sign-in emails", () => {
  beforeEach(() => {
    previousEmailLogging = process.env.ENABLE_LOCAL_EMAIL_LOGGING
    process.env.ENABLE_LOCAL_EMAIL_LOGGING = "true"
    consoleLog = vi.spyOn(console, "log").mockImplementation(() => {})
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    process.env.ENABLE_LOCAL_EMAIL_LOGGING = previousEmailLogging
    if (usedEmails.size > 0) {
      const keys = [...usedEmails].map(signInEmailKey)
      await fdm.delete(rateLimit).where(inArray(rateLimit.key, keys))
      usedEmails.clear()
    }
  })

  it("sends one email per address within the interval, whatever the letter case", async () => {
    const email = newEmail()

    const first = await runRoute(() => submitSignInForm(email))
    const second = await runRoute(() => submitSignInForm(email.toUpperCase()))

    expect(sentEmails()).toBe(1)
    // Both go on to enter the code; the code of the first email stays valid
    for (const result of [first, second]) {
      expect(result.status).toBe(302)
      expect(result.location).toBe("/signin/check-your-email?redirectTo=%2Ffarm")
    }
  })

  it("sends an email to every user who signs in from the same network", async () => {
    for (let i = 0; i < 10; i++) {
      const { location } = await runRoute(() => submitSignInForm(newEmail()))
      expect(location).toContain("/signin/check-your-email")
    }

    expect(sentEmails()).toBe(10)
  })

  it("lets the user try again straight away when sending failed", async () => {
    const email = newEmail()
    consoleLog.mockImplementationOnce(() => {
      throw new Error("Mail service unavailable")
    })

    const failed = await runRoute(() => submitSignInForm(email))
    expect(failed.location).toBeUndefined()

    const retried = await runRoute(() => submitSignInForm(email))
    expect(retried.location).toContain("/signin/check-your-email")
    expect(sentEmails()).toBe(1)
  })

  it("applies the interval to direct requests to better-auth too", async () => {
    const email = newEmail()

    await runRoute(() => submitSignInForm(email))
    for (let i = 0; i < 2; i++) {
      const { status } = await runRoute(() => requestDirectly(email))
      expect(status).toBe(429)
    }
    expect(sentEmails()).toBe(1)

    // A direct request does send to an address that got no email yet
    await runRoute(() => requestDirectly(newEmail()))
    expect(sentEmails()).toBe(2)
  })

  it("tells the check-your-email page how long to wait before resending", async () => {
    const email = newEmail()
    const before = await runRoute(() => loadCheckYourEmail(email))
    expect(before.data).toEqual({ email, resendWait: 0 })

    await runRoute(() => submitSignInForm(email))
    const after = await runRoute(() => loadCheckYourEmail(email))

    const { resendWait } = after.data as { resendWait: number }
    expect(resendWait).toBeGreaterThan(0)
    expect(resendWait).toBeLessThanOrEqual(INTERVAL)
  })

  it("does not resend within the interval, and resends when none was sent yet", async () => {
    const email = newEmail()

    const sent = await runRoute(() => resend(email))
    expect(sent.data).toMatchObject({ success: true })
    const { wait } = sent.data as { wait: number }
    expect(wait).toBeGreaterThan(0)
    expect(wait).toBeLessThanOrEqual(INTERVAL)

    const throttled = await runRoute(() => resend(email))
    expect(throttled.data).toMatchObject({ throttled: true })
    expect((throttled.data as { wait: number }).wait).toBeGreaterThan(0)

    expect(sentEmails()).toBe(1)
  })
})
