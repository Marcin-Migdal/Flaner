import type { WidgetProps } from "@flaner/shared/types";
import { useEffect } from "react";

/** "All (N)" in the header while only some of the events are on the screen */
export const useAllCount = (count: number, shownCount: number, onHeaderChange: WidgetProps["onHeaderChange"]) => {
  const allCount = count > shownCount ? count : undefined;

  useEffect(() => {
    if (allCount === undefined) return;
    onHeaderChange?.({ allCount });
    return () => onHeaderChange?.({});
  }, [allCount, onHeaderChange]);
};
