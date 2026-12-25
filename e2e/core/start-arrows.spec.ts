import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { readDocument, seedDashboard, type E2EUser } from "../support/helpers/emulator";
import { StartArrowsPage } from "../support/pages/StartArrows.page";

/** The Calendar and Splits side by side, the Spooler under the Calendar */
const seedThree = (user: E2EUser) =>
  seedDashboard(user, [
    { id: "calendar", phone: { x: 0, y: 0, w: 2, h: 2 }, desktop: { x: 0, y: 0, w: 3, h: 3 } },
    { id: "splits", phone: { x: 0, y: 2, w: 2, h: 2 }, desktop: { x: 3, y: 0, w: 3, h: 3 } },
    { id: "spooler", phone: { x: 0, y: 4, w: 2, h: 2 }, desktop: { x: 0, y: 3, w: 3, h: 3 } },
  ]);

test.describe("Start dashboard without dragging", () => {
  test("the keyboard alone moves, resizes, cancels and removes, and Done saves it", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedThree(user);
    const seeded = await readDocument(`dashboards/${user.uid}`);
    const arrows = new StartArrowsPage(page);
    const { start } = arrows;
    await start.goto();
    // Unlike a click, a key press does not wait until the dashboard is loaded
    await expect(start.editButton).toBeEnabled();
    await start.editButton.press("Enter");
    await start.corner("Calendar").waitFor();

    await arrows.tabTo("Calendar");
    await arrows.press("Enter", "ArrowRight", "ArrowRight", "ArrowRight");
    expect(await arrows.placeOf("Calendar")).toEqual([3, 0, 3, 3]);
    // The same swap as in a drag
    expect(await arrows.placeOf("Splits")).toEqual([0, 0, 3, 3]);
    expect(await arrows.hasFocus("Calendar")).toBe(true);
    // At the right edge it grows to the left, like from its left corner, and pushes Splits below the Spooler
    await arrows.press("Shift+ArrowRight", "Shift+ArrowDown");
    expect(await arrows.placeOf("Calendar")).toEqual([2, 0, 4, 4]);
    await arrows.press("Shift+ArrowLeft", "Shift+ArrowUp", "Enter");
    await expect(arrows.pad).toBeHidden();
    await expect(start.widget("Calendar")).toBeFocused();
    expect(await arrows.placeOf("Calendar")).toEqual([3, 0, 3, 3]);

    await arrows.press("Enter", "ArrowDown", "Escape");
    expect(await arrows.placeOf("Calendar")).toEqual([3, 0, 3, 3]);
    await expect(start.widget("Calendar")).toBeFocused();

    await arrows.tabTo("Spooler");
    await arrows.press("Delete");
    await expect(start.widget("Spooler")).toBeHidden();
    await expect(start.widget("Calendar")).toBeFocused();

    await start.done();
    await expect(start.editButton).toBeFocused();
    await expect.poll(() => readDocument(`dashboards/${user.uid}`)).not.toEqual(seeded);
    expect(await readDocument(`dashboards/${user.uid}`)).toMatchObject({
      arrangement: {
        widgets: [
          { id: "calendar", desktop: { x: 3, y: 0, w: 3, h: 3 } },
          { id: "splits", desktop: { x: 0, y: 0, w: 3, h: 3 } },
        ],
      },
    });
  });

  test("the page follows a widget moved out of sight", async ({ page }) => {
    await seedThree(await signInAsNewUser(page));
    await page.setViewportSize({ width: 1280, height: 600 });
    const arrows = new StartArrowsPage(page);
    const { start } = arrows;
    await start.goto();
    await start.editButton.click();
    await start.corner("Calendar").waitFor();

    await arrows.tabTo("Calendar");
    await arrows.press("Enter", ...Array<string>(7).fill("ArrowDown"));
    expect(await arrows.placeOf("Calendar")).toEqual([0, 7, 3, 3]);
    await expect(start.widget("Calendar")).toBeInViewport({ ratio: 1 });
    await arrows.press(...Array<string>(7).fill("ArrowUp"));
    await expect(start.widget("Calendar")).toBeInViewport({ ratio: 1 });
    // Not under the bar that sticks to the top
    await expect
      .poll(async () => {
        const [bar, widget] = [await start.editBar.boundingBox(), await start.widget("Calendar").boundingBox()];
        return (widget?.y ?? 0) - ((bar?.y ?? 0) + (bar?.height ?? 0));
      })
      .toBeGreaterThan(0);
  });
});
