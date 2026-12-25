import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { seedDashboard } from "../support/helpers/emulator";
import { expectNothingCutOff } from "../support/helpers/viewport";
import { StartArrowsPage } from "../support/pages/StartArrows.page";

test("Move with arrows moves a widget on a phone, also in its narrowest column", async ({ page }) => {
  const user = await signInAsNewUser(page);
  await seedDashboard(user, [
    { id: "calendar", phone: { x: 0, y: 0, w: 1, h: 2 }, desktop: { x: 0, y: 0, w: 3, h: 3 } },
    { id: "splits", phone: { x: 1, y: 0, w: 1, h: 2 }, desktop: { x: 3, y: 0, w: 3, h: 3 } },
  ]);
  // The narrowest phone with two columns: 134 px each
  await page.setViewportSize({ width: 300, height: 700 });
  const arrows = new StartArrowsPage(page);
  const { start } = arrows;
  await start.goto();
  await start.editButton.click();
  await start.corner("Calendar").waitFor();

  await arrows.open("Splits");
  await expectNothingCutOff(page);
  const frame = await start.widget("Splits").boundingBox();
  for (const name of ["Up", "Down", "Left", "Right", "Cancel moving"] as const) {
    const box = await arrows.button(name).boundingBox();
    if (!frame || !box) throw new Error("Not on the page");
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
    expect(box.y).toBeGreaterThanOrEqual(frame.y);
    expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height);
  }

  await arrows.move("Left");
  expect(await arrows.placeOf("Splits")).toEqual([0, 0, 1, 2]);
  expect(await arrows.placeOf("Calendar")).toEqual([1, 0, 1, 2]);
  await start.undo();
  await expect(start.undoButton).toBeDisabled();
});
