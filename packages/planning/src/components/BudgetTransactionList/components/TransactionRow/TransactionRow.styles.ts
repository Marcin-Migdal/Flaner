export const transactionRowStyles = {
  row: "group transition-colors",
  selected: "bg-brand-subtle",
  // An open row: a brand ring around the row and its details, fainter while one of its parts is open (the part's
  // own ring leads)
  open: "relative z-10 rounded-xl ring-1 ring-brand ring-inset has-[li[data-open]]:ring-brand/40",
  excluded: "[&>div:first-child]:opacity-60",
  footer: "px-3 pb-2 sm:px-4",
  staticCursor: "cursor-default",
  checkbox: "shrink-0",
  checkboxKeyboardOnly: "sr-only focus-visible:not-sr-only",

  // Desktop: one line of columns; every cell keeps its width whatever it holds, so the columns line up from row to row
  summary: "flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 select-none md:select-auto",
  // Payee and description: fixed 200 px columns; the category takes the room left, the amount hugs its badges
  title: "flex shrink-0 items-center gap-0.5",
  payee: "w-50 shrink-0 truncate px-1.5 text-sm font-medium",
  payeeField: "flex w-50 shrink-0",
  payeeInput: "text-sm font-medium",
  description: "w-50 shrink-0 truncate px-1.5 text-sm text-muted-foreground",
  descriptionField: "flex w-50 shrink-0",
  descriptionInput: "text-sm text-muted-foreground",
  categoryCell: "flex min-w-0 flex-1 items-center gap-2",
  // At the cell's right edge, so the badges line up whatever the category's name
  splitBadge: "ml-auto shrink-0",
  categoryName: "truncate text-sm text-muted-foreground",
  // Category chips have a fixed width, so the columns after them line up
  categoryChip: "w-62.5",
  // `compact` (import preview): 180 px text columns, a 200 px chip, a 100 px account
  textCompact: "w-45",
  categoryChipCompact: "w-50",
  accountCellCompact: "w-25",
  accountCell: "flex w-32 shrink-0 items-center gap-1 text-sm text-muted-foreground",
  accountName: "truncate",
  amountCell: "flex shrink-0 items-baseline justify-end gap-2",
  amountOf: "text-xs whitespace-nowrap text-muted-foreground tabular-nums",
  amounts: "text-right tabular-nums",
  amount: "block text-sm font-semibold",
  // The field's inner padding sits past the column's edge, so its number ends where a static amount does
  amountEdit: "-mr-1.5 flex justify-end text-sm font-semibold",
  // Sized to its text, so the field hugs the number between its sign and currency
  amountInput: "field-sizing-content min-w-4 max-w-28 text-right tabular-nums",
  // The field as it looks on hover, kept: the one to fill in
  amountMissing: "[&>span]:border-border",
  income: "text-success-text",
  amountMain: "block text-xs text-muted-foreground",
  iconCell: "flex w-7 shrink-0 justify-center",
  iconButton: "shrink-0 text-muted-foreground",
  chevron: "transition-transform",
  chevronOpen: "rotate-180",
  parts: "divide-y divide-border-subtle rounded-xl border border-border",
  recurringMark: "inline-flex shrink-0 px-1 text-muted-foreground [&>svg]:size-3.5",

  // Phone: icon, two lines and the amount
  mobileLine: "flex items-center has-[button[role=checkbox]]:pl-3",
  mobileSummary: "flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5",
  mobileSummaryInteractive: "cursor-pointer select-none",
  icon: "relative flex size-8 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&>svg]:size-4",
  unconfirmedMark:
    "absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-warning text-3xs font-bold text-warning-foreground",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  body: "min-w-0 flex-1",
  meta: "block truncate text-xs text-muted-foreground",
  metaLine: "flex min-w-0 items-center gap-1",
  mobileAmounts: "shrink-0 text-right tabular-nums",
};
