import type { ErrorEvent } from "@sentry/react";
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
