import { cva, type VariantProps } from "@flaner/shared/utils";

/** A vote shown, not given: a tinted tile (a dashed empty one when there is no vote) */
export const voteChipVariants = cva("inline-flex shrink-0 items-center justify-center border", {
  variants: {
    vote: {
      yes: "border-transparent bg-vote-yes-subtle text-vote-yes-text",
      maybe: "border-transparent bg-vote-maybe-subtle text-vote-maybe-text",
      no: "border-transparent bg-vote-no-subtle text-vote-no-text",
      none: "border-dashed border-border bg-transparent text-muted-foreground",
    },
    size: {
      // People list: one per date, in a row
      xs: "size-4.5 rounded-md [&_svg]:size-3",
      // Availability grid cell
      md: "size-9 rounded-lg [&_svg]:size-4",
      // Corner of an avatar: solid, ringed by the card
      badge: "size-4 rounded-full ring-2 ring-card [&_svg]:size-2.5 [&_svg]:stroke-3",
    },
  },
  compoundVariants: [
    { size: "badge", vote: "yes", class: "bg-vote-yes text-vote-yes-foreground" },
    { size: "badge", vote: "maybe", class: "bg-vote-maybe text-vote-maybe-foreground" },
    { size: "badge", vote: "no", class: "bg-vote-no text-vote-no-foreground" },
    { size: "badge", vote: "none", class: "border-solid bg-muted text-muted-foreground" },
  ],
  defaultVariants: { vote: "none", size: "md" },
});

export type VoteChipVariantsProps = VariantProps<typeof voteChipVariants>;
