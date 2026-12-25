import { cva } from "@flaner/shared/utils";

export const filterChipsStyles = {
  root: "flex flex-wrap items-center gap-2",
  label: "truncate",
  count: "shrink-0 whitespace-pre",
};

export const filterChipVariants = cva(
  "inline-flex h-10 max-w-full min-w-0 cursor-pointer items-center rounded-full border px-3 text-sm font-medium text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8",
  {
    variants: {
      selected: {
        // The brand tint is see-through: laid over the card colour, so the chip stays light on the page background
        true: "border-brand bg-card bg-linear-to-r from-brand-subtle to-brand-subtle",
        false: "border-border bg-card hover:bg-surface-hover",
      },
    },
  },
);
