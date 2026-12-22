import { cva } from "@flaner/shared/utils";

export const memberPairAvatarsStyles = {
  root: "flex shrink-0 -space-x-1.5",
  avatar: "size-8 ring-2 ring-card",
  fallback: "text-2xs",
};

export const receiverAvatarVariants = cva(memberPairAvatarsStyles.avatar, {
  variants: {
    // A narrow panel shows only the payer
    hiddenWhenNarrow: { true: "@max-2xl:hidden", false: "" },
  },
  defaultVariants: { hiddenWhenNarrow: false },
});
