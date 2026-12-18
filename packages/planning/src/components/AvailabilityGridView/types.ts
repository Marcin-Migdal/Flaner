import type { ProposedDateSlot, VoteType } from "../../api/events/types";
import type { SlotTally } from "../../utils/slotRanking";

/** One proposed date as the availability grid shows it */
export type AvailabilitySlot = {
  /** Position in `event.proposedDates` (what a vote is sent for) */
  index: number;
  slot: ProposedDateSlot;
  /** "Fri 18 – Sun 20 Dec" */
  label: string;
  tally: SlotTally;
  /** The best date so far, or the confirmed one: its whole column is highlighted */
  isLeading: boolean;
};

/** One participant row: the signed-in user first */
export type AvailabilityPerson = {
  uid: string;
  name: string;
  avatarUrl?: string;
  isMe: boolean;
  /** Voted on at least one date */
  hasVoted: boolean;
  votes: (VoteType | undefined)[];
};
