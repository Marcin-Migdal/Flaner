import { cva } from "@flaner/shared/utils";

export const availabilityTableStyles = {
  // Scrolls both ways; the header, the names and the summary stay (sticky)
  // A grid, so the table stretches to the panel's minimum height
  scroll: "grid min-h-0 flex-1 overflow-auto overscroll-contain",
  table: "grid w-max min-w-full",
  row: "contents",
  colorBar: "h-1 w-6 rounded-full",
  dateLabel: "max-w-full truncate text-sm font-semibold text-foreground",
  leadingNote: "text-2xs font-semibold text-success-text",
  peopleHeader: "text-2xs font-medium text-muted-foreground",
  person: "flex min-w-0 items-center gap-3",
  avatar: "size-8 shrink-0 text-2xs",
  personText: "flex min-w-0 flex-col",
  name: "truncate text-sm font-semibold text-foreground",
  you: "font-normal text-muted-foreground",
  notVoting: "text-2xs font-medium text-warning-text",
  summaryLabel: "text-sm font-semibold text-foreground",
  summaryCount: "text-sm font-bold tabular-nums text-foreground",
};

/**
 * One cell of the grid. Sticky edges and highlighted cells are opaque: a tint is painted as a background image over
 * the `card` colour, so scrolled cells never show through.
 */
export const availabilityCellVariants = cva("flex items-center bg-card bg-linear-to-b border-b border-border-subtle", {
  variants: {
    part: {
      header: "sticky top-0 z-20 flex-col justify-start gap-1 px-3 pt-3 pb-2.5 text-center",
      body: "justify-center px-3 py-2.5",
      filler: "border-b-0",
      footer: "sticky bottom-0 z-20 flex-col justify-center gap-2 border-t border-b-0 border-t-border px-4 py-3",
    },
    first: {
      // The names column: sticky on the left, above the date cells
      true: "sticky left-0 z-10 justify-start px-4",
      false: "border-l border-l-border",
    },
    tint: {
      none: "",
      mine: "from-brand-subtle to-brand-subtle",
      leading: "from-success-subtle to-success-subtle",
    },
  },
  compoundVariants: [
    // Corners stay above both sticky edges
    { first: true, part: "header", class: "z-30 items-start" },
    { first: true, part: "footer", class: "z-30 items-start" },
    { first: false, class: "min-w-38" },
  ],
  defaultVariants: { part: "body", first: false, tint: "none" },
});
