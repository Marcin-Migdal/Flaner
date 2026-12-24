import { cn, cva } from "@flaner/shared/utils";

// 17rem = 272 px (narrower: the totals stand one under the other), 18.75rem = 300 px, 31.25rem = 500 px at the default font size
export const amountTotalStyles = {
  root: cn(
    "flex h-14 min-w-0 flex-col justify-center rounded-xl bg-muted px-3 @max-[18.75rem]/widget:px-1.5",
    "@max-[17rem]/widget:h-13.5 @max-[17rem]/widget:rounded-none @max-[17rem]/widget:bg-transparent @max-[17rem]/widget:px-0",
  ),
  labelRow: "flex h-4 items-center gap-1 text-xs text-muted-foreground",
  label: "min-w-0 truncate",
  amounts: "flex min-h-6 items-baseline gap-2",
  second: "hidden text-xs font-semibold whitespace-nowrap @min-[31.25rem]/widget:inline",
};

export const amountToneVariants = cva("", {
  variants: {
    tone: {
      owes: "text-danger-text",
      isOwed: "text-success-text",
      none: "text-muted-foreground",
    },
  },
});

/** Hidden where the label needs its place */
export const totalIconVariants = cva(
  "size-3 shrink-0 @max-[10rem]/widget:hidden @min-[17rem]/widget:@max-[18.75rem]/widget:hidden",
  {
    variants: {
      kind: {
        owes: "text-danger-text",
        isOwed: "text-success-text",
      },
    },
  },
);

/** An amount is never cut: the longer it is, the smaller it gets where the total is narrow, and at worst it wraps */
export const mainAmountVariants = cva("font-bold tabular-nums [overflow-wrap:anywhere]", {
  variants: {
    length: {
      short: "text-lg @min-[31.25rem]/widget:text-xl",
      medium: "text-base @min-[31.25rem]/widget:text-xl",
      long: "text-sm @max-[10rem]/widget:text-xs @min-[17rem]/widget:@max-[18.75rem]/widget:text-xs @min-[31.25rem]/widget:text-xl",
      huge: "text-xs leading-4 @min-[31.25rem]/widget:text-base",
    },
  },
});

export const moreAmountsVariants = cva("shrink-0 text-xs font-semibold", {
  variants: {
    // The count beside the label, or beside the second amount where a wide total shows it
    place: {
      label: "ml-auto",
      labelNarrowOnly: "ml-auto @min-[31.25rem]/widget:hidden",
      amounts: "hidden @min-[31.25rem]/widget:inline-flex",
    },
  },
});
