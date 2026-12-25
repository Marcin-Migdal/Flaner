import { cva } from "@flaner/shared/utils";

/** Height of the message under an incomplete list in rem (`h-10` below) */
export const PARTIAL_HEIGHT = 2.5;

export const waitingWidgetStyles = {
  root: "flex h-full flex-col",
  // The room under the chips belongs to them: it is measured together
  filter: "shrink-0 pb-3",
  list: "divide-y divide-border",
  partialIcon: "size-4 shrink-0",
  partialText: "min-w-0 flex-1 truncate",
};

export const waitingPartialVariants = cva(
  "mt-auto flex shrink-0 items-center gap-2 border-t border-border text-xs text-muted-foreground",
  {
    variants: {
      /** The lowest narrow widget: under its only row there is room only together with the frame's bottom padding */
      isSlim: { true: "-mb-3 h-6", false: "h-10" },
    },
  },
);
