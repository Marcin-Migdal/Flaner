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
 * Events whose date is still being decided and that need nothing from the user now: they have voted on every slot that has
 * not passed. The nearest deadline first. What waits for the user is left to "Waiting for you": an event to vote on, and
 * the user's own event to finalize, once everyone has voted or the deadline has passed. Someone else's stays here past its
 * deadline, until the creator picks a date.
 */
export const getVotingEvents = (events: SchedulerEvent[], uid: string, today: string): VotingEvent[] =>
  events
    .flatMap(({ id, name, creatorId, participants, proposedDates, isFinalized, endDate }) => {
      const openSlots = proposedDates.filter((slot) => slot.end >= today);
      if (isFinalized || openSlots.length === 0) return [];

      const voters = participants.filter((participant) => openSlots.every((slot) => slot.votes?.[participant]));
      const isDeadlinePassed = !!endDate && endDate < today;
      const isUsersToFinalize = creatorId === uid && (isDeadlinePassed || voters.length === participants.length);
      if (!voters.includes(uid) || isUsersToFinalize) return [];
      return [{ id, name, votedCount: voters.length, peopleCount: participants.length, deadline: endDate || undefined }];
    })
    .sort(
      (a, b) =>
        Number(!a.deadline) - Number(!b.deadline) ||
        compareText(a.deadline ?? "", b.deadline ?? "") ||
        a.name.localeCompare(b.name),
    );
