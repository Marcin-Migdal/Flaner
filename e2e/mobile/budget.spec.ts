import { expect, test } from "@playwright/test";
import { signIn } from "../support/helpers/auth";
import { expenseCategoryId, seedBudget, seedTransactions } from "../support/helpers/budget";
import { createUser } from "../support/helpers/emulator";
import { expectNoHorizontalScroll } from "../support/helpers/viewport";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetSettingsPage } from "../support/pages/BudgetSettings.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";

const PASSPHRASE = "purple tractor sings loudly";
const LONG_PAYEE = "Restaurant Under the Angels in the Old Town";

// Each view with a text it shows only once loaded
const VIEWS: [path: string, loaded: RegExp][] = [
  ["summary", /^(spending by category|wydatki według kategorii)$/i],
  ["summary?tab=analysis", /^(category analysis|analiza kategorii)$/i],
  ["transactions", new RegExp(`^${LONG_PAYEE}$`)],
  ["transactions#recurring", /^(no recurring transactions yet|nie masz jeszcze transakcji cyklicznych)$/i],
  ["planner", /^(plan your first month|zaplanuj pierwszy miesiąc)$/i],
  ["settings", /^(main currency|waluta główna)$/i],
  ["settings#categories", /^(expense categories|kategorie wydatków)$/i],
  ["settings#rules", /^(no rules yet|brak reguł)$/i],
];

test("every Budget view fits a 375 px wide phone, and the list is filtered from one dialog (#336)", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const user = await createUser();
  const budget = await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Household joint account", publicKeyPins: {} });
  const today = new Date().toLocaleDateString("sv-SE");
  await seedTransactions(budget.account, [
    { date: today, payee: LONG_PAYEE, amount: 1234567, categories: { [user.uid]: expenseCategoryId(budget, "Groceries") } },
    { date: today, payee: "Kiosk", amount: 500 },
  ]);
  await signIn(page, user);
  await page.goto("/planning/budget/settings");
  await new BudgetGatePage(page).unlock(PASSPHRASE);
  await expect(new BudgetSettingsPage(page).lockButton).toBeVisible();

  const main = page.getByRole("main");
  for (const [view, loaded] of VIEWS) {
    await page.goto(`/planning/budget/${view}`);
    await expect(main.getByText(loaded)).toBeVisible();
    await expectNoHorizontalScroll(page);
    // The shell clips what sticks out of the page, so the document alone would not show it
    const cutOff = await main.evaluate((element) =>
      [...element.querySelectorAll("button, input, a, li, h2, h3, p")]
        .filter((child) => !child.closest(".sr-only") && child.getBoundingClientRect().right > window.innerWidth)
        .map((child) => child.getAttribute("aria-label") ?? child.textContent),
    );
    expect(cutOff, view).toEqual([]);
  }

  await page.goto("/planning/budget/transactions");
  const transactions = new BudgetTransactionsPage(page);
  await expect(transactions.text(LONG_PAYEE)).toBeVisible();
  await main.getByRole("button", { name: /^(filters|filtry)/i }).click();
  const dialog = page.getByRole("dialog", { name: /^(filters|filtry)$/i });
  await dialog.getByRole("tab", { name: /^(income|wpływy)$/i }).click();
  await dialog.getByRole("button", { name: /^(show 0 transactions|pokaż 0 transakcji)$/i }).click();
  await expect(main.getByText(/^(no transactions match these filters|żadna transakcja nie pasuje do filtrów)$/i)).toBeVisible();
});
