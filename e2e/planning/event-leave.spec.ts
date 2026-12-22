import { expect, test } from "@playwright/test";
import { signIn } from "../support/helpers/auth";
import { createUser, readDocument, seedEvent } from "../support/helpers/emulator";
import { SchedulerPage } from "../support/pages/Scheduler.page";

// #378: a participant leaves an event; their votes go with them, the creator no longer sees them

test("a participant leaves the event: it is gone for them, and they are gone for the creator", async ({ page, browser }) => {
  const [creator, participant] = await Promise.all([createUser(), createUser()]);
  const day = new Date().toISOString().slice(0, 10);
  const slotKey = `${day}_${day}`;
  const event = await seedEvent(creator, {
    participants: [creator, participant],
    proposedDates: [{ start: day, end: day, color: "blue" }],
    votes: { [creator.uid]: { [slotKey]: "yes" }, [participant.uid]: { [slotKey]: "no" } },
  });

  await signIn(page, participant);
  const scheduler = new SchedulerPage(page);
  await scheduler.goto();
  await expect(scheduler.root).toContainText(event.name);
  await scheduler.leave();

  await expect(scheduler.root).toHaveText(/no events found/i);
  await expect
    .poll(async () => {
      const stored = await readDocument(`events/${event.id}`);
      return { participants: stored?.participants, votes: stored?.votes };
    })
    .toEqual({ participants: [creator.uid], votes: { [creator.uid]: { [slotKey]: "yes" } } });

  const creatorPage = await browser.newPage();
  await signIn(creatorPage, creator);
  const creatorScheduler = new SchedulerPage(creatorPage);
  await creatorScheduler.goto();
  await expect(creatorPage.getByRole("button", { name: /\b1 person\b/i })).toBeVisible();
  await creatorScheduler.openPeople();
  await expect(creatorScheduler.personInPanel(participant.username)).toHaveCount(0);
  await creatorPage.close();
});
