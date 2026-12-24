import { cn } from "@flaner/shared/utils";

const linkStates =
  "hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

// The frame Start draws is the CSS container `widget`; 18.75rem = 300 px at the default font size
export const listRowStyles = {
  root: cn("flex h-full items-center gap-3 rounded-lg", linkStates, "@max-[18.75rem]/widget:gap-2"),
  text: "flex min-w-0 flex-1 flex-col",
  name: "truncate text-sm font-semibold text-foreground",
  meta: "truncate text-xs text-muted-foreground",
};
