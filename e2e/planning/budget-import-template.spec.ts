import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { seedBudget } from "../support/helpers/budget";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";

const PASSPHRASE = "purple tractor sings loudly";
// A bank no parser recognizes: Polish dates, comma decimals, a signed amount column
const FILE = {
  name: "other-bank.csv",
  mimeType: "text/csv",
  buffer: Buffer.from(
    [
      "Data;Kwota;Kontrahent;Tytuł;Nr ref",
      "03.11.2026;-12,50;Sklep Zielony;Zakupy;A1",
      "04.11.2026;2 500,00;Pracodawca;Pensja;A2",
      "05.11.2026;-1 234,56;Salon Meblowy;Szafa;A3",
    ].join("\r\n"),
  ),
};

test.describe("Budget import template", () => {
  test("an unknown CSV is mapped, saved as a template and imported; the next file of its kind is recognized", async ({
    page,
  }) => {
    // The seeded main currency is USD (not PLN): rates are served locally
    await page.route("https://api.frankfurter.dev/**", async (route) => {
      const url = new URL(route.request().url());
      const date = url.searchParams.get("date") ?? "";
      await route.fulfill({
        json: [{ date, base: url.searchParams.get("base"), quote: url.searchParams.get("quotes"), rate: 0.25 }],
      });
    });
    const user = await signInAsNewUser(page);
    await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Other bank" });
    const gate = new BudgetGatePage(page);
    const transactions = new BudgetTransactionsPage(page);

    await page.goto("/planning/budget/transactions");
    await gate.unlock(PASSPHRASE, { remember: false });
    await expect(transactions.emptyStateTitle).toBeVisible();

    // Not recognized: the Settings step opens on column mapping
    await transactions.openImportSettings(FILE);
    await expect(transactions.columnMapping).toBeVisible();
    await transactions.chooseImportOption(/^Data$/, /^(date|data)$/i);
    await transactions.chooseImportOption(/^Kwota$/, /^(amount|kwota) \(/i);
    await transactions.chooseImportOption(/^Kontrahent$/, /^(payee|odbiorca)$/i);
    await transactions.chooseImportOption(/^Tytuł$/, /^(description|opis)$/i);
    await transactions.chooseImportOption(/^(date format|format daty)$/i, /^DD\.MM\.(YYYY|RRRR) \(28\.11\.2026\)$/);
    await transactions.nameImportTemplate("Other bank");
    await expect(transactions.mappingReadRows(3, 3)).toBeVisible();
    await transactions.continueToPreview();

    await expect(transactions.importFilter(/new|nowe/, 3)).toBeVisible();
    await expect(transactions.importFilter(/errors|błędy/, 0)).toBeVisible();
    // The file's rows are from November 2026: the imported month, not the current one, lists them
    await transactions.importAndShowImported(3, "transakcje");
    await expect(transactions.importSheet).toBeHidden();
    await expect(page).toHaveURL(/month=2026-11/);
    await expect(transactions.row("Salon Meblowy")).toBeVisible();

    // The same kind of file again: recognized by the saved template, no mapping asked, every row a duplicate
    await transactions.openImportSettings(FILE);
    await expect(transactions.columnMapping).toBeHidden();
    await transactions.continueToPreview();
    await expect(transactions.importFilter(/duplicates|duplikaty/, 3)).toBeVisible();
    await expect(transactions.importFilter(/new|nowe/, 0)).toBeVisible();
  });
});
