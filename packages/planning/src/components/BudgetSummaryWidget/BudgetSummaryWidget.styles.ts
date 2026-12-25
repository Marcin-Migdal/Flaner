import { cn, cva } from "@flaner/shared/utils";

// The frame Start draws is the CSS container `widget`; 18.75rem = 300 px at the default font size
export const totalsVariants = cva("grid", {
  variants: {
    isSmall: {
      // The balance on its own line, the other two side by side or, in a narrow widget, each in a row with its label
      true: "grid-cols-2 gap-x-4 gap-y-2 @max-[18.75rem]/widget:grid-cols-1 @max-[18.75rem]/widget:gap-y-0.5",
      // Narrow: more room for the first label, which holds the month
      false: cn(
        "grid-cols-3 gap-x-4",
        "@max-[28rem]/widget:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] @max-[28rem]/widget:gap-x-2",
      ),
    },
  },
});

export const totalVariants = cva("min-w-0", {
  variants: {
    kind: {
      lead: "col-span-full",
      column: "",
      part: "@max-[18.75rem]/widget:flex @max-[18.75rem]/widget:items-baseline @max-[18.75rem]/widget:gap-2",
    },
  },
});

export const labelVariants = cva("min-w-0 truncate text-xs text-muted-foreground", {
  variants: {
    kind: {
      lead: "",
      column: "",
      // Gives way to the amount down to a few letters
      part: "@max-[18.75rem]/widget:shrink-0 @max-[18.75rem]/widget:grow @max-[18.75rem]/widget:basis-6",
    },
  },
});
