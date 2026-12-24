import { expect, test } from "@playwright/test";
import { addDays, format } from "date-fns";
import { signInAsNewUser } from "../support/helpers/auth";
import { createUser, readDocument, seedEvent, seedSplitGroup, type E2EUser } from "../support/helpers/emulator";
import { SchedulerPage } from "../support/pages/Scheduler.page";
import { SplitGroupPage } from "../support/pages/SplitGroup.page";
import { StartPage } from "../support/pages/Start.page";

const LONG_NAME = "A bicycle trip around the whole of Lake Solina with the entire team in 2027";

/** Finalizes an event on the days `from`–`to`, counted from today. */
const seedDatedEvent = (user: E2EUser, name: string, from: number, to = from) => {
  const [start, end] = [from, to].map((days) => format(addDays(new Date(), days), "yyyy-MM-dd"));
  const slot = { start, end, color: "blue" } as const;
  return seedEvent(user, { participants: [user], name, proposedDates: [slot], winningSlot: slot });
};

test.describe("Start dashboard", () => {
  test("the Calendar shows the next events and opens the clicked one", async ({ page }) => {
    const user = await signInAsNewUser(page);
    // The nearest last, so the order comes from the dates
    await seedDatedEvent(user, "Concert", 40);
    await seedDatedEvent(user, "Skiing", 20, 22);
    const dinner = await seedDatedEvent(user, "Dinner", 9);
    await seedDatedEvent(user, "Board games", 5);
    await seedDatedEvent(user, LONG_NAME, -1, 2);
    await seedDatedEvent(user, "Last week", -7);
    const start = new StartPage(page);
    await start.goto();

    const rows = start.widgetRows("Calendar");
    await expect(rows).toHaveCount(4);
    await expect(rows.first()).toContainText(LONG_NAME);
    await expect(rows.first()).toContainText("Ongoing");
    await expect(rows.nth(1)).toContainText("in 5 days");
    await expect(start.allLink("Calendar")).toHaveText("All (5)");

    await rows.filter({ hasText: "Dinner" }).getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/planning/scheduling#${dinner.id}$`));
    await expect(new SchedulerPage(page).root).toContainText("Dinner");
  });

  test("Splits shows the totals and the split groups, the people once it is higher, and opens the clicked person's group", async ({ page }) => {
    const [user, friend] = [await signInAsNewUser(page), await createUser()];
    // `payer` paid `amount` for the other one
    const debt = (payer: E2EUser, amount: number) => {
      const debtor = payer === user ? friend : user;
      return { amount, currency: "EUR", date: "2026-06-01", paidBy: payer.uid, splits: [{ userId: debtor.uid, amount }] };
    };
    const members = [user, friend];
    await seedSplitGroup(members, { name: "Board games", defaultCurrency: "EUR", expenses: [debt(user, 2000)], settlements: [] });
    await seedSplitGroup(members, { name: "Nothing left", defaultCurrency: "EUR", expenses: [], settlements: [] });
    const trip = await seedSplitGroup(members, {
      name: "Mountain trip",
      defaultCurrency: "EUR",
      expenses: [debt(friend, 12000)],
      settlements: [
        { payerId: user.uid, receiverId: friend.uid, amount: 12000, currency: "EUR", date: "2026-06-02", status: "pending" },
      ],
    });
    const start = new StartPage(page);
    await start.goto();

    const splits = start.widget("Splits");
    await expect(splits.getByRole("group", { name: "You owe" })).toContainText("€120.00");
    await expect(splits.getByRole("group", { name: "You are owed" })).toContainText("€20.00");
    await expect(start.widgetRows("Splits")).toHaveText([/Mountain trip.*−€120\.00/, /Board games.*\+€20\.00/]);
    await expect(splits.getByText(friend.username)).toHaveCount(0);

    await start.editButton.click();
    await start.openWidgetMenu("Splits");
    await start.menuItem("One row higher").click();
    await start.closeMenu();
    await start.done();
    const person = splits.getByRole("link", { name: new RegExp(`${friend.username}.*You pay`) });
    await expect(person).toContainText("Waiting for confirmation");
    await person.click();
    await expect(page).toHaveURL(new RegExp(`/planning/splits#${trip.id}$`));
    await expect(new SplitGroupPage(page).heading("Mountain trip")).toBeVisible();
  });

  test("a narrow window takes the phone arrangement, where the clipped name has a tooltip, and a wide one the desktop's again", async ({
    page,
  }) => {
    const user = await signInAsNewUser(page);
    await seedDatedEvent(user, LONG_NAME, 3);
    await seedDatedEvent(user, "Dinner", 9);
    const start = new StartPage(page);
    await start.goto();
    await expect(start.widgetRows("Calendar")).toHaveCount(2);

    await page.setViewportSize({ width: 375, height: 800 });
    await expect(start.widgetRows("Calendar")).toHaveCount(1);
    await expect(start.allLink("Calendar")).toBeHidden();
    await start.widget("Calendar").getByText(LONG_NAME).hover();
    await expect(start.tooltip).toHaveText(LONG_NAME);

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(start.widgetRows("Calendar")).toHaveCount(2);
  });

  test("a widget resized from its menu keeps its size after a reload, on the edited grid only", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedDatedEvent(user, "Dinner", 9);
    const start = new StartPage(page);
    await start.goto();
    const calendar = start.widget("Calendar");
    const row = start.widgetRows("Calendar").getByRole("link");
    await expect(row).toBeVisible();
    const before = await calendar.boundingBox();

    await start.editButton.click();
    await start.openWidgetMenu("Calendar");
    await start.sizeOption("Large").click();
    await start.openWidgetMenu("Calendar");
    // Up to the limit of 8 rows, so that the page scrolls
    for (let rows = 4; rows <= 8; rows++) await start.menuItem("One row higher").click();
    await start.closeMenu();
    // The content is switched off and the bar stays at the top of the window
    await expect(row).toBeHidden();
    await start.scrollDown();
    await expect.poll(async () => (await start.editBar.boundingBox())?.y).toBe(0);

    await start.done();
    // Edit mode closes before the server has the arrangement, and a reload would drop it: the emulators' cache is in memory
    await expect.poll(() => readDocument(`dashboards/${user.uid}`)).toBeDefined();
    await page.reload();
    await expect(row).toBeVisible();
    const after = await calendar.boundingBox();
    expect(after?.width).toBeGreaterThan(before?.width ?? Infinity);
    expect(after?.height).toBeGreaterThan(2 * (before?.height ?? Infinity));

    // The phone arrangement is still the default: half of the width
    await page.setViewportSize({ width: 375, height: 800 });
    await expect.poll(async () => (await calendar.boundingBox())?.width).toBeLessThan(200);
  });

  test("a removed widget comes back with Undo", async ({ page }) => {
    await signInAsNewUser(page);
    const start = new StartPage(page);
    await start.goto();

    await start.editButton.click();
    await start.openWidgetMenu("Calendar");
    await start.menuItem("Remove from dashboard").click();
    await expect(start.removedToast("Calendar")).toBeVisible();
    await expect(start.widget("Calendar")).toBeHidden();

    await start.removedToast("Calendar").getByRole("button", { name: "Undo" }).click();
    await expect(start.widget("Calendar")).toBeVisible();
  });

  test("a widget that cannot be loaded says so, and loads after Try again or once the connection is back", async ({ page, context }) => {
    const user = await signInAsNewUser(page);
    await seedDatedEvent(user, "Dinner", 9);
    const start = new StartPage(page);
    const calendar = start.widget("Calendar");
    const widgetModule = /CalendarWidget\.tsx/;
    await page.route(widgetModule, (route) => route.abort());
    await start.goto();
    await expect(calendar).toContainText("Could not load");

    await context.setOffline(true);
    await expect(calendar).toContainText("Not available offline");
    await context.setOffline(false);
    await expect(calendar).toContainText("Could not load");

    await page.unroute(widgetModule);
    await start.retry("Calendar");
    await expect(start.widgetRows("Calendar")).toHaveText(/Dinner/);
  });
});
