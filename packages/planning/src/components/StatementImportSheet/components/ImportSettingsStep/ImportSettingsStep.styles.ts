export const importSettingsStepStyles = {
  // Phone: at least as tall as the sheet, its footer at the bottom edge (over the scrolled fields)
  form: "flex flex-col gap-5 max-md:flex-1",
  fileCard: "flex items-center gap-3 rounded-xl bg-surface-subtle px-3 py-2.5",
  fileIcon: "size-4 shrink-0 text-muted-foreground",
  fileText: "flex min-w-0 flex-1 flex-col",
  fileName: "truncate text-sm font-medium",
  fileMeta: "text-xs text-muted-foreground",
  twoCols: "grid gap-4 sm:grid-cols-2",
  field: "flex flex-col gap-1.5",
  hint: "text-xs text-muted-foreground",
  bankRow: "flex items-end gap-2",
  bankSelect: "min-w-0 flex-1",
  // Same height as the select beside it
  mappingHint:
    "flex size-10 shrink-0 cursor-help items-center justify-center rounded-lg bg-info-subtle text-info-text focus-visible:outline-2 focus-visible:outline-ring [&>svg]:size-4",
  mappingHintTooltip: "max-w-64",
  detected: "flex items-center gap-1.5 text-xs text-success-text [&>svg]:size-3.5 [&>svg]:shrink-0",
  fileAccounts: "flex min-w-0 flex-col gap-2",
  fileAccountsHeader: "mb-2 flex items-center gap-1",
  fileAccountsTitle: "text-sm font-medium",
  fileAccountRows: "divide-y divide-border-subtle rounded-xl border border-border",
  fileAccountRow: "flex flex-wrap items-center gap-3 px-3 py-2.5 sm:flex-nowrap",
  fileAccountName: "flex min-w-0 flex-1 flex-col",
  fileAccountMask: "truncate text-sm font-medium tabular-nums",
  fileAccountArrow: "hidden size-4 shrink-0 text-muted-foreground sm:block",
  fileAccountSelect: "w-full sm:w-56 sm:shrink-0",
  info: "flex items-start gap-2 rounded-xl bg-surface-subtle px-3 py-2.5 text-xs text-muted-foreground [&>svg]:mt-px [&>svg]:size-3.5 [&>svg]:shrink-0",
  error: "text-sm text-destructive",
  footer:
    "flex justify-between gap-2 border-t border-border pt-4 max-md:sticky max-md:-bottom-4 max-md:z-20 max-md:-mb-4 max-md:mt-auto max-md:bg-card max-md:pb-4",
};