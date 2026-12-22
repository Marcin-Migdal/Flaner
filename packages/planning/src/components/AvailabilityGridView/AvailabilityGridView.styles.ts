export const availabilityGridViewStyles = {
  // The same frame as the month calendar. Desktop: as tall as its rows, at least 650px, never past the calendar's area.
  root: "flex w-full flex-col max-md:h-full max-md:min-h-0 md:max-h-full md:min-h-[min(40.625rem,100%)] overflow-hidden rounded-xl border bg-card",
  header: "flex items-center justify-between gap-2 border-b px-3 py-2 sm:px-4 sm:py-3",
  heading: "min-w-0 truncate text-sm text-muted-foreground",
  title: "text-base font-bold text-foreground sm:text-lg",
  toolbar: "flex shrink-0 items-center gap-1 sm:gap-2",
};
