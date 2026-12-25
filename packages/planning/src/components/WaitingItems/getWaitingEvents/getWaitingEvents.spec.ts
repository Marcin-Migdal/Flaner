import { describe, expect, it } from "vitest";
import type { ProposedDateSlot, SchedulerEvent, VoteType } from "../../../api/events/types";
import { getVotingEvents } from "../../CalendarWidget/getVotingEvents";
import { getWaitingEvents } from "./getWaitingEvents";

const TODAY = "2026-12-25";
const slot = (day: string, voters: string[] = []): ProposedDateSlot => ({
  start: day,
  end: day,
  color: "blue",
  votes: Object.fromEntries(voters.map((uid): [string, VoteType] => [uid, "no"])),
});

/** An event of "me", "ann" and "bob", created by ann */
const event = (overrides: Partial<SchedulerEvent>): SchedulerEvent => ({
  id: "e",
  name: "Trip",
  description: "",
  creatorId: "ann",
  participants: ["me", "ann", "bob"],
  proposedDates: [slot("2027-01-05")],
  isFinalized: false,
  createdAt: 100,
  updatedAt: 200,
  ...overrides,
});
const mine = (overrides: Partial<SchedulerEvent>) => event({ creatorId: "me", ...overrides });
const waiting = (overrides: Partial<SchedulerEvent>) => getWaitingEvents([event(overrides)], "me", TODAY)[0];
const ALL = ["me", "ann", "bob"];
const midnight = (year: number, month: number, day: number) => new Date(year, month - 1, day).getTime();

describe("getWaitingEvents", () => {
  it("asks for a vote until the user has voted on every slot, until the end of the deadline's day", () => {
    expect(waiting({ endDate: "2026-12-26" })).toEqual({
      id: "e",
      name: "Trip",
      need: "vote",
      reason: "open",
      date: 100,
      deadline: midnight(2026, 12, 27),
      deadlineDay: "2026-12-26",
    });
    expect(waiting({ proposedDates: [slot("2027-01-05", ["me"])] })).toBeUndefined();
  });

  it("asks again after a slot is added, but not for a slot that has passed", () => {
    // It waits since the slot was added, which is about the last change
    expect(waiting({ proposedDates: [slot("2027-01-05", ALL), slot("2027-01-06")] })).toMatchObject({ need: "vote", date: 200 });
    expect(waiting({ proposedDates: [slot("2026-12-24"), slot("2027-01-05", ["me"])] })).toBeUndefined();
    expect(waiting({ proposedDates: [slot(TODAY)] })).toMatchObject({ need: "vote" });
  });

  it("still asks for a vote past the deadline, without a time left", () => {
    expect(waiting({ endDate: "2026-12-24" })).toEqual({ id: "e", name: "Trip", need: "vote", reason: "deadlinePassed", date: 100 });
    expect(waiting({ endDate: TODAY })).toMatchObject({ reason: "open", deadline: midnight(2026, 12, 26) });
  });

  it("asks the creator to choose once everyone has voted or the deadline has passed", () => {
    const everyone = { proposedDates: [slot("2026-12-20"), slot("2027-01-05", ALL)] };
    expect(waiting({ ...everyone, creatorId: "me" })).toMatchObject({ need: "choose", reason: "everyoneVoted", date: 200 });
    expect(waiting({ creatorId: "me", endDate: "2026-12-24" })).toMatchObject({
      need: "choose",
      reason: "deadlinePassed",
      date: midnight(2026, 12, 25),
    });
    expect(waiting(everyone)).toBeUndefined();
    expect(waiting({ creatorId: "me", proposedDates: [slot("2027-01-05", ["me", "ann"])] })).toBeUndefined();
    expect(waiting({ creatorId: "me" })).toMatchObject({ need: "vote" });
  });

  it("leaves an event with passed slots only to its creator", () => {
    const passed = { proposedDates: [slot("2026-12-23"), slot("2026-12-20", ALL)] };
    expect(waiting(passed)).toBeUndefined();
    expect(waiting({ ...passed, creatorId: "me" })).toMatchObject({
      need: "choose",
      reason: "datesPassed",
      date: midnight(2026, 12, 24),
    });
  });

  it("has nothing to say about a finalized event or one without slots", () => {
    expect(waiting({ creatorId: "me", isFinalized: true })).toBeUndefined();
    expect(waiting({ creatorId: "me", proposedDates: [] })).toBeUndefined();
  });

  it("shares every open voting with the Calendar's list: an event is in exactly one of them", () => {
    const states: Partial<SchedulerEvent>[] = [[], ["me"], ["ann", "bob"], ALL].flatMap((voters) =>
      [undefined, "2026-12-24", "2026-12-28"].map((endDate) => ({ endDate, proposedDates: [slot("2027-01-05", voters)] })),
    );
    for (const one of states.flatMap((state) => [event(state), mine(state)])) {
      const found = [...getWaitingEvents([one], "me", TODAY), ...getVotingEvents([one], "me", TODAY)];
      expect(found, JSON.stringify(one)).toHaveLength(1);
    }
  });
});
