import { getWeeksInMonth } from "date-fns";

// Heights in rem, drawn by LargeCalendar.styles.ts, EventList.styles.ts (`item`) and EventMonth.styles.ts
export const ROW_HEIGHT = 3;
const VOTING_TITLE_HEIGHT = 2;
/** The month's name and the names of the days */
const MONTH_HEAD_HEIGHT = 2.25;
const WEEK_HEIGHT = 1.75;
/** Between the events and the month under them */
const MONTH_GAP = 0.75;

/** Events that come before anything else */
const FIRST_EVENTS = 2;

type LargeLayoutInput = {
  contentHeight: number;
  /** Wide enough for the month beside the events */
  isWide: boolean;
  /** Any day of the month to show; none without events */
  month?: Date;
  eventCount: number;
  votingCount: number;
};

const countRows = (room: number, count: number) => Math.min(count, Math.max(0, Math.floor(room / ROW_HEIGHT)));

/** What fits in the large widget, in whole rows, filled in this order: two events, the month, voting in progress, more events. */
export const getLargeLayout = ({ contentHeight, isWide, month, eventCount, votingCount }: LargeLayoutInput) => {
  const firstEvents = Math.max(countRows(contentHeight, Math.min(FIRST_EVENTS, eventCount)), Math.min(1, eventCount));
  // Without events a sentence takes the place of one
  let room = contentHeight - Math.max(1, firstEvents) * ROW_HEIGHT;

  const monthHeight = month ? MONTH_HEAD_HEIGHT + getWeeksInMonth(month, { weekStartsOn: 1 }) * WEEK_HEIGHT : Infinity;
  const hasMonth = isWide ? monthHeight <= contentHeight : MONTH_GAP + monthHeight <= room;
  if (hasMonth && !isWide) room -= MONTH_GAP + monthHeight;

  const votings = countRows(room - VOTING_TITLE_HEIGHT, votingCount);
  if (votings > 0) room -= VOTING_TITLE_HEIGHT + votings * ROW_HEIGHT;

  return { events: firstEvents + countRows(room, eventCount - firstEvents), hasMonth, votings };
};
