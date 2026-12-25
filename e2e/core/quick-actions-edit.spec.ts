import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { readDocument, seedDashboard } from "../support/helpers/emulator";
import { expectNoHorizontalScroll, expectNothingCutOff } from "../support/helpers/viewport";
import { StartPage } from "../support/pages/Start.page";

test.describe("Choosing the quick actions of Start", () => {
  test("removes, adds and reorders actions by mouse and keyboard, and keeps them after a reload", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedDashboard(user, [], ["addEvent"]);
    const start = new StartPage(page);
    await start.goto();
    await start.editButton.click();

    await start.removeAction("Add an event");
    await expect(start.noActionsNote).toBeVisible();
    await start.addAction("Add a transaction");
    await start.addAction("Add an event");
    await expect(start.actionHandle("Add an event")).toBeFocused();
    await expect(start.editedActions).toHaveText(["Add a transaction", "Add an event"]);

    await start.actionHandle("Add an event").dragTo(start.actionHandle("Add a transaction"));
    await expect(start.editedActions).toHaveText(["Add an event", "Add a transaction"]);
    await start.actionHandle("Add an event").press("Enter");
    await page.getByRole("menuitem", { name: "Move later" }).press("Enter");
    await start.closeMenu();
    await expect(start.editedActions).toHaveText(["Add a transaction", "Add an event"]);

    await start.done();
    const quickActions = ["addTransaction", "addEvent"];
    // Edit mode closes before the server has the arrangement, and a reload would drop it
    await expect
      .poll(() => readDocument(`dashboards/${user.uid}`))
      .toMatchObject({ arrangement: { quickActions } });
    await page.reload();
    await start.editButton.click();
    await expect(start.editedActions).toHaveText(["Add a transaction", "Add an event"]);
  });

  test("the strip wraps on the narrowest screen that can be edited", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await seedDashboard(await signInAsNewUser(page), [], ["addEvent", "addTransaction"]);
    const start = new StartPage(page);
    await start.goto();
    await start.editButton.click();

    await expect(start.editedActions).toHaveText(["Add an event", "Add a transaction"]);
    await expectNoHorizontalScroll(page);
    await expectNothingCutOff(page);
  });
});
