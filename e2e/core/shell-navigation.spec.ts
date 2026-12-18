import { test, expect } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { seedBudget } from "../support/helpers/budget";
import type { E2EUser } from "../support/helpers/emulator";
import { AppShellPage } from "../support/pages/AppShell.page";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { LoginPage } from "../support/pages/LoginPage.page";

const BUDGET_PASSPHRASE = "purple tractor sings loudly";

test.describe("Core Host Shell & Navigation E2E", () => {
  let user: E2EUser;
  let shell: AppShellPage;

  test.beforeEach(async ({ page }) => {
    user = await signInAsNewUser(page, { username: "Tester User", darkMode: true });
    shell = new AppShellPage(page, user);
  });

  test("renders shell layout with authenticated user and sidebar navigation", async () => {
    await shell.goto("/");

    // Verify main shell container and branding
    await expect(shell.logo).toBeVisible();
    await expect(shell.navLink("Home")).toBeVisible();

    // Verify user profile button renders in sidebar footer
    await expect(shell.userMenuButton).toBeVisible();
    await expect(shell.userMenuButton).toContainText("Tester User");
  });

  test("toggles theme dynamically across document", async () => {
    await shell.goto("/");

    // Default mock is dark mode: verify dark class on html
    const html = shell.documentRoot;
    await expect(html).toHaveClass(/dark/);

    // Switch to light theme
    await shell.switchTheme("light");
    await expect(html).not.toHaveClass(/dark/);

    // Switch back to dark theme
    await shell.switchTheme("dark");
    await expect(html).toHaveClass(/dark/);
  });

  test("signs out user cleanly and redirects to login", async ({ page }) => {
    await shell.goto("/");

    // Trigger Sign Out
    await shell.signOut();

    // Must redirect to /login and show authentication form
    await expect(page).toHaveURL(/\/login/);
    await expect(new LoginPage(page).heading).toBeVisible();
  });

  test("reaches a Budget view from the sidebar and keeps its tab on refresh", async ({ page }) => {
    // Each unlock runs 600,000 PBKDF2 rounds in the browser
    test.slow();
    const budgetGate = new BudgetGatePage(page);
    await seedBudget(user, { passphrase: BUDGET_PASSPHRASE, accountName: "Cash" });
    await shell.goto("/");

    // Sections start unfolded; the Budget's own pages show only inside the Budget
    await expect(shell.navSection("Planning")).toHaveAttribute("aria-expanded", "true");
    await expect(shell.navLink("Transactions")).toHaveCount(0);
    await shell.navLink("Budget").click();

    // A locked budget asks for the passphrase first; /planning/budget opens the summary
    await budgetGate.unlock(BUDGET_PASSPHRASE, { remember: false });
    await expect(page).toHaveURL(/\/planning\/budget\/summary$/);

    // Only the current page is highlighted
    await shell.navLink("Transactions").click();
    await expect(page).toHaveURL(/\/planning\/budget\/transactions$/);
    await expect(shell.navLink("Transactions")).toHaveAttribute("data-active", "true");
    await expect(shell.navLink("Budget")).toHaveAttribute("data-active", "false");

    // The tab lives in the URL hash and survives a refresh
    await page.getByRole("tab", { name: "Recurring" }).click();
    await expect(page).toHaveURL(/#recurring$/);
    await page.reload();
    await budgetGate.unlock(BUDGET_PASSPHRASE);
    await expect(page.getByRole("tab", { name: "Recurring" })).toHaveAttribute("aria-selected", "true");
  });

  test("keeps a folded section folded after a reload; a section address lands on Start", async ({ page }) => {
    await shell.goto("/");
    await shell.navSection("Tools").click();
    await expect(shell.navSection("Tools")).toHaveAttribute("aria-expanded", "false");
    await expect(shell.navLink("Spooler")).toHaveCount(0);

    // Saved on the profile: the same on every device and after signing in again
    await expect(async () => {
      await page.reload();
      await expect(shell.navSection("Tools")).toHaveAttribute("aria-expanded", "false", { timeout: 2_000 });
    }).toPass();

    // The client-side redirect aborts goto before "load" (#106)
    await page.goto("/tools", { waitUntil: "commit" });
    await expect(page).toHaveURL(/\/$/);
  });

  test("redirects unknown routes to home", async ({ page }) => {
    // The client-side redirect starts a new navigation before "load", which aborts goto (#106)
    await page.goto("/unknown-non-existing-route-404", { waitUntil: "commit" });

    // Catch-all route in router redirects to /
    await expect(page).toHaveURL(/\/$/);
  });
});
