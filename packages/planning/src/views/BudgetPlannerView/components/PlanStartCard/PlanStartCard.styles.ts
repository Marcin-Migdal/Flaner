export const planStartCardStyles = {
  root: "flex flex-col gap-4",
  actions: "flex flex-wrap justify-center gap-2",
  prefillTitle: "flex items-center gap-2 text-sm font-semibold text-foreground [&_svg]:size-4",
  // Copy and Start empty side by side on desktop
  groups: "flex flex-col gap-4",
  groupsTwo: "md:grid md:grid-cols-2 md:gap-6",
  group: "flex min-w-0 flex-col",
  groupLabel: "pb-1 text-xs font-semibold text-muted-foreground",
  none: "border-t border-border-subtle py-2 text-sm text-muted-foreground",
  list: "flex flex-col",
  item: "flex min-h-9 items-center gap-2.5 border-t border-border-subtle text-sm",
  tile: "flex size-6 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&_svg]:size-3.5",
  name: "min-w-0 flex-1 truncate text-foreground",
  amount: "font-semibold tabular-nums",
};
