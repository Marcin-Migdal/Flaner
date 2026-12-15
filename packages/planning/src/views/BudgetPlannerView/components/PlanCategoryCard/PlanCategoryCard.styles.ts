export const planCategoryCardStyles = {
  root: "rounded-xl border border-border bg-card p-4",
  item: "flex flex-col gap-3",
  // The toggle's ::after covers the header, so a click anywhere but on its own controls expands the card
  header: "relative isolate flex flex-wrap items-center gap-x-4 gap-y-2",
  title: "flex min-w-48 flex-1 items-center gap-1 [&_h3]:min-w-0",
  toggle: "min-w-0 justify-start gap-2 rounded-md py-0 hover:no-underline after:absolute after:inset-0 after:z-10",
  heading: "flex min-w-0 items-center gap-2",
  tile: "flex size-8 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&_svg]:size-4",
  name: "truncate text-sm font-semibold text-foreground sm:text-base",
  details: "relative z-20 shrink-0 text-muted-foreground",
  subName: "block truncate text-sm text-foreground",
  stats: "flex flex-wrap items-center gap-4",
  stat: "flex flex-col items-end gap-0.5",
  statLabel: "text-xs text-muted-foreground",
  // As tall as the limit field, so the labels line up
  statValue: "flex h-8 items-center text-sm font-semibold tabular-nums text-foreground",
  limitField: "relative z-20",
  recurringValue: "flex h-8 items-center text-sm tabular-nums text-muted-foreground",
  lineRecurring: "flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground [&_svg]:size-3",
  over: "text-danger-text",
  // The content clips its overflow: room for the fields' focus ring
  content: "px-1 pb-1",
  lines: "flex flex-col divide-y divide-border-subtle border-t border-border-subtle",
  line: "flex flex-col gap-1.5 py-2",
  lineHeader: "flex items-center gap-3",
  lineButton:
    "min-w-0 flex-1 cursor-pointer rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
  lineSpent: "text-sm tabular-nums text-foreground",
  lineProgress: "flex items-center gap-3",
  lineLeft: "flex min-w-28 shrink-0 justify-end gap-1 text-xs text-muted-foreground",
  lineLeftValue: "font-semibold tabular-nums text-foreground",
};
