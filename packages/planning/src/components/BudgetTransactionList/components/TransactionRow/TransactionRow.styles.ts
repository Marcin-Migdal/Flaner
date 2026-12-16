export const transactionRowStyles = {
  row: "group transition-colors",
  selected: "bg-brand-subtle",
  // An open row: a brand ring around the row and its details, fainter while one of its parts is open (the part's
  // own ring leads)
  open: "relative z-10 rounded-xl ring-1 ring-brand ring-inset has-[li[data-open]]:ring-brand/40",
  excluded: "[&>div:first-child]:opacity-60",
  footer: "px-3 max-md:empty:hidden pb-2 sm:px-4",
  staticCursor: "cursor-default",
  checkbox: "shrink-0",
  checkboxKeyboardOnly: "sr-only focus-visible:not-sr-only",

  // Desktop: one line of columns; every cell keeps its width whatever it holds, so the columns line up from row to row
  summary: "flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 select-none md:select-auto",
  // Payee and description: fixed 190 px columns; the category takes the room left
  title: "flex shrink-0 items-center gap-0.5",
  titleDot: "shrink-0 text-muted-foreground",
  payee: "w-47.5 shrink-0 truncate px-1.5 text-sm font-medium",
  payeeField: "flex w-47.5 shrink-0",
  payeeInput: "text-sm font-medium",
  description: "w-47.5 shrink-0 truncate px-1.5 text-sm text-muted-foreground",
  descriptionField: "flex w-47.5 shrink-0",
  descriptionInput: "text-sm text-muted-foreground",
  categoryCell: "flex min-w-0 flex-1 items-center gap-2",
  // At the cell's right edge, so the badges line up whatever the category's name
  splitBadge: "ml-auto shrink-0",
  categoryName: "truncate text-sm text-muted-foreground",
  // Category chips have a fixed width, so the columns after them line up
  categoryChip: "w-60",
  // `compact` (import preview): 170 px text columns, a 190 px chip, a 100 px account
  textCompact: "w-42.5",
  categoryChipCompact: "w-47.5",
  accountCellCompact: "w-25",
  accountCell: "flex w-36 shrink-0 items-center gap-1 text-sm text-muted-foreground",
  accountName: "truncate",
  amountCell: "flex shrink-0 items-baseline justify-end gap-2",
  // A fixed column (fits -99 999,99 zł), so the account before it never shifts with the amount's length
  amounts: "w-26 shrink-0 text-right tabular-nums",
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
  iconButton: "relative shrink-0 text-muted-foreground",
  // The split button's count of split-offs, on its top right corner
  splitCount:
    "absolute -right-0.5 -top-0.5 flex size-3.5 items-center justify-center rounded-full bg-primary text-3xs font-bold text-primary-foreground tabular-nums",
  chevron: "transition-transform",
  chevronOpen: "rotate-180",
  parts: "divide-y divide-border-subtle rounded-xl border border-border",
  // On the category icon's bottom right corner, in a card-coloured ring so it reads over the tile's border
  recurringMark:
    "absolute -right-1.5 -bottom-1.5 flex size-3.5 items-center justify-center rounded-full bg-card text-brand-text [&>svg]:size-2.5",

  // Phone: icon and two lines
  mobileLine: "flex items-center has-[button[role=checkbox]]:pl-3",
  mobileSummary: "flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5",
  mobileSummaryInteractive: "cursor-pointer select-none",
  icon: "relative flex size-8 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&>svg]:size-4",
  unconfirmedMark:
    "absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-warning text-3xs font-bold text-warning-foreground",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  // Two lines: payee and amount, then category · description and account. Each line shares its own width
  body: "flex min-w-0 flex-1 flex-col gap-0.5",
  mobileRow: "flex min-w-0 items-center gap-2",
  // An open row shows its texts whole: a tap opens the row, so there is no tooltip
  wholeText: "whitespace-normal [overflow-wrap:anywhere]",
  mobilePayee: "min-w-0 flex-1 truncate text-sm font-medium",
  mobileAmountField: "shrink-0 pr-4 tabular-nums",
  mobileAmount: "shrink-0 text-right tabular-nums",
  meta: "min-w-0 flex-1 truncate text-xs text-muted-foreground",
  mobileSide: "flex max-w-1/2 shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums",
  mobileAccount: "truncate",
};
