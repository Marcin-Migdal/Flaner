import { fb } from "@flaner/shared/firebase";
import { MFE_NAMES } from "@flaner/shared/constants";
import { LOG_ERROR_PREFIX } from "@flaner/shared/utils";
import { consoleLoggingIntegration, init, replayIntegration, setUser, type Event, type Log } from "@sentry/react";
import { reactRouterBrowserTracingIntegration } from "@sentry/react/react-router";

const PRODUCTION_HOST = "flaner.vercel.app";
const DEV_HOST = "flaner-dev.vercel.app";

// Host and remotes, PROD, DEV and Preview URLs (every Vercel project is named flaner or flaner-<app>)
const OUR_URLS = /^https:\/\/flaner[\w-]*\.vercel\.app\//;

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
// JWTs (Firebase id tokens) and URL params carrying secrets (Firebase action links, OAuth redirects)
const JWT = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g;
const SECRET_PARAM = /([?&#](?:oobCode|apiKey|key|code|token|access_token|id_token|refresh_token)=)[^&#\s"\\]+/gi;

const getEnvironment = (hostname: string) => {
  if (hostname === PRODUCTION_HOST) return "production";
  if (hostname === DEV_HOST || hostname === "localhost" || hostname === "127.0.0.1") return "development";
  return "preview";
};

const getMfe = (pathname: string) => {
  const segment = pathname.split("/")[1];
  return Object.values(MFE_NAMES).find((name) => name === segment) ?? "core";
};

const getLocationTags = () => {
  const { pathname } = window.location;
  return { mfe: getMfe(pathname), route: pathname };
};

// Scrubs the whole value (message, exception values, request URL, breadcrumbs, span names and attributes, log attributes)
// in one pass over its JSON form: no email or token leaves the browser.
const scrub = <T>(value: T): T =>
  JSON.parse(
    JSON.stringify(value)
      .replace(EMAIL, "[email]")
      .replace(JWT, "[token]")
      .replace(SECRET_PARAM, "$1[token]"),
  );

// Tags every error event with where it happened, then scrubs it
const tagAndScrub = <T extends Event>(event: T): T => scrub({ ...event, tags: { ...event.tags, ...getLocationTags() } });

// Lines printed by logError and the React root error handler: already reported as events, not sent again as logs
const tagAndScrubLog = (log: Log): Log | null =>
  log.message.startsWith(LOG_ERROR_PREFIX) ? null : scrub({ ...log, attributes: { ...log.attributes, ...getLocationTags() } });

/**
 * Starts Sentry in the host (remotes share the window, so this covers every MFE). Without `VITE_SENTRY_DSN`
 * (local dev, emulators, E2E, unit tests) it does nothing and nothing is sent. Returns whether it started.
 */
export const initSentry = () => {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) return false;

  const environment = getEnvironment(window.location.hostname);

  init({
    dsn,
    // Same-origin envelope endpoint, rewritten to the ingest host in vercel.json: ad blockers drop requests to the ingest host
    tunnel: "/monitoring",
    environment,
    // The commit SHA from the Deploy Vercel workflow, the same release the source maps are uploaded under
    release: import.meta.env.VITE_SENTRY_RELEASE,
    // SDK v11's replacement of sendDefaultPii: false. The user is set by hand below (uid only).
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    allowUrls: [OUR_URLS],
    ignoreErrors: [
      "ResizeObserver loop",
      "auth/popup-closed-by-user",
      /^(TypeError: )?(Failed to fetch|NetworkError when attempting to fetch resource\.|Load failed)$/,
      /AbortError/,
      /client is offline/,
    ],
    // window error / unhandledrejection are reported by the host's own listeners through logError (de-duplicated)
    integrations: (defaults) => [
      ...defaults.filter((integration) => integration.name !== "GlobalHandlers"),
      reactRouterBrowserTracingIntegration(),
      replayIntegration({ maskAllText: true, blockAllMedia: true }),
      // console.warn / console.error also go to Sentry Logs; the console still prints them
      consoleLoggingIntegration({ levels: ["warn", "error"] }),
    ],
    tracesSampleRate: environment === "production" ? 0.2 : 1,
    // No own backend; tracing headers on Firebase requests could break CORS
    tracePropagationTargets: [],
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1,
    beforeSend: tagAndScrub,
    // Spans are streamed (SDK v11 default traceLifecycle), so beforeSendTransaction would never run; streamed spans
    // carry attributes, not tags
    beforeSendSpan: (span) => scrub({ ...span, attributes: { ...span.attributes, ...getLocationTags() } }),
    beforeSendLog: tagAndScrubLog,
  });

  fb.auth.auth.onAuthStateChanged((user) => setUser(user ? { id: user.uid } : null));

  return true;
};
