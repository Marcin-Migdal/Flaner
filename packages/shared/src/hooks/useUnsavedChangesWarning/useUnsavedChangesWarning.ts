import { useCallback, useEffect } from "react";
import { useBlocker, type BlockerFunction } from "react-router";

/**
 * Stops leaving the page while there are unsaved changes: the returned blocker is "blocked" until the view asks the user
 * and calls `proceed` or `reset`. Closing or reloading the tab shows the browser's own warning. Needs a data router.
 */
export function useUnsavedChangesWarning(isDirty: boolean) {
  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) =>
      isDirty && currentLocation.pathname !== nextLocation.pathname,
    [isDirty],
  );

  const blocker = useBlocker(shouldBlock);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isDirty]);

  return blocker;
}
