import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { seedCalendarOnly } from "../support/helpers/emulator";
import { useFinger } from "../support/helpers/touch";
import { StartPage } from "../support/pages/Start.page";

test.describe("Start dashboard with a finger", () => {
  test("holding a widget opens edit mode and moves it in one gesture, a swipe scrolls the page", async ({ page }) => {
    await seedCalendarOnly(await signInAsNewUser(page));
    const start = new StartPage(page);
    await start.goto();
    const calendar = start.widget("Calendar");
    const middle = () => start.middleOf("Calendar");
    /** Resolves when the widget stands that far from where it was at the start */
    const expectMovedBy = (x: number, y: number) =>
      expect
        .poll(async () => {
          const now = await middle();
          return Math.max(Math.abs(now.x - before.x - x), Math.abs(now.y - before.y - y));
        })
        .toBeLessThan(2);
    await expect(calendar).toContainText("You have no events yet");
    const before = await middle();
    const finger = await useFinger(page);

    // By the title, a link: edit mode takes it out of the page during the touch
    const title = await start.titleOf("Calendar");
    await finger.down(title.x, title.y);
    await expect(start.editBar).toBeVisible();
    await start.corner("Calendar").waitFor();
    // Still under the finger, though the top of the page has changed
    await expectMovedBy(0, 0);
    await finger.moveBy(150, 30);
    await expectMovedBy(150, 30);
    await finger.up();
    // It lands in the right column (the gap is 12 px); the page closes up under the edit bar
    await expect.poll(async () => Math.round((await middle()).x - before.x)).toBe(Math.round(before.width + 12));
    await expect(start.undoButton).toBeEnabled();

    // A lower window, so that there is something to scroll
    await page.setViewportSize({ width: 412, height: 560 });
    const landed = await middle();
    await finger.down(landed.x, 520);
    await finger.moveBy(0, -120);
    await finger.up();
    await expect.poll(() => start.scrollTop()).toBeGreaterThan(20);
    // The whole gesture was one step, and the swipe none
    await start.undoButton.click();
    await expect(start.undoButton).toBeDisabled();
  });

  test("a widget held near the bottom edge scrolls the page and stays under the finger", async ({ page }) => {
    await seedCalendarOnly(await signInAsNewUser(page));
    await page.setViewportSize({ width: 412, height: 600 });
    const start = new StartPage(page);
    await start.goto();
    const calendar = start.widget("Calendar");
    await expect(calendar).toContainText("You have no events yet");
    const before = await start.middleOf("Calendar");
    const finger = await useFinger(page);

    await finger.down(before.x, 500);
    await start.corner("Calendar").waitFor();
    // To the other column too: alone on the dashboard it cannot go lower
    await finger.moveBy(150, 90);
    await expect.poll(() => start.scrollTop()).toBeGreaterThan(60);
    // The page goes on moving under the finger, the widget does not
    await expect.poll(async () => Math.abs((await start.middleOf("Calendar")).y - before.y - 90)).toBeLessThan(8);
    await finger.up();
    await expect(start.undoButton).toBeEnabled();
  });
});
