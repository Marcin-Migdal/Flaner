import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { seedBudget } from "../support/helpers/budget";
import { AppShellPage } from "../support/pages/AppShell.page";
import { LoginPage } from "../support/pages/LoginPage.page";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetSettingsPage } from "../support/pages/BudgetSettings.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";

const PASSPHRASE = "purple tractor sings loudly";
const NEW_PASSPHRASE = "green kettle hums softly";

test.describe("Budget lock and unlock", () => {
  // Every unlock / passphrase change runs 600,000 PBKDF2 rounds in the browser
  test.slow();

  // #310: remembering is opt-in, so a shared computer never keeps the budget open by accident
  test("Remember this device is unticked by default, with the passphrase and with the recovery key", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const gate = new BudgetGatePage(page);

    await page.goto("/planning/budget/transactions");
    await expect(gate.unlockHeading).toBeVisible();
    await expect(gate.rememberCheckbox).not.toBeChecked();
    await gate.openRecoveryKeyForm();
    await expect(gate.rememberCheckbox).not.toBeChecked();
  });

  test("a remembered device opens without a prompt until the budget is locked", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const gate = new BudgetGatePage(page);
    const transactions = new BudgetTransactionsPage(page);
    const settings = new BudgetSettingsPage(page);

    // A new session asks for the passphrase; a wrong one points to the recovery key
    await page.goto("/planning/budget/transactions");
    await gate.unlock("orange tractor sings loudly");
    await expect(gate.wrongPassphraseError).toBeVisible();
    await gate.unlock(PASSPHRASE);
    await expect(transactions.emptyStateTitle).toBeVisible();

    // Remembered: a reload opens the budget straight away
    await page.reload();
    await expect(transactions.emptyStateTitle).toBeVisible();
    await expect(gate.unlockHeading).toBeHidden();

    // Lock budget: the unlock screen at once, and again after a reload
    await page.goto("/planning/budget/settings");
    await settings.lockButton.click();
    await expect(gate.unlockHeading).toBeVisible();
    await page.reload();
    await expect(gate.unlockHeading).toBeVisible();

    // Not remembered this time: the next reload asks again
    await gate.unlock(PASSPHRASE, { remember: false });
    await expect(settings.lockButton).toBeVisible();
    await page.reload();
    await expect(gate.unlockHeading).toBeVisible();
  });

  // #409: the key lives in the tab's memory, outside the Budget pages
  test("stays unlocked between apps until a reload", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const gate = new BudgetGatePage(page);
    const transactions = new BudgetTransactionsPage(page);
    const shell = new AppShellPage(page, user);

    await page.goto("/planning/budget/transactions");
    await gate.unlock(PASSPHRASE, { remember: false });
    await expect(transactions.emptyStateTitle).toBeVisible();

    // To another app and back through the sidebar (no reload): no second prompt
    await shell.navLink("Shopping").click();
    await expect(page).toHaveURL(/\/shopping/);
    await page.goBack();
    await expect(transactions.emptyStateTitle).toBeVisible();
    await expect(gate.unlockHeading).toBeHidden();

    // The key was only in memory: a reload asks again
    await page.reload();
    await expect(gate.unlockHeading).toBeVisible();
  });

  test("Lock budget locks every open tab", async ({ page, context }) => {
    const user = await signInAsNewUser(page);
    await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const gate = new BudgetGatePage(page);
    const transactions = new BudgetTransactionsPage(page);
    const shell = new AppShellPage(page, user);

    await page.goto("/planning/budget/transactions");
    await gate.unlock(PASSPHRASE);
    await expect(transactions.emptyStateTitle).toBeVisible();

    // A second tab opens from the remembered device; this one moves on to another app
    const otherTab = await context.newPage();
    const otherGate = new BudgetGatePage(otherTab);
    const otherSettings = new BudgetSettingsPage(otherTab);
    await otherTab.goto("/planning/budget/settings");
    await expect(otherSettings.lockButton).toBeVisible();
    await shell.navLink("Shopping").click();
    await expect(page).toHaveURL(/\/shopping/);

    await otherSettings.lockButton.click();
    await expect(otherGate.unlockHeading).toBeVisible();
    await page.goBack();
    await expect(gate.unlockHeading).toBeVisible();

    // And back: a tab showing the Budget locks at once
    await gate.unlock(PASSPHRASE, { remember: false });
    await expect(transactions.emptyStateTitle).toBeVisible();
    await otherGate.unlock(PASSPHRASE, { remember: false });
    await otherSettings.lockButton.click();
    await expect(gate.unlockHeading).toBeVisible();
  });

  test("signing out forgets the remembered device", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const gate = new BudgetGatePage(page);
    const transactions = new BudgetTransactionsPage(page);

    await page.goto("/planning/budget/transactions");
    await gate.unlock(PASSPHRASE);
    await expect(transactions.emptyStateTitle).toBeVisible();
    // Remembered: a reload opens the budget straight away
    await page.reload();
    await expect(transactions.emptyStateTitle).toBeVisible();
    await expect(gate.unlockHeading).toBeHidden();

    // Sign back in on the login page the sign-out lands on
    await new AppShellPage(page, user).signOut();
    const login = new LoginPage(page);
    await login.fillCredentials(user.email, user.password);
    await login.submit();
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto("/planning/budget/transactions");
    await expect(gate.unlockHeading).toBeVisible();
  });

  test("the recovery key unlocks and replaces a forgotten passphrase", async ({ page }) => {
    const user = await signInAsNewUser(page);
    const { recoveryKey } = await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const gate = new BudgetGatePage(page);
    const transactions = new BudgetTransactionsPage(page);

    await page.goto("/planning/budget/transactions");

    // Dashes and capitals are optional
    await gate.unlockWithRecoveryKey(recoveryKey.replace(/-/g, "").toLowerCase(), NEW_PASSPHRASE);
    await expect(transactions.emptyStateTitle).toBeVisible();

    // The new passphrase replaced the old one
    const settings = new BudgetSettingsPage(page);
    await page.goto("/planning/budget/settings");
    await settings.lockButton.click();
    await gate.unlock(PASSPHRASE);
    await expect(gate.wrongPassphraseError).toBeVisible();
    await gate.unlock(NEW_PASSPHRASE);
    await expect(settings.lockButton).toBeVisible();
  });
});
