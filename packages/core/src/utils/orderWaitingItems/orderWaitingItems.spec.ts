import { describe, expect, it } from "vitest";
import type { WaitingItem } from "@flaner/shared/types";
import { getHoursLeft, orderWaitingItems } from "./orderWaitingItems";

const HOUR = 3_600_000;
const NOW = 1_000 * HOUR;
const item = (id: string, date: number, hoursLeft?: number): WaitingItem => ({
  id,
  kind: "event",
  leading: { avatar: { name: id } },
  title: id,
  description: "",
  date,
  deadline: hoursLeft === undefined ? undefined : NOW + hoursLeft * HOUR,
  to: "/",
  action: { type: "open", label: "Vote" },
});

describe("orderWaitingItems", () => {
  it("puts votes closing within 48 hours first, the soonest at the top, then the rest from the newest", () => {
    const items = [
      item("old", 1),
      item("closes-in-48", 2, 48),
      item("new", 9),
      item("closes-in-49", 5, 49),
      item("closes-in-3", 1, 3),
      item("closed", 8, 0),
    ];

    expect(orderWaitingItems(items, NOW).map(({ id }) => id)).toEqual([
      "closes-in-3",
      "closes-in-48",
      "new",
      "closed",
      "closes-in-49",
      "old",
    ]);
  });
});

describe("getHoursLeft", () => {
  it.each([
    [undefined, undefined],
    [-1, undefined],
    [0, undefined],
    [0.5, 0],
    [20.9, 20],
    [48, 48],
    [48.1, undefined],
  ])("%s h before the deadline: %s", (hours, expected) => {
    expect(getHoursLeft(item("a", 1, hours), NOW)).toBe(expected);
  });
});
