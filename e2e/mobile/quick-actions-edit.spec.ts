import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { seedDashboard } from "../support/helpers/emulator";
import { useFinger } from "../support/helpers/touch";
import { StartPage } from "../support/pages/Start.page";

test("a quick action is reordered with a finger, from the menu of its handle and by dragging it", async ({ page }) => {
  await seedDashboard(await signInAsNewUser(page), [], ["addEvent", "addTransaction"]);
  const start = new StartPage(page);
  await start.goto();
  await start.editButton.click();
  await expect(start.editedActions).toHaveText(["Add an event", "Add a transaction"]);

  // The tap comes first: Chrome gives no click for one right after a drag as fast as the test's
  await start.actionHandle("Add an event").tap();
  await start.menuItem("Move later").tap();
  await start.closeMenu();
  await expect(start.editedActions).toHaveText(["Add a transaction", "Add an event"]);

  const [from, to] = [
    await start.actionHandle("Add an event").boundingBox(),
    await start.actionHandle("Add a transaction").boundingBox(),
  ];
  if (!from || !to) throw new Error("Not on the page");
  const finger = await useFinger(page);
  await finger.down(from.x + from.width / 2, from.y + from.height / 2);
  await finger.moveBy(to.x - from.x, to.y - from.y);
  await finger.up();
  await expect(start.editedActions).toHaveText(["Add an event", "Add a transaction"]);
});
