import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { readDocument, seedCalendarOnly, seedDashboard, type E2EUser } from "../support/helpers/emulator";
import { AppShellPage } from "../support/pages/AppShell.page";
import { SettingsPage } from "../support/pages/Settings.page";
import { StartPage } from "../support/pages/Start.page";

/** The Calendar alone, `w` of 6 columns wide on a desktop, as saved on another device. */
const saveElsewhere = (user: E2EUser, w: number) =>
  seedDashboard(user, [{ id: "calendar", phone: { x: 0, y: 0, w: 1, h: 2 }, desktop: { x: 0, y: 0, w, h: 3 } }]);

test.describe("Saving the Start dashboard", () => {
  test("a change from another device shows at once, but only after editing", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await saveElsewhere(user, 3);
    const start = new StartPage(page);
    await start.goto();
    await expect(start.widget("Calendar")).toBeVisible();
    const medium = await start.widthOf("Calendar");

    await saveElsewhere(user, 4);
    await expect.poll(() => start.widthOf("Calendar")).toBeGreaterThan(medium);
    const large = await start.widthOf("Calendar");

    await start.editButton.click();
    await saveElsewhere(user, 2);
    await start.resizeWidget("Calendar", "Medium");
    await expect.poll(() => start.widthOf("Calendar")).toBeCloseTo(medium, 0);
    await start.undo();
    await expect.poll(() => start.widthOf("Calendar")).toBeCloseTo(large, 0);
    await start.cancel();
    await expect.poll(() => start.widthOf("Calendar")).toBeLessThan(medium);
  });

  test("an arrangement edited offline shows at once and is sent when the connection is back", async ({ page, context }) => {
    const user = await signInAsNewUser(page);
    await seedCalendarOnly(user);
    const seeded = await readDocument(`dashboards/${user.uid}`);
    const start = new StartPage(page);
    await start.goto();
    await expect(start.widget("Calendar")).toBeVisible();
    const medium = await start.widthOf("Calendar");

    await context.setOffline(true);
    await start.editButton.click();
    await start.resizeWidget("Calendar", "Small");
    await start.done();
    await expect.poll(() => start.widthOf("Calendar")).toBeLessThan(medium);
    expect(await readDocument(`dashboards/${user.uid}`)).toEqual(seeded);

    await context.setOffline(false);
    await expect
      .poll(() => readDocument(`dashboards/${user.uid}`), { timeout: 30_000 })
      .toMatchObject({ arrangement: { widgets: [{ id: "calendar", desktop: { w: 2 } }] } });
    await expect.poll(() => start.widthOf("Calendar")).toBeLessThan(medium);
  });

  test("a rejected save brings the previous arrangement back and offers to try again", async ({ page }) => {
    const user = await signInAsNewUser(page);
    // More quick actions than the rules let a user save
    const tooMany = Array.from({ length: 51 }, (_, index) => `action-${index}`);
    await seedDashboard(user, [{ id: "calendar", phone: { x: 0, y: 0, w: 1, h: 2 }, desktop: { x: 0, y: 0, w: 3, h: 3 } }], tooMany);
    const start = new StartPage(page);
    await start.goto();
    await expect(start.widget("Calendar")).toBeVisible();
    const medium = await start.widthOf("Calendar");

    await start.editButton.click();
    await start.resizeWidget("Calendar", "Large");
    await start.done();

    const { toasts } = new AppShellPage(page, user);
    await expect(toasts).toHaveCount(1);
    await expect(toasts).toContainText("Could not save your dashboard");
    await expect(toasts).toContainText("Try again");
    await expect.poll(() => start.widthOf("Calendar")).toBeCloseTo(medium, 0);
  });

  test("leaving with unsaved changes asks first", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedCalendarOnly(user);
    const settings = new SettingsPage(page);
    await settings.goto();
    // With a click, so that Back stays in the app
    await new AppShellPage(page, user).logo.click();
    const start = new StartPage(page);
    await start.editButton.click();
    await start.resizeWidget("Calendar", "Large");

    await page.goBack();
    await start.answerLeaving("Stay on Page");
    await expect(start.editBar).toBeVisible();

    await page.goBack();
    await start.answerLeaving("Discard Changes");
    await expect(settings.heading).toBeVisible();
  });
});
