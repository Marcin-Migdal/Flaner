import { cn } from "@flaner/shared/utils";

export const summaryScrollListStyles = {
  // Desktop: a long list scrolls inside the card, down to its bottom edge, where it fades out while there is more.
  // The fade is the list's last item, sticky: at the end (or in a short list) it covers only its own empty space
  root: cn(
    "flex flex-col lg:-mx-2 lg:-mt-1 lg:-mb-5 lg:max-h-80 lg:overflow-y-auto lg:rounded-sm lg:px-2 lg:pt-1",
    "lg:after:pointer-events-none lg:after:sticky lg:after:bottom-0 lg:after:h-6 lg:after:shrink-0 lg:after:bg-linear-to-t lg:after:from-card",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
  ),
};
