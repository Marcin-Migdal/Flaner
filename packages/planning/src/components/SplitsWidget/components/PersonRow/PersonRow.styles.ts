import { cn, cva } from "@flaner/shared/utils";

// The height must match fitGroups.ts. 12.5rem = 200 px, 17rem = 272 px, 18.75rem = 300 px, 26.25rem = 420 px at the default font size
export const personRowStyles = {
  root: "flex h-12 items-center gap-2",
  link: cn(
    "flex h-full min-w-0 flex-1 items-center gap-3 rounded-lg pl-3",
    "hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    "@max-[18.75rem]/widget:gap-2 @max-[18.75rem]/widget:pl-0",
  ),
  avatar: "size-7 @max-[12.5rem]/widget:hidden",
  body: "flex min-w-0 flex-1 flex-col",
  name: "truncate text-sm leading-5 text-foreground",
  nameSkeleton: "my-1 h-3 w-24 max-w-full rounded-full",
  // Only the icon where the whole dashboard is a single narrow column
  waiting: "@max-[17rem]/widget:px-1",
  waitingLong: "@max-[26.25rem]/widget:sr-only",
  settle: "max-sm:h-11",
  settleIcon: "hidden @max-[17rem]/widget:block",
  settleText: "@max-[17rem]/widget:hidden",
  waitingShort: "hidden @max-[26.25rem]/widget:inline @max-[17rem]/widget:hidden",
};

/** Not truncated: where it does not fit in one line, the amount goes to the second */
export const personAmountVariants = cva("text-xs leading-3.5 font-semibold tabular-nums", {
  variants: {
    isOwn: {
      true: "text-danger-text",
      false: "text-success-text",
    },
  },
});
