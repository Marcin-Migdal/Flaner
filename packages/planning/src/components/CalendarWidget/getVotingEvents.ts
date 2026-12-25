import type { SchedulerEvent } from "../../api/events/types";
import { compareText } from "./getUpcomingEvents";

export type VotingEvent = {
  id: string;
  name: string;
  votedCount: number;
  peopleCount: number;
  /** The last day to vote, "yyyy-MM-dd" */
  deadline?: string;
};

/**
 * How the voting on an event stands; undefined for a finalized one. The one place that says who **has voted**: a vote on
 * every slot that has not passed. "Waiting for you" uses it too, so the two widgets never disagree.
 */
export const getVoting = ({ creatorId, participants, proposedDates, isFinalized, endDate }: SchedulerEvent, uid: string, today: string) => {
  if (isFinalized) return undefined;
  const openSlots = proposedDates.filter((slot) => slot.end >= today);
  const isOpen = openSlots.length > 0;
  const voters = participants.filter((participant) => openSlots.every((slot) => slot.votes?.[participant]));
  const isDeadlinePassed = !!endDate && endDate < today;
  const hasEveryoneVoted = isOpen && voters.length === participants.length;
  return {
    /** Some slot has not passed */
    isOpen,
    votedCount: voters.length,
    hasVoted: voters.includes(uid),
    hasEveryoneVoted,
    isDeadlinePassed,
    /** Their own event, ready for a date */
    isUsersToFinalize: isOpen && creatorId === uid && (isDeadlinePassed || hasEveryoneVoted),
  };
};

/**
 * Events whose date is still being decided and that need nothing from the user now: they have voted on every slot that has
 * not passed. The nearest deadline first. What waits for the user is left to "Waiting for you": an event to vote on, and
 * the user's own event to finalize, once everyone has voted or the deadline has passed. Someone else's stays here past its
 * deadline, until the creator picks a date.
 */
export const getVotingEvents = (events: SchedulerEvent[], uid: string, today: string): VotingEvent[] =>
  events
    .flatMap((event) => {
      const voting = getVoting(event, uid, today);
      if (!voting?.isOpen || !voting.hasVoted || voting.isUsersToFinalize) return [];
      const { id, name, participants, endDate } = event;
      return [{ id, name, votedCount: voting.votedCount, peopleCount: participants.length, deadline: endDate || undefined }];
    })
    .sort(
      (a, b) =>
        Number(!a.deadline) - Number(!b.deadline) ||
        compareText(a.deadline ?? "", b.deadline ?? "") ||
        a.name.localeCompare(b.name),
    );
