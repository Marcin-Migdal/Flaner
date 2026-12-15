export const refundCandidatesStyles = {
  root: "flex flex-col gap-3",
  filters: "grid grid-cols-2 gap-3",
  search: "col-span-2",
  list: "flex flex-col divide-y divide-border-subtle rounded-md border border-border",
  candidate:
    "flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-accent/60 has-[:checked]:bg-accent",
  radio: "size-4 shrink-0 accent-primary",
  body: "min-w-0 flex-1",
  payee: "block truncate font-medium",
  meta: "block truncate text-xs text-muted-foreground",
  amount: "shrink-0 tabular-nums font-semibold text-success-text",
  empty: "text-sm text-muted-foreground",
};
