import type { WaitingItem } from "@flaner/shared/types";

const HOUR = 3_600_000;
const URGENT_HOURS = 48;

/** Whole hours until the deadline of an urgent item: one that closes within 48 hours. Undefined for the others. */
export const getHoursLeft = ({ deadline }: WaitingItem, now: number): number | undefined => {
  if (deadline === undefined || deadline <= now || deadline > now + URGENT_HOURS * HOUR) return undefined;
  return Math.floor((deadline - now) / HOUR);
};

/** Urgent items first, the soonest at the top, then the rest from the newest. */
export const orderWaitingItems = (items: WaitingItem[], now: number): WaitingItem[] => {
  const urgency = (item: WaitingItem) => (getHoursLeft(item, now) === undefined ? Infinity : (item.deadline ?? Infinity));
  return [...items].sort((a, b) => {
    const [urgencyA, urgencyB] = [urgency(a), urgency(b)];
    return urgencyA === urgencyB ? b.date - a.date : urgencyA - urgencyB;
  });
};
