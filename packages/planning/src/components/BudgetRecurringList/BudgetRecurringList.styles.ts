export const budgetRecurringListStyles = {
  root: "space-y-6",
  group: "space-y-1",
  groupHeader: "flex items-baseline justify-between gap-3 px-1 text-sm",
  groupTitle: "font-medium text-muted-foreground",
  groupSum: "tabular-nums text-muted-foreground",
  rows: "overflow-hidden rounded-xl border border-border bg-card",
  columns:
    "hidden items-center gap-3 border-b border-border-subtle bg-surface-subtle px-3 py-2 text-xs font-semibold text-muted-foreground md:flex sm:px-4",
  list: "divide-y divide-border-subtle",
  item: "relative",
  // The ring is drawn on top (::after), so backgrounds inside never dim it; two open rows meet square-edged
  itemOpen:
    "overflow-hidden rounded-xl after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-brand after:ring-inset has-[+li[data-open]]:rounded-b-none [[data-open]+&]:rounded-t-none",
  // Phone: three lines (payee, amount and chevron; category and status; rule and next date), each sharing its own
  // width (the wide basis of its first cell starts a new line); desktop: one line in the columns above
  summary:
    "relative flex w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left transition-colors hover:bg-accent/40 sm:px-4 md:flex-nowrap",
  // The toggle for the keyboard (the row's click toggles for the mouse)
  titleCell:
    "flex min-w-0 flex-1 basis-1/2 cursor-pointer items-center gap-1 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring md:w-50 md:flex-none",
  // Phone: an open row shows its texts whole (a tap opens the row, so there is no tooltip)
  wholeText: "max-md:whitespace-normal max-md:[overflow-wrap:anywhere]",
  payee: "truncate text-sm font-medium",
  categoryCell: "flex min-w-0 flex-1 items-center max-md:order-2 max-md:basis-3/5 gap-1.5 text-sm text-muted-foreground",
  categoryChip: "w-full max-w-60 md:w-60",
  icon: "relative flex size-5.5 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&>svg]:size-3.5",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  cellText: "truncate first-letter:uppercase",
  repeatsCell: "flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted-foreground max-md:order-4 max-md:basis-2/5 md:text-sm",
  repeatIcon: "size-3.5 shrink-0",
  nextCell: "shrink-0 text-xs text-muted-foreground max-md:order-5 md:w-36",
  amountCell: "shrink-0 md:w-28 text-right text-sm font-semibold tabular-nums",
  income: "text-success-text",
  statusCell: "flex shrink-0 justify-end max-md:order-3 md:w-24",
  chevronSpace: "w-4 shrink-0",
  // As an excluded transaction row: the summary greyed out, the details readable
  excluded: "[&>div:first-child]:opacity-60",
  notCounted: "text-xs text-muted-foreground",
  chevron: "size-4 shrink-0 text-muted-foreground transition-transform",
  chevronOpen: "rotate-180",
  // Desktop: indented as an open suggestion's details are
  details: "space-y-2 border-t border-border-subtle px-3 pt-2 pb-3 sm:px-4 md:pl-15",
  meta: "text-xs text-muted-foreground",
  occurrences: "divide-y divide-border-subtle text-sm",
  // Amount, then status, as in the row above; on desktop in line with its columns (past its chevron)
  occurrence: "flex items-center gap-3 py-2 md:pr-7",
  occurrenceDate: "flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 tabular-nums",
  occurrenceMatch: "text-xs text-muted-foreground",
  occurrenceAmount: "shrink-0 text-right font-semibold tabular-nums md:w-28",
  occurrenceStatus: "flex w-24 shrink-0 justify-end",
  actions: "flex flex-wrap gap-2 pt-1",
  // Delete stands apart at the end, as on an open transaction
  delete: "ml-auto",
};