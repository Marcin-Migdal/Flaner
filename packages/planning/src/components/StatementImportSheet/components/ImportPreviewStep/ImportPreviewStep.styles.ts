export const importPreviewStepStyles = {
  root: "flex flex-col gap-4",
  filters: "w-full overflow-x-auto scrollbar-none",
  filterCount: "ml-1 tabular-nums text-muted-foreground",
  toolbar: "flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground",
  toolbarActions: "flex flex-wrap items-center gap-2",
  keyboardHint: "hidden md:inline",
  // Scroll margin: a row reached with the keyboard stops above the sticky footer
  months: "flex flex-col gap-4 [&_:is(input,button)]:scroll-my-20",
  month: "space-y-2",
  monthHeader: "flex flex-wrap items-baseline gap-x-2.5 px-1",
  monthHeading: "text-sm font-semibold first-letter:uppercase",
  monthMeta: "text-xs font-normal text-muted-foreground",
  checkbox: "shrink-0",
  // Right before the amount (the category column before it takes the room left)
  amountNote: "flex items-center justify-end gap-1 px-1.5 text-xs font-normal text-info-text [&>svg]:size-3",
  rowEnd: "hidden shrink-0 items-center gap-1 sm:flex",
  rowFooter: "flex w-full items-center justify-end gap-1 sm:hidden",
  errors: "space-y-2",
  errorsHeading: "px-1 text-sm font-semibold",
  errorList: "divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-card",
  errorRow: "flex items-center gap-3 px-3 py-2.5 text-sm sm:px-4",
  errorText: "min-w-0 flex-1",
  empty: "py-8 text-center text-sm text-muted-foreground",
  // Sticky to the body's outer edge: sticky offsets count from inside its 16 px bottom padding, where rows would
  // otherwise scroll by beneath the footer
  footer: "sticky -bottom-4 -mb-4 flex items-center gap-2 border-t border-border bg-card py-4",
  footerSummary: "ml-auto hidden text-sm text-muted-foreground sm:inline",
};
