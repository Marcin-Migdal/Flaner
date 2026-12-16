export const joinRecurringPanelStyles = {
  candidatesBlock: "space-y-1.5",
  candidates: "flex flex-col divide-y divide-border-subtle rounded-md border border-border",
  candidate:
    "flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-accent/60 has-[:checked]:bg-accent",
  radio: "size-4 shrink-0 accent-primary",
  candidateBody: "min-w-0 flex-1",
  candidatePayeeLine: "flex min-w-0 items-center gap-1.5",
  candidatePayee: "truncate font-medium",
  candidateMeta: "block truncate text-xs text-muted-foreground",
  candidateAmount: "shrink-0 tabular-nums font-semibold",
  hint: "text-xs text-muted-foreground",
  warning: "flex items-start gap-2 rounded-md bg-warning-subtle px-3 py-2 text-sm text-warning-text [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0",
};
