import { cva } from "@flaner/shared/utils";

// Heights must match fitPlan.ts
export const budgetPlannerWidgetStyles = {
  note: "h-7 truncate pt-1.5 text-xs leading-4 text-muted-foreground",
};

export const planListsVariants = cva("", {
  variants: {
    isColumns: { true: "grid grid-cols-2 gap-4", false: "" },
  },
});
