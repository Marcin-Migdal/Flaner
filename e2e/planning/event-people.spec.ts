import { expect, test } from "@playwright/test";
import type { SchedulerEvent } from "../../packages/planning/src/api/events/types";
import { signIn } from "../support/helpers/auth";
import {
  createUser,
  readDocument,
  readNotifications,
  seedEvent,
  seedFriendship,
  seedGroup,
  seedGroupMember,
} from "../support/helpers/emulator";
import { SchedulerPage } from "../support/pages/Scheduler.page";

// #368: "People and votes" — the organiser adds a friend and a group right away (and undoes an add); a participant only reads it

test("the organiser adds a friend and a group from the people panel, undoes one add, and the new person is invited", async ({ page }) => {
  // Four saves, each awaited in the stored event
  test.slow();
  const [organiser, friend, other, member] = await Promise.all([createUser(), createUser(), createUser(), createUser()]);
  await Promise.all([seedFriendship(organiser, friend), seedFriendship(organiser, other)]);
  const group = await seedGroup(organiser, { type: "private", requiresApproval: false, name: "E2E climbers" });
  await seedGroupMember(group, member);
  const day = new Date().toISOString().slice(0, 10);
  const event = await seedEvent(organiser, {
    participants: [organiser],
    proposedDates: [{ start: day, end: day, color: "blue" }],
  });
  const stored = () => readDocument(`events/${event.id}`);

  await signIn(page, organiser);
  const scheduler = new SchedulerPage(page);
  await scheduler.goto();
  await scheduler.openPeople();
  await scheduler.dialog.getByRole("button", { name: /^add people$/i }).click();

  await scheduler.dialog.getByRole("button", { name: `Add ${friend.username}` }).click();
  await expect.poll(stored).toMatchObject({ participants: [organiser.uid, friend.uid] } satisfies Partial<SchedulerEvent>);

  await scheduler.dialog.getByRole("button", { name: `Add ${other.username}` }).click();
  await expect.poll(stored).toMatchObject({ participants: [organiser.uid, friend.uid, other.uid] } satisfies Partial<SchedulerEvent>);
  await scheduler.dialog.getByRole("button", { name: `Undo adding ${other.username}` }).click();
  await expect.poll(stored).toMatchObject({ participants: [organiser.uid, friend.uid] } satisfies Partial<SchedulerEvent>);

  // The group adds only its member who is not in the event yet
  await scheduler.dialog.getByRole("button", { name: "Add E2E climbers" }).click();
  await expect
    .poll(stored)
    .toMatchObject({ participants: [organiser.uid, friend.uid, member.uid] } satisfies Partial<SchedulerEvent>);

  await expect
    .poll(async () => (await readNotifications(friend)).map(({ type }) => type))
    .toEqual(["event_invitation"]);

  await scheduler.dialog.getByRole("button", { name: /^done$/i }).click();
  await expect(scheduler.dialog.getByText(friend.username)).toBeVisible();
  await expect(scheduler.dialog.getByText(member.username)).toBeVisible();
});

test("a participant sees the people and votes without adding or removing anyone", async ({ page }) => {
  const [organiser, participant] = await Promise.all([createUser(), createUser()]);
  const day = new Date().toISOString().slice(0, 10);
  await seedEvent(organiser, {
    participants: [organiser, participant],
    proposedDates: [{ start: day, end: day, color: "blue" }],
  });

  await signIn(page, participant);
  const scheduler = new SchedulerPage(page);
  await scheduler.goto();
  await scheduler.openPeople();

  await expect(scheduler.dialog.getByText(organiser.username)).toBeVisible();
  await expect(scheduler.dialog.getByRole("button", { name: /^add people$/i })).toHaveCount(0);
  await expect(scheduler.dialog.getByRole("button", { name: /remove .* from the event/i })).toHaveCount(0);
});
