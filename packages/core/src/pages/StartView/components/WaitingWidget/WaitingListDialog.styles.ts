export const waitingListDialogStyles = {
  // Rows keep their own height when the window is higher than they are (see `keepOpeningHeight`)
  content: "content-start sm:max-w-[600px]",
  heading: "flex items-center gap-2 pr-8",
  title: "pr-0",
  body: "flex flex-col gap-4",
  partial: "flex items-center gap-2 text-xs text-muted-foreground",
  partialIcon: "size-4 shrink-0",
  partialText: "min-w-0 flex-1",
  list: "divide-y divide-border overflow-hidden rounded-xl border border-border bg-card",
  // A stacked row has no side padding of its own
  listStacked: "px-3",
  empty: "py-10",
};
