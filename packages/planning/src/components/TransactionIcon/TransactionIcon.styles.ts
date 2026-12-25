import { cva } from "@flaner/shared/utils";

export const transactionIconVariants = cva(
  "relative flex shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10",
  {
    variants: {
      size: { sm: "size-6 [&>svg]:size-3.5", md: "size-8 [&>svg]:size-4" },
      isUncategorized: { true: "border-dashed text-muted-foreground", false: "" },
    },
    defaultVariants: { size: "md" },
  },
);

export const unconfirmedMarkVariants = cva(
  "absolute flex size-4 items-center justify-center rounded-full bg-warning text-3xs font-bold text-warning-foreground",
  {
    variants: {
      // Further out on the small tile, not to cover its icon
      size: { sm: "-top-1.5 -right-1.5", md: "-top-0.5 -right-0.5" },
    },
    defaultVariants: { size: "md" },
  },
);
