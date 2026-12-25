import { cn, cva } from "@flaner/shared/utils";

// Heights must match getSummaryLayout.ts
export const summaryTotalsStyles = {
  label: "min-w-0 truncate text-xs text-muted-foreground",
  value: "min-w-0",
  arrow: "size-3 shrink-0",
};

export const totalsVariants = cva("grid", {
  variants: {
    form: {
      // Narrow: more room for the first label, which holds the month
      columns: cn(
        "grid-cols-3 gap-x-4",
        "@max-[28rem]/widget:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] @max-[28rem]/widget:gap-x-2",
      ),
      stacked: "grid-cols-2 gap-x-4 gap-y-2",
      stackedNarrow: "gap-y-0.5",
      beside: "gap-y-3",
    },
  },
});

/** `row`: the label and the amount in one line, the change under the amount */
export const totalVariants = cva("@container/total min-w-0", {
  variants: {
    kind: {
      lead: "col-span-full",
      column: "",
      row: "grid grid-cols-[minmax(1.5rem,1fr)_minmax(0,max-content)] items-baseline gap-x-2",
    },
  },
});

export const changeVariants = cva("flex min-w-0 max-w-full items-center gap-1 text-xs text-muted-foreground", {
  variants: { kind: { lead: "", column: "", row: "col-span-full justify-self-end" } },
});

/** "Up" / "Down": where there is no room for it the arrow says it */
export const changeWordVariants = cva("shrink-0", {
  variants: {
    kind: {
      lead: "@max-[8.5rem]/total:sr-only",
      column: "@max-[9.5rem]/total:sr-only",
      row: "@max-[9.5rem]/total:sr-only",
    },
  },
});

export const comparedToVariants = cva("mt-2 truncate text-xs text-muted-foreground", {
  variants: { form: { columns: "", stacked: "", stackedNarrow: "", beside: "text-right" } },
});
