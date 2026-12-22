import { cva } from "@flaner/shared/utils";

export const settlementRowStyles = {
  // A row of the list's grid (`SettlementsTab.styles.ts`); cells keep their own spacing, so an unused column takes no room
  root: "relative col-span-full grid min-h-15 grid-cols-subgrid items-center px-3.5 py-2 @lg:pr-2",
  // Narrow: 6px more, for the overlap with the hidden second avatar
  avatars: "pr-4 @lg:pr-3",
  // A narrow panel wraps the details instead of cutting them off
  meta: "truncate text-xs text-muted-foreground @max-lg:whitespace-normal @max-lg:[overflow-wrap:anywhere]",
  waiting: "font-semibold text-warning-text",
  answers: "flex items-center @lg:gap-2",
  confirm: "bg-brand-subtle text-brand-text hover:bg-brand-subtle hover:text-brand-text hover:brightness-95",
  amount: "col-start-4 pl-2 @lg:pl-3 text-right text-sm font-semibold text-foreground tabular-nums",
  destructiveItem: "text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:text-destructive",
};

export const settlementBodyVariants = cva("flex min-w-0 flex-col", {
  variants: {
    // Without ✕ ✓ the names may use their column too
    wide: { true: "col-span-2", false: "pr-1 @lg:pr-2" },
  },
});

export const settlementMenuSlotVariants = cva("col-start-5 @lg:flex @lg:w-10 @lg:justify-end", {
  variants: {
    // In a narrow panel the whole row opens the menu, which would cover ✕ ✓ (and ✕ removes the payment as well)
    hasAnswers: { true: "@max-lg:hidden", false: "@max-lg:contents" },
  },
});
