import type { ErrorEvent, Log, init as sentryInit } from "@sentry/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initSentry } from "./initSentry";

const { init, setUser, onAuthStateChanged } = vi.hoisted(() => ({
  init: vi.fn(),
  setUser: vi.fn(),
  onAuthStateChanged: vi.fn(),
}));

vi.mock("@sentry/react", () => ({
  init,
  setUser,
  replayIntegration: vi.fn(() => ({ name: "Replay" })),
  consoleLoggingIntegration: vi.fn((options: { levels: string[] }) => ({ name: "ConsoleLogs", options })),
}));
vi.mock("@sentry/react/react-router", () => ({
  reactRouterBrowserTracingIntegration: vi.fn(() => ({ name: "BrowserTracing" })),
}));
vi.mock("@flaner/shared/firebase", () => ({ fb: { auth: { auth: { onAuthStateChanged } } } }));

type InitOptions = {
  environment: string;
  tracesSampleRate: number;
  tracePropagationTargets: string[];
  beforeSend: (event: ErrorEvent) => ErrorEvent;
  beforeSendLog: (log: Log) => Log | null;
  beforeSendSpan: NonNullable<NonNullable<Parameters<typeof sentryInit>[0]>["beforeSendSpan"]>;
  integrations: (defaults: { name: string }[]) => { name: string; options?: { levels: string[] } }[];
};

const initOptions = (): InitOptions => init.mock.calls[0][0];

const visit = (url: string) => {
  window.history.replaceState(null, "", url);
};

describe("initSentry", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    visit("/");
  });

  it("does nothing without a DSN", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "");

    expect(initSentry()).toBe(false);
    expect(init).not.toHaveBeenCalled();
    expect(onAuthStateChanged).not.toHaveBeenCalled();
  });

  it("initialises with no PII, no tracing headers and the full sample rate outside production", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.sentry.io/1");

    expect(initSentry()).toBe(true);

    expect(initOptions()).toEqual(
      expect.objectContaining({
        dsn: "https://key@o1.ingest.sentry.io/1",
        environment: "development",
        dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
        tracesSampleRate: 1,
        tracePropagationTargets: [],
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 1,
        tunnel: "/monitoring",
      }),
    );
  });

  it("tags events with the MFE and route and scrubs emails and tokens", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.sentry.io/1");
    initSentry();
    visit("/planning/events/e1");

    const event = initOptions().beforeSend({
      type: undefined,
      message: "Invite for jan.kowalski@example.com failed",
      tags: { scope: "query" },
      request: { url: "https://flaner.vercel.app/__/auth/action?mode=verifyEmail&oobCode=abc123&apiKey=AIzaX" },
      breadcrumbs: [{ message: "Bearer eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl" }],
    });

    expect(event.tags).toEqual({ scope: "query", mfe: "planning", route: "/planning/events/e1" });
    expect(event.message).toBe("Invite for [email] failed");
    expect(event.request?.url).toBe("https://flaner.vercel.app/__/auth/action?mode=verifyEmail&oobCode=[token]&apiKey=[token]");
    expect(event.breadcrumbs?.[0].message).toBe("Bearer [token]");
  });

  it("tags spans with the MFE and route and scrubs emails and tokens", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.sentry.io/1");
    initSentry();
    visit("/settings/profile");

    const span = initOptions().beforeSendSpan({
      trace_id: "t1",
      span_id: "s1",
      start_timestamp: 1,
      status: "ok",
      is_segment: false,
      name: "GET https://flaner.vercel.app/__/auth/action?oobCode=abc123",
      attributes: { "http.url": "https://x.pl/?email=jan.kowalski@example.com", op: "http.client" },
    });

    expect(span).toEqual({
      trace_id: "t1",
      span_id: "s1",
      start_timestamp: 1,
      status: "ok",
      is_segment: false,
      name: "GET https://flaner.vercel.app/__/auth/action?oobCode=[token]",
      attributes: { "http.url": "https://x.pl/?email=[email]", op: "http.client", mfe: "settings", route: "/settings/profile" },
    });
  });

  it("forwards console warnings and errors only to Sentry Logs", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.sentry.io/1");
    initSentry();

    const integrations = initOptions().integrations([{ name: "GlobalHandlers" }, { name: "Dedupe" }]);

    expect(integrations.map(({ name }) => name)).toEqual(["Dedupe", "BrowserTracing", "Replay", "ConsoleLogs"]);
    expect(integrations.find(({ name }) => name === "ConsoleLogs")?.options).toEqual({ levels: ["warn", "error"] });
  });

  it("adds the MFE and route to logs and scrubs emails and tokens", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.sentry.io/1");
    initSentry();
    visit("/shopping/lists/l1");

    const log = initOptions().beforeSendLog({
      level: "warn",
      message: "Remote shopping unavailable for jan.kowalski@example.com",
      attributes: {
        "sentry.origin": "auto.log.console",
        "sentry.message.parameter.0": "https://flaner.vercel.app/__/auth/action?oobCode=abc123",
        token: "eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl",
      },
    });

    expect(log).toEqual({
      level: "warn",
      message: "Remote shopping unavailable for [email]",
      attributes: {
        "sentry.origin": "auto.log.console",
        "sentry.message.parameter.0": "https://flaner.vercel.app/__/auth/action?oobCode=[token]",
        token: "[token]",
        mfe: "shopping",
        route: "/shopping/lists/l1",
      },
    });
  });

  it("drops logError's own console output, already reported as an event", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.sentry.io/1");
    initSentry();

    expect(initOptions().beforeSendLog({ level: "error", message: "[flaner] FirebaseError: Missing permissions" })).toBeNull();
  });

  it("tags host routes as core", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.sentry.io/1");
    initSentry();
    visit("/login");

    expect(initOptions().beforeSend({ type: undefined }).tags).toEqual({ mfe: "core", route: "/login" });
  });

  it("sets only the uid as the Sentry user", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.sentry.io/1");
    initSentry();
    const onUser = onAuthStateChanged.mock.calls[0][0];

    onUser({ uid: "u1", email: "secret@x.pl" });
    onUser(null);

    expect(setUser).toHaveBeenNthCalledWith(1, { id: "u1" });
    expect(setUser).toHaveBeenNthCalledWith(2, null);
  });
});
