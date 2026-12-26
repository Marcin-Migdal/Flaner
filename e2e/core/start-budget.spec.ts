import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { expenseCategoryId, seedBudget, seedTransactions } from "../support/helpers/budget";
import { seedDashboard } from "../support/helpers/emulator";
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

    // Closing the dialog returns the focus to the button
    const unlockButton = budget.getByRole("button", { name: "Unlock" });
    await unlockButton.click();
    await expect(start.unlockDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(unlockButton).toBeFocused();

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

  test("a large widget compares the month with the previous one and opens a category's transactions", async ({ page }) => {
    const user = await signInAsNewUser(page);
    const budget = await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const day = (date: Date) => date.toLocaleDateString("sv-SE");
    const now = new Date();
    await seedTransactions(budget.account, [
      { date: day(now), payee: "Landlord", amount: 150000, categories: { [user.uid]: expenseCategoryId(budget, "Home & garden") } },
      { date: day(now), payee: "Cinema", amount: 5000, categories: { [user.uid]: expenseCategoryId(budget, "Entertainment") } },
      // The first day: counted whatever the day of the test
      { date: day(new Date(now.getFullYear(), now.getMonth() - 1, 1)), payee: "Landlord", amount: 140000 },
    ]);
    const place = { x: 0, y: 0, h: 5 };
    await seedDashboard(user, [{ id: "budget-summary", phone: { ...place, w: 2 }, desktop: { ...place, w: 4 } }]);
    const start = new StartPage(page);
    await start.goto();
    await start.unlockBudget("Budget", PASSPHRASE);

    await expect(start.budgetTotals).toHaveText([/-.*1,550/, /Down .*150/, /0/, "No change", /-.*1,550/, /Up .*150/]);
    await expect(start.widget("Budget")).toContainText(/Compared to \w+ \d+/);
    await expect(start.budgetDonut.getByRole("button")).toHaveCount(2);

    await start.budgetCategory("Entertainment").click();
    const transactions = new BudgetTransactionsPage(page);
    await expect(transactions.row("Cinema")).toBeVisible();
    await expect(transactions.row("Landlord")).toBeHidden();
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

test.describe("Budget Transactions on Start", () => {
  test.slow();

  test("one unlock opens it with the Budget; the number to review leads to exactly those transactions", async ({ page }) => {
    const user = await signInAsNewUser(page);
    const { account, categories } = await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const today = new Date().toLocaleDateString("sv-SE");
    const [category] = categories.expense;
    await seedTransactions(account, [
      { date: today, payee: "Landlord", amount: 531248, categories: { [user.uid]: category.id } },
      { date: today, payee: "Unknown transfer", amount: 6000 },
      { date: today, payee: "Corner shop", amount: 1870 },
    ]);
    await seedDashboard(user, [
      { id: "budget-summary", phone: { x: 0, y: 0, w: 2, h: 3 }, desktop: { x: 0, y: 0, w: 2, h: 3 } },
      { id: "budget-transactions", phone: { x: 0, y: 3, w: 2, h: 3 }, desktop: { x: 2, y: 0, w: 4, h: 3 } },
    ]);
    const start = new StartPage(page);
    await start.goto();
    await start.unlockBudget("Transactions", PASSPHRASE);

    await expect(start.widgetRows("Transactions")).toHaveText([/Corner shop.*18\.70/, /Unknown transfer.*60\.00/, /Landlord.*Cash.*5,312\.48/]);
    await expect(start.budgetTotals).toHaveCount(3);

    await start.widgetLink("Transactions", "To review 2").click();
    const transactions = new BudgetTransactionsPage(page);
    await expect(transactions.row("Corner shop")).toBeVisible();
    await expect(transactions.row("Unknown transfer")).toBeVisible();
    await expect(transactions.row("Landlord")).toBeHidden();

    await page.goBack();
    await start.openWidgetRow("Transactions", "Landlord");
    await expect(transactions.row("Landlord")).toBeVisible();
    await expect(transactions.row("Corner shop")).toBeVisible();
  });
});
