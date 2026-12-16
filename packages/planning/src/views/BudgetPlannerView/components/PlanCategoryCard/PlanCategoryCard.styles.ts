export const planCategoryCardStyles = {
  root: "rounded-xl border border-border bg-card p-3 md:p-4",
  item: "flex flex-col gap-3",
  // The toggle's ::after covers the header, so a click anywhere but on its own controls expands the card
  header: "relative isolate flex flex-wrap items-center gap-x-4 gap-y-2",
  title: "flex min-w-48 flex-1 items-center max-md:basis-full gap-1 [&_h3]:min-w-0",
  toggle: "min-w-0 justify-start gap-2 rounded-md py-0 hover:no-underline after:absolute after:inset-0 after:z-10",
  heading: "flex min-w-0 items-center gap-2",
  tile: "flex size-8 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&_svg]:size-4",
  // Above the toggle's overlay, so hovering a cut-off name opens its tooltip; a click still reaches the toggle
  name: "relative z-20 truncate text-sm font-semibold text-foreground sm:text-base",
  details: "relative z-20 shrink-0 max-md:ml-auto text-muted-foreground",
  subName: "block truncate text-sm text-foreground",
  // Phone: three equal columns (Spent, Limit, Left), wrapping only when an amount is too long for its third; Recurring
  // on a line below them
  stats: "flex w-full flex-wrap gap-x-3 gap-y-1.5 md:w-auto md:items-center md:gap-4",
  stat: "flex flex-col gap-0.5 whitespace-nowrap max-md:flex-1 max-md:basis-24 md:items-end",
  recurringStat: "max-md:order-last max-md:basis-full max-md:flex-row max-md:items-center max-md:gap-1.5 max-md:text-xs",
  // Phone: the last column ends at the card's right edge
  leftStat: "max-md:items-end",
  statLabel: "text-xs text-muted-foreground",
  // As tall as the limit field, so the labels line up
  statValue: "flex h-8 items-center text-sm font-semibold tabular-nums text-foreground",
  limitField: "relative z-20 max-md:w-full max-md:text-left",
  recurringValue: "flex items-center tabular-nums text-muted-foreground md:h-8 md:text-sm",
  lineRecurring: "flex shrink-0 items-center max-md:order-last max-md:basis-full gap-1 text-xs tabular-nums text-muted-foreground [&_svg]:size-3",
  over: "text-danger-text",
  // The content clips its overflow: room for the fields' focus ring
  content: "px-1 pb-1",
  lines: "flex flex-col divide-y divide-border-subtle border-t border-border-subtle",
  line: "flex flex-col gap-1.5 py-2",
  // Phone: the recurring amount on a line of its own, so the limit field never leaves the card
  lineHeader: "flex flex-wrap items-center gap-x-3 gap-y-1 md:flex-nowrap",
  lineButton:
    "min-w-0 flex-1 cursor-pointer rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
  lineLimit: "max-md:w-24",
  lineSpent: "text-sm tabular-nums text-foreground",
  lineProgress: "flex items-center gap-3",
  lineLeft: "flex min-w-28 shrink-0 justify-end gap-1 text-xs text-muted-foreground",
  lineLeftValue: "font-semibold tabular-nums text-foreground",
};
