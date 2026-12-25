import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { seedBudget, seedTransactions } from "../support/helpers/budget";
import { AppShellPage } from "../support/pages/AppShell.page";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";
import { StartPage } from "../support/pages/Start.page";

const PASSPHRASE = "purple tractor sings loudly";

test.describe("Budget Summary on Start", () => {
  // Every unlock runs 600,000 PBKDF2 rounds in the browser
  test.slow();

  test("one unlock on Start shows the amounts and opens the Budget; Lock budget closes both", async ({ page }) => {
    const user = await signInAsNewUser(page);
    const { account } = await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const today = new Date().toLocaleDateString("sv-SE");
    await seedTransactions(account, [
      { date: today, payee: "Employer", amount: 924000, type: "income" },
      { date: today, payee: "Landlord", amount: 531248 },
    ]);
    const start = new StartPage(page);
    const budget = start.widget("Budget");
    await start.goto();
    await expect(budget).toContainText("The Budget is locked");

    await start.unlockBudget("Budget", PASSPHRASE);
    await expect(start.budgetTotals).toHaveText([/3,927\.52/, /9,240\.00/, /-.*5,312\.48/]);

    // Hidden on this device, also after a reload, which locks the Budget again
    await start.hideAmountsButton("Budget").click();
    await expect(start.budgetTotals).toHaveText(["•••", "•••", "•••"]);
    await page.reload();
    await start.unlockBudget("Budget", PASSPHRASE);
    await expect(start.budgetTotals).toHaveText(["•••", "•••", "•••"]);

    // The title leads to the Budget: no second prompt
    await start.widgetLink("Budget", "Budget").click();
    await expect(page).toHaveURL(/\/planning\/budget\/summary/);
    await new AppShellPage(page, user).navLink("Transactions").click();
    await expect(new BudgetTransactionsPage(page).row("Landlord")).toBeVisible();

    await page.goBack();
    await page.goBack();
    await start.openWidgetMenu("Budget");
    await start.menuItem("Lock budget").click();
    await expect(budget).toContainText("The Budget is locked");
    await page.goForward();
    await expect(new BudgetGatePage(page).unlockHeading).toBeVisible();
  });

  test("a new user is led to the setup, and to Transactions while the month is empty", async ({ page }) => {
    const user = await signInAsNewUser(page);
    const start = new StartPage(page);
    await start.goto();
    await start.widgetLink("Budget", "Set up the Budget").click();
    await expect(new BudgetGatePage(page).onboardingHeading).toBeVisible();

    await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    await start.goto();
    await start.unlockBudget("Budget", PASSPHRASE);
    await expect(start.widget("Budget")).toContainText(/No transactions in \w+/);
    await start.widgetLink("Budget", "Transactions").click();
    await expect(new BudgetTransactionsPage(page).emptyStateTitle).toBeVisible();
  });
});
