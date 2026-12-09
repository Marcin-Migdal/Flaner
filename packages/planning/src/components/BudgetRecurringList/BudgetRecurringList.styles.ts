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
  // Phone: payee, category and amount wrap onto lines; desktop: one line in the columns above
  summary:
    "relative flex w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left transition-colors hover:bg-accent/40 sm:px-4 md:flex-nowrap",
  // The toggle: its ::after covers the row, so a click anywhere but the category picker opens it
  titleCell:
    "flex min-w-0 flex-[1.4] cursor-pointer items-center gap-1 text-left outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset",
  payee: "truncate text-sm font-medium",
  categoryCell: "flex min-w-0 flex-1 items-center gap-1.5 text-sm text-muted-foreground",
  // Above the toggle's stretched hit area
  categoryCellEditable: "relative z-10",
  icon: "relative flex size-5.5 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&>svg]:size-3.5",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  cellText: "truncate first-letter:uppercase",
  repeatsCell: "hidden min-w-0 flex-1 items-center gap-1.5 text-sm text-muted-foreground md:flex",
  repeatIcon: "size-3.5 shrink-0",
  nextCell: "hidden w-36 shrink-0 text-xs text-muted-foreground md:block",
  amountCell: "w-28 shrink-0 text-right text-sm font-semibold tabular-nums",
  income: "text-success-text",
  statusCell: "flex w-24 shrink-0 justify-end",
  chevronSpace: "w-4 shrink-0",
  // As an excluded transaction row: the summary greyed out, the details readable
  excluded: "[&>div:first-child]:opacity-60",
  notCounted: "text-xs text-muted-foreground",
  chevron: "size-4 shrink-0 text-muted-foreground transition-transform",
  chevronOpen: "rotate-180",
  // Indented as an open suggestion's details are
  details: "space-y-2 border-t border-border-subtle pt-2 pr-3 pb-3 pl-14 sm:pr-4 sm:pl-15",
  meta: "text-xs text-muted-foreground",
  occurrences: "divide-y divide-border-subtle text-sm",
  occurrence: "flex flex-wrap items-center gap-x-3 gap-y-1 py-2 md:flex-nowrap",
  occurrenceDate: "w-28 shrink-0 tabular-nums",
  occurrenceStatus: "flex w-24 shrink-0",
  occurrenceMatch: "min-w-0 flex-1 truncate text-xs text-muted-foreground",
  occurrenceAmount: "w-28 shrink-0 text-right font-semibold tabular-nums",
  actions: "flex flex-wrap gap-2 pt-1",
  // Delete stands apart at the end, as on an open transaction
  delete: "ml-auto",
};