import { cva } from "@flaner/shared/utils";

export const expenseRowStyles = {
  // The menu column is there in every row, so the amounts line up
  root: "relative flex items-center gap-3 px-3.5 py-2.5 @2xl:pr-2",
  iconWrapper: "flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-subtle",
  icon: "size-5 text-brand-text",
  body: "flex min-w-0 flex-1 flex-col",
  title: "truncate text-sm font-semibold text-foreground",
  // A phone has no tooltip, so what does not fit goes to a second line
  meta: "truncate text-xs text-muted-foreground @max-2xl:line-clamp-2 @max-2xl:whitespace-normal",
  share: "flex shrink-0 flex-col items-end",
  shareLabel: "text-xs text-muted-foreground",
  menuSlot: "@2xl:flex @2xl:w-8 @2xl:shrink-0 @2xl:justify-center @max-2xl:contents",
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
