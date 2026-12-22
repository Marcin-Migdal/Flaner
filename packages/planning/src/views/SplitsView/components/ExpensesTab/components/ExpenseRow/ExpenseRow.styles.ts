import { cva } from "@flaner/shared/utils";

export const expenseRowStyles = {
  // The menu column is there in every row, so the amounts line up
  root: "relative flex items-center gap-3 px-3.5 py-2.5 @lg:pr-2",
  iconWrapper: "flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-subtle",
  icon: "size-5 text-brand-text",
  body: "flex min-w-0 flex-1 flex-col",
  title: "truncate text-sm font-semibold text-foreground",
  // A narrow panel wraps the details instead of cutting them off
  meta: "truncate text-xs text-muted-foreground @max-lg:whitespace-normal @max-lg:[overflow-wrap:anywhere]",
  share: "flex shrink-0 flex-col items-end",
  shareLabel: "text-xs text-muted-foreground",
  menuSlot: "@lg:flex @lg:w-8 @lg:shrink-0 @lg:justify-center @max-lg:contents",
  destructiveItem: "text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:text-destructive",
};

export const expenseShareVariants = cva("text-sm font-semibold tabular-nums", {
  variants: {
    tone: {
      positive: "text-success-text",
      negative: "text-danger-text",
    },
  },
});
