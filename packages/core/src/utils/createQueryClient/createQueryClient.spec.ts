import { FirebaseError } from "firebase/app";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "./createQueryClient";

const { logError, failure, startInactiveSpan, endSpan, addBreadcrumb } = vi.hoisted(() => {
  const endSpan = vi.fn();
  return { logError: vi.fn(), failure: vi.fn(), endSpan, startInactiveSpan: vi.fn(() => ({ end: endSpan })), addBreadcrumb: vi.fn() };
});

vi.mock("@sentry/react", () => ({ startInactiveSpan, addBreadcrumb }));
vi.mock("@flaner/shared/utils", () => ({ logError, toast: { failure, success: vi.fn() } }));
vi.mock("../../i18n/i18n", () => ({ default: { t: (key: string) => key } }));

describe("createQueryClient", () => {
  beforeEach(() => vi.clearAllMocks());

  it("logs a failing query once with its key and shows a toast", async () => {
    const queryClient = createQueryClient();
    const error = new Error("boom");

    await queryClient.prefetchQuery({ queryKey: ["items", "a"], queryFn: () => Promise.reject(error) });

    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith("query", error, { operation: ["items", "a"], meta: undefined });
    expect(failure).toHaveBeenCalledWith("errors.fetchError");
  });

  it("logs a failing mutation once with its key and shows a toast", async () => {
    const queryClient = createQueryClient();
    const error = new Error("boom");
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationKey: ["addItem"],
      mutationFn: () => Promise.reject(error),
    });

    await mutation.execute(undefined).catch(() => {});

    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith("mutation", error, { operation: ["addItem"], meta: undefined });
    expect(failure).toHaveBeenCalledWith("errors.mutationError");
  });

  it("only logs a failing mutation that shows its own error toast", async () => {
    const queryClient = createQueryClient();
    const error = new Error("offline");
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationKey: ["addItem"],
      meta: { skipErrorToast: true },
      mutationFn: () => Promise.reject(error),
    });

    await mutation.execute(undefined).catch(() => {});

    expect(logError).toHaveBeenCalledTimes(1);
    expect(failure).not.toHaveBeenCalled();
  });

  it("logs without a toast when access to already loaded data is lost", async () => {
    const queryClient = createQueryClient();
    queryClient.setQueryData(["group", "g1"], { id: "g1" });
    const error = new FirebaseError("permission-denied", "Missing or insufficient permissions.");

    await queryClient.fetchQuery({ queryKey: ["group", "g1"], queryFn: () => Promise.reject(error) }).catch(() => {});

    expect(logError).toHaveBeenCalledTimes(1);
    expect(failure).not.toHaveBeenCalled();
  });

  it("only logs a failing query whose view shows the failure itself", async () => {
    const queryClient = createQueryClient();
    const queryFn = () => Promise.reject(new Error("boom"));

    await queryClient.prefetchQuery({ queryKey: ["dashboards"], queryFn, meta: { skipErrorToast: true } });

    expect(logError).toHaveBeenCalledTimes(1);
    expect(failure).not.toHaveBeenCalled();
  });

  it("only logs a failing query of a widget on Start, with the widget and its app, also when it refreshes shown data", async () => {
    const queryClient = createQueryClient();
    const error = new Error("boom");
    const meta = { widget: { id: "calendar", remote: "planning" } };
    queryClient.setQueryData(["events"], []);

    await queryClient.prefetchQuery({ queryKey: ["events"], queryFn: () => Promise.reject(error), meta });

    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith("query", error, {
      operation: ["events"],
      meta,
      tags: { widget: "calendar", remote: "planning" },
    });
    expect(failure).not.toHaveBeenCalled();
  });

  it("times every query fetch in a span named by its key", async () => {
    const queryClient = createQueryClient();

    await queryClient.fetchQuery({ queryKey: ["groups", "g1"], queryFn: () => Promise.resolve({ id: "g1" }) });

    expect(startInactiveSpan).toHaveBeenCalledTimes(1);
    expect(startInactiveSpan).toHaveBeenCalledWith({
      name: "groups",
      op: "firestore.query",
      attributes: { operation: '["groups","g1"]' },
    });
    expect(endSpan).toHaveBeenCalledTimes(1);
  });

  it("times a failing mutation in a span and leaves a breadcrumb with its name only", async () => {
    const queryClient = createQueryClient();
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationKey: ["addItem"],
      mutationFn: () => Promise.reject(new Error("boom")),
    });

    await mutation.execute({ email: "secret@x.pl" }).catch(() => {});

    expect(startInactiveSpan).toHaveBeenCalledWith({
      name: "addItem",
      op: "firestore.mutation",
      attributes: { operation: '["addItem"]' },
    });
    expect(endSpan).toHaveBeenCalledTimes(1);
    expect(addBreadcrumb).toHaveBeenCalledWith({ category: "mutation", message: "addItem" });
    expect(JSON.stringify([startInactiveSpan.mock.calls, addBreadcrumb.mock.calls])).not.toContain("secret@x.pl");
  });
});
