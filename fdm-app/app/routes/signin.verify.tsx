import type { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { cn } from "cn"
import { useEffect, useRef } from "react"
import {
  type ActionFunctionArgs,
  Form,
  Link,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router"
import { useRemixForm } from "remix-hook-form"
import { AuthCard } from "~/components/blocks/auth/auth-card"
import { AuthCodeField } from "~/components/blocks/auth/auth-code-field"
import { AuthLayout } from "~/components/blocks/auth/auth-layout"
import { Button, buttonVariants } from "~/components/ui/button"
import { Spinner } from "~/components/ui/spinner"
import { useAnalytics } from "~/hooks/use-analytics"
import { auth } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { serverConfig } from "~/lib/config.server"
import { handleLoaderError, reportError } from "~/lib/error"
import { FormSchema } from "../components/blocks/auth/auth-formschema"
import { extractFormValuesFromRequest } from "../lib/form"
import { modifySearchParams } from "../lib/url-utils"

export const meta: MetaFunction = () => {
  return [
    { title: `Verifieer code | ${clientConfig.name}` },
    {
      name: "description",
      content: `Vul de verificatiecode in om in te loggen bij ${clientConfig.name}.`,
    },
  ]
}

export async function loader({ request, url }: LoaderFunctionArgs) {
  try {
    const code = url.searchParams.get("code") || ""
    const redirectTo = url.searchParams.get("redirectTo") || "/farm"

    // Check if user is already logged in
    const session = await auth.api.getSession({
      headers: request.headers,
    })
    if (session?.session) {
      return redirect("/farm")
    }

    return { code, redirectTo }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export default function Verify() {
  const { code, redirectTo } = useLoaderData<typeof loader>()
  const actionData = useActionData<typeof action>()
  const navigation = useNavigation()
  const isSubmitting = navigation.state !== "idle"
  const { capture } = useAnalytics()

  const form = useRemixForm<z.infer<typeof FormSchema>>({
    mode: "onSubmit",
    resolver: zodResolver(FormSchema),
    defaultValues: {
      code: "", // Start empty for animation
      redirectTo: redirectTo || "/farm",
    },
  })

  const hasAnimated = useRef(false)

  // Capture code failure when actionData signals an error, and move focus
  // back to the code field so the failure and its recovery link are announced.
  const formSetFocus = form.setFocus
  useEffect(() => {
    if (actionData?.errors?.code) {
      const message = actionData.errors.code
      const reason = message.includes("Te veel")
        ? "rate_limited"
        : message === SOMETHING_WENT_WRONG
          ? "unexpected_error"
          : "invalid_code"
      capture("signin_code_failed", { reason })
      formSetFocus("code")
    }
  }, [formSetFocus, actionData, capture])

  // Reveal the emailed code character by character so the user sees it was
  // received and is about to be verified, rather than jumping straight to a
  // spinner. Fills instantly when the user prefers reduced motion.
  const formSetValue = form.setValue
  useEffect(() => {
    if (!(code && code.length === 6 && !hasAnimated.current)) {
      return
    }
    hasAnimated.current = true
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches

    if (prefersReducedMotion) {
      formSetValue("code", code)
      return
    }

    const chars = code.split("")
    // Track every scheduled timeout so we can clear them all on cleanup,
    // preventing form.setValue from firing after the component unmounts.
    const timeoutIds = chars.map((_char, index) =>
      setTimeout(() => {
        formSetValue("code", code.slice(0, index + 1))
      }, index * 75),
    ) // 75ms delay between keystrokes

    return () => {
      for (const id of timeoutIds) {
        clearTimeout(id)
      }
    }
  }, [formSetValue, code])

  const requestNewCodeUrl = modifySearchParams("/signin/check-your-email", (params) => {
    params.set("redirectTo", redirectTo || "/farm")
  })

  return (
    <AuthLayout>
      <AuthCard
        title="Verifieer je code"
        description="Vul de 6-cijferige code in die je per e-mail hebt ontvangen."
      >
        <Form
          onSubmit={(e) => {
            capture("signin_code_submitted")
            void form.handleSubmit(e)
          }}
          method="POST"
          className="space-y-6"
        >
          <input type="hidden" {...form.register("redirectTo")} />

          <AuthCodeField control={form.control} serverError={actionData?.errors?.code} />

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <div className="flex items-center space-x-2">
                <Spinner />
                <span>Verifiëren...</span>
              </div>
            ) : (
              <span>Verifiëren en aanmelden</span>
            )}
          </Button>

          {actionData?.errors?.code && (
            <Link
              to={requestNewCodeUrl}
              onClick={() => capture("signin_request_new_code_clicked")}
              className={cn(buttonVariants({ variant: "link" }), "w-full")}
            >
              Nieuwe code aanvragen
            </Link>
          )}
        </Form>
      </AuthCard>
    </AuthLayout>
  )
}

export async function action({ request }: ActionFunctionArgs) {
  // Deliberate delay: makes the verification step feel checked/deliberate
  // rather than instantaneous, and adds friction against brute-force/bot
  // code-guessing attempts.
  await new Promise((resolve) => setTimeout(resolve, 700))

  const formValues = await extractFormValuesFromRequest(request, FormSchema)
  const { code, redirectTo = "/farm" } = formValues

  try {
    // Construct a synthetic request to the better-auth verification endpoint
    // This triggers the full better-auth pipeline, including rate limiting
    const verifyUrl = new URL("/api/auth/magic-link/verify", serverConfig.url)
    verifyUrl.searchParams.set("token", code)
    verifyUrl.searchParams.set("callbackURL", redirectTo)

    const authRequest = new Request(verifyUrl, {
      method: "GET",
      headers: request.headers,
    })

    const response = await auth.handler(authRequest)

    if (response.status === 429) {
      return { errors: { code: "Te veel pogingen. Probeer het later opnieuw." } }
    }

    if (response.status >= 400) {
      const body = await readAuthErrorBody(response)

      // An unexpected failure in better-auth: report it, and let the user retry
      if (response.status >= 500) {
        reportError(
          new Error(`Sign-in code verification responded with status ${response.status}`),
          { scope: "signin-verify" },
          { status: response.status, code: body?.code },
        )
        return { errors: { code: SOMETHING_WENT_WRONG } }
      }

      // The code was rejected: an expected outcome, not reported
      return {
        errors: {
          code: body?.error ? INVALID_CODE : SOMETHING_WENT_WRONG,
        },
      }
    }

    // Check if it's a redirect to an error page or back to signin with error
    // better-auth might redirect to /signin?error=... or /error?error=...
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("Location")
      if (location) {
        const locationUrl = new URL(location, serverConfig.url)
        const error = locationUrl.searchParams.get("error")

        // Check if redirect is to an error page (exact match) or has error param
        const isErrorPage =
          locationUrl.pathname === "/error" || locationUrl.pathname.startsWith("/error/")
        const isSigninError = locationUrl.pathname === "/signin" && error

        if (error || isErrorPage || isSigninError) {
          return { errors: { code: INVALID_CODE } }
        }
      }
    }

    // If success (usually a redirect to callbackURL with set-cookie)
    // We just return the response to the browser
    return response
  } catch (error) {
    reportError(error, { scope: "signin-verify" })
    return { errors: { code: SOMETHING_WENT_WRONG } }
  }
}

const INVALID_CODE = "Deze code is niet geldig of is verlopen. Vraag een nieuwe code aan."
const SOMETHING_WENT_WRONG =
  "Er is iets misgegaan. Probeer het opnieuw of vraag een nieuwe code aan."

/**
 * Reads the error fields of a better-auth error response. Only the `error` field and the error
 * code are kept: a free-text message could contain personal data such as an e-mail address, so it
 * is never read into a report.
 *
 * @param response - A response of `auth.handler` with a 4xx or 5xx status.
 * @returns The `error` and `code` of a JSON body, or `null` when the body is not JSON.
 */
async function readAuthErrorBody(
  response: Response,
): Promise<{ error?: string; code?: string } | null> {
  if (!response.headers.get("Content-Type")?.includes("application/json")) {
    return null
  }
  try {
    const body: unknown = await response.clone().json()
    if (typeof body !== "object" || body === null) {
      return null
    }
    const field = (key: string) => {
      const value = (body as Record<string, unknown>)[key]
      return typeof value === "string" ? value.slice(0, 200) : undefined
    }
    return { error: field("error"), code: field("code") }
  } catch {
    return null
  }
}
