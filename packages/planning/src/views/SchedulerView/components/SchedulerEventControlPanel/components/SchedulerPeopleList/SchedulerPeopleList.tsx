import { Avatar, Button, OverflowTooltip } from "@flaner/ui-components";
import { enUS, pl } from "date-fns/locale";
import { Check, ChevronDown, ChevronUp, CircleHelp, Minus, X } from "lucide-react";
import { useId, useState } from "react";
import type { SchedulerEvent, VoteType } from "../../../../../../api/events/types";
import type { ParticipantResult } from "../../../../../../api/participants";
import { VOTE_LABEL_KEYS, VoteChip } from "../../../../../../components/VoteChip";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { getSlotColorValue } from "../../../../../../utils/slotColors";
import { slotLabel } from "../../../../../../utils/slotLabel";
import { schedulerPeopleListStyles as styles, schedulerVoteLabelVariants } from "./SchedulerPeopleList.styles";

const VOTE_ICONS = { yes: Check, maybe: CircleHelp, no: X };

export type SchedulerPeopleListProps = {
  event: SchedulerEvent;
  participants: ParticipantResult[];
  currentUserId?: string;
  /** The organiser of an open event removes people */
  canRemove: boolean;
  onRemove: (person: { id: string; name: string }) => void;
};

/** Everyone in the event, those who do not vote first, each with their votes in short and, expanded, per date */
export const SchedulerPeopleList = ({ event, participants, currentUserId, canRemove, onRemove }: SchedulerPeopleListProps) => {
  const { t, i18n } = usePlanningTranslations();
  const locale = i18n.language?.startsWith("pl") ? pl : enUS;
  const [expanded, setExpanded] = useState<string | null>(null);
  const titleId = useId();

  const profiles = new Map(participants.map((profile) => [profile.id, profile]));
  const people = event.participants.map((uid) => {
    const votes = event.proposedDates.map((slot) => slot.votes?.[uid]);
    return {
      uid,
      name: profiles.get(uid)?.name ?? uid,
      avatarUrl: profiles.get(uid)?.avatarUrl,
      isMe: uid === currentUserId,
      votes,
      notVoting: !event.isFinalized && !votes.some(Boolean),
    };
  });
  const rank = (person: (typeof people)[number]) => (person.notVoting ? 0 : person.isMe ? 1 : 2);
  // Array.prototype.sort is stable: within a group the event's order stays
  const sorted = [...people].sort((a, b) => rank(a) - rank(b));

  const voteLabel = (vote: VoteType | undefined) => {
    const Icon = vote ? VOTE_ICONS[vote] : Minus;
    return (
      <span className={schedulerVoteLabelVariants({ vote: vote ?? "none" })}>
        <Icon aria-hidden="true" />
        {vote ? t(VOTE_LABEL_KEYS[vote]) : t("voting.unvoted")}
      </span>
    );
  };

  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.sectionTitle}>
        {t("scheduler.panel.count", { count: people.length })}
      </h3>
      <ul className={styles.list}>
        {sorted.map((person) => {
          const isOpen = expanded === person.uid;
          const removable = canRemove && !person.isMe && person.uid !== event.creatorId;
          return (
            <li key={person.uid} className={styles.row}>
              <div className={styles.rowTop}>
                <Avatar className={styles.avatar} name={person.name} src={person.avatarUrl} />
                <div className={styles.text}>
                  <OverflowTooltip content={person.name}>
                    <span className={styles.name}>
                      {person.name}
                      {person.isMe && <span className={styles.you}> {t("scheduler.panel.you")}</span>}
                    </span>
                  </OverflowTooltip>
                  {person.notVoting ? (
                    <span className={styles.notVoting}>{t("scheduler.panel.notVoting")}</span>
                  ) : (
                    event.proposedDates.length > 0 && (
                      <span className={styles.chips}>
                        {person.votes.map((vote, index) => (
                          <VoteChip key={index} vote={vote} size="xs" />
                        ))}
                      </span>
                    )
                  )}
                </div>
                <div className={styles.rowActions}>
                  {!person.notVoting && event.proposedDates.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-lg"
                      aria-expanded={isOpen}
                      aria-label={t(isOpen ? "scheduler.panel.hideVotes" : "scheduler.panel.showVotes", { name: person.name })}
                      onClick={() => setExpanded(isOpen ? null : person.uid)}
                    >
                      {isOpen ? <ChevronUp /> : <ChevronDown />}
                    </Button>
                  )}
                  {removable && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-lg"
                      aria-label={t("scheduler.panel.remove", { name: person.name })}
                      onClick={() => onRemove({ id: person.uid, name: person.name })}
                    >
                      <X />
                    </Button>
                  )}
                </div>
              </div>
              {isOpen && (
                <ul className={styles.details}>
                  {event.proposedDates.map((slot, index) => (
                    <li key={index} className={styles.detail}>
                      <span aria-hidden="true" className={styles.colorBar} style={{ backgroundColor: getSlotColorValue(slot.color) }} />
                      <span className={styles.detailDate}>{slotLabel(slot, locale)}</span>
                      {voteLabel(person.votes[index])}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
