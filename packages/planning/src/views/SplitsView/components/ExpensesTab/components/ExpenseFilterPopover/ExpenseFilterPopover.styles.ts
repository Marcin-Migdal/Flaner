import { cva } from "@flaner/shared/utils";

export const scopeButtonVariants = cva(
  "h-9 cursor-pointer truncate rounded-lg border px-2 text-xs font-medium transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  {
    variants: {
      active: {
        true: "border-brand/40 bg-brand-subtle font-semibold text-brand-text",
        false: "border-border bg-card text-muted-foreground hover:text-foreground",
      },
    },
    defaultVariants: {
      active: false,
    },
  },
);

export const expenseFilterPopoverStyles = {
  trigger: "relative",
  triggerCount: "absolute -top-1 -right-1",
  popoverContent: "flex w-96 flex-col gap-4 rounded-2xl p-4",
  title: "text-base font-medium text-foreground",
  fields: "flex flex-col gap-4",
  fieldGroup: "flex flex-col gap-1.5",
  fieldLabel: "text-sm font-medium text-foreground",
  scopeGrid: "grid grid-cols-3 gap-2",
  selectInput:
    "h-10 w-full cursor-pointer rounded-lg border border-input-border bg-card px-3 text-sm text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none dark:bg-input/30",
  selectOption: "bg-popover text-foreground",
  dateRow: "grid grid-cols-2 gap-3",
  dateField: "flex min-w-0 flex-col gap-1.5",
  dateLabelRow: "flex items-center justify-between gap-2",
  dateLabel: "text-sm font-medium text-foreground",
  dateClear: "cursor-pointer text-xs text-muted-foreground hover:text-foreground",
  datePickerButton: "w-full justify-start",
  footer: "flex justify-end gap-2",
};
