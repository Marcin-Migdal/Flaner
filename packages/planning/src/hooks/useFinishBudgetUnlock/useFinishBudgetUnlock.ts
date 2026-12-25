import { useCallback, useEffect, useRef } from "react";
import type { UnlockedBudget } from "../../api/budget";
import { forgetBudget, rememberBudget } from "../../utils/budgetDevice";

/**
 * The end of an unlock: remembers the device when asked to and hands the budget over. Nothing happens once the calling
 * component is gone (closed, left, or locked meanwhile, which remounts it), though the passphrase was still being checked.
 */
export const useFinishBudgetUnlock = (onUnlock: (budget: UnlockedBudget) => void) => {
  const isShown = useRef(true);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  return useCallback(
    async (budget: UnlockedBudget, remember: boolean) => {
      if (!isShown.current) return;
      if (remember) {
        // Storage blocked (private browsing): the budget still opens, it just asks again next time
        await rememberBudget(budget).catch(reportError);
        // Locked while the key was being written: the device must not keep it
        if (!isShown.current) return forgetBudget(budget.uid).catch(reportError);
      }
      onUnlock(budget);
    },
    [onUnlock],
  );
};
