import { addDays, parseISO } from "date-fns";
import type { SchedulerEvent } from "../../../api/events/types";
import { getVoting } from "../../CalendarWidget/getVotingEvents";

export type WaitingEvent = {
  id: string;
  name: string;
  /** The user has to vote, or, as the creator, to choose the date */
  need: "vote" | "choose";
  reason: "open" | "everyoneVoted" | "deadlinePassed" | "datesPassed";
  /** Since when it waits (ms) */
  date: number;
  /** Until when the user can vote in time (ms), and its day as "yyyy-MM-dd" */
  deadline?: number;
  deadlineDay?: string;
};

/** The moment a "yyyy-MM-dd" day is over */
const endOf = (day: string) => addDays(parseISO(day), 1).getTime();

/** Events that wait for the user: to vote on, or their own ones to choose a date of. */
export const getWaitingEvents = (events: SchedulerEvent[], uid: string, today: string): WaitingEvent[] =>
  events.flatMap((event): WaitingEvent[] => {
    const { id, name, creatorId, proposedDates, endDate, createdAt, updatedAt } = event;
    const voting = getVoting(event, uid, today);
    if (!voting) return [];

    if (!voting.isOpen) {
      if (creatorId !== uid || proposedDates.length === 0) return [];
      return [{ id, name, need: "choose", reason: "datesPassed", date: Math.max(...proposedDates.map((slot) => endOf(slot.end))) }];
    }
    if (voting.isUsersToFinalize) {
      // The last vote was the last change
      if (voting.hasEveryoneVoted) return [{ id, name, need: "choose", reason: "everyoneVoted", date: updatedAt }];
      return [{ id, name, need: "choose", reason: "deadlinePassed", date: endDate ? endOf(endDate) : updatedAt }];
    }
    if (voting.hasVoted) return [];
    // Voted on some slots already: the event is back since a slot was added. That time is not stored, the last change is near
    const date = proposedDates.some((slot) => slot.votes?.[uid]) ? updatedAt : createdAt;
    if (voting.isDeadlinePassed) return [{ id, name, need: "vote", reason: "deadlinePassed", date }];
    const deadline = endDate ? { deadline: endOf(endDate), deadlineDay: endDate } : {};
    return [{ id, name, need: "vote", reason: "open", date, ...deadline }];
  });
