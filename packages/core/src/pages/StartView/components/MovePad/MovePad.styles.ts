import { cn } from "@flaner/shared/utils";

export const movePadStyles = {
  // The content fades away under it
  root: "absolute inset-x-0 bottom-0 flex items-center justify-center bg-card/85",
  low: "top-0",
  high: "top-12",
  // Without gaps the three buttons just fit in one column of a very narrow phone (134 px)
  buttons: "grid grid-cols-3 gap-1 @max-[9.5rem]/widget:gap-0",
  // At the edge only the arrow fades: through a faded button the content would show
  button: cn(
    "size-11 bg-card shadow-raised",
    "aria-disabled:cursor-default aria-disabled:hover:bg-card aria-disabled:[&_svg]:opacity-40",
  ),
  plainButton: "size-11",
  up: "col-start-2",
  left: "col-start-1",
  down: "col-start-2",
};
