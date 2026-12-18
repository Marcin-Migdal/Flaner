import { cva } from "@flaner/shared/utils";

export const schedulerViewSwitchStyles = {
  root: "flex rounded-lg bg-muted/50 p-0.5 sm:p-1",
};

/** The same segmented look as the calendar's own view switch */
export const schedulerViewOptionVariants = cva(
  "cursor-pointer rounded-md px-1.5 py-0.5 text-2xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3 sm:py-1 sm:text-sm",
  {
    variants: {
      isActive: {
        true: "bg-background font-semibold text-foreground shadow-sm",
        false: "text-muted-foreground hover:text-foreground",
      },
    },
    defaultVariants: { isActive: false },
  },
);
