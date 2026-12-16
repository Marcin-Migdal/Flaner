export const inviteToBudgetAccountDialogStyles = {
  avatar: "size-8",
  // A short wait inside a dialog: one friend row high, not a full-height loader
  loading: "min-h-16 flex-none py-0",
  list: "max-h-80 divide-y divide-border overflow-y-auto",
  blocked: "opacity-60",
  // The reason wraps: it is why the friend cannot be picked
  blockedReason: "block whitespace-normal",
  hint: "text-sm text-muted-foreground",
};
