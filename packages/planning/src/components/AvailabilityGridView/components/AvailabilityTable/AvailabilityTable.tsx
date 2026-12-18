import { Avatar, OverflowTooltip } from "@flaner/ui-components";
import type { VoteType } from "../../../../api/events/types";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { getSlotColorValue } from "../../../../utils/slotColors";
import { VoteButtons } from "../../../VoteButtons";
import { VoteChip } from "../../../VoteChip";
import type { AvailabilityPerson, AvailabilitySlot } from "../../types";
import { VoteSummaryBar } from "../VoteSummaryBar";
import { availabilityCellVariants as cell, availabilityTableStyles as styles } from "./AvailabilityTable.styles";

export type AvailabilityTableProps = {
  slots: AvailabilitySlot[];
  people: AvailabilityPerson[];
  isFinalized: boolean;
  onVote: (slotIndex: number, vote: VoteType | null) => void;
};

/** Desktop: one column per date, one row per person; the header, the names and the "can come" summary stay in place */
export const AvailabilityTable = ({ slots, people, isFinalized, onVote }: AvailabilityTableProps) => {
  const { t } = usePlanningTranslations();
  const tintOf = (slot: AvailabilitySlot) => (slot.isLeading ? "leading" : "none");

  return (
    <div className={styles.scroll}>
      <div
        role="table"
        aria-label={t("scheduler.views.grid")}
        className={styles.table}
        style={{
          gridTemplateColumns: `minmax(12rem, 15rem) repeat(${slots.length}, minmax(9.5rem, 1fr))`,
          // header, one row per person, the filler that keeps the summary at the bottom, the summary
          gridTemplateRows: `auto repeat(${people.length}, auto) 1fr auto`,
        }}
      >
        <div role="row" className={styles.row}>
          <div role="columnheader" className={cell({ part: "header", first: true })}>
            <span className={styles.peopleHeader}>{t("scheduler.grid.people", { count: people.length })}</span>
          </div>
          {slots.map((slot) => (
            <div key={slot.index} role="columnheader" className={cell({ part: "header", tint: tintOf(slot) })}>
              <span aria-hidden="true" className={styles.colorBar} style={{ backgroundColor: getSlotColorValue(slot.slot.color) }} />
              <OverflowTooltip content={slot.label}>
                <span className={styles.dateLabel}>{slot.label}</span>
              </OverflowTooltip>
              {slot.isLeading && (
                <span className={styles.leadingNote}>
                  {isFinalized ? t("scheduler.confirmed") : t("scheduler.grid.leading")}
                </span>
              )}
            </div>
          ))}
        </div>

        {people.map((person) => (
          <div key={person.uid} role="row" className={styles.row}>
            <div role="rowheader" className={cell({ first: true, tint: person.isMe ? "mine" : "none" })}>
              <div className={styles.person}>
                <Avatar className={styles.avatar} name={person.name} src={person.avatarUrl} />
                <div className={styles.personText}>
                  <OverflowTooltip content={person.name}>
                    <span className={styles.name}>
                      {person.name}
                      {person.isMe && <span className={styles.you}> {t("scheduler.panel.you")}</span>}
                    </span>
                  </OverflowTooltip>
                  {!person.hasVoted && !isFinalized && (
                    <span className={styles.notVoting}>{t("scheduler.panel.notVoting")}</span>
                  )}
                </div>
              </div>
            </div>
            {slots.map((slot, column) => {
              const vote = person.votes[column];
              return (
                <div key={slot.index} role="cell" className={cell({ tint: person.isMe ? "mine" : tintOf(slot) })}>
                  {person.isMe && !isFinalized ? (
                    <VoteButtons vote={vote} dateLabel={slot.label} onVote={(next) => onVote(slot.index, next)} />
                  ) : (
                    <VoteChip
                      vote={vote}
                      emptyAsDash
                      label={t("scheduler.grid.voteOf", {
                        name: person.name,
                        vote: vote ? t(`voting.${vote}`) : t("voting.unvoted"),
                      })}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ))}

        <div aria-hidden="true" className={styles.row}>
          <div className={cell({ part: "filler", first: true })} />
          {slots.map((slot) => (
            <div key={slot.index} className={cell({ part: "filler", tint: tintOf(slot) })} />
          ))}
        </div>

        <div role="row" className={styles.row}>
          <div role="rowheader" className={cell({ part: "footer", first: true })}>
            <span className={styles.summaryLabel}>{t("scheduler.grid.canCome")}</span>
          </div>
          {slots.map((slot) => (
            <div key={slot.index} role="cell" className={cell({ part: "footer", tint: tintOf(slot) })}>
              <span className={styles.summaryCount}>
                {t("scheduler.grid.ofTotal", { yes: slot.tally.yes.length, total: people.length })}
              </span>
              <VoteSummaryBar tally={slot.tally} participantsCount={people.length} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
