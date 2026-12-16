export const budgetBulkActionsStyles = {
  // Above the list, in the brand wash the selected rows share; it stays in view while the list scrolls
  // Phone: a bar of icons fixed over the bottom of the screen, within the thumb's reach
  root: "max-md:fixed max-md:inset-x-2.5 max-md:top-auto max-md:bottom-3 max-md:border max-md:border-brand/40 max-md:bg-popover max-md:shadow-overlay sticky top-2 z-20 flex flex-wrap items-center gap-x-1 gap-y-1.5 rounded-xl md:gap-2 bg-brand-subtle py-1.5 pr-2 pl-3.5 text-sm",
  count: "font-semibold md:mr-2",
  actions: "flex items-center gap-1 md:gap-2 max-md:ml-auto max-md:[&>button]:size-10 max-md:[&>button]:px-0 md:flex-wrap",
  delete: "text-danger-text",
  clear: "max-md:size-10 max-md:px-0 md:ml-auto",
  clearIcon: "md:hidden",
  label: "max-md:sr-only",
  dialog: "sm:max-w-md",
};