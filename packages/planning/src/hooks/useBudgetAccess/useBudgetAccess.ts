import { useAuth } from "@flaner/shared/context";
import type { QueryMeta } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { openBudget, type LockedBudget, type UnlockedBudget } from "../../api/budget";
import { useBudgetSession } from "../../context/BudgetContext";
import { getRememberedBudget } from "../../utils/budgetDevice";
import { useGetLockedBudgetQuery } from "../api/query/useGetLockedBudgetQuery";

export type BudgetAccess =
  /** The stored keys, or the key this device may remember, are still being read */
  | { status: "loading" }
  | { status: "failed"; error: Error }
  /** Never set up, or reset */
  | { status: "missing" }
  /** `lockCount` grows on every lock: a form keyed by it starts over, so an unlock from before cannot finish */
  | { status: "locked"; locked: LockedBudget; lockCount: number }
  | { status: "unlocked" };

// Several Budget widgets on Start open the remembered budget together: one reading serves them all. It is never shared
// across a lock (`lockCount` in the key), so a reading from before it cannot open the budget again.
const openings = new Map<string, Promise<UnlockedBudget | null>>();

const openRemembered = (locked: LockedBudget, lockCount: number) => {
  const key = `${locked.uid}:${locked.keyId}:${lockCount}`;
  const running = openings.get(key);
  if (running) return running;
  const opening = getRememberedBudget(locked)
    .then((remembered) => remembered && openBudget(locked, remembered))
    .finally(() => openings.delete(key));
  openings.set(key, opening);
  return opening;
};

/**
 * Whether the signed-in user's Budget is open in this tab; opens it on a remembered device. For the Budget gate and the
 * Budget widgets on Start. It starts nothing else (the recurring sync belongs to the gate).
 */
export const useBudgetAccess = (options?: { meta?: QueryMeta }): BudgetAccess => {
  const { user } = useAuth();
  const { budget, lockCount, setBudget } = useBudgetSession();
  const { data: locked, error } = useGetLockedBudgetQuery(options);

  // Never keep the keys of a user who signed out or switched accounts, nor a key replaced or deleted by a reset
  // elsewhere. A cached `null` always means "no stored keys" (onboarding writes its keys into the cache);
  // while the keys are still loading (`undefined`) the budget is kept.
  const isOwnBudget =
    budget !== null &&
    budget.uid === user?.uid &&
    locked !== null &&
    (locked === undefined || locked.keyId === budget.keyId);
  useEffect(() => {
    if (budget && !isOwnBudget) setBudget(null);
  }, [budget, isOwnBudget, setBudget]);

  // Which stored keys (uid + keyId) this device was already checked for a remembered key
  const [checkedDevice, setCheckedDevice] = useState<string | null>(null);
  const lockedId = locked ? `${locked.uid}:${locked.keyId}` : null;
  useEffect(() => {
    if (!locked || budget) return;
    let cancelled = false;
    openRemembered(locked, lockCount).then((opened) => {
      if (cancelled) return;
      if (opened) setBudget(opened);
      setCheckedDevice(lockedId);
    });
    return () => {
      cancelled = true;
    };
    // `lockCount`: Lock budget in another tab also cancels an opening still running here
  }, [locked, lockedId, lockCount, budget, setBudget]);

  if (isOwnBudget) return { status: "unlocked" };
  if (locked === undefined) return error ? { status: "failed", error } : { status: "loading" };
  if (!locked) return { status: "missing" };
  if (checkedDevice !== lockedId) return { status: "loading" };
  return { status: "locked", locked, lockCount };
};
