import { cn, cva } from "@flaner/shared/utils";

export const splitsViewStyles = {
  root: cn(
    // Base (Mobile)
    "flex flex-col w-full max-w-[1920px] mx-auto p-0 gap-3 bg-background text-foreground",
    // Tablet
    "sm:p-4 md:p-6 sm:gap-4",
    // Desktop
    "lg:flex-row lg:h-[calc(100vh-6rem)] lg:overflow-hidden lg:gap-6",
  ),
  emptyPanel:
    "flex h-full w-full flex-col items-center justify-center rounded-3xl border border-border bg-card/60 dark:border-border-subtle",
  loader: "flex-1 flex items-center justify-center min-h-[320px]",
  loaderIcon: "size-8 animate-spin text-brand-text",
};

export const splitsPanelVariants = cva("flex-col min-h-0", {
  variants: {
    panel: {
      sidebar: "w-full lg:w-[340px] shrink-0 lg:h-full",
      main: "flex-1 min-w-0 lg:h-full",
    },
    hiddenOnMobile: {
      true: "hidden lg:flex",
      false: "flex",
    },
  },
  defaultVariants: {
    hiddenOnMobile: false,
  },
});
