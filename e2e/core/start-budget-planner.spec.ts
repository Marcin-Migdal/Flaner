import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { expenseCategoryId, seedBudget, seedPlan, seedRecurring, seedTransactions } from "../support/helpers/budget";
import { readDocument, seedDashboard } from "../support/helpers/emulator";
import { BudgetPlannerPage } from "../support/pages/BudgetPlanner.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";
import { StartPage } from "../support/pages/Start.page";

const PASSPHRASE = "purple tractor sings loudly";

test.describe("Budget Planner on Start", () => {
  // Every unlock runs 600,000 PBKDF2 rounds in the browser
  test.slow();

  test("shows what is left, the limits and the unpaid recurring expenses, which lead to the Budget", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedDashboard(user, [{ id: "budget-planner", phone: { x: 0, y: 0, w: 2, h: 6 }, desktop: { x: 0, y: 0, w: 4, h: 5 } }]);
    const budget = await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const shopping = expenseCategoryId(budget, "Shopping");
    const today = new Date().toLocaleDateString("sv-SE");
    await seedTransactions(budget.account, [{ date: today, payee: "Market", amount: 15000, categories: { [user.uid]: shopping } }]);
    await seedRecurring(budget.account, [
      { payee: "Internet", amount: 7900, dueDate: today, categories: { [user.uid]: shopping } },
    ]);
    const start = new StartPage(page);
    const planner = start.widget("Planner");

    // No plan yet: the button only leads to the Planner
    await start.goto();
    await start.unlockBudget("Planner", PASSPHRASE);
    await expect(planner).toContainText(/No plan for \w+/);
    await start.widgetLink("Planner", "Plan the month").click();
    await expect(new BudgetPlannerPage(page).startCard).toBeVisible();
    const month = today.slice(0, 7);
    expect(await readDocument(`budget_plans/${user.uid}_${month}`)).toBeUndefined();

    await seedPlan(budget, month, { [shopping]: 10000 });
    await start.goto();
    await start.unlockBudget("Planner", PASSPHRASE);
    await expect(planner).toContainText("Over plan");
    await expect(start.plannerLimit("Shopping")).toContainText(/Over by \$50\.00/);

    await start.plannerLimit("Shopping").click();
    await expect(page).toHaveURL(/\/planning\/budget\/planner$/);
    await expect(new BudgetPlannerPage(page).heading).toBeVisible();

    await page.goBack();
    await start.plannerRecurring("Internet").click();
    await expect(page).toHaveURL(/\/planning\/budget\/transactions#recurring$/);
    await expect(new BudgetTransactionsPage(page).recurringTab).toHaveAttribute("aria-selected", "true");
  });
});
