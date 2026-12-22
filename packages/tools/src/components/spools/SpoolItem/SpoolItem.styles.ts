import { cva } from "@flaner/shared/utils";

export const spoolItemStyles = {
  root: "relative flex h-full flex-col items-center gap-2.5 rounded-2xl border border-border bg-card px-3 pt-5 pb-3 text-center shadow-raised sm:px-4 sm:pt-7 sm:pb-4",
  drawing: "size-28 sm:size-38",
  menu: "absolute top-1 right-1",
  menuContent: "w-auto min-w-48",
  // Grows, so the record buttons of a row line up at the bottom
  body: "flex w-full flex-1 flex-col gap-0.5",
  name: "text-sm font-semibold text-foreground",
  filament: "text-xs text-muted-foreground",
  record: "w-full",
  wideLabel: "max-sm:hidden",
  shortLabel: "sm:hidden",
};

export const spoolWeightVariants = cva("text-xl leading-7 font-bold tabular-nums sm:text-2xl sm:leading-7", {
  variants: {
    low: {
      true: "text-warning-text",
      false: "text-foreground",
    },
  },
});
