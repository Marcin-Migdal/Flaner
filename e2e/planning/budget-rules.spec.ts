import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { seedBudget } from "../support/helpers/budget";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetSettingsPage } from "../support/pages/BudgetSettings.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";

const PASSPHRASE = "purple tractor sings loudly";
const GROCERIES = /^(shopping|zakupy) \/ (groceries|spożywcze)$/i;

test.describe("Budget categorization rules", () => {
  test("a category set on the list teaches a rule that prefills the next manual entry; its keyword edited in Settings matches more", async ({
    page,
  }) => {
    const user = await signInAsNewUser(page);
    await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Cash" });
    const gate = new BudgetGatePage(page);
    const transactions = new BudgetTransactionsPage(page);

    await page.goto("/planning/budget/transactions");
    await gate.unlock(PASSPHRASE, { remember: false });
    await transactions.addExpense({ amount: "20", payee: "Bakery Central 12" });
    await expect(transactions.addDialog).toBeHidden();

    // Setting the category on the list teaches a keyword rule for that payee
    const picker = transactions.row("Bakery Central 12").getByRole("combobox", { name: /^(category of|kategoria:)/i });
    await picker.fill("Groceries");
    await page.keyboard.press("Enter");
    await expect(transactions.row("Bakery Central 12").getByText(GROCERIES)).toBeVisible();

    // The next entry from that payee gets the category as soon as the payee is typed, saved confirmed
    await transactions.addTransactionButton.click();
    await transactions.addDialog.getByLabel(/^(amount|kwota)$/i).fill("7");
    await transactions.addDialog.getByLabel(/^(payee|odbiorca \/ nadawca)$/i).fill("Bakery Central 99");
    await expect(transactions.addDialog.getByText(GROCERIES)).toBeVisible();
    await transactions.addDialog.getByRole("button", { name: /^(add transaction|dodaj transakcję)$/i }).click();
    await expect(transactions.addDialog).toBeHidden();
    await expect(
      transactions.row("Bakery Central 99").getByRole("button", { name: /^(confirm category|potwierdź kategorię)/i }),
    ).toHaveCount(0);

    // Settings → Rules lists the rule: its payee keyword and category (in-app navigation: no second unlock)
    const settings = new BudgetSettingsPage(page);
    await settings.openFromNav();
    await settings.openTab(/^(rules|reguły)$/i);
    await expect(page).toHaveURL(/#rules$/);
    const rule = settings.ruleRow("bakery central");
    await expect(rule).toHaveCount(1);
    await expect(rule.getByText(GROCERIES)).toBeVisible();

    // A shorter keyword also matches the bakery's other shops
    await settings.editRulePayeeKeyword("bakery central", "bakery central", "Bakery");
    await expect(settings.ruleRow("bakery central")).toHaveCount(0);
    await expect(settings.ruleRow("bakery")).toHaveCount(1);

    // A keyword is also edited right in its row, saved when it is left
    await settings.ruleRow("bakery").getByRole("textbox").fill("Baker");
    await page.keyboard.press("Tab");
    await expect(settings.ruleRow("baker")).toHaveCount(1);

    await transactions.openFromNav();
    await transactions.addTransactionButton.click();
    await transactions.addDialog.getByLabel(/^(payee|odbiorca \/ nadawca)$/i).fill("Bakery North");
    await expect(transactions.addDialog.getByText(GROCERIES)).toBeVisible();
  });
});
