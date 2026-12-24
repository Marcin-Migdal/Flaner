import { cn } from "@flaner/shared/utils";

// Heights must match getLargeLayout.ts: the name (1.25rem) and the days' names (1rem), then 1.75rem for each week
export const eventMonthStyles = {
  root: "w-full bg-transparent p-0",
  classNames: {
    months: "flex",
    month: "w-full",
    month_caption: "flex h-5 items-center",
    caption_label: "block text-xs font-semibold text-muted-foreground first-letter:uppercase",
    weekday: "h-4 min-w-0 flex-1 text-3xs leading-4 font-semibold text-muted-foreground",
    week: "flex w-full",
    day: "flex h-7 min-w-0 flex-1 items-center justify-center p-0 text-xs tabular-nums text-muted-foreground",
    today: "font-bold text-foreground",
  },
  // Narrower than high only in the narrowest widget with a large font
  eventDay: cn(
    "flex h-6.5 w-full max-w-6.5 items-center justify-center rounded-full bg-brand font-bold text-brand-foreground",
    "cursor-pointer ring-offset-1 ring-offset-card hover:bg-brand-dark",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text",
    "data-[state=open]:ring-2 data-[state=open]:ring-brand-text",
  ),
  popover: "w-64 gap-1 p-1.5",
  popoverTitle: "px-2 pt-1 text-xs text-muted-foreground",
  popoverList: "max-h-60 overflow-y-auto",
  popoverLink:
    "flex flex-col rounded-md px-2 py-1.5 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  popoverName: "font-semibold break-normal [overflow-wrap:anywhere]",
  popoverWhen: "text-xs text-muted-foreground",
};
