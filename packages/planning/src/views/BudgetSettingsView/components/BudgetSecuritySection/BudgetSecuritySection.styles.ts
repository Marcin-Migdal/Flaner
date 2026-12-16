export const budgetSecuritySectionStyles = {
  root: "space-y-4",
  // Both of the header's rows, so it lines up with the button beside it
  titleLine: "row-span-2 flex items-center gap-1 self-center",
  title: "text-base font-semibold text-foreground",
  list: "divide-y divide-border-subtle",
  // The card's own spacing is enough above the first row and below the last
  row: "flex items-center gap-x-3 gap-y-2.5 py-2.5 first:pt-0 last:pb-0",
  // The row's icon on a tinted tile
  icon: "hidden size-8 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-text sm:flex [&_svg]:size-4",
  dangerIcon: "bg-danger-subtle text-danger-text",
  text: "min-w-0 flex-1 space-y-0.5",
  rowTitle: "text-sm font-semibold text-foreground",
  rowDescription: "text-xs text-muted-foreground",
  action: "shrink-0",
  // Phone: the text over a full-width button
  dangerRow: "max-md:flex-wrap",
  dangerAction: "max-md:basis-full",
  dangerButton: "max-md:w-full",
};
