import path from "node:path";
import { expect, test } from "@playwright/test";
import { addMonths, format, setDate } from "date-fns";
import { signInAsNewUser } from "../support/helpers/auth";
import { seedBudget } from "../support/helpers/budget";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";

const PASSPHRASE = "purple tractor sings loudly";
// Anonymised real Millennium export: 30 rows, two accounts, UTF-8 with BOM, CRLF, all in PLN
const FIXTURE = path.join(__dirname, "..", "..", "fixtures", "bank-statements", "millennium", "millennium-2026-10.csv");

// The file's 30 rows fall on 18 distinct days, all in PLN
const DISTINCT_DAYS = 18;

/** Day `day` of the month `monthsFromNow` months from today, as the template's `DD.MM.YYYY`. */
const dayIn = (monthsFromNow: number, day: number) => format(setDate(addMonths(new Date(), monthsFromNow), day), "dd.MM.yyyy");

/** A CSV no parser recognizes (mapped by a template): rows of `[date, amount, payee, reference]`. */
const csv = (name: string, rows: [string, string, string, string][]) => ({
  name,
  mimeType: "text/csv",
  buffer: Buffer.from(
    ["Data;Kwota;Kontrahent;Tytuł;Nr ref", ...rows.map(([date, amount, payee, ref]) => [date, amount, payee, "Abonament", ref].join(";"))].join("\r\n"),
  ),
});

// Relative to today, so the rows stay within the 12 months Recurring suggestions look at
const HISTORY_FILE = csv("history.csv", [
  [dayIn(-3, 10), "-49,99", "Streamly", "S1"],
  [dayIn(-2, 10), "-49,99", "Streamly", "S2"],
  [dayIn(-3, 5), "-120,00", "Gym Max", "G1"],
  [dayIn(-2, 5), "-120,00", "Gym Max", "G2"],
  [dayIn(-1, 5), "-120,00", "Gym Max", "G3"],
]);
// Continues Streamly's 2-month history: its newest row makes it a Recurring suggestion
const NEXT_FILE = csv("next.csv", [[dayIn(-1, 10), "-49,99", "Streamly", "S3"]]);

test.describe("Budget statement import", () => {
  test("a Millennium file is mapped, previewed, imported and listed; importing it again finds only duplicates", async ({
    page,
  }) => {
    // The seeded main currency is USD (not PLN), so every row needs a PLN rate: served locally
    const rateRequests: string[] = [];
    await page.route("https://api.frankfurter.dev/**", async (route) => {
      const url = new URL(route.request().url());
      const date = url.searchParams.get("date") ?? "";
      rateRequests.push(`${url.searchParams.get("base")}|${date}`);
      await route.fulfill({
        json: [{ date, base: url.searchParams.get("base"), quote: url.searchParams.get("quotes"), rate: 0.25 }],
      });
    });
    const user = await signInAsNewUser(page);
    await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Millennium" });
    const gate = new BudgetGatePage(page);
    const transactions = new BudgetTransactionsPage(page);

    await page.goto("/planning/budget/transactions");
    await gate.unlock(PASSPHRASE, { remember: false });
    await expect(transactions.emptyStateTitle).toBeVisible();

    // Both bank accounts of the file go to the one Flaner account
    await transactions.openImportPreview(FIXTURE, [
      [/9694$/, "Millennium"],
      [/0369$/, "Millennium"],
    ]);
    const sheet = transactions.importSheet;
    await expect(transactions.importFilter(/new|nowe/, 30)).toBeVisible();
    await expect(transactions.importFilter(/duplicates|duplikaty/, 0)).toBeVisible();
    await expect(transactions.importFilter(/errors|błędy/, 0)).toBeVisible();
    await expect(sheet.getByRole("heading", { name: /^(october|październik) 2026$/i })).toBeVisible();
    // One request per (currency, date)
    expect(rateRequests).toHaveLength(DISTINCT_DAYS);
    expect(new Set(rateRequests).size).toBe(DISTINCT_DAYS);
    // Payee and title are editable fields in the preview row: find it by the payee's checkbox and the title's value
    const gesRow = sheet
      .getByRole("listitem")
      .filter({ has: page.getByRole("checkbox", { name: /Gęś i Syn$/ }) })
      .filter({ has: page.locator('input[value="Opis 32"]') });
    await expect(gesRow).toContainText(/new|nowa/i);

    // Escape and a click beside the sheet keep the import; with the keyboard, Tab goes from category to category
    const categories = sheet.getByRole("combobox");
    await expect(categories.first()).toBeFocused();
    await page.keyboard.press("Escape");
    await page.mouse.click(5, 5);
    await expect(sheet).toBeVisible();
    await categories.first().focus();
    await page.keyboard.type("Groceries");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(categories.nth(1)).toBeFocused();
    await expect(sheet.getByRole("listitem").filter({ has: page.getByRole("combobox") }).first()).toContainText("Groceries");

    // A mixed row is split off in the preview, with the Transactions dialog, and imported already split
    await transactions.splitOffImportRow(gesRow, "Gęś i Syn", "100");
    await expect(gesRow).toContainText(/1 (split off|wydzielona)/i);

    await sheet.getByRole("button", { name: /^(import 30 transactions|importuj 30 transakcji)$/i }).click();
    await expect(sheet.getByText(/^(30 transactions imported|zaimportowano 30 transakcji)$/i)).toBeVisible();
    await sheet.locator('button[data-variant="brand"]', { hasText: /^(close|zamknij)$/i }).click();

    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/month=2026-10/);
    // On desktop the list's description is an inline field, so the row is found by the field's value
    const importedGes = transactions.row("Gęś i Syn").filter({ has: page.locator('input[value="Opis 32"]') });
    await expect(importedGes).toBeVisible();
    await expect(importedGes).toContainText(/1 (split off|wydzielona)/i);
    await expect(transactions.row("Usługi Łąka Sp. z o.o. 12")).toBeVisible();

    // The same file again, its bank accounts preselected from the remembered mapping: every row is already in the account
    await transactions.openImportPreview(FIXTURE);
    await expect(transactions.importFilter(/duplicates|duplikaty/, 30)).toBeVisible();
    await expect(transactions.importFilter(/new|nowe/, 0)).toBeVisible();
    await expect(sheet.getByRole("button", { name: /^(import 0 transactions|importuj 0 transakcji)$/i })).toBeDisabled();
    // Rates are cached: the second preview requests none
    expect(rateRequests).toHaveLength(DISTINCT_DAYS);
  });

  test("a row continuing a 3-month pattern is toggled Recurring? and becomes recurring; another suggestion is dismissed", async ({
    page,
  }) => {
    // Both unlocks run 600,000 PBKDF2 rounds in the browser
    test.slow();
    const gate = new BudgetGatePage(page);
    const transactions = new BudgetTransactionsPage(page);
    await transactions.serveRates();
    const user = await signInAsNewUser(page);
    await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Other bank" });

    await page.goto("/planning/budget/transactions");
    await gate.unlock(PASSPHRASE, { remember: false });
    await expect(transactions.emptyStateTitle).toBeVisible();

    // History: Streamly twice (no pattern yet), Gym Max three times (a suggestion, left off)
    await transactions.openImportSettings(HISTORY_FILE);
    await transactions.chooseImportOption(/^Data$/, /^(date|data)$/i);
    await transactions.chooseImportOption(/^Kwota$/, /^(amount|kwota) \(/i);
    await transactions.chooseImportOption(/^Kontrahent$/, /^(payee|odbiorca)$/i);
    await transactions.chooseImportOption(/^Tytuł$/, /^(description|opis)$/i);
    await transactions.chooseImportOption(/^(date format|format daty)$/i, /^DD\.MM\.(YYYY|RRRR) \(28\.11\.2026\)$/);
    await transactions.nameImportTemplate("Other bank");
    await transactions.continueToPreview();
    // Only the newest Gym Max row carries the toggle, off by default
    await expect(transactions.importRecurringToggle(false)).toHaveCount(1);
    await expect(transactions.importRecurringToggle(false)).toHaveAttribute("aria-pressed", "false");
    await transactions.importAndShowImported(5, "transakcji");
    await expect(transactions.importSheet).toBeHidden();

    // The next file continues Streamly: its row gets the toggle, switched on it shows the rule
    await transactions.openImportSettings(NEXT_FILE);
    await transactions.continueToPreview();
    await expect(transactions.importRecurringToggle(false)).toHaveCount(1);
    await transactions.importRecurringToggle(false).click();
    await expect(transactions.importRecurringToggle(true)).toHaveAttribute("aria-pressed", "true");
    // The pill reads "Recurring"; the rule is in its accessible name
    await expect(transactions.importRecurringToggle(true)).toHaveAccessibleName(/(every month|co miesiąc)/i);
    // An unchecked row loses the toggle (2 months left); checked again, the toggle is back off
    await transactions.importRowCheckbox("Streamly").click();
    await expect(transactions.importRecurringToggle(false)).toHaveCount(0);
    await expect(transactions.importRecurringToggle(true)).toHaveCount(0);
    await transactions.importRowCheckbox("Streamly").click();
    await expect(transactions.importRecurringToggle(false)).toHaveAttribute("aria-pressed", "false");
    await transactions.importRecurringToggle(false).click();
    await transactions.importRows(1, "transakcję");
    await expect(transactions.importResultItem(/recurring transactions added|dodane transakcje cykliczne/, 1)).toBeVisible();
    await transactions.showImported();
    await expect(transactions.importSheet).toBeHidden();

    // Transactions → Recurring: Streamly is recurring, Gym Max is still a suggestion
    await transactions.openRecurringTab();
    await expect(transactions.recurringItem("Streamly")).toBeVisible();
    await expect(transactions.suggestion("Gym Max")).toBeVisible();
    await expect(transactions.suggestion("Streamly")).toHaveCount(0);

    await transactions.dismissSuggestion("Gym Max");
    await expect(transactions.text("Gym Max")).toHaveCount(0);

    await page.reload();
    await gate.unlock(PASSPHRASE);
    await expect(transactions.recurringItem("Streamly")).toBeVisible();
    await expect(transactions.text("Gym Max")).toHaveCount(0);
  });
});
