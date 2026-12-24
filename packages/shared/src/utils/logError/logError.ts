import { captureException } from "@sentry/react";
import type { MutationMeta, QueryKey, QueryMeta } from "@tanstack/react-query";
import { FirebaseError } from "firebase/app";
import { fb } from "../../firebase";

export type LogErrorScope = "query" | "mutation" | "listener" | "route" | "widget" | "quickAction" | "global";

export type LogErrorContext = {
  operation?: QueryKey | string;
  meta?: QueryMeta | MutationMeta;
  /** Further Sentry tags */
  tags?: Record<string, string>;
};

// Single structured error log, called only from the global handlers in core (query / mutation cache, window, route, widget and quick action error boundaries).
// Ids only: never log emails, mutation variables or document contents.
// Also reported to Sentry (a no-op until core initialises it); the mfe / route tags and the user id are added in core.
// A failed mutateAsync that nobody catches also rejects as an unhandled promise: the same error object is logged once.
const loggedErrors = new WeakSet<Error>();

// Marks console output of errors already reported to Sentry as events; core keeps these lines out of Sentry Logs
export const LOG_ERROR_PREFIX = "[flaner]";

export const logError = (scope: LogErrorScope, error: Error, context: LogErrorContext = {}) => {
  if (loggedErrors.has(error)) return;
  loggedErrors.add(error);

  const operation =
    context.operation === undefined || typeof context.operation === "string" ? context.operation : JSON.stringify(context.operation);
  const code = error instanceof FirebaseError ? error.code : undefined;

  console.groupCollapsed(`${LOG_ERROR_PREFIX} ${scope} failed: ${operation ?? error.message}${code ? ` (${code})` : ""}`);
  console.info({
    operation,
    code,
    message: error.message,
    meta: context.meta,
    route: window.location.pathname,
    uid: fb.auth.auth.currentUser?.uid,
    build: import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA ?? "dev",
  });
  console.error(LOG_ERROR_PREFIX, error);
  console.groupEnd();

  captureException(error, { tags: { ...context.tags, scope, operation, code } });
};
