import { test, expect } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import type { UsernameReservation } from "../../packages/shared/src/api/users/types";
import type { UserProfile } from "../../packages/shared/src/types";
import { createUser, readDocument } from "../support/helpers/emulator";
import { SettingsPage } from "../support/pages/Settings.page";
import { LoginPage } from "../support/pages/LoginPage.page";

const PHOTO = "packages/core/public/flaner-icon-512.png";

test.describe("Settings Module E2E", () => {
  test("redirects unauthenticated user from /settings to /login", async ({ page }) => {
    const loginPage = new LoginPage(page);
    await page.goto("/settings");

    // Route guard must redirect to /login
    await expect(page).toHaveURL(/\/login/);
    await expect(loginPage.heading).toBeVisible();
    await expect(loginPage.googleButton).toBeVisible();
  });

  test.describe("Authenticated Settings Journeys", () => {
    test.beforeEach(async ({ page }) => {
      await signInAsNewUser(page, { username: "SettingsTester" });
    });

    test("shows the profile without the save bar until the name changes, and undoes the change", async ({ page }) => {
      const settings = new SettingsPage(page);
      await settings.goto();
      await expect(settings.usernameInput).toHaveValue("SettingsTester");
      await expect(settings.unsavedBar).toBeHidden();

      await settings.usernameInput.fill("NewSettingsName");
      await expect(settings.saveButton).toBeVisible();
      await settings.undoButton.click();

      await expect(settings.usernameInput).toHaveValue("SettingsTester");
      await expect(settings.unsavedBar).toBeHidden();
    });

    test("signs out from the account section", async ({ page }) => {
      const settings = new SettingsPage(page);
      await settings.goto();
      await settings.signOutButton.click();

      await expect(page).toHaveURL(/\/login/);
      await expect(new LoginPage(page).heading).toBeVisible();
    });

    test("puts a cropped photo into the row, undoes it, and refuses a file that is not an image", async ({ page }) => {
      const settings = new SettingsPage(page);
      await settings.goto();

      // The same file again after the undo: it must open the crop step again
      for (let round = 0; round < 2; round++) {
        await settings.choosePhoto(PHOTO);
        await settings.applyCrop();
        await expect(settings.photo).toBeVisible();
        await expect(settings.cropPhotoButton).toBeVisible();
        await expect(settings.removePhotoButton).toBeVisible();
        await settings.undoButton.click();
        await expect(settings.photo).toBeHidden();
      }

      await settings.choosePhoto({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("text") });
      await expect(settings.wrongFileError).toBeVisible();
      await expect(settings.unsavedBar).toBeHidden();
    });
  });

  test("applies and saves the theme and the language at once", async ({ page }) => {
    const user = await signInAsNewUser(page, { darkMode: true, language: "en" });
    const settings = new SettingsPage(page);
    await settings.goto();

    await settings.chooseTheme("light");
    await expect(settings.themeOption("light")).toBeChecked();
    await settings.chooseLanguage("pl");
    await expect(settings.heading).toHaveText("Ustawienia");
    await expect(settings.unsavedBar).toBeHidden();
    await expect
      .poll(() => readDocument(`users/${user.uid}`))
      .toMatchObject({ darkMode: false, language: "pl", username: user.username } satisfies Partial<UserProfile>);

    await page.reload();
    await expect(settings.heading).toHaveText("Ustawienia");
    await expect(settings.themeOption("light")).toBeChecked();
    await expect(settings.languageOption("pl")).toBeChecked();
  });

  // #84: the username change goes through the shared profile module (reserve new + release old in one batch)
  test.describe("Username change", () => {
    const uniqueName = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

    test("saves a new username and moves its reservation", async ({ page }) => {
      const user = await signInAsNewUser(page, { username: uniqueName("before") });
      const newName = uniqueName("After");
      const settings = new SettingsPage(page);
      await settings.goto();

      await settings.changeUsername(newName);
      await expect(settings.savedMessage).toBeVisible();

      await expect
        .poll(() => readDocument(`users/${user.uid}`))
        .toMatchObject({ username: newName, usernameLower: newName.toLowerCase() } satisfies Partial<UserProfile>);
      expect(await readDocument(`usernames/${newName.toLowerCase()}`)).toEqual({ uid: user.uid } satisfies UsernameReservation);
      // The old reservation is released
      expect(await readDocument(`usernames/${user.usernameLower}`)).toBeUndefined();

      await page.reload();
      await expect(settings.usernameInput).toHaveValue(newName);
    });

    test("rejects a username reserved by another user", async ({ page }) => {
      const other = await createUser({ username: uniqueName("Taken") });
      const user = await signInAsNewUser(page, { username: uniqueName("owner") });
      const settings = new SettingsPage(page);
      await settings.goto();

      await settings.changeUsername(other.username.toUpperCase());

      await expect(settings.usernameTakenError).toBeVisible();
      expect(await readDocument(`users/${user.uid}`)).toMatchObject({ username: user.username } satisfies Partial<UserProfile>);
    });
  });
});
