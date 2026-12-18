import { cn } from "@flaner/shared/utils";

export const imageCropperModalStyles = {
  dialogContent: cn(
    "sm:max-w-[500px] gap-5"
  ),
  cropperWrapper: cn(
    "relative w-full h-[300px] sm:h-[340px] bg-scrim rounded-xl overflow-hidden border border-border/60 shadow-inner"
  ),
  controlsContainer: cn(
    "flex flex-col gap-4 py-1"
  ),
  sliderRow: cn(
    "flex items-center gap-3 w-full text-muted-foreground"
  ),
  slider: cn(
    "flex-1 h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-brand transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
  ),
  actionsRow: cn(
    "flex items-center justify-between gap-3 pt-1 border-t border-border/40"
  ),
};
