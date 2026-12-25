import { cva } from "@flaner/shared/utils";

export const budgetAmountVariants = cva("block min-w-0 whitespace-nowrap tabular-nums", {
  variants: {
    size: {
      lead: "font-semibold text-2xl leading-8",
      column: "font-semibold text-lg leading-6 @max-[28rem]/widget:text-base @max-[28rem]/widget:leading-6",
      row: "font-semibold text-sm",
      // Part of a sentence
      note: "text-xs",
    },
    tone: { default: "text-foreground", income: "text-success-text", danger: "text-danger-text", muted: "text-muted-foreground" },
    // As long as the group allows (LEVELS in BudgetAmounts.tsx)
    level: { full: "", rounded: "", tight: "", short: "" },
  },
  compoundVariants: [
    { size: "lead", level: ["tight", "short"], className: "text-base leading-8" },
    { size: "column", level: "tight", className: "text-sm leading-6 @max-[28rem]/widget:text-sm" },
    { size: "column", level: "short", className: "text-xs leading-6 @max-[28rem]/widget:text-xs" },
    { size: "row", level: ["tight", "short"], className: "text-xs leading-5" },
    { size: "note", level: "short", className: "@max-[28rem]/widget:text-2xs @max-[18.75rem]/widget:text-3xs" },
  ],
  defaultVariants: { size: "row", tone: "default", level: "full" },
});
