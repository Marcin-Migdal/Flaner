export const manageGroupMembersListStyles = {
  root: "flex flex-col gap-3",
  card: "overflow-hidden rounded-2xl border bg-card shadow-xs",
  list: "divide-y",
  row: "flex min-h-15 items-center gap-3 px-4 py-2.5",
  body: "flex min-w-0 flex-1 flex-col",
  nameLine: "flex min-w-0 items-baseline gap-1",
  name: "truncate text-sm font-semibold text-foreground",
  you: "shrink-0 text-sm text-muted-foreground",
  caption: "truncate text-xs text-muted-foreground",
  // One width for every role select, and a slot for ⋮ even where there is none, so the rows keep their columns
  roleSelect: "w-32 shrink-0 sm:w-36",
  menuSlot: "flex size-8 shrink-0 items-center justify-center",
  hint: "px-0.5 text-xs text-muted-foreground",
};
