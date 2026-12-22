import { cva } from "@flaner/shared/utils";

export const splitGroupCardVariants = cva(
  "flex w-full shrink-0 cursor-pointer items-center gap-3 rounded-2xl border px-3 py-3 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  {
    variants: {
      active: {
        // On the phone the list and the group are separate screens, so nothing is open next to it
        true: "border-transparent hover:bg-surface-subtle lg:border-brand/40 lg:bg-brand-subtle",
        false: "border-transparent hover:bg-surface-subtle",
      },
    },
    defaultVariants: {
      active: false,
    },
  },
);

export const splitGroupBalanceVariants = cva("truncate text-xs font-semibold", {
  variants: {
    tone: {
      positive: "text-success-text",
      negative: "text-danger-text",
      neutral: "text-muted-foreground",
    },
  },
  defaultVariants: {
    tone: "neutral",
  },
});

export const splitGroupCardStyles = {
  iconWrapper: "flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-subtle",
  icon: "size-5 text-brand-text",
  body: "flex min-w-0 flex-1 flex-col",
  name: "truncate text-sm font-semibold text-foreground",
  chevron: "size-4 shrink-0 text-muted-foreground",
};
