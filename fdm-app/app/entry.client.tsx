/**
 * By default, Remix will handle hydrating your app on the client for you.
 * You are free to delete this file if you'd like to, but if you ever want it revealed again, you can run `npx remix reveal` ✨
 * For more information, see https://remix.run/file-conventions/entry.client
 */

import * as Sentry from "@sentry/react-router"
import { setWorkerUrl } from "maplibre-gl"
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
import posthog from "posthog-js"
import { PostHogProvider } from "posthog-js/react"
import { StrictMode, startTransition } from "react"
import { hydrateRoot } from "react-dom/client"
import { HydratedRouter } from "react-router/dom"
import { maskPostHogSecrets, maskSentrySecrets } from "~/lib/analytics-privacy"
import { clientConfig } from "~/lib/config"
import { maskSecretsDeep } from "~/lib/url-utils"
import { useCookieConsentStore } from "~/store/cookie-consent"

setWorkerUrl(workerUrl)

if (clientConfig.analytics.sentry) {
  const sentryConfig = clientConfig.analytics.sentry
  Sentry.init({
    dsn: sentryConfig.dsn,
    release: sentryConfig.release,
    environment: import.meta.env.NODE_ENV,
    ignoreErrors: [/BodyStreamBuffer was aborted/],
    integrations: [
      Sentry.reactRouterTracingIntegration(),
      Sentry.replayIntegration({ beforeAddRecordingEvent: maskSecretsDeep }),
      Sentry.feedbackIntegration({
        autoInject: false,
        colorScheme: "system",
        isNameRequired: true,
        isEmailRequired: true,
        enableScreenshot: true,
        showBranding: false,
        triggerLabel: "Geef feedback",
        formTitle: "Geef feedback",
        submitButtonLabel: "Verstuur",
        cancelButtonLabel: "Annuleer",
        confirmButtonLabel: "Bevestig",
        addScreenshotButtonLabel: "Voeg een screenshot toe",
        removeScreenshotButtonLabel: "Verwijder screenshot",
        nameLabel: "Naam",
        namePlaceholder: "Uw naam",
        emailLabel: "E-mailadres",
        emailPlaceholder: "Uw e-mailadres",
        isRequiredLabel: "(vereist)",
        messageLabel: "Beschrijving",
        messagePlaceholder:
          "Wat is uw feedback? Gaat er iets mis of zou u iets toegevoegd willen zien?",
        successMessageText: "Bedankt voor uw feedback!",
        useSentryUser: {
          name: "fullName",
          email: "email",
        },
      }),
    ],
    // beforeSend(event, hint) {
    //     if (event.exception && event.event_id) {
    //         Sentry.showReportDialog({ eventId: event.event_id, lang: "nl" })
    //     }
    //     return event
    // },

    tracesSampleRate: sentryConfig.trace_sample_rate,

    tracePropagationTargets: [window.location.hostname],

    replaysSessionSampleRate: sentryConfig.replay_sample_rate,
    replaysOnErrorSampleRate: sentryConfig.replay_sample_rate_on_error,

    dataCollection: {
      userInfo: true,
      cookies: true,
      httpHeaders: {
        request: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
        response: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
      },
      httpBodies: [],
      urlQueryParams: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      graphQL: { document: false, variables: false },
    },
  })
  maskSentrySecrets()
}

// Initialize PostHog before hydration so that child effects (identify, group, capture) always
// run against an initialized client and events carry a distinct_id.
const posthogConfig = clientConfig.analytics.posthog
if (posthogConfig) {
  try {
    posthog.init(posthogConfig.key, {
      api_host: "/ingest",
      ui_host: posthogConfig.host,
      person_profiles: "always",
      persistence:
        useCookieConsentStore.getState().consent === "yes" ? "localStorage+cookie" : "memory",
      before_send: maskPostHogSecrets,
      // Send the PostHog session id on the app's own requests, so that server traces link to
      // the session replay
      tracing_headers: [window.location.hostname],
      bootstrap: {
        featureFlags: {
          gerrit: true,
          mineralization: false,
          "rvo-animal-import": false,
        },
      },
    })
  } catch (error) {
    console.error("Failed to initialize PostHog:", error)
  }
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <PostHogProvider client={posthog}>
        <HydratedRouter />
      </PostHogProvider>
    </StrictMode>,
  )
})
