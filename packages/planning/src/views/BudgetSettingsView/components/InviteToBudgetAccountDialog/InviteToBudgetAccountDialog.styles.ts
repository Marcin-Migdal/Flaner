export const inviteToBudgetAccountDialogStyles = {
  avatar: "size-8",
  // A short wait inside a dialog: one friend row high, not a full-height loader
  loading: "min-h-16 flex-none py-0",
  list: "divide-y divide-border rounded-xl border bg-card px-3",
  blocked: "opacity-60",
  // The reason wraps: it is why the friend cannot be picked
  blockedReason: "block whitespace-normal",
  hint: "text-sm text-muted-foreground",
};
