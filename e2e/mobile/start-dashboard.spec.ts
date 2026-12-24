import { expect, test, type Page } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { StartPage } from "../support/pages/Start.page";

/** A real finger through the DevTools protocol: Playwright's own touchscreen can only tap. */
const useFinger = async (page: Page) => {
  const session = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  let at = { x: 0, y: 0 };
  return {
    down: async (x: number, y: number) => {
      at = { x, y };
      await send("touchStart", [at]);
    },
    moveBy: async (x: number, y: number) => {
      const from = at;
      for (let step = 1; step <= 10; step++) {
        at = { x: from.x + (x * step) / 10, y: from.y + (y * step) / 10 };
        await send("touchMove", [at]);
      }
    },
    up: () => send("touchEnd", []),
  };
};

test.describe("Start dashboard with a finger", () => {
  test("holding a widget opens edit mode and moves it in one gesture, a swipe scrolls the page", async ({ page }) => {
    await signInAsNewUser(page);
    const start = new StartPage(page);
    await start.goto();
    const calendar = start.widget("Calendar");
    // The middle, because the held widget is a little larger
    const middle = async () => {
      const box = await calendar.boundingBox();
      if (!box) throw new Error("No Calendar");
      return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width };
    };
    /** Resolves when the widget stands that far from where it was at the start */
    const expectMovedBy = (x: number, y: number) =>
      expect
        .poll(async () => {
          const now = await middle();
          return Math.max(Math.abs(now.x - before.x - x), Math.abs(now.y - before.y - y));
        })
        .toBeLessThan(2);
    await expect(calendar).toContainText("No events with a date");
    const before = await middle();
    const finger = await useFinger(page);

    // By the title, a link: edit mode takes it out of the page during the touch
    const title = await calendar.getByRole("link", { name: "Calendar" }).boundingBox();
    if (!title) throw new Error("No title");
    await finger.down(title.x + 20, title.y + title.height / 2);
    await expect(start.editBar).toBeVisible();
    await start.corner("Calendar").waitFor();
    // Still under the finger, though the top of the page has changed
    await expectMovedBy(0, 0);
    await finger.moveBy(150, 30);
    await expectMovedBy(150, 30);
    await finger.up();
    // It lands in the right column; the gap is 12 px
    await expectMovedBy(before.width + 12, 0);
    await expect(start.undoButton).toBeEnabled();

    // A lower window, so that there is something to scroll
    await page.setViewportSize({ width: 412, height: 560 });
    const scrollTop = () => page.evaluate(() => window.scrollY);
    const landed = await middle();
    await finger.down(landed.x, 520);
    await finger.moveBy(0, -120);
    await finger.up();
    await expect.poll(scrollTop).toBeGreaterThan(20);
    // The whole gesture was one step, and the swipe none
    await start.undoButton.click();
    await expect(start.undoButton).toBeDisabled();
  });

  test("a widget held near the bottom edge scrolls the page and stays under the finger", async ({ page }) => {
    await signInAsNewUser(page);
    await page.setViewportSize({ width: 412, height: 600 });
    const start = new StartPage(page);
    await start.goto();
    const calendar = start.widget("Calendar");
    await expect(calendar).toContainText("No events with a date");
    const box = await calendar.boundingBox();
    if (!box) throw new Error("No Calendar");
    const finger = await useFinger(page);

    await finger.down(box.x + 60, 500);
    await start.corner("Calendar").waitFor();
    // To the other column too: alone on the dashboard it cannot go lower
    await finger.moveBy(150, 90);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(60);
    // The page goes on moving under the finger, the widget does not
    await expect.poll(async () => Math.abs(((await calendar.boundingBox())?.y ?? 0) - box.y - 90)).toBeLessThan(8);
    await finger.up();
    await expect(start.undoButton).toBeEnabled();
  });
});
