export const invitationListStyles = {
  // The list scrolls when the caller limits the height (e.g. `max-h-96`); the strip stays
  root: "flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs",
  strip: "flex min-h-11 shrink-0 items-center justify-between gap-2 border-b bg-surface-subtle px-4 py-1.5",
  label: "min-w-0 truncate text-xs font-semibold text-muted-foreground",
  list: "min-h-0 divide-y overflow-y-auto",
  row: "flex items-center gap-3 px-4 py-3",
  leading: "shrink-0",
  body: "flex min-w-0 flex-1 flex-col",
  name: "truncate text-sm font-semibold text-foreground",
  meta: "truncate text-xs text-muted-foreground",
  actions: "flex shrink-0 items-center gap-2",
  accept: "bg-brand-subtle text-brand-text hover:bg-brand-subtle hover:text-brand-text hover:brightness-95",
};
