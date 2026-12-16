export const planOutsideListStyles = {
  root: "flex flex-col divide-y divide-border-subtle rounded-xl border border-border bg-surface-subtle",
  // Phone: the name and what was spent, then the recurring amount and the action on a line below
  row: "flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 md:px-4",
  action: "max-md:order-2 max-md:ml-auto",
  nameButton:
    "flex min-w-0 flex-1 md:basis-0 basis-3/5 cursor-pointer items-center gap-2 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
  name: "flex min-w-0 flex-1 md:basis-0 basis-3/5 items-center gap-2",
  tile: "flex size-6 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 [&_svg]:size-3.5",
  uncategorizedTile: "border-dashed text-muted-foreground",
  label: "truncate text-sm text-foreground",
  path: "text-sm text-foreground",
  parent: "text-muted-foreground",
  spent: "text-sm font-medium tabular-nums text-foreground",
  recurring: "flex items-center gap-1 text-xs max-md:order-1 max-md:pl-8 tabular-nums text-muted-foreground [&_svg]:size-3",
};
