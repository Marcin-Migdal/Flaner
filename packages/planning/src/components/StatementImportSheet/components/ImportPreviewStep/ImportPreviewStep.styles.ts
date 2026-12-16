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
  errors: "space-y-2",
  errorsHeading: "px-1 text-sm font-semibold",
  errorList: "divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-card",
  errorRow: "flex items-center gap-3 px-3 py-2.5 text-sm sm:px-4",
  errorText: "min-w-0 flex-1",
  empty: "py-8 text-center text-sm text-muted-foreground",
  // Sticky to the body's outer edge: sticky offsets count from inside its 16 px bottom padding, where rows would
  // otherwise scroll by beneath the footer. Above the rows: a category chip's label is z-10
  footer: "sticky -bottom-4 -mb-4 z-20 flex items-center gap-2 border-t border-border bg-card py-4",
  footerSummary: "ml-auto hidden text-sm text-muted-foreground sm:inline",
};
