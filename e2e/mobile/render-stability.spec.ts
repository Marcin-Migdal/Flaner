import { test, expect } from "@playwright/test";
import { expectNoHorizontalScroll, expectNothingCutOff } from "../support/helpers/viewport";
import { signIn, signInAsNewUser } from "../support/helpers/auth";
import { createUser, seedCalendarOnly, seedFriendRequest, type E2EUser } from "../support/helpers/emulator";
import { AppShellPage } from "../support/pages/AppShell.page";
import { LoginPage } from "../support/pages/LoginPage.page";
import { SettingsPage } from "../support/pages/Settings.page";
import { StartPage } from "../support/pages/Start.page";

test.describe("Mobile Render Stability", () => {
  test("main landing and navigation have no horizontal overflow on mobile viewport", async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();

    // Verify absence of horizontal scrolling bug on mobile
    await expectNoHorizontalScroll(page);

    // Verify heading is visible and body takes up mobile width
    await expect(loginPage.heading).toBeVisible();
    const bodyWidth = await page.evaluate(() => document.body.clientWidth);
    expect(bodyWidth).toBeGreaterThan(0);
  });

  test("sign-up expanded form maintains zero horizontal scroll on mobile", async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();

    // Toggle to Sign Up mode
    await loginPage.toggleAuthMode();
    await expect(loginPage.usernameInput).toBeVisible();

    // Verify no horizontal overflow in expanded form
    await expectNoHorizontalScroll(page);
  });

  test("redirects from protected routes maintain responsive viewport stability", async ({ page }) => {
    const routesToTest = ["/community", "/planning", "/settings", "/shopping", "/tools"];

    for (const route of routesToTest) {
      await page.goto(route);

      await expect(page).toHaveURL(/\/login/);
      await expectNoHorizontalScroll(page);
    }
  });

  test.describe("Authenticated Mobile Journeys & Drawers", () => {
    let user: E2EUser;
    let shell: AppShellPage;

    test.beforeEach(async ({ page }) => {
      user = await signInAsNewUser(page, { username: "Mobile Tester" });
      shell = new AppShellPage(page, user);
    });

    test("authenticated views maintain zero horizontal scroll on mobile viewport", async ({ page }) => {
      const authenticatedRoutes = [
        "/",
        "/community/groups",
        "/planning/splits",
        "/planning/scheduling",
        "/tools/spooler",
        "/settings",
      ];

      for (const route of authenticatedRoutes) {
        await page.goto(route);

        await expectNoHorizontalScroll(page);
      }
    });

    test("the edit mode of Start fits a phone, with its bar under the shell's header (#414)", async ({ page }) => {
      const start = new StartPage(page);
      await start.goto();
      await start.editButton.click();
      await start.openWidgetMenu("Calendar");
      await start.sizeOption("Large").click();
      await start.openWidgetMenu("Calendar");
      // Up to the limit of 6 rows, so that the page scrolls
      for (let rows = 3; rows <= 6; rows++) await start.menuItem("One row higher").click();
      await expectNoHorizontalScroll(page);
      await start.closeMenu();
      await page.setViewportSize({ width: 375, height: 500 });
      await start.scrollDown();

      await expectNoHorizontalScroll(page);
      const header = await shell.header.boundingBox();
      expect((await start.editBar.boundingBox())?.y).toBe(header?.height);
    });

    test("widgets are added from a sheet at the bottom of a phone, also on an empty dashboard (#416)", async ({ page }) => {
      await seedCalendarOnly(user);
      const start = new StartPage(page);
      await start.goto();
      await start.editButton.click();
      await expectNothingCutOff(page);
      await start.openWidgetMenu("Calendar");
      await start.menuItem("Remove from dashboard").click();
      await expect(start.emptyDashboard).toBeVisible();
      await expectNothingCutOff(page);

      await start.openAddWidget();
      const { height } = page.viewportSize() ?? { height: 0 };
      await expect
        .poll(async () => {
          const sheet = await start.addWidgetWindow.boundingBox();
          return sheet && [sheet.x, Math.round(sheet.y + sheet.height)];
        })
        .toEqual([0, height]);
      await start.pickWidget("Calendar");
      await expect(start.widget("Calendar")).toBeInViewport({ ratio: 1 });
    });

    test("mobile header renders hamburger trigger and toggles mobile drawer cleanly", async ({ page }) => {
      await shell.goto("/");

      await expect(shell.header).toBeVisible();

      // Mobile trigger button
      await expect(shell.sidebarTrigger).toBeVisible();

      // Open mobile drawer
      await shell.sidebarTrigger.click();

      // Verify no horizontal overflow when drawer is open
      await expectNoHorizontalScroll(page);
    });
  });

  test("a friend request in the invitations panel keeps the sender's name visible at 375px (#106)", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    const [receiver, sender] = await Promise.all([createUser(), createUser({ username: "Somebody Long" })]);
    await seedFriendRequest(sender, receiver);
    await signIn(page, receiver);

    await page.goto("/community/friends");
    await page.getByRole("button", { name: /^invitations$/i }).click();
    const panel = page.getByRole("dialog");

    await expect(panel.getByText(sender.username, { exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: `Decline: ${sender.username}` })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test("settings with a long name and the save bar fit at 375px (#371)", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await signInAsNewUser(page, { username: `aleksandra.wisniewska-kowalczyk-${Date.now()}`, language: "pl" });
    const settings = new SettingsPage(page);
    await settings.goto();

    await settings.usernameInput.fill("ola");
    // On screen without scrolling to the end of the page
    await expect(settings.saveButton).toBeInViewport();
    await expectNothingCutOff(page);
    await expectNoHorizontalScroll(page);

    // The bar does not cover the last panel
    await settings.signOutButton.click();
    await expect(settings.leaveDialog).toBeVisible();
  });
});
