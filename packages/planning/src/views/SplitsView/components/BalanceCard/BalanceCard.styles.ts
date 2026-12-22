import { cva } from "@flaner/shared/utils";

export const balanceCardStyles = {
  root: "flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs",
  top: "flex flex-wrap items-end gap-x-8 gap-y-3",
  balance: "flex min-w-0 flex-col",
  label: "text-sm text-muted-foreground",
  total: "ml-auto flex min-w-0 flex-col text-right",
  totalLabel: "text-xs text-muted-foreground",
  totalAmount: "text-sm font-semibold text-foreground tabular-nums",
  bar: "flex h-2.5 gap-0.5 overflow-hidden rounded-full",
  people: "flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-foreground",
  person: "flex max-w-full min-w-0 gap-1",
  personName: "max-w-48 min-w-0 truncate",
  personAmount: "shrink-0 tabular-nums",
  morePeople: "text-muted-foreground",
};

export const balanceAmountVariants = cva("font-heading text-3xl leading-tight font-black tracking-tight tabular-nums sm:text-4xl", {
  variants: {
    tone: {
      positive: "text-success-text",
      negative: "text-danger-text",
      neutral: "text-foreground",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export const barSegmentVariants = cva("min-w-1", {
  variants: {
    tone: {
      positive: "bg-success",
      negative: "bg-danger",
    },
  },
});
