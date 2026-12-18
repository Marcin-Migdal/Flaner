export const notificationsPopoverStyles = {
  // The page background, like every dialog; tall enough for a few rows, the list scrolls inside
  content: "flex h-150 max-h-[calc(100dvh-2rem)] w-110 flex-col gap-3 rounded-2xl bg-background p-4 shadow-overlay",
  icon: "relative flex items-center justify-center",
  dot: "absolute -top-1 -right-1 hidden size-2 rounded-full bg-brand group-data-[state=collapsed]:block",
  title: "font-heading text-base font-medium",
};
