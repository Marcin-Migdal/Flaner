export const budgetTransactionFiltersStyles = {
  root: "flex flex-wrap items-center gap-2",
  // Phone: an open search takes the row, the rest wraps under it
  openSearch: "max-md:w-full",
  active: "border-brand/50",
  activeCount: "rounded-full bg-brand px-1.5 text-xs font-semibold text-brand-foreground tabular-nums",
  field: "flex flex-col gap-1.5",
  fieldLabel: "text-sm font-medium",
  segments: "w-full",
  segment: "text-xs",
  footer: "flex-row justify-end bg-transparent",
  help: "grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2.5",
  key: "rounded-sm border border-current/30 px-1.5 py-0.5 font-sans font-semibold",
};