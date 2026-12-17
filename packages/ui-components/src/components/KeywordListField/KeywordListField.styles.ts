import { cva } from "@flaner/shared/utils";

export const keywordListFieldStyles = {
  labelRow: "flex items-center gap-0.5",
  empty: "px-1.5 text-sm text-muted-foreground",
  chip: "inline-flex h-7 max-w-full items-center gap-0.5 rounded-md border border-border bg-muted pl-1 pr-0.5 text-sm font-medium text-foreground",
  chipText:
    "min-w-0 cursor-pointer truncate rounded-sm px-1.5 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
  chipRemove: "text-muted-foreground [&_svg]:size-3.5",
  draft: "flex items-center gap-1.5",
  input: "h-7 w-36",
};

export const keywordListBoxVariants = cva(
  "flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border bg-card p-1.5 dark:bg-input/30 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50",
  {
    variants: {
      empty: { true: "border-dashed", false: "" },
      invalid: { true: "border-danger", false: "border-input-border" },
    },
  },
);
