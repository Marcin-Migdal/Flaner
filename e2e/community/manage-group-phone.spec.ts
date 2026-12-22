import { expect, test } from "@playwright/test";
import { signIn } from "../support/helpers/auth";
import { createUser, seedGroup } from "../support/helpers/emulator";
import { GroupDetailsPage } from "../support/pages/GroupDetails.page";

// #378: a phone sheet with tabs keeps one height, so switching them does not make it jump

test("the manage group sheet keeps its height when the tab changes on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const owner = await createUser();
  const group = await seedGroup(owner, { type: "private", requiresApproval: false });
  await signIn(page, owner);
  const details = new GroupDetailsPage(page);
  await details.goto(group.id);
  await details.openManage();

  for (const tab of ["Group", "People", "Permissions"] as const) {
    await details.openManageTab(tab);
    // 70% of 844
    await expect.poll(async () => (await details.dialog.boundingBox())?.height).toBeCloseTo(590.8, 0);
  }
});
