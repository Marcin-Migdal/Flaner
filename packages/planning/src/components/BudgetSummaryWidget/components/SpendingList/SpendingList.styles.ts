import { cn, cva } from "@flaner/shared/utils";

// Heights must match getSummaryLayout.ts
export const spendingListStyles = {
  title: "mb-1 truncate text-xs font-medium text-muted-foreground",
  // CATEGORY_HEIGHT
  row: cn(
    "-mx-2 flex h-10 items-center gap-2.5 rounded-md px-2 transition-colors hover:bg-surface-hover",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  ),
  tile: "flex size-7 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&_svg]:size-4",
  uncategorizedTile: "border-dashed text-muted-foreground",
  body: "min-w-0 flex-1",
  line: "flex items-baseline gap-2",
  // Gives way to the amount, but not below a few letters: then the amounts get shorter
  name: "shrink-0 grow basis-16 truncate text-sm text-foreground @max-[9.5rem]/widget:basis-10",
  track: "mt-0.5 block h-1.5 overflow-hidden rounded-full bg-muted",
  bar: "block h-full min-w-1 rounded-full bg-current",
  uncategorizedBar: "text-chart-muted",
};

export const spendingListVariants = cva("", {
  variants: { isBeside: { true: "min-w-0 border-l border-border pl-4", false: "mt-2 border-t border-border pt-2" } },
});

export const shareVariants = cva("text-xs text-muted-foreground tabular-nums", {
  variants: { isNarrow: { true: "sr-only", false: "w-9 shrink-0 text-right" } },
});
