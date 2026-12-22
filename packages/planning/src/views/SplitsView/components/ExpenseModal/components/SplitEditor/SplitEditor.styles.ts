import { cva } from "@flaner/shared/utils";

export const splitTypeButtonVariants = cva(
  "h-full flex-1 cursor-pointer rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  {
    variants: {
      active: {
        true: "bg-card font-semibold text-foreground shadow-sm dark:bg-input/30",
        false: "text-muted-foreground hover:text-foreground",
      },
    },
    defaultVariants: {
      active: false,
    },
  },
);

export const splitSummaryVariants = cva("text-xs font-semibold tabular-nums", {
  variants: {
    state: {
      balanced: "text-success-text",
      remaining: "text-warning-text",
      exceeded: "text-danger-text",
      neutral: "text-muted-foreground",
    },
  },
  defaultVariants: {
    state: "neutral",
  },
});

export const splitEditorStyles = {
  root: "flex flex-col gap-3",
  title: "text-sm font-semibold",
  segmented: "flex h-10 w-full items-center gap-1 rounded-xl bg-surface-strong p-[3px] sm:w-64",
  rows: "flex flex-col divide-y overflow-hidden rounded-xl border bg-card",
  row: "flex min-h-12 items-center gap-3 px-3 py-1.5",
  // The checkbox stands left of the person; its label (the person) takes the rest of the row, so a long name is cut off
  rowCheckbox:
    "min-w-0 flex-1 gap-3 py-0 [&_[data-slot=checkbox]]:size-5 [&>div]:flex-1 [&_label]:block [&_label]:w-full",
  person: "flex min-w-0 flex-1 items-center gap-3",
  personAvatar: "size-7",
  personAvatarFallback: "text-3xs",
  personName: "truncate text-sm font-medium leading-normal",
  rowShare: "shrink-0 text-sm text-muted-foreground tabular-nums",
  rowAmountInput: "w-32 shrink-0",
  footer: "flex items-center justify-end",
  error: "text-sm font-medium text-destructive",
};
