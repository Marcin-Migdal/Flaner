import { useAuth } from "@flaner/shared/context";
import { EmptyState, LoadingFallback } from "@flaner/ui-components";
import { useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useResolvedPath } from "react-router";
import { openBudget } from "../../api/budget";
import { useGetLockedBudgetQuery, useSyncBudgetRecurringQuery } from "../../hooks/api/query";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { useBudgetSession } from "../../context/BudgetContext";
import { getRememberedBudget } from "../../utils/budgetDevice";
import { BudgetOnboarding } from "../BudgetOnboarding";
import { BudgetUnlock } from "../BudgetUnlock";

export type BudgetGateProps = { children: ReactNode };

/** Runs the shared-account recurring sync (#326) in the background, once per page load after the unlock. */
const RecurringSync = () => {
  useSyncBudgetRecurringQuery();
  return null;
};

/**
 * Wraps every Budget page: shows onboarding (no keys yet) or the unlock screen instead of the page until the
 * budget is unlocked. A remembered device unlocks without a prompt. The app shell around it stays visible.
 */
export const BudgetGate = ({ children }: BudgetGateProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const { budget, lockCount, setBudget } = useBudgetSession();
  const { data: locked, isPending, isError } = useGetLockedBudgetQuery();
  const navigate = useNavigate();
  // The Budget route's own URL
  const { pathname } = useResolvedPath(".");
  const { pathname: currentPathname } = useLocation();
  const transactionsPathname = `${pathname}/transactions`;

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
    getRememberedBudget(locked)
      .then((remembered) => remembered && openBudget(locked, remembered))
      .then((opened) => {
        if (cancelled) return;
        if (opened) setBudget(opened);
        setCheckedDevice(lockedId);
      });
    return () => {
      cancelled = true;
    };
    // `lockCount`: Lock budget in another tab also cancels an opening still running here
  }, [locked, lockedId, lockCount, budget, setBudget]);

  if (isOwnBudget) {
    return (
      <>
        {children}
        <RecurringSync />
      </>
    );
  }
  if (isPending) return <LoadingFallback />;
  if (isError) return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;

  if (!locked) {
    return (
      <BudgetOnboarding
        onComplete={(unlocked) => {
          setBudget(unlocked);
          // Already there: the rest of the address stays (e.g. the one that opens the add form)
          if (currentPathname !== transactionsPathname) navigate(transactionsPathname);
        }}
      />
    );
  }

  if (checkedDevice !== lockedId) return <LoadingFallback />;
  // A lock starts the unlock over: a recovery-key unlock waiting for its new passphrase already holds the key
  return <BudgetUnlock key={lockCount} locked={locked} onUnlock={setBudget} />;
};

export default BudgetGate;
