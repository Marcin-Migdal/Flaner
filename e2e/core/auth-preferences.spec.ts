import { expect, test } from "@playwright/test";
import { createUser } from "../support/helpers/emulator";
import { LoginPage } from "../support/pages/LoginPage.page";

// #366: before sign-in the page follows the device's theme and language; the switches at the top change both,
// and the user's own saved preference wins after sign-in

test.describe("Sign-in page preferences", () => {
  test.describe("on a Polish device in dark mode", () => {
    test.use({ locale: "pl-PL", colorScheme: "dark" });

    test("follows the device theme and language", async ({ page }) => {
      const login = new LoginPage(page);
      await login.goto();

      await expect(page.getByRole("heading", { level: 1, name: "Zaloguj się" })).toBeVisible();
      await expect(page.locator("html")).toHaveClass(/dark/);
    });
  });

  test("the switches change the page, and the saved preference wins after sign-in", async ({ page }) => {
    const user = await createUser({ darkMode: false, language: "en" });
    const login = new LoginPage(page);
    await login.goto();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    await login.languageSwitch.click();
    await login.themeSwitch.click();
    await expect(page.getByRole("heading", { level: 1, name: "Zaloguj się" })).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await login.fillCredentials(user.email, user.password);
    await login.submit();
    await expect(page).not.toHaveURL(/\/login/);

    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await expect(page.getByRole("button", { name: /^notifications/i })).toBeVisible();
  });

  test.describe("on a small phone", () => {
    test.use({ viewport: { width: 390, height: 667 } });

    test("sign-up shows every error under its field and nothing is cut off", async ({ page }) => {
      const login = new LoginPage(page);
      await login.goto();
      await login.toggleAuthMode();

      await login.fillSignUpCredentials("marta@example", "1234", "ab");
      await login.submit();

      await expect(login.usernameFieldError).toBeVisible();
      await expect(login.emailFieldError).toBeVisible();
      await expect(login.passwordFieldError).toBeVisible();
      await login.submitButton.scrollIntoViewIfNeeded();
      await expect(login.submitButton).toBeInViewport();
      const overflowsSideways = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflowsSideways).toBe(false);
    });
  });
});
