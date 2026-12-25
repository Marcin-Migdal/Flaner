import { cva } from "@flaner/shared/utils";

export const planTotalsStyles = {
  // The height must match TOTALS_HEIGHT in fitPlan.ts
  root: "flex h-20 flex-col",
  label: "flex min-w-0 items-center gap-1 text-xs leading-4 text-muted-foreground",
  overLabel: "text-danger-text [&_svg]:size-3 [&_svg]:shrink-0",
  labelText: "truncate",
  days: "block truncate text-lg leading-6 font-semibold text-foreground tabular-nums @max-[28rem]/widget:text-base @max-[28rem]/widget:leading-6",
  bar: "mt-auto shrink-0",
  caption: "mt-1 flex h-4 shrink-0 items-center justify-between gap-2 text-xs leading-4 text-muted-foreground tabular-nums",
  // The words stay whole, the amounts get shorter
  used: "flex min-w-0 gap-1 whitespace-nowrap",
  // Whole, until even the shortest amounts leave no room for it
  captionEnd: "shrink-0 truncate in-data-[level=short]:shrink-[999]",
};

export const planTotalsListVariants = cva("grid", {
  variants: {
    isSmall: { true: "", false: "grid-cols-3 gap-x-4 @max-[28rem]/widget:gap-x-2" },
  },
});
