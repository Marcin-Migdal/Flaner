export const budgetBulkActionsStyles = {
  // Above the list, in the brand wash the selected rows share; it stays in view while the list scrolls
  // Phone: a bar of icons fixed over the bottom of the screen, within the thumb's reach
  root: "max-md:fixed max-md:inset-x-2.5 max-md:top-auto max-md:bottom-3 max-md:border max-md:border-brand/40 max-md:bg-popover max-md:shadow-overlay sticky top-2 z-20 flex items-center gap-2 rounded-xl md:flex-wrap bg-brand-subtle py-1.5 pr-2 pl-3.5 text-sm",
  count: "mr-2 font-semibold",
  actions: "flex items-center gap-2 max-md:ml-auto max-md:[&>button]:size-9 max-md:[&>button]:px-0 md:flex-wrap",
  delete: "text-danger-text",
  clear: "max-md:size-9 max-md:px-0 md:ml-auto",
  clearIcon: "md:hidden",
  label: "max-md:sr-only",
  dialog: "sm:max-w-md",
};