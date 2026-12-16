export const budgetRecurringSuggestionsStyles = {
  root: "space-y-1",
  header: "flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-sm",
  title: "font-medium text-muted-foreground",
  hint: "basis-full text-xs text-muted-foreground md:ml-auto md:basis-auto",
  rows: "divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-card",
  // Two open suggestions in a row meet square-edged, as open split-off parts do
  // The ring is drawn on top (::after), so the row's hover wash and the details' background never dim it
  itemOpen:
    "relative overflow-hidden rounded-xl after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-brand after:ring-inset has-[+li[data-open]]:rounded-b-none [[data-open]+&]:rounded-t-none",
  // Phone: the actions wrap under the summary; desktop: one line, the summary's hit area stretched over the row
  row: "relative flex flex-wrap items-center transition-colors hover:bg-accent/40 md:flex-nowrap",
  summary:
    "flex min-w-0 flex-1 basis-full cursor-pointer items-center md:basis-0 gap-3 after:absolute after:inset-0 px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-4",
  icon: "relative flex size-8 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&>svg]:size-4",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  // Desktop: payee, description (160 px each, as on Transactions), evidence and rule in columns
  // Above the summary's stretched hit area (::after), so its texts get the hover for their tooltips; a click on them
  // still reaches the summary button they sit in
  body: "relative z-10 min-w-0 flex-1 md:grid md:grid-cols-[10rem_10rem_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-3",
  // Phone: an open suggestion shows its texts whole (a tap opens it, so there is no tooltip)
  wholeText: "max-md:line-clamp-none max-md:whitespace-normal max-md:[overflow-wrap:anywhere]",
  payee: "block truncate text-sm font-medium",
  memo: "block truncate text-sm text-muted-foreground",
  // Phone: up to two lines, so the account and the rule are rarely cut off
  meta: "text-xs max-md:line-clamp-2 md:block md:truncate text-muted-foreground first-letter:uppercase",
  ruleIcon: "mr-1.5 hidden size-3.5 align-text-bottom md:inline-block",
  amounts: "flex shrink-0 flex-col md:w-28 items-end gap-0.5 text-right tabular-nums",
  amount: "text-sm font-semibold",
  income: "text-success-text",
  chevron: "size-4 shrink-0 text-muted-foreground transition-transform",
  chevronPhone: "md:hidden",
  // Click-through: rotated (open), its transform lifts it above the summary's stretched hit area and ate the click
  chevronDesktop: "pointer-events-none mr-4 hidden md:block",
  chevronOpen: "rotate-180",
  // Phone: a line of its own that wraps (long PL labels); above the summary's stretched hit area
  actions:
    "relative z-10 flex basis-full flex-wrap gap-2 pr-3 pb-2.5 pl-14 sm:pl-15 md:basis-auto md:shrink-0 md:flex-nowrap md:p-0 md:pr-3",
  // Indented to the payee, past the row's icon
  details: "space-y-2 border-t border-border-subtle bg-muted/30 py-3 pr-3 pl-14 sm:pr-4 sm:pl-15",
  reason: "text-xs text-muted-foreground",
  transactions: "divide-y divide-border-subtle text-sm",
  transaction: "flex flex-wrap items-center gap-x-3 gap-y-1 py-2",
  transactionDate: "w-24 md:w-28 shrink-0 first-letter:uppercase",
  transactionTitle: "min-w-0 flex-1 truncate text-muted-foreground",
  transactionShift: "text-xs text-warning-text",
  transactionAmount: "tabular-nums",
  skeletonRow: "flex items-center gap-3 px-3 py-2.5 sm:px-4",
  skeletonIcon: "size-9 shrink-0 rounded-full",
  skeletonBody: "flex-1 space-y-1.5",
  skeletonLine: "h-3.5 w-2/5",
  skeletonMeta: "h-3 w-3/5",
  skeletonAmount: "h-4 w-16",
};
