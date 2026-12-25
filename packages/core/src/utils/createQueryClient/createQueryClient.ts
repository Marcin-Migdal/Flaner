import { logError, toast } from "@flaner/shared/utils";
import { addBreadcrumb, startInactiveSpan, type Span } from "@sentry/react";
import { MutationCache, QueryCache, QueryClient, type QueryKey } from "@tanstack/react-query";
import { FirebaseError } from "firebase/app";
import i18n from "../../i18n/i18n";
import { resolveApiToastMessage } from "../resolveApiToastMessage";

const t = (key: string) => i18n.t(key);

// Firestore traffic is WebChannel, invisible to Sentry's fetch instrumentation: every query fetch and mutation
// is timed here instead (no-op spans until core initialises Sentry). Named by the key's first segment, so ids
// don't split one operation into many; the whole key is an attribute. Never the variables or the data.
const spans = new WeakMap<object, Span>();

const endOperationSpan = (owner: object) => {
  spans.get(owner)?.end();
  spans.delete(owner);
};

const startOperationSpan = (owner: object, op: string, key: QueryKey | undefined) => {
  // A cancelled fetch never settles: its span ends when the next fetch starts
  endOperationSpan(owner);
  const name = key ? String(key[0]) : op;
  spans.set(owner, startInactiveSpan({ name, op, attributes: { operation: JSON.stringify(key ?? []) } }));
};

export const createQueryClient = () => {
  const queryCache = new QueryCache({
    onSettled: (_data, _error, query) => endOperationSpan(query),
    onError: (error, query) => {
      const widget = query.meta?.widget;
      const tags = widget && { widget: widget.id, remote: widget.remote };
      logError("query", error, { operation: query.queryKey, meta: query.meta, tags });
      // Its frame on Start, or the view itself, shows the failure
      if (widget || query.meta?.skipErrorToast) return;

      // Losing access to data already shown (e.g. removed from a group while a realtime listener runs)
      // is expected: the view handles isError, a toast would only add noise.
      const lostAccess =
        error instanceof FirebaseError && error.code === "permission-denied" && query.state.data !== undefined;
      if (lostAccess) return;

      const finalMessage = resolveApiToastMessage(t, query.meta?.errorMessageKey, error, "errors.fetchError");

      if (finalMessage) toast.failure(finalMessage);
    },
  });

  queryCache.subscribe((event) => {
    if (event.type === "updated" && event.action.type === "fetch") startOperationSpan(event.query, "firestore.query", event.query.queryKey);
  });

  return new QueryClient({
    queryCache,
    mutationCache: new MutationCache({
      onMutate: (_variables, mutation) => {
        const key = mutation.options.mutationKey;
        startOperationSpan(mutation, "firestore.mutation", key);
        addBreadcrumb({ category: "mutation", message: key ? String(key[0]) : "mutation" });
      },
      onSettled: (_data, _error, _variables, _onMutateResult, mutation) => endOperationSpan(mutation),
      onSuccess: (data, _variables, _context, { meta }) => {
        let dynamicMsg: string | undefined;

        if (data && typeof data === "object" && "message" in data && typeof data.message === "string") {
          dynamicMsg = data.message;
        }

        const finalMessage = resolveApiToastMessage(t, meta?.successMessageKey, dynamicMsg ? { message: dynamicMsg } : null);

        if (finalMessage) toast.success(finalMessage);
      },
      onError: (error, _variables, _context, mutation) => {
        logError("mutation", error, { operation: mutation.options.mutationKey, meta: mutation.meta });
        if (mutation.meta?.skipErrorToast) return;

        const finalMessage = resolveApiToastMessage(t, mutation.meta?.errorMessageKey, error, "errors.mutationError");

        if (finalMessage) toast.failure(finalMessage);
      },
    }),
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: false,
      },
    },
  });
};
