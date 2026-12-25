import { cn, cva } from "@flaner/shared/utils";

const linkStates = "hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

// Heights must match REVIEW_HEIGHT and ROW_HEIGHT in BudgetTransactionsWidget.tsx.
// The frame Start draws is the CSS container `widget`.
export const reviewVariants = cva("flex items-center gap-2 text-sm", {
  variants: {
    layout: {
      table: "mb-2 h-8",
      // A comfortable target for a finger; REVIEW_HEIGHT counts with the higher one
      list: "mb-2 h-8 pointer-coarse:h-10",
      narrow: "mb-2 h-8 pointer-coarse:h-10",
    },
    isDone: {
      true: "text-muted-foreground",
      false: cn("rounded-lg bg-muted px-2.5 font-medium text-foreground", linkStates, "@max-[12.5rem]/widget:px-2"),
    },
  },
});

export const transactionListVariants = cva("divide-y divide-border", {
  variants: {
    layout: {
      // One grid for the whole list (its rows are subgrids), so the columns line up. The amount takes what it needs before
      // the texts get more than their minimum
      table: "grid gap-x-3",
      list: "",
      narrow: "",
    },
    isLarge: { true: "", false: "" },
  },
  compoundVariants: [
    { layout: "table", isLarge: false, className: "grid-cols-[auto_auto_minmax(5rem,1fr)_minmax(0,auto)]" },
    {
      layout: "table",
      isLarge: true,
      className: cn(
        "grid-cols-[auto_auto_minmax(5rem,1.3fr)_minmax(4rem,1fr)_minmax(4rem,1fr)_minmax(0,auto)]",
        // Too narrow for the account
        "@max-[36rem]/widget:grid-cols-[auto_auto_minmax(5rem,1.3fr)_minmax(4rem,1fr)_minmax(0,auto)]",
      ),
    },
  ],
});

export const rowVariants = cva("", {
  variants: {
    layout: {
      table: "col-span-full grid h-9 grid-cols-subgrid",
      list: "h-12",
      narrow: "h-11",
    },
  },
});

export const rowLinkVariants = cva(cn("rounded-lg", linkStates), {
  variants: {
    layout: {
      table: "col-span-full grid grid-cols-subgrid items-center",
      list: "flex h-full items-center gap-2.5",
      narrow: "flex h-full flex-col justify-center",
    },
  },
});

export const budgetTransactionsWidgetStyles = {
  reviewLabel: "min-w-0 truncate",
  // One phone column: the label needs the room
  reviewChevron: "ml-auto size-4 shrink-0 @max-[12.5rem]/widget:hidden",
  reviewCheck: "size-4 shrink-0 text-success-text",

  payee: "min-w-0 truncate text-sm font-medium text-foreground",
  date: "shrink-0 text-xs whitespace-nowrap text-muted-foreground",
  // Shorter amounts are still too long: the date gives way, down to its day
  narrowDate: "in-data-[level=short]:min-w-0 in-data-[level=short]:shrink in-data-[level=short]:overflow-hidden",
  text: "min-w-0 truncate text-sm text-muted-foreground",
  accountCell: "@max-[36rem]/widget:hidden",

  lines: "flex min-w-0 flex-1 flex-col",
  line: "flex min-w-0 items-baseline gap-2",
  // Gives way to the amount down to a few letters
  linePayee: "min-w-16 flex-1",
  meta: "min-w-0 flex-1 truncate text-xs text-muted-foreground",
  lineAccount: "max-w-1/2 truncate text-xs text-muted-foreground",
  amount: "ml-auto min-w-0 text-right in-data-[level=short]:shrink-0",
};
