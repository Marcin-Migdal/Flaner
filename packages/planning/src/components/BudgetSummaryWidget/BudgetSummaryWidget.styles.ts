import { cva } from "@flaner/shared/utils";

// The frame Start draws is the CSS container `widget`. Heights must match getSummaryLayout.ts
export const summaryVariants = cva("h-full", {
  variants: {
    isBeside: {
      true: "grid grid-cols-[minmax(0,3fr)_minmax(0,4fr)] gap-x-4 @min-[40rem]/widget:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]",
      false: "",
    },
  },
});

/** DONUT_HEIGHT (under the totals). The donut, and its place while it loads: a square as wide as the column allows */
export const donutVariants = cva("mx-auto mt-4 aspect-square w-full", {
  variants: { isBeside: { true: "max-w-48", false: "max-w-40" } },
});
