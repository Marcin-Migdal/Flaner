import { cva } from "@flaner/shared/utils";

export const voteButtonsStyles = {
  root: "flex items-center justify-center gap-1.5",
};

/** One of the signed-in user's three vote buttons: outlined, filled while it is their vote */
export const voteButtonVariants = cva(
  "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4",
  {
    variants: {
      vote: { yes: "", maybe: "", no: "" },
      active: {
        true: "border-transparent",
        false: "border-border bg-card hover:bg-surface-hover",
      },
    },
    // One text colour per state: with two, the stylesheet's order would hide the icon of the pressed button
    compoundVariants: [
      { vote: "yes", active: false, class: "text-vote-yes-text" },
      { vote: "maybe", active: false, class: "text-vote-maybe-text" },
      { vote: "no", active: false, class: "text-vote-no-text" },
      { vote: "yes", active: true, class: "bg-vote-yes text-vote-yes-foreground hover:bg-vote-yes/90" },
      { vote: "maybe", active: true, class: "bg-vote-maybe text-vote-maybe-foreground hover:bg-vote-maybe/90" },
      { vote: "no", active: true, class: "bg-vote-no text-vote-no-foreground hover:bg-vote-no/90" },
    ],
    defaultVariants: { active: false },
  },
);
