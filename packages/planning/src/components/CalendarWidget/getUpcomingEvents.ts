import { differenceInCalendarDays, parseISO } from "date-fns";
import { getWinningSlot, type SchedulerEvent } from "../../api/events/types";

export type UpcomingEvent = {
  id: string;
  name: string;
  peopleCount: number;
  /** "yyyy-MM-dd", like `today`: compared as text */
  start: string;
  end: string;
  /** A range that has begun; an event of one day is only "today" */
  isUnderWay: boolean;
};

export const compareText = (a: string, b: string) => (a < b ? -1 : Number(a > b));

/** Whole days from one "yyyy-MM-dd" to another */
export const daysBetween = (from: string, to: string) => differenceInCalendarDays(parseISO(to), parseISO(from));

/** Finalized events until the end of their last day: those under way first, then the nearest */
export const getUpcomingEvents = (events: SchedulerEvent[], today: string): UpcomingEvent[] =>
  events
    .flatMap((event) => {
      const slot = getWinningSlot(event);
      if (!slot || slot.end < today) return [];
      const { start, end } = slot;
      const isUnderWay = start <= today && start !== end;
      return [{ id: event.id, name: event.name, peopleCount: event.participants.length, start, end, isUnderWay }];
    })
    .sort(
      (a, b) =>
        Number(b.isUnderWay) - Number(a.isUnderWay) || compareText(a.start, b.start) || compareText(a.end, b.end) || a.name.localeCompare(b.name),
    );
