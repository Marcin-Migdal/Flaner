import { cn } from "@flaner/shared/utils";

export const summaryPlanCardStyles = {
  amounts: "flex items-baseline justify-between gap-3",
  value: "text-base font-semibold tabular-nums text-foreground",
  percent: "text-sm tabular-nums text-muted-foreground",
  // Desktop: a long list scrolls inside the card, down to its bottom edge, where it fades out while there is more.
  // The fade is the list's last item, sticky: at the end (or in a short list) it covers only its own empty space
  limits: cn(
    "flex flex-col gap-3 lg:-mx-2 lg:-mt-1 lg:-mb-5 lg:max-h-80 lg:overflow-y-auto lg:rounded-sm lg:px-2 lg:pt-1",
    "lg:after:pointer-events-none lg:after:sticky lg:after:bottom-0 lg:after:-mt-3 lg:after:h-6 lg:after:shrink-0 lg:after:bg-linear-to-t lg:after:from-card",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
  ),
  limit: "flex flex-col gap-1",
  // Desktop: one line, a long name cut off (with a tooltip); phone: the amounts wrap under it, still on the right
  limitHeader: "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 lg:flex-nowrap",
  limitName: "min-w-0 truncate text-sm text-foreground",
  limitValue: "ml-auto shrink-0 text-sm whitespace-nowrap tabular-nums text-muted-foreground",
  over: "inline-flex items-center gap-1 text-xs font-medium text-danger-text [&_svg]:size-3.5 [&_svg]:shrink-0",
  empty: "text-sm text-muted-foreground",
};
