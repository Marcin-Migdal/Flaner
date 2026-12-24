import { FirebaseError } from "firebase/app";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LOG_ERROR_PREFIX, logError } from "./logError";

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }));

vi.mock("@sentry/react", () => ({ captureException }));
vi.mock("../../firebase", () => ({ fb: { auth: { auth: { currentUser: { uid: "u1", email: "secret@x.pl" } } } } }));

const silenceConsole = () => {
  vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "groupEnd").mockImplementation(() => {});
};

describe("logError", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    captureException.mockClear();
  });

  it("reports to Sentry once with the scope, operation and Firebase code tags, without the meta or email", () => {
    silenceConsole();
    const failure = new FirebaseError("permission-denied", "Missing or insufficient permissions.");

    logError("query", failure, { operation: ["groups", "g1"], meta: { errorMessageKey: "errors.fetchError" } });
    logError("global", failure);

    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(failure, {
      tags: { scope: "query", operation: '["groups","g1"]', code: "permission-denied" },
    });
    expect(JSON.stringify(captureException.mock.calls)).not.toContain("secret@x.pl");
  });

  it("adds the caller's own tags", () => {
    silenceConsole();
    const failure = new Error("boom");

    logError("widget", failure, { operation: "calendar", tags: { widget: "calendar", remote: "planning" } });

    expect(captureException).toHaveBeenCalledWith(failure, {
      tags: { scope: "widget", operation: "calendar", code: undefined, widget: "calendar", remote: "planning" },
    });
  });

  it("logs one collapsed group with the operation, Firebase code and uid, without the email", () => {
    const group = vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "groupEnd").mockImplementation(() => {});
    const failure = new FirebaseError("permission-denied", "Missing or insufficient permissions.");

    logError("query", failure, { operation: ["groups", "g1"], meta: { errorMessageKey: "errors.fetchError" } });

    expect(group).toHaveBeenCalledTimes(1);
    expect(group).toHaveBeenCalledWith('[flaner] query failed: ["groups","g1"] (permission-denied)');
    expect(info).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: '["groups","g1"]',
        code: "permission-denied",
        meta: { errorMessageKey: "errors.fetchError" },
        uid: "u1",
      }),
    );
    expect(JSON.stringify(info.mock.calls)).not.toContain("secret@x.pl");
    expect(error).toHaveBeenCalledWith(LOG_ERROR_PREFIX, failure);
  });

  it("falls back to the error message when there is no operation", () => {
    const group = vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "groupEnd").mockImplementation(() => {});

    logError("global", new Error("boom"));

    expect(group).toHaveBeenCalledWith("[flaner] global failed: boom");
  });

  it("logs the same error object only once", () => {
    const group = vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "groupEnd").mockImplementation(() => {});
    const failure = new Error("boom");

    logError("mutation", failure, { operation: ["addItem"] });
    logError("global", failure);

    expect(group).toHaveBeenCalledTimes(1);
  });
});
