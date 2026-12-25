import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { onSignedInUserChange } from "../../api/auth";
import type { UnlockedBudget } from "../../api/budget";
import { budgetKeys, isDecryptedBudgetKey } from "../../hooks/api/queryKeys";
import { forgetBudget } from "../../utils/budgetDevice";

// The unlocked budget of this tab (ADR 0002, addition). It lives in the module, not in a component, so every module
// `planning` exposes shares it and it survives leaving the Budget: until a reload, sign-out, Lock budget or a reset.
// Memory only: the key never goes to storage, logs or other tabs.

type Session = {
  budget: UnlockedBudget | null;
  /** Grows on every lock, even while already locked: an unlock still running from before it must not finish. */
  lockCount: number;
};

let session: Session = { budget: null, lockCount: 0 };
const listeners = new Set<() => void>();
let stopWatchingUser = () => {};
let stopGuardingCache = () => {};
let queryClient: QueryClient | null = null;

const publish = (next: Session) => {
  session = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Locks this tab: drops the key and the decrypted data. The stored (still locked) keys stay for the unlock screen. */
const dropBudget = () => {
  stopWatchingUser();
  stopGuardingCache();
  publish({ budget: null, lockCount: session.lockCount + 1 });

  const cache = queryClient?.getQueryCache();
  queryClient?.removeQueries({ predicate: ({ queryKey }) => isDecryptedBudgetKey(queryKey) });
  // Finished mutations keep their variables and result for a while: passphrases, keys, transactions
  const mutations = queryClient?.getMutationCache();
  mutations?.findAll({ predicate: ({ state }) => state.status !== "pending" }).forEach((done) => mutations.remove(done));
  // A read or write still running at the lock must not bring decrypted data back
  stopGuardingCache =
    cache?.subscribe(({ type, query }) => {
      if (type === "added" && isDecryptedBudgetKey(query.queryKey)) cache.remove(query);
    }) ?? stopGuardingCache;
};

const holdBudget = (budget: UnlockedBudget, client: QueryClient) => {
  // Several Budget widgets on Start hand over the same remembered budget
  if (budget === session.budget) return;
  stopWatchingUser();
  stopGuardingCache();
  queryClient = client;
  publish({ budget, lockCount: session.lockCount });
  // Sign-out or another account, also from another tab and while no planning page is open
  stopWatchingUser = onSignedInUserChange((uid) => {
    if (uid !== budget.uid) dropBudget();
  });
};

// "Lock budget" or "Reset budget" in another tab. The message carries no data: every tab has the same signed-in user.
const lockChannel = new BroadcastChannel("flaner-budget-lock");
lockChannel.addEventListener("message", () => {
  // An unlock here may have remembered the device again since the other tab made it forget
  if (session.budget) void forgetBudget(session.budget.uid).catch(reportError);
  dropBudget();
  // After a reset the stored keys are gone too: the Budget gate then shows onboarding
  void queryClient?.invalidateQueries({ queryKey: [budgetKeys.all[0], "locked"] });
});

/** Lock budget: every open tab of this browser locks and the device forgets its remembered key. */
export const lockBudget = async () => {
  // First, so no tab can open again from the remembered key. A failure (blocked storage) must not stop the lock.
  if (session.budget) await forgetBudget(session.budget.uid).catch(reportError);
  dropBudget();
  lockChannel.postMessage("lock");
};

type BudgetSession = Session & {
  /** Keeps the budget unlocked in this tab; `null` locks this tab only (Lock budget: `lockBudget`). */
  setBudget: (budget: UnlockedBudget | null) => void;
};

/** The unlocked budget, `null` while locked. The Budget gate checks that it belongs to the signed-in user. */
export const useBudgetSession = (): BudgetSession => {
  const current = useSyncExternalStore(subscribe, () => session);
  const client = useQueryClient();
  const setBudget = useCallback(
    (budget: UnlockedBudget | null) => (budget ? holdBudget(budget, client) : dropBudget()),
    [client],
  );
  return useMemo(() => ({ ...current, setBudget }), [current, setBudget]);
};

/** The unlocked budget for a page behind the Budget gate. */
export const useUnlockedBudget = (): UnlockedBudget => {
  const { budget } = useBudgetSession();
  if (!budget) throw new Error("useUnlockedBudget must be used behind the Budget gate");
  return budget;
};
