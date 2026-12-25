import { cn, cva } from "@flaner/shared/utils";

const linkStates =
  "hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

// The frame Start draws is the CSS container `widget`; 18.75rem = 300 px at the default font size.
// Heights must match LEAD_HEIGHT and ROW_HEIGHT in SpoolerWidget.tsx.
export const spoolerWidgetStyles = {
  list: "divide-y divide-border",
  leadItem: "h-24",
  item: "h-12",
  // The drawing beside three lines; narrow: the state, the drawing beside the weight, the name
  lead: cn(
    "grid h-full grid-cols-[auto_minmax(0,1fr)] content-center gap-x-4 overflow-hidden rounded-lg",
    linkStates,
    "@max-[18.75rem]/widget:gap-x-2",
  ),
  leadDrawing: "row-span-3 self-center @max-[18.75rem]/widget:order-2 @max-[18.75rem]/widget:row-span-1",
  // 10rem = 160 px: one column of the narrowest phones, where the weight needs the room
  leadSpool: "size-18 @max-[18.75rem]/widget:size-12 @max-[10rem]/widget:size-7",
  leadName: cn(
    "truncate text-sm font-semibold text-foreground",
    "@max-[18.75rem]/widget:order-4 @max-[18.75rem]/widget:col-span-2 @max-[18.75rem]/widget:font-medium",
  ),
  leadWeight: cn(
    "flex flex-wrap items-baseline gap-x-2 whitespace-nowrap tabular-nums",
    "@max-[18.75rem]/widget:order-3 @max-[18.75rem]/widget:flex-col @max-[18.75rem]/widget:flex-nowrap @max-[18.75rem]/widget:justify-center",
  ),
  leadTotal: "text-xs text-muted-foreground",
  row: "flex h-full items-center gap-2",
  rowLink: cn("flex h-full min-w-0 flex-1 items-center gap-3 rounded-lg", linkStates, "@max-[18.75rem]/widget:gap-2"),
  // Only the icon below 30rem = 480 px: on the phone and in a narrow desktop widget
  record: "max-sm:h-11 @max-[30rem]/widget:w-9 @max-[30rem]/widget:max-sm:w-11",
  recordText: "@max-[30rem]/widget:hidden",
  rowSpool: "size-8 @max-[18.75rem]/widget:size-7",
  rowName: "truncate text-sm font-medium text-foreground",
  rowMaterial: "truncate text-xs text-muted-foreground",
  bar: "block h-1.5 overflow-hidden rounded-full bg-muted",
  // The edge keeps a light filament visible on the light track
  barFill: "block h-full rounded-full border border-foreground/25",
  icon: "size-4 shrink-0",
};

export const leadStateVariants = cva(
  "flex items-center gap-1 text-xs font-semibold @max-[18.75rem]/widget:order-1 @max-[18.75rem]/widget:col-span-2",
  {
    variants: {
      isLow: {
        true: "text-warning-text",
        false: "text-success-text",
      },
    },
  },
);

export const leadGramsVariants = cva("text-xl leading-7 font-bold @max-[18.75rem]/widget:leading-6", {
  variants: {
    /** With decimals ("104.25 g"): a smaller type instead of a clipped weight in one phone column (12.5rem = 200 px) */
    isLong: {
      true: "@max-[12.5rem]/widget:text-base @max-[10rem]/widget:text-sm",
      false: "@max-[10rem]/widget:text-base",
    },
    isLow: {
      true: "text-warning-text",
      false: "text-foreground",
    },
  },
});

/** The small variant is the only list drawn narrower than 300 px in the grid: there the weight goes under the name */
export const rowTextVariants = cva("flex min-w-0 flex-1 items-center gap-3", {
  variants: {
    size: {
      small: "@max-[18.75rem]/widget:flex-col @max-[18.75rem]/widget:items-stretch @max-[18.75rem]/widget:gap-0",
      medium: "",
      large: "",
    },
  },
});

export const rowNameBoxVariants = cva("flex min-w-0 flex-1 flex-col", {
  variants: {
    size: {
      small: "gap-1 @max-[18.75rem]/widget:flex-none",
      medium: "gap-1",
      large: "",
    },
  },
});

/** Under the name, or in the large variant a column of its own from 35rem (560 px) */
export const rowBarVariants = cva("", {
  variants: {
    size: {
      small: "@max-[18.75rem]/widget:hidden",
      medium: "",
      large: "w-1/4 shrink-0 @max-[35rem]/widget:hidden",
    },
  },
});

/** As wide as "138.75 g" with its icon, so that the bars of all rows line up */
export const rowWeightVariants = cva("flex min-w-20 shrink-0 items-center justify-end gap-1 text-sm font-semibold whitespace-nowrap tabular-nums", {
  variants: {
    size: {
      small: "@max-[18.75rem]/widget:min-w-0 @max-[18.75rem]/widget:justify-start @max-[18.75rem]/widget:text-xs",
      medium: "",
      large: "",
    },
    isLow: {
      true: "text-warning-text",
      false: "text-foreground",
    },
  },
});
