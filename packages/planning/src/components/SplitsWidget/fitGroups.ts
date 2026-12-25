import type { UnsettledGroup } from "./getSplitsOverview";

// In rem, drawn by the widget's styles: `group` rows and `personRow`
const GROUP_ROW_HEIGHT = 3;
const GROUP_HEADING_HEIGHT = 2.5;
const PERSON_ROW_HEIGHT = 3;

/** How many people each shown split group lists, in order; 0 for a split group shown as one row */
export type GroupsFit = number[];

/** A split group's heading with one person fits */
export const canShowPeople = (height: number) => height >= GROUP_HEADING_HEIGHT + PERSON_ROW_HEIGHT;

/** What fits in `height` rem as whole rows: split groups alone, or each with the people in it. */
export const fitGroups = (groups: UnsettledGroup[], height: number, withPeople: boolean): GroupsFit => {
  if (!withPeople) return groups.slice(0, Math.max(0, Math.floor(height / GROUP_ROW_HEIGHT))).map(() => 0);

  const fit: GroupsFit = [];
  let left = height;
  for (const { debts } of groups) {
    if (!canShowPeople(left)) break;
    const people = Math.min(debts.length, Math.floor((left - GROUP_HEADING_HEIGHT) / PERSON_ROW_HEIGHT));
    fit.push(people);
    left -= GROUP_HEADING_HEIGHT + people * PERSON_ROW_HEIGHT;
  }
  return fit;
};
