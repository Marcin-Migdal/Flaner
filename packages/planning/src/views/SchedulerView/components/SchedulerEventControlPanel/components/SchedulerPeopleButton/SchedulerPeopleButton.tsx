import { Avatar } from "@flaner/ui-components";
import { ChevronRight, Clock } from "lucide-react";
import type { ParticipantResult } from "../../../../../../api/participants";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { schedulerPeopleButtonStyles as styles, schedulerPeopleButtonVariants } from "./SchedulerPeopleButton.styles";

const SHOWN_AVATARS = 4;

export type SchedulerPeopleButtonProps = {
  participants: ParticipantResult[];
  count: number;
  /** People who have not voted on any date (0 once the date is confirmed) */
  notVotingCount: number;
  fullWidth?: boolean;
  onClick: () => void;
};

/** The event's people at a glance (avatars, how many, how many do not vote); opens "People and votes" */
export const SchedulerPeopleButton = ({ participants, count, notVotingCount, fullWidth, onClick }: SchedulerPeopleButtonProps) => {
  const { t } = usePlanningTranslations();

  return (
    <button type="button" className={schedulerPeopleButtonVariants({ fullWidth })} onClick={onClick} aria-haspopup="dialog">
      <span className={styles.avatars} aria-hidden="true">
        {participants.slice(0, SHOWN_AVATARS).map((person) => (
          <Avatar key={person.id} className={styles.avatar} name={person.name} src={person.avatarUrl} />
        ))}
      </span>
      <span className={styles.count}>{t("scheduler.people.count", { count })}</span>
      {notVotingCount > 0 && (
        <span className={styles.notVoting}>
          <Clock aria-hidden="true" className={styles.notVotingIcon} />
          {t("scheduler.people.notVoting", { count: notVotingCount })}
        </span>
      )}
      <ChevronRight aria-hidden="true" className={fullWidth ? styles.chevronEnd : styles.chevron} />
    </button>
  );
};
