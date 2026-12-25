import { cn } from "@flaner/shared/utils";

// Narrow forms: 18.75rem = 300 px, 12.5rem = 200 px (one phone column) at the default font size
export const widgetFrameStyles = {
  // The container widgets style their own narrow forms by (see WidgetProps)
  root: "@container/widget min-w-0 overflow-hidden",
  header: "flex h-12 shrink-0 items-center gap-2 px-4 @max-[12.5rem]/widget:px-3",
  icon: cn(
    "flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-text [&_svg]:size-4",
    "@max-[12.5rem]/widget:size-4 @max-[12.5rem]/widget:rounded-none @max-[12.5rem]/widget:bg-transparent",
  ),
  // One phone column: the title and the count need the room
  iconWithCount: "@max-[12.5rem]/widget:hidden",
  title: "min-w-0 text-sm font-semibold text-foreground",
  titleAlone: "flex-1",
  titleLink: cn(
    // As high as the header, to be easy to tap
    "flex h-12 w-fit max-w-full items-center rounded-sm hover:underline",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  ),
  titleText: "truncate",
  count: "mr-auto",
  titlePlain: "block truncate",
  all: "-mr-2 shrink-0 text-muted-foreground @max-[18.75rem]/widget:hidden",
  // Close to the menu after it
  button: "-mr-2 shrink-0 text-foreground",
  // Bottom: 1rem together with the frame's borders, as utils/arrangement counts it
  content: "min-h-0 flex-1 overflow-hidden px-4 pb-3.5 @max-[12.5rem]/widget:px-3",
  contentEditing: "opacity-60 select-none",
};
