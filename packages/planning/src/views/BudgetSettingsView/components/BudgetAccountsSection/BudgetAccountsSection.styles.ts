export const budgetAccountsSectionStyles = {
  root: "space-y-4",
  // Both of the header's rows, so it lines up with the button beside it
  titleLine: "row-span-2 flex items-center gap-1 self-center",
  title: "text-base font-semibold text-foreground",
  list: "divide-y divide-border-subtle",
  // The card's own spacing is enough above the first row and below the last
  row: "py-2.5 first:pt-0 last:pb-0",
  singleRow: "py-0",
  // The row's icon on a tinted tile
  tile: "flex size-8 items-center justify-center rounded-lg bg-brand-subtle text-brand-text [&_svg]:size-4",
  nameLine: "flex min-w-0 items-center gap-2",
  name: "truncate",
  actions: "flex items-center gap-1",
  membersLabel: "max-sm:sr-only",
  menu: "w-60",
  menuLabel: "flex flex-col",
  menuReason: "text-xs text-muted-foreground",
  destructiveItem: "text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:text-destructive",
  lockIcon: "size-4 text-muted-foreground",
  currencySelect: "sm:w-sm",
};
