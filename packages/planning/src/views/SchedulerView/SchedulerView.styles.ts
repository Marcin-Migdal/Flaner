import { cn } from "@flaner/shared/utils";

/** The event's controls on top, the calendar below them at full width */
export const schedulerViewStyles = {
  root: cn(
    "mx-auto flex w-full max-w-screen-2xl flex-col gap-4 bg-background text-foreground",
    // Desktop: the calendar fills the window below the controls (the shell's main pads 4rem on top, 2rem below)
    "md:h-[calc(100dvh-6rem)] md:min-h-[36rem]",
  ),
};
