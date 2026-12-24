import { cn } from "@flaner/shared/utils";

// Narrow forms: 18.75rem = 300 px, 12.5rem = 200 px (one phone column) at the default font size
export const widgetFrameStyles = {
  // The container widgets style their own narrow forms by (see WidgetProps)
  root: "@container/widget flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-raised",
  header: "flex h-12 shrink-0 items-center gap-2 px-4 @max-[12.5rem]/widget:px-3",
  icon: cn(
    "flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-text [&_svg]:size-4",
    "@max-[12.5rem]/widget:size-4 @max-[12.5rem]/widget:rounded-none @max-[12.5rem]/widget:bg-transparent",
  ),
  title: "min-w-0 flex-1 text-sm font-semibold text-foreground",
  titleLink: cn(
    "block w-fit max-w-full truncate rounded-sm hover:underline",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  ),
  all: "-mr-2 shrink-0 text-muted-foreground @max-[18.75rem]/widget:hidden",
  // Bottom: 1rem together with the frame's borders, as utils/arrangement counts it
  content: "min-h-0 flex-1 overflow-hidden px-4 pb-3.5 @max-[12.5rem]/widget:px-3",
};
