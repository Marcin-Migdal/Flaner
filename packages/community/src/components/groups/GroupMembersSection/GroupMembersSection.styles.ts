/** The people of a group, in role groups (each a card with a header strip, like an invitation list). */
export const groupMembersSectionStyles = {
  root: "flex min-w-0 flex-col gap-4",
  header: "flex items-center justify-between gap-4",
  title: "text-xl font-bold font-heading",
  search: "min-w-0 flex-1 shrink sm:max-w-60",
  groups: "flex flex-col gap-4",
  card: "overflow-hidden rounded-2xl border bg-card shadow-xs",
  strip: "flex min-h-11 items-center border-b bg-surface-subtle px-4 py-1.5 text-xs font-semibold text-muted-foreground",
  list: "divide-y",
  row: "flex items-center gap-3 px-4 py-3",
  body: "flex min-w-0 flex-1 flex-col",
  nameLine: "flex min-w-0 items-baseline gap-1",
  name: "truncate text-sm font-semibold text-foreground",
  you: "shrink-0 text-sm text-muted-foreground",
  caption: "truncate text-xs text-muted-foreground",
  // Every row's actions end on the same right edge, so labels and buttons line up in columns
  trailing: "flex shrink-0 items-center justify-end gap-2",
  friend: "flex items-center gap-1 text-xs font-medium text-success-text [&_svg]:size-4",
  invited: "text-xs text-muted-foreground",
  showMore: "w-full rounded-none border-t py-3",
};
