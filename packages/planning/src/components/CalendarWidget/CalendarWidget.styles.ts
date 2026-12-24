import { cn, cva } from "@flaner/shared/utils";

// The frame Start draws is the CSS container `widget`; 18.75rem = 300 px at the default font size.
// Heights must match NEXT_EVENT_HEIGHT and ROW_HEIGHT in CalendarWidget.tsx.
export const calendarWidgetStyles = {
  list: "divide-y divide-border",
  nextItem: "h-24",
  item: "h-12",
  next: cn(
    "grid h-full grid-cols-[auto_minmax(0,1fr)] content-center gap-x-3.5 overflow-hidden rounded-lg",
    "hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    "@max-[18.75rem]/widget:gap-x-2 @max-[18.75rem]/widget:gap-y-1",
  ),
  nextDate: "row-span-2 self-center @max-[18.75rem]/widget:row-span-1",
  nextName: cn(
    "line-clamp-2 self-end text-base leading-5 font-semibold text-foreground break-normal [overflow-wrap:anywhere]",
    "@max-[18.75rem]/widget:self-center @max-[18.75rem]/widget:text-sm @max-[18.75rem]/widget:leading-5",
  ),
  // "Sat · 5 people / in 9 days"; narrow: "Sat / in 9 days · 5 people"
  nextMeta: "flex flex-wrap text-xs text-muted-foreground @max-[18.75rem]/widget:col-span-2",
  nextWhen: "min-w-0 truncate",
  nextBreak: "h-0 basis-full @max-[18.75rem]/widget:order-1",
  row: cn(
    "flex h-full items-center gap-3 rounded-lg",
    "hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    "@max-[18.75rem]/widget:gap-2",
  ),
  rowText: "flex min-w-0 flex-1 flex-col",
  rowName: "truncate text-sm font-semibold text-foreground",
  rowMeta: "truncate text-xs text-muted-foreground",
  // 15.625rem = 250 px: only the small variant gets this narrow, a list keeps the days left
  rowPeople: "@max-[15.625rem]/widget:hidden",
  rowLeft: "shrink-0 text-xs text-muted-foreground @max-[15.625rem]/widget:hidden",
  empty: "flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-foreground @max-[18.75rem]/widget:text-xs",
  emptyIcon: "size-5 text-muted-foreground",
};

export const dateTileVariants = cva("flex shrink-0 flex-col items-center justify-center rounded-xl bg-brand-subtle text-brand-text", {
  variants: {
    size: {
      row: "size-9",
      next: "size-14 @max-[18.75rem]/widget:size-11",
    },
  },
});

export const dateDayVariants = cva("font-bold tabular-nums", {
  variants: {
    size: {
      row: "text-sm leading-4",
      next: "text-xl leading-6 @max-[18.75rem]/widget:text-sm @max-[18.75rem]/widget:leading-4",
    },
  },
});

export const dateMonthVariants = cva("font-semibold", {
  variants: {
    size: {
      row: "text-3xs leading-3",
      next: "text-xs @max-[18.75rem]/widget:text-3xs @max-[18.75rem]/widget:leading-3",
    },
  },
});

export const nextPeopleVariants = cva("whitespace-pre", {
  variants: {
    isUnderWay: {
      true: "@max-[18.75rem]/widget:hidden",
      false: "@max-[18.75rem]/widget:order-3",
    },
  },
});

export const nextLeftVariants = cva("font-semibold @max-[18.75rem]/widget:order-2", {
  variants: {
    isUnderWay: {
      true: "text-success-text",
      false: "text-brand-text",
    },
  },
});
