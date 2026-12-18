export const notificationsSheetStyles = {
  // As tall as its content, at most the screen minus 40px (like every phone dialog); only the list scrolls
  content: "max-h-[calc(100dvh-40px)] gap-0 rounded-t-2xl bg-background",
  header: "px-5 py-4",
  body: "flex min-h-0 flex-1 flex-col px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]",
};
