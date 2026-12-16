export const rulePhoneRowStyles = {
  row: "flex min-h-12 w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
  tile: "flex size-9 shrink-0 items-center justify-center rounded-lg border border-current/40 bg-current/10 [&_svg]:size-4.5",
  uncategorizedTile: "border-dashed text-muted-foreground",
  text: "min-w-0 flex-1 space-y-0.5",
  counterparty: "block truncate text-sm font-semibold text-foreground",
  // A flex row, so a long path shortens its category first
  line: "flex min-w-0 text-xs text-muted-foreground",
  description: "block truncate text-xs text-foreground",
  descriptionLabel: "text-muted-foreground",
  chevron: "size-4 shrink-0 text-muted-foreground",
};
