import { cva } from "@flaner/shared/utils";

// The frame Start draws is the CSS container `widget`; 17rem = 272 px at the default font size.
// Heights must match TOTALS_HEIGHT in SplitsWidget.tsx and the row heights in fitGroups.ts.
export const splitsWidgetStyles = {
  // Side by side (3.5rem); narrow: one under the other (2 × 3.375rem)
  totals: "grid grid-cols-2 gap-2 @max-[17rem]/widget:grid-cols-1 @max-[17rem]/widget:gap-0",
  groups: "divide-y divide-border",
};

export const splitsGroupVariants = cva("", {
  variants: {
    // What fits below the totals side by side but not below the taller, narrow ones
    isWideOnly: { true: "@max-[17rem]/widget:hidden", false: "" },
  },
});
