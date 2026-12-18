import { Avatar, OverflowTooltip } from "@flaner/ui-components";
import type { VoteType } from "../../../../api/events/types";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { getSlotColorValue } from "../../../../utils/slotColors";
import { VoteButtons } from "../../../VoteButtons";
import { VoteChip } from "../../../VoteChip";
import type { AvailabilityPerson, AvailabilitySlot } from "../../types";
import { VoteSummaryBar } from "../VoteSummaryBar";
import {
  availabilitySlotBlockVariants,
  availabilitySlotBlocksStyles as styles,
} from "./AvailabilitySlotBlocks.styles";

export type AvailabilitySlotBlocksProps = {
  slots: AvailabilitySlot[];
  people: AvailabilityPerson[];
  isFinalized: boolean;
  onVote: (slotIndex: number, vote: VoteType | null) => void;
};

/** Phone: one block per date with the user's vote buttons and everyone else's vote on their avatar; no sideways scrolling */
export const AvailabilitySlotBlocks = ({ slots, people, isFinalized, onVote }: AvailabilitySlotBlocksProps) => {
  const { t } = usePlanningTranslations();
  const me = people.find((person) => person.isMe);
  const others = people.filter((person) => !person.isMe);

  return (
    <ul className={styles.list} aria-label={t("scheduler.views.grid")}>
      {slots.map((slot, column) => {
        const mayCome = t("scheduler.grid.mayCome", { yes: slot.tally.yes.length, total: people.length });
        return (
          <li key={slot.index} className={availabilitySlotBlockVariants({ isLeading: slot.isLeading })}>
            <div className={styles.top}>
              <span aria-hidden="true" className={styles.colorBar} style={{ backgroundColor: getSlotColorValue(slot.slot.color) }} />
              <div className={styles.dateText}>
                <OverflowTooltip content={slot.label}>
                  <span className={styles.dateLabel}>{slot.label}</span>
                </OverflowTooltip>
                <span className={styles.meta}>
                  {slot.isLeading && (
                    <>
                      <span className={styles.leading}>
                        {isFinalized ? t("scheduler.confirmed") : t("scheduler.grid.leading")}
                      </span>
                      {" · "}
                    </>
                  )}
                  {mayCome}
                </span>
              </div>
              {me &&
                (isFinalized ? (
                  <VoteChip vote={me.votes[column]} />
                ) : (
                  <VoteButtons vote={me.votes[column]} dateLabel={slot.label} onVote={(next) => onVote(slot.index, next)} />
                ))}
            </div>

            <VoteSummaryBar tally={slot.tally} participantsCount={people.length} />

            {others.length > 0 && (
              <ul className={styles.people}>
                {others.map((person) => {
                  const vote = person.votes[column];
                  const label = t("scheduler.grid.voteOf", {
                    name: person.name,
                    vote: vote ? t(`voting.${vote}`) : t("voting.unvoted"),
                  });
                  return (
                    <li key={person.uid} className={styles.person}>
                      <Avatar className={styles.avatar} name={person.name} src={person.avatarUrl} tooltip={label} />
                      <VoteChip vote={vote} size="badge" label={label} className={styles.badge} />
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
};
