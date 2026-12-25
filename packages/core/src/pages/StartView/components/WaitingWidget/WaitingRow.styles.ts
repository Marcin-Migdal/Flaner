import { cva } from "@flaner/shared/utils";

export const waitingRowStyles = {
  timeLeft: "font-medium text-warning-text",
};

export const waitingLeadingVariants = cva("", {
  variants: {
    kind: {
      avatar: "",
      tile: "flex items-center justify-center rounded-lg bg-brand-subtle text-brand-text [&_svg]:size-4",
    },
    layout: { list: "size-9", compact: "size-8", stacked: "size-8" },
  },
});
