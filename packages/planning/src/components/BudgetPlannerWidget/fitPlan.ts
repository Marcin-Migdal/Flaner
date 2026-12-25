// Heights in rem, drawn by PlanTotals.styles.ts (`root`), BudgetPlannerWidget.styles.ts and the lists' styles
const TOTALS_HEIGHT = 5;
const NOTE_HEIGHT = 1.75;
const ROW_HEIGHT = 2.5;
/** The recurring expenses' heading, under the limits or beside them */
const HEADING_HEIGHT = { stacked: 2.25, columns: 1.5 };

/** Rows that come before anything below them gets more */
const FIRST_LIMITS = 4;
const FIRST_RECURRING = 3;

type PlanFitInput = {
  contentHeight: number;
  /** "No transactions in December" */
  hasNote: boolean;
  limitCount: number;
  /** "Outside the plan" as a row of its own */
  hasOutside: boolean;
  recurringCount: number;
  /** The recurring expenses stand beside the limits */
  isColumns: boolean;
};

/** What fits below the totals, in whole rows: the limits closest to being exceeded, Outside the plan, recurring expenses, then more of both. */
export const fitPlan = ({ contentHeight, hasNote, limitCount, hasOutside, recurringCount, isColumns }: PlanFitInput) => {
  let room = contentHeight - TOTALS_HEIGHT;
  const showsNote = hasNote && room >= NOTE_HEIGHT;
  if (showsNote) room -= NOTE_HEIGHT;

  const take = (count: number, heading = 0) => {
    const rows = Math.min(count, Math.max(0, Math.floor((room - heading) / ROW_HEIGHT)));
    if (rows > 0) room -= heading + rows * ROW_HEIGHT;
    return rows;
  };

  if (isColumns) {
    const rows = Math.max(0, Math.floor((room - HEADING_HEIGHT.columns) / ROW_HEIGHT));
    return { showsNote, limits: Math.min(limitCount, rows), showsOutside: false, recurring: Math.min(recurringCount, rows) };
  }

  const showsOutside = hasOutside && room >= 2 * ROW_HEIGHT;
  if (showsOutside) room -= ROW_HEIGHT;
  const firstLimits = take(Math.min(FIRST_LIMITS, limitCount));
  const firstRecurring = take(Math.min(FIRST_RECURRING, recurringCount), HEADING_HEIGHT.stacked);
  const limits = firstLimits + take(limitCount - firstLimits);
  const recurring = firstRecurring > 0 ? firstRecurring + take(recurringCount - firstRecurring) : 0;
  return { showsNote, limits, showsOutside, recurring };
};
