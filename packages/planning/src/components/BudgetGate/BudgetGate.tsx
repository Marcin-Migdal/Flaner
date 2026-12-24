import { EmptyState, LoadingFallback } from "@flaner/ui-components";
import type { ReactNode } from "react";
import { useLocation, useNavigate, useResolvedPath } from "react-router";
import { useBudgetSession } from "../../context/BudgetContext";
import { useSyncBudgetRecurringQuery } from "../../hooks/api/query";
import { useBudgetAccess } from "../../hooks/useBudgetAccess";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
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
  const { setBudget } = useBudgetSession();
  const access = useBudgetAccess();
  const navigate = useNavigate();
  // The Budget route's own URL
  const { pathname } = useResolvedPath(".");
  const { pathname: currentPathname } = useLocation();
  const transactionsPathname = `${pathname}/transactions`;

  switch (access.status) {
    case "unlocked":
      return (
        <>
          {children}
          <RecurringSync />
        </>
      );
    case "loading":
      return <LoadingFallback />;
    case "failed":
      return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
    case "missing":
      return (
        <BudgetOnboarding
          onComplete={(unlocked) => {
            setBudget(unlocked);
            // Already there: the rest of the address stays (e.g. the one that opens the add form)
            if (currentPathname !== transactionsPathname) navigate(transactionsPathname);
          }}
        />
      );
    case "locked":
      // A lock starts the unlock over: a recovery-key unlock waiting for its new passphrase already holds the key
      return <BudgetUnlock key={access.lockCount} locked={access.locked} onUnlock={setBudget} />;
  }
};

export default BudgetGate;
