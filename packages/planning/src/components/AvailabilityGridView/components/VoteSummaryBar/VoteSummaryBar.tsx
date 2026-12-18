import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { SlotTally } from "../../../../utils/slotRanking";
import { voteSummaryBarStyles as styles, voteSummarySegmentVariants } from "./VoteSummaryBar.styles";

export type VoteSummaryBarProps = {
  tally: SlotTally;
  participantsCount: number;
};

/** The votes on one date as one bar: yes, maybe, no, then the people who have not voted */
export const VoteSummaryBar = ({ tally, participantsCount }: VoteSummaryBarProps) => {
  const { t } = usePlanningTranslations();
  const none = Math.max(0, participantsCount - tally.yes.length - tally.maybe.length - tally.no.length);
  const segments = [
    { vote: "yes", count: tally.yes.length },
    { vote: "maybe", count: tally.maybe.length },
    { vote: "no", count: tally.no.length },
    { vote: "none", count: none },
  ] as const;
  const label = [
    `${t("voting.yes")}: ${tally.yes.length}`,
    `${t("voting.maybe")}: ${tally.maybe.length}`,
    `${t("voting.no")}: ${tally.no.length}`,
    `${t("voting.unvoted")}: ${none}`,
  ].join(", ");

  return (
    <div role="img" aria-label={label} className={styles.root}>
      {segments
        .filter(({ count }) => count > 0)
        .map(({ vote, count }) => (
          <span key={vote} className={voteSummarySegmentVariants({ vote })} style={{ flexGrow: count }} />
        ))}
    </div>
  );
};
