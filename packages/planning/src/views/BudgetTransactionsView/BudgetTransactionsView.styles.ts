export const budgetTransactionsViewStyles = {
  // w-full: a flex-column item with auto margins otherwise sizes to its content (a long payee widened the page)
  root: "w-full max-w-6xl mx-auto space-y-4 py-1 md:space-y-6 md:py-4",
  tab: "space-y-4 pt-1 md:pt-2",
  // Phone: the actions stay beside the title, as icons
  header: "max-md:flex-nowrap",
  headerAction: "max-md:size-10 max-md:px-0",
  headerActionLabel: "max-md:sr-only",
  tabsList: "w-full md:w-fit",
  // Phone: the last row scrolls clear of the bulk actions bar fixed over the bottom
  selecting: "max-md:pb-14",
  tabsRow: "flex flex-wrap items-center justify-between gap-2",
  headerActions: "flex justify-end gap-2",
  emptyActions: "flex flex-col gap-2 sm:flex-row",
  deleteDescription: "block",
  deleteMarker: "mr-1.5",
};
