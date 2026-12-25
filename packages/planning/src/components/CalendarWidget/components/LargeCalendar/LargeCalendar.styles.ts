import { cva } from "@flaner/shared/utils";

// Heights must match getLargeLayout.ts
export const largeCalendarStyles = {
  list: "divide-y divide-border",
  item: "h-12",
  votingTitle: "flex h-8 items-end pb-1 text-xs font-semibold text-muted-foreground",
  // In place of the first event
  noneWithDate: "flex h-12 items-center text-sm text-muted-foreground",
};

// Beside: the month takes the height of both lists, and only the row under the events grows with it
export const largeVariants = cva("", {
  variants: {
    isBeside: {
      true: "grid grid-cols-[minmax(0,1fr)_14rem] grid-rows-[auto_1fr] gap-x-6",
      false: "",
    },
  },
});

export const largeMonthVariants = cva("", {
  variants: {
    isBeside: {
      true: "col-start-2 row-span-2 row-start-1",
      // MONTH_GAP
      false: "pt-3",
    },
  },
});
