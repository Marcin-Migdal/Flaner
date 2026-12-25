import { cn } from "@flaner/shared/utils";

// Narrow forms: 18.75rem = 300 px, 12.5rem = 200 px (one phone column) at the default font size
export const widgetFrameStyles = {
  // The container widgets style their own narrow forms by (see WidgetProps)
  root: cn(
    "@container/widget relative top-0 left-0 min-w-0 overflow-hidden",
    // Holding a widget opens edit mode: it must not select its text or open the preview of a link
    "pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]",
    // While the drag layer moves the widgets
    "in-data-gliding:transition-[translate,width,height,scale] in-data-gliding:duration-200",
    "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
  ),
  draggable: "cursor-grab select-none",
  lifted: "z-10 scale-[1.03] cursor-grabbing border-brand shadow-modal ring-1 ring-brand transition-[scale]!",
  // Unlike a dragged one it glides from cell to cell
  carried: "z-10 border-brand ring-1 ring-brand",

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
  editMenu: "contents",
  // The arrows lie over it
  editMenuCovered: "invisible",
  corner: cn(
    // Comfortable to touch, larger than what it shows
    "absolute bottom-0 size-11 touch-none",
    "after:absolute after:bottom-1.5 after:size-4 after:border-b-4 after:border-brand-text",
  ),
  corners: {
    left: "left-0 cursor-nesw-resize after:left-1.5 after:rounded-bl-lg after:border-l-4",
    right: "right-0 cursor-nwse-resize after:right-1.5 after:rounded-br-lg after:border-r-4",
  },
};
