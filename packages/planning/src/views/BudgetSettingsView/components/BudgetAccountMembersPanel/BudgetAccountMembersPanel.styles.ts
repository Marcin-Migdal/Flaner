export const budgetAccountMembersPanelStyles = {
  body: "space-y-4",
  // A short wait, not a page: no full-height loader
  loading: "min-h-0 py-10",
  note: "text-sm text-muted-foreground",
  list: "divide-y divide-border-subtle rounded-xl border bg-card px-3",
  avatar: "size-8",
  // Phone: the role wraps under the name, which keeps the line to itself
  nameLine: "flex min-w-0 items-center gap-x-2 gap-y-1 max-md:flex-wrap",
  name: "truncate",
  actions: "flex items-center gap-1",
  destructiveItem: "text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:text-destructive",
  footer: "space-y-2",
};
