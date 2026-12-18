import { useIsMobile } from "@flaner/shared/hooks";
import { enUS, pl } from "date-fns/locale";
import { useMemo, type ReactNode } from "react";
import { getSlotKey, type SchedulerEvent, type VoteType } from "../../api/events/types";
import type { ParticipantResult } from "../../api/participants";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { rankSlots } from "../../utils/slotRanking";
import { slotLabel } from "../../utils/slotLabel";
import { availabilityGridViewStyles as styles } from "./AvailabilityGridView.styles";
import { AvailabilitySlotBlocks, AvailabilityTable } from "./components";
import type { AvailabilityPerson, AvailabilitySlot } from "./types";

export type AvailabilityGridViewProps = {
  event: SchedulerEvent;
  participantsProfiles?: ParticipantResult[];
  currentUserId?: string;
  onVoteSlot?: (slotIndex: number, newVote: VoteType | null) => Promise<void>;
  /** The view switch and the ranking button, on the right of the header */
  toolbar?: ReactNode;
};

/** "Availability": every date against every person; a table on desktop, one block per date on a phone */
export const AvailabilityGridView = ({
  event,
  participantsProfiles = [],
  currentUserId,
  onVoteSlot,
  toolbar,
}: AvailabilityGridViewProps) => {
  const { t, i18n } = usePlanningTranslations();
  const isMobile = useIsMobile();
  const locale = i18n.language?.startsWith("pl") ? pl : enUS;

  const slots = useMemo((): AvailabilitySlot[] => {
    // `slots` keeps the event's order: column N is `proposedDates[N]`, which the vote cells rely on
    const { slots: inSlotOrder, topSlotIndices } = rankSlots(event);
    return inSlotOrder.map(({ slot, slotIndex, tally }) => ({
      index: slotIndex,
      slot,
      label: slotLabel(slot, locale),
      tally,
      isLeading: event.isFinalized ? event.finalizedSlotKey === getSlotKey(slot) : topSlotIndices.has(slotIndex),
    }));
  }, [event, locale]);

  const people = useMemo((): AvailabilityPerson[] => {
    const profiles = new Map(participantsProfiles.map((profile) => [profile.id, profile]));
    const rows = event.participants.map((uid) => {
      const votes = event.proposedDates.map((slot) => slot.votes?.[uid]);
      return {
        uid,
        name: profiles.get(uid)?.name ?? uid,
        avatarUrl: profiles.get(uid)?.avatarUrl,
        isMe: uid === currentUserId,
        hasVoted: votes.some(Boolean),
        votes,
      };
    });
    return [...rows.filter((row) => row.isMe), ...rows.filter((row) => !row.isMe)];
  }, [event, participantsProfiles, currentUserId]);

  const missing = event.isFinalized ? 0 : (people.find((person) => person.isMe)?.votes.filter((vote) => !vote).length ?? 0);

  const handleVote = (slotIndex: number, vote: VoteType | null) => {
    void onVoteSlot?.(slotIndex, vote);
  };

  return (
    <section className={styles.root} aria-label={t("scheduler.views.grid")}>
      <div className={styles.header}>
        <p className={styles.heading}>
          <span className={styles.title}>{t("scheduler.grid.title", { count: slots.length })}</span>
          {missing > 0 &&
            ` · ${isMobile ? t("scheduler.grid.missingShort", { count: missing }) : t("scheduler.grid.missingMine", { count: missing })}`}
        </p>
        <div className={styles.toolbar}>{toolbar}</div>
      </div>

      {isMobile ? (
        <AvailabilitySlotBlocks slots={slots} people={people} isFinalized={event.isFinalized} onVote={handleVote} />
      ) : (
        <AvailabilityTable slots={slots} people={people} isFinalized={event.isFinalized} onVote={handleVote} />
      )}
    </section>
  );
};
