import { cn } from "@flaner/shared/utils";

export const imageCropperModalStyles = {
  dialogContent: cn(
    "sm:max-w-[500px] gap-5"
  ),
  cropperWrapper: cn(
    "relative w-full aspect-square sm:aspect-auto sm:h-[320px] bg-scrim rounded-xl overflow-hidden border border-border/60 shadow-inner"
  ),
  controls: cn(
    "flex items-center gap-3 w-full text-muted-foreground"
  ),
  // The view paints the filled part: the native track turns dark in the light theme
  slider: cn(
    "h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-lg accent-brand transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
  ),
};
