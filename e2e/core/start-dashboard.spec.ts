import { expect, test } from "@playwright/test";
import { addDays, addMonths, differenceInCalendarDays, format, startOfMonth } from "date-fns";
import { signInAsNewUser } from "../support/helpers/auth";
import { createUser, readDocument, seedCalendarOnly, seedDashboard, seedEvent, seedSplitGroup, seedSpool, type E2EUser } from "../support/helpers/emulator";
import { expectNothingCutOff } from "../support/helpers/viewport";
import { SchedulerPage } from "../support/pages/Scheduler.page";
import { SplitGroupPage } from "../support/pages/SplitGroup.page";
import { StartPage } from "../support/pages/Start.page";
import { ToolsPage } from "../support/pages/Tools.page";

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

    const person = start.splitsPerson(friend.username, "You pay");
    await expect(start.splitsTotal("You owe")).toContainText("€120.00");
    await expect(start.splitsTotal("You are owed")).toContainText("€20.00");
    await expect(start.widgetRows("Splits")).toHaveText([/Mountain trip.*−€120\.00/, /Board games.*\+€20\.00/]);
    await expect(person).toHaveCount(0);

    await start.editButton.click();
    await start.openWidgetMenu("Splits");
    await start.menuItem("One row higher").click();
    await start.closeMenu();
    await start.done();
    await expect(person).toContainText("You pay €120.00");
    await expect(person).toContainText("Waiting for confirmation");
    await person.click();
    await expect(page).toHaveURL(new RegExp(`/planning/splits#${trip.id}$`));
    await expect(new SplitGroupPage(page).heading("Mountain trip")).toBeVisible();
  });

  test("the Spooler shows the spools from the least left, marks those running low and opens the app", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedDashboard(user, [{ id: "spooler", phone: { x: 0, y: 0, w: 1, h: 2 }, desktop: { x: 0, y: 0, w: 3, h: 2 } }]);
    await seedSpool(user, { name: "Grey", currentWeight: 200 });
    await seedSpool(user, { name: "White", currentWeight: 86 });
    await seedSpool(user, { name: "Red", currentWeight: 965 });
    const start = new StartPage(page);
    await start.goto();

    const rows = start.widgetRows("Spooler");
    await expect(rows).toHaveText([/^WhiteRunning low86 gRecord Print$/, /^Grey200 gRecord Print$/]);
    await expect(start.allLink("Spooler")).toHaveText("All (3)");

    await page.setViewportSize({ width: 375, height: 800 });
    await expect(rows).toHaveText([/^1 spool running lowWhite86 g/]);

    await rows.getByRole("link").click();
    await expect(page).toHaveURL(/\/tools\/spooler$/);
    await expect(new ToolsPage(page).spoolCard("White")).toBeVisible();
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

  test("the large Calendar marks the days of events in a small month and lists the events the user has voted on", async ({ page }) => {
    const user = await signInAsNewUser(page);
    // In one month, whatever today is
    const month = startOfMonth(addMonths(new Date(), 1));
    const daysTo = (day: number) => differenceInCalendarDays(addDays(month, day - 1), new Date());
    const dinner = await seedDatedEvent(user, "Dinner", daysTo(5));
    await seedDatedEvent(user, "Skiing", daysTo(12), daysTo(14));
    const concert = await seedDatedEvent(user, "Concert", daysTo(14));
    const friend = await createUser();
    const day = format(addDays(month, 19), "yyyy-MM-dd");
    const open = { participants: [user, friend], proposedDates: [{ start: day, end: day, color: "blue" as const }] };
    await seedEvent(user, { ...open, name: "Trip", votes: { [user.uid]: { [`${day}_${day}`]: "yes" } } });
    await seedEvent(user, { ...open, name: "Not voted on" });
    await seedDashboard(user, [{ id: "calendar", phone: { x: 0, y: 0, w: 2, h: 6 }, desktop: { x: 0, y: 0, w: 4, h: 5 } }]);
    const start = new StartPage(page);
    await start.goto();

    await expect(start.calendarVotes).toHaveText([/Trip.*1 of 2 voted/]);
    await expect(start.calendarDay(5)).toHaveAttribute("href", `/planning/scheduling#${dinner.id}`);
    await start.calendarDay(14).click();
    await expect(start.calendarDayEvents).toHaveText([/Skiing/, /Concert/]);

    // On a phone the month stands under the events
    await page.setViewportSize({ width: 375, height: 800 });
    await expect(start.calendarVotes).toHaveCount(1);
    await expectNothingCutOff(page);
    await start.calendarDay(14).click();
    await start.calendarDayEvents.filter({ hasText: "Concert" }).click();
    await expect(page).toHaveURL(new RegExp(`/planning/scheduling#${concert.id}$`));
  });

  test("a user without events adds the first one from the Calendar", async ({ page }) => {
    await signInAsNewUser(page);
    const start = new StartPage(page);
    await start.goto();

    await start.widget("Calendar").getByRole("button", { name: "Add an event" }).click();
    await start.createEvent("Dinner at Anna's");

    await expect(start.eventForm).toBeHidden();
    await expect(start.widget("Calendar")).toContainText("No events with a date");
  });

  test("a widget moved and stretched with the mouse stays there after a reload", async ({ page }) => {
    // High enough for the corner to stay away from the bottom edge, where the page would scroll
    await page.setViewportSize({ width: 1280, height: 900 });
    const user = await signInAsNewUser(page);
    await seedDatedEvent(user, "Dinner", 9);
    const libraryRequests: string[] = [];
    page.on("request", (request) => request.url().includes("react-grid-layout") && libraryRequests.push(request.url()));
    const start = new StartPage(page);
    await start.goto();
    const calendar = start.widget("Calendar");
    await expect(start.widgetRows("Calendar")).toHaveText(/Dinner/);
    const before = await calendar.boundingBox();
    expect(libraryRequests).toEqual([]);

    await start.editButton.click();
    await start.dragWidget("Calendar", -3, 1);
    await start.stretchWidget("Calendar", 1, 1);
    // Two steps: the stretching is taken back and done again
    await start.undoButton.click();
    await start.stretchWidget("Calendar", 1, 2);
    await start.done();
    await expect.poll(() => readDocument(`dashboards/${user.uid}`)).toBeDefined();
    await page.reload();

    await expect(start.widgetRows("Calendar")).toHaveText(/Dinner/);
    const after = await calendar.boundingBox();
    if (!before || !after) throw new Error("No Calendar");
    // From the right half to the left edge, one row (80 + 16 px) lower; from 3 to 4 columns and from 3 to 5 rows
    expect(after.x).toBeLessThan(before.x - before.width);
    expect(after.y - before.y).toBeCloseTo(96, 0);
    expect(after.width / before.width).toBeCloseTo(4 / 3, 1);
    expect(after.height - before.height).toBeCloseTo(192, 0);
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

  test("an emptied dashboard stays empty, and a widget added to it is there after a reload", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedDatedEvent(user, "Dinner", 9);
    await seedCalendarOnly(user);
    const seeded = await readDocument(`dashboards/${user.uid}`);
    const start = new StartPage(page);
    await start.goto();

    await start.editButton.click();
    await start.openAddWidget();
    await expect(start.addWidgetWindow).not.toContainText("Calendar");
    await start.closeAddWidget();
    await start.openWidgetMenu("Calendar");
    await start.menuItem("Remove from dashboard").click();
    await start.done();
    // Edit mode closes before the server has the arrangement, and a reload would drop it
    await expect.poll(() => readDocument(`dashboards/${user.uid}`)).not.toEqual(seeded);
    const emptied = await readDocument(`dashboards/${user.uid}`);
    await page.reload();
    await expect(start.emptyDashboard).toBeVisible();
    await expect(start.widget("Calendar")).toBeHidden();

    await start.addFirstWidgetButton.click();
    await start.pickWidget("Calendar");
    await expect(start.widget("Calendar")).toBeFocused();
    await expect(start.widget("Calendar")).toBeInViewport({ ratio: 1 });
    await start.done();
    await expect.poll(() => readDocument(`dashboards/${user.uid}`)).not.toEqual(emptied);
    await page.reload();
    await expect(start.widgetRows("Calendar")).toHaveText(/Dinner/);
    // At the left edge now; the default has it on the right
    const added = await start.widget("Calendar").boundingBox();

    await start.editButton.click();
    await start.restoreDefaultButton.click();
    await expect.poll(async () => (await start.widget("Calendar").boundingBox())?.x).toBeGreaterThan(added?.x ?? Infinity);
    await start.undo();
    await expect.poll(async () => (await start.widget("Calendar").boundingBox())?.x).toBe(added?.x);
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
