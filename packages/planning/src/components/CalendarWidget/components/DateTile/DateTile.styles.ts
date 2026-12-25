import { cva } from "@flaner/shared/utils";

// The frame Start draws is the CSS container `widget`; 18.75rem = 300 px at the default font size
export const dateTileVariants = cva("flex shrink-0 flex-col items-center justify-center rounded-xl bg-brand-subtle text-brand-text", {
  variants: {
    size: {
      row: "size-9",
      next: "size-14 @max-[18.75rem]/widget:size-11",
    },
  },
});

export const dateDayVariants = cva("font-bold tabular-nums", {
  variants: {
    size: {
      row: "text-sm leading-4",
      next: "text-xl leading-6 @max-[18.75rem]/widget:text-sm @max-[18.75rem]/widget:leading-4",
    },
  },
});

export const dateMonthVariants = cva("font-semibold", {
  variants: {
    size: {
      row: "text-3xs leading-3",
      next: "text-xs @max-[18.75rem]/widget:text-3xs @max-[18.75rem]/widget:leading-3",
    },
  },
});
