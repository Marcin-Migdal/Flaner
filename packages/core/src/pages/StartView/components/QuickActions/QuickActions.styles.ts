import { cva } from "@flaner/shared/utils";

export const quickActionsStyles = {
  // The padding gives the focus rings room inside the clipping
  clip: "-m-1 overflow-hidden p-1",
  row: "relative flex gap-2",
  skeleton: "h-10 w-60 max-w-full rounded-lg sm:h-9 sm:w-120",
  greyedOut: "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
  menuItem: "max-sm:py-2.5",
};

/** One that does not fit stays in the row unseen, so its width is still known when the row grows. */
export const quickActionButtonVariants = cva("max-sm:h-10", {
  variants: { isShown: { true: "", false: "invisible absolute" } },
});
