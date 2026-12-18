import { cn } from "@flaner/shared/utils";
import { Check, CircleHelp, Minus, X } from "lucide-react";
import type { VoteType } from "../../api/events/types";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { voteChipVariants } from "./VoteChip.styles";
import { VOTE_LABEL_KEYS } from "./voteLabelKeys";

const ICONS = { yes: Check, maybe: CircleHelp, no: X };

export type VoteChipProps = {
  vote?: VoteType;
  size?: "xs" | "md" | "badge";
  /** Accessible name; defaults to the vote's label ("Available" / "Not voted") */
  label?: string;
  /** A missing vote: a dash (grid) instead of an empty dashed tile (people list) */
  emptyAsDash?: boolean;
  className?: string;
};

/** One participant's vote on one date, read-only */
export const VoteChip = ({ vote, size = "md", label, emptyAsDash = false, className }: VoteChipProps) => {
  const { t } = usePlanningTranslations();
  const name = label ?? (vote ? t(VOTE_LABEL_KEYS[vote]) : t("voting.unvoted"));

  if (!vote && emptyAsDash) {
    return (
      <span role="img" aria-label={name} title={name} className={cn("text-muted-foreground", className)}>
        <Minus aria-hidden="true" className="size-3.5" />
      </span>
    );
  }

  const Icon = vote ? ICONS[vote] : null;
  return (
    <span role="img" aria-label={name} title={name} className={cn(voteChipVariants({ vote: vote ?? "none", size }), className)}>
      {Icon ? <Icon aria-hidden="true" /> : size === "badge" ? <Minus aria-hidden="true" /> : null}
    </span>
  );
};
