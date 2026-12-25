import { cn } from "@flaner/shared/utils";

// Heights must match fitPlan.ts
export const limitListStyles = {
  root: "min-w-0",
  heading: "h-6 truncate pt-1 text-xs leading-4 text-muted-foreground",
  row: cn(
    "flex h-10 flex-col justify-center gap-1 rounded-lg hover:bg-surface-hover",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  ),
  line: "flex h-5 min-w-0 items-center gap-2",
  icon: "flex shrink-0 [&_svg]:size-4",
  // Gives way to the amounts, down to a few letters
  name: "min-w-10 basis-0 text-sm text-foreground",
  value: "flex min-w-0 items-center gap-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums",
  exceeded: "font-medium text-danger-text [&_svg]:size-3.5 [&_svg]:shrink-0",
  // The words stay whole, the amounts get shorter
  amounts: "flex min-w-0 gap-1",
  outside: "flex h-10 min-w-0 items-center gap-2",
  outsideLabel: "min-w-6 flex-1 truncate text-sm text-muted-foreground",
  empty: "flex h-10 items-center text-sm text-muted-foreground",
};
