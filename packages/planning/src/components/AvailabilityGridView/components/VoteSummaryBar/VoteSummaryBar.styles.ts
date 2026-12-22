import { cva } from "@flaner/shared/utils";

export const voteSummaryBarStyles = {
  root: "flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full",
};

export const voteSummarySegmentVariants = cva("h-full rounded-full", {
  variants: {
    vote: {
      yes: "bg-vote-yes",
      maybe: "bg-vote-maybe",
      no: "bg-vote-no",
      none: "bg-border",
    },
  },
});
