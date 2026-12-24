import { expect, test } from "@playwright/test";
import { addDays, format } from "date-fns";
import { signInAsNewUser } from "../support/helpers/auth";
import { seedEvent, type E2EUser } from "../support/helpers/emulator";
import { SchedulerPage } from "../support/pages/Scheduler.page";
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
    await page.keyboard.press("Escape");
    // The content is switched off and the bar stays at the top of the window
    await expect(row).toBeHidden();
    await expect(async () => {
      // The open menu locks the scroll until it has closed
      await page.mouse.wheel(0, 2000);
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    }).toPass();
    await expect.poll(async () => (await start.editBar.boundingBox())?.y).toBe(0);

    await start.editBar.getByRole("button", { name: "Done" }).click();
    await expect(start.heading).toBeVisible();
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
    await expect(page.getByText("Removed: Calendar")).toBeVisible();
    await expect(start.widget("Calendar")).toBeHidden();

    await page.getByRole("listitem").filter({ hasText: "Removed: Calendar" }).getByRole("button", { name: "Undo" }).click();
    await expect(start.widget("Calendar")).toBeVisible();
  });
});
