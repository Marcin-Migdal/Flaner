import { cva } from "@flaner/shared/utils";

export const quickActionsEditStyles = {
  root: "flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-muted-foreground p-2.5 sm:p-3",
  empty: "text-sm text-muted-foreground",
  // The items wrap together with the text and the button beside them
  list: "contents",
  name: "min-w-0 truncate text-sm font-medium",
  handle: "cursor-grab touch-none active:cursor-grabbing max-sm:h-10 max-sm:w-9",
  remove: "max-sm:h-10 max-sm:w-9",
  add: "max-sm:h-10",
  menuItem: "max-sm:py-2.5",
};

export const quickActionItemVariants = cva(
  "relative flex max-w-full min-w-0 items-center rounded-lg border border-border bg-card p-0.5 text-foreground max-sm:p-0",
  { variants: { isLifted: { true: "z-10 border-brand shadow-modal ring-1 ring-brand", false: "" } } },
);
