import { Check, CircleHelp, X } from "lucide-react";
import type { VoteType } from "../../api/events/types";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { voteButtonsStyles as styles, voteButtonVariants } from "./VoteButtons.styles";

const BUTTONS = [
  { vote: "yes", Icon: Check, labelKey: "voting.voteYes" },
  { vote: "maybe", Icon: CircleHelp, labelKey: "voting.voteMaybe" },
  { vote: "no", Icon: X, labelKey: "voting.voteNo" },
] as const;

export type VoteButtonsProps = {
  /** The signed-in user's vote on this date */
  vote?: VoteType;
  /** The date the buttons vote on, for their accessible names */
  dateLabel: string;
  disabled?: boolean;
  /** The clicked vote, or `null` when the user clicks their current vote (withdraws it) */
  onVote: (vote: VoteType | null) => void;
};

/** Yes / maybe / no for one date; the pressed one is the user's vote and a second click withdraws it */
export const VoteButtons = ({ vote, dateLabel, disabled, onVote }: VoteButtonsProps) => {
  const { t } = usePlanningTranslations();

  return (
    <div className={styles.root} role="group" aria-label={dateLabel}>
      {BUTTONS.map(({ vote: option, Icon, labelKey }) => (
        <button
          key={option}
          type="button"
          disabled={disabled}
          aria-pressed={vote === option}
          aria-label={`${t(labelKey)}: ${dateLabel}`}
          title={vote === option ? t("voting.retractVote") : t(labelKey)}
          className={voteButtonVariants({ vote: option, active: vote === option })}
          onClick={() => onVote(vote === option ? null : option)}
        >
          <Icon aria-hidden="true" />
        </button>
      ))}
    </div>
  );
};
