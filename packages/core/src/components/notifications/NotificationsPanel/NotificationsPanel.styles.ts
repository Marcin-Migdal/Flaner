export const notificationsPanelStyles = {
  root: "flex min-h-0 flex-1 flex-col gap-3",
  toolbar: "flex shrink-0 items-center justify-between gap-2",
  tabs: "h-9",
  // Only the list scrolls; the tabs stay
  content: "flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto outline-none",
  empty: "rounded-2xl border bg-card",
  loader: "mx-auto my-6 size-6 animate-spin text-muted-foreground",
};
