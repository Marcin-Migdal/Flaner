import { expect, type Locator, type Page } from "@playwright/test";

export type ManualTransactionInput = { amount: string; payee: string; category?: RegExp };

/** `/planning/budget/transactions` once the budget is unlocked. */
export class BudgetTransactionsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly emptyStateTitle: Locator;
  /** An empty month of a budget with transactions in other months. */
  readonly emptyMonthTitle: Locator;
  readonly importButton: Locator;
  readonly addTransactionButton: Locator;
  readonly addDialog: Locator;
  readonly headerImportButton: Locator;
  readonly importSheet: Locator;

  constructor(page: Page) {
    this.page = page;
    const main = page.getByRole("main");
    this.heading = main.getByRole("heading", { level: 1, name: /^(transactions|transakcje)$/i });
    // Both empty states share the title ("No transactions in <month>"): their descriptions tell a new budget from an
    // empty month of a budget with history
    this.emptyStateTitle = main.getByText(
      /^(import a bank statement file or add a transaction to get started\.|zaimportuj plik z wyciągiem bankowym albo dodaj transakcję, żeby zacząć\.)$/i,
    );
    this.emptyMonthTitle = main.getByText(
      /^(add a transaction or import a bank statement file covering this month\.|dodaj transakcję albo zaimportuj plik z wyciągiem bankowym obejmujący ten miesiąc\.)$/i,
    );
    // The page header and the empty state both say "Import file": the header's comes first
    const importFile = main.getByRole("button", { name: /^(import file|importuj plik)$/i });
    this.importButton = importFile.last();
    this.addTransactionButton = main.getByRole("button", { name: /^(add transaction|dodaj transakcję)$/i });
    this.addDialog = page.getByRole("dialog", { name: /^(add transaction|dodaj transakcję)$/i });
    this.headerImportButton = importFile.first();
    this.importSheet = page.getByRole("dialog", { name: /^(import a statement|import wyciągu)$/i });
  }

  /** Opens the import wizard and walks File → Settings (bank and account as detected) to the Preview step. */
  /** Imports a file up to the Preview step; `targets` maps a bank account of the file (by its masked number) to an option. */
  async openImportPreview(filePath: string, targets: [fileAccount: RegExp, option: string][] = []) {
    await this.headerImportButton.click();
    await this.importSheet.locator('input[type="file"]').setInputFiles(filePath);
    for (const [fileAccount, option] of targets) {
      // react-select's input is not clickable; focus it and open the menu with the keyboard
      await this.importSheet.getByLabel(fileAccount).focus();
      await this.page.keyboard.press("ArrowDown");
      await this.page.getByRole("option", { name: option, exact: true }).click();
    }
    await this.importSheet.getByRole("button", { name: /^(preview \d+ rows?|podgląd \(\d+\))$/i }).click();
  }

  /** Picks an option of a react-select in the import sheet (its input is not clickable: focus it, open the menu with the keyboard). */
  async chooseImportOption(label: RegExp, option: RegExp) {
    await this.importSheet.getByLabel(label).focus();
    await this.page.keyboard.press("ArrowDown");
    // The menu is portaled with a fixed position and may open below the viewport, out of a real click's reach
    await this.page.getByRole("option", { name: option }).dispatchEvent("click");
  }

  /** Opens the import wizard and reads `file` (a path or an in-memory file) into the Settings step. */
  async openImportSettings(file: Parameters<Locator["setInputFiles"]>[0]) {
    await this.headerImportButton.click();
    await this.importSheet.locator('input[type="file"]').setInputFiles(file);
  }

  /** The Settings step's column mapping of a file no bank or template recognizes. */
  get columnMapping(): Locator {
    return this.importSheet.getByRole("group", { name: /^(column mapping|przypisanie kolumn)$/i });
  }

  async nameImportTemplate(name: string) {
    await this.importSheet.getByLabel(/^(template name|nazwa szablonu)$/i).fill(name);
  }

  /** Settings → Preview; a new column mapping's button saves the template on the way. */
  async continueToPreview() {
    await this.importSheet
      .getByRole("button", { name: /^(preview \d+ rows?|podgląd \(\d+\)|save template and preview|zapisz szablon i pokaż podgląd)$/i })
      .click();
  }

  /** Imports the checked preview rows and opens the imported month from the Result step (the wizard closes). */
  async importAndShowImported(count: number, countLabelPl: string) {
    await this.importSheet
      .getByRole("button", { name: new RegExp(`^(import ${count} transactions|importuj ${count} ${countLabelPl})$`, "i") })
      .click();
    await this.importSheet
      .getByText(new RegExp(`^(${count} transactions imported|zaimportowano ${count} ${countLabelPl})$`, "i"))
      .waitFor();
    await this.importSheet
      .locator('button[data-variant="brand"]', { hasText: /^(close|zamknij)$/i })
      .click();
  }

  /** A status filter tab of the import preview, with its count (any count when left out; one without rows is not shown). */
  importFilter(name: RegExp, count?: number): Locator {
    return this.importSheet.getByRole("tab", { name: new RegExp(`^(${name.source})\\s*${count ?? "\\d+"}$`, "i") });
  }

  /** A row of the list, found by its payee (on desktop the payee is an inline field, so by the row's Details button). */
  row(payee: string): Locator {
    return this.page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ has: this.page.getByRole("button", { name: new RegExp(`^(details of|szczegóły:) ${payee}$`, "i") }) });
  }

  /** The inline payee field of a row (desktop). */
  payeeField(payee: string): Locator {
    return this.row(payee).getByRole("textbox", { name: new RegExp(`^(payee of|odbiorca / nadawca:) ${payee}$`, "i") });
  }

  async expandRow(payee: string) {
    await this.row(payee).getByRole("button", { name: new RegExp(`^(details of|szczegóły:) ${payee}$`, "i") }).click();
  }

  /** Ctrl / ⌘ + click adds the row to the selection (desktop; the checkbox shows only on keyboard focus). */
  async selectRow(payee: string) {
    await this.payeeField(payee).click({ modifiers: ["ControlOrMeta"] });
  }

  get bulkActions(): Locator {
    return this.page.getByRole("toolbar", { name: /^(bulk actions|akcje zbiorcze)$/i });
  }

  /** Adds an expense dated today in the main account's currency, without a category unless one is given. */
  async addExpense({ amount, payee, category }: ManualTransactionInput) {
    await this.addTransactionButton.click();
    await this.addDialog.getByLabel(/^(amount|kwota)$/i).fill(amount);
    await this.addDialog.getByLabel(/^(payee|odbiorca \/ nadawca)$/i).fill(payee);
    if (category) {
      await this.addDialog.getByLabel(/^(category|kategoria)$/i).click();
      // Categories open collapsed: show every one's subcategories first
      const showSubcategories = this.page.getByRole("button", { name: /^(show the subcategories of|pokaż podkategorie:) /i });
      // dispatchEvent: the menu can open below the viewport, where a pointer click never lands
      while ((await showSubcategories.count()) > 0) await showSubcategories.first().dispatchEvent("click");
      await this.page.getByRole("option", { name: category }).click();
    }
    await this.addDialog.getByRole("button", { name: /^(add transaction|dodaj transakcję)$/i }).click();
  }

  /** Adds an income dated today in the main account's currency, without a category. */
  async addIncome({ amount, payee }: Omit<ManualTransactionInput, "category">) {
    await this.addTransactionButton.click();
    await this.addDialog.getByRole("tab", { name: /^(income|wpływ)$/i }).click();
    await this.addDialog.getByLabel(/^(amount|kwota)$/i).fill(amount);
    await this.addDialog.getByLabel(/^(payee|odbiorca \/ nadawca)$/i).fill(payee);
    await this.addDialog.getByRole("button", { name: /^(add transaction|dodaj transakcję)$/i }).click();
  }

  /** Opens Link a refund for the (only) split-off part of the open row of `payee`; resolves with the dialog. */
  async openRefundOfPart(payee: string): Promise<Locator> {
    await this.expandRow(payee);
    const part = this.row(payee).getByRole("list").getByRole("listitem");
    await part.getByRole("button", { name: /^(details of split-off|szczegóły wydzielonej części)/i }).click();
    await part.getByRole("button", { name: /^(link a refund|powiąż zwrot)$/i }).click();
    return this.page.getByRole("dialog", { name: /^(link a refund|powiąż zwrot)$/i });
  }

  /** Make recurring from the expanded row, with the dialog's default rule (monthly on the transaction's day). */
  async makeRecurring(payee: string) {
    await this.expandRow(payee);
    await this.row(payee).getByRole("button", { name: /^(make recurring|ustaw jako cykliczną)$/i }).click();
    await this.page
      .getByRole("dialog", { name: /^(make recurring|ustaw jako cykliczną)$/i })
      .getByRole("button", { name: /^(make recurring|ustaw jako cykliczną)$/i })
      .click();
  }

  async deleteTransaction(payee: string) {
    await this.expandRow(payee);
    await this.row(payee).getByRole("button", { name: /^(delete|usuń)$/i }).click();
    await this.page
      .getByRole("dialog", { name: /^(delete this transaction\?|usunąć tę transakcję\?)$/i })
      .getByRole("button", { name: /^(delete|usuń)$/i })
      .click();
  }

  /** Deletes the selected rows from the bulk actions toolbar, after confirmation. */
  async bulkDelete() {
    await this.bulkActions.getByRole("button", { name: /^(delete|usuń)$/i }).click();
    await this.page
      .getByRole("dialog", { name: /^(delete \d+ transactions?\?|usunąć \d+ transakcj\S*\?)$/i })
      .getByRole("button", { name: /^(delete|usuń)$/i })
      .click();
  }

  /** Opens the view from the sidebar (in-app navigation keeps the budget unlocked). */
  async openFromNav() {
    await this.page.getByRole("link", { name: /^(transactions|transakcje)$/i }).first().click();
  }

  /** Sets a row's category with its inline picker (desktop): types the name and picks the first match. */
  async setRowCategory(payee: string, category: string) {
    await this.row(payee).getByRole("combobox", { name: /^(category of|kategoria:)/i }).fill(category);
    await this.page.keyboard.press("Enter");
  }

  /** The "?" confirm button of a row whose category is unconfirmed (none once confirmed). */
  confirmCategoryButton(payee: string): Locator {
    return this.row(payee).getByRole("button", { name: /^(confirm category|potwierdź kategorię)/i });
  }

  /** Serves every exchange rate locally (the main currency follows the browser locale). */
  async serveRates(rate = 0.25) {
    await this.page.route("https://api.frankfurter.dev/**", async (route) => {
      const url = new URL(route.request().url());
      const date = url.searchParams.get("date") ?? "";
      await route.fulfill({ json: [{ date, base: url.searchParams.get("base"), quote: url.searchParams.get("quotes"), rate }] });
    });
  }

  /** The import preview's Recurring? toggle: off ("Add as recurring: …") or on ("Will be added as recurring: …"). */
  importRecurringToggle(pressed: boolean): Locator {
    return this.importSheet.getByRole("button", {
      name: pressed
        ? /^(will be added as recurring|zostanie dodana jako cykliczna): /i
        : /^(add as recurring|dodaj jako cykliczną): /i,
    });
  }

  /** The import preview's checkbox that includes the row of `payee` in the import. */
  importRowCheckbox(payee: string): Locator {
    return this.importSheet.getByRole("checkbox", { name: new RegExp(`^(import|importuj) ${payee}$`, "i") });
  }

  /** Splits `amount` off a row of the list or of the import preview (`row`, of `payee`) with the Split off dialog. */
  async splitOffRow(row: Locator, payee: string, amount: string) {
    await row.getByRole("button", { name: new RegExp(`^(split off part of|wydziel część z) ${payee}$`, "i") }).click();
    const amountField = this.page.getByRole("spinbutton", { name: /^(amount|kwota)$/i });
    const dialog = this.page.getByRole("dialog").filter({ has: amountField });
    await amountField.fill(amount);
    await dialog.getByRole("button", { name: /^(split off|wydziel)$/i }).click();
    await expect(dialog).toBeHidden();
  }

  /** Clicks the preview's Import button for `count` rows (`countLabelPl`: its Polish plural of "transakcja"). */
  async importRows(count: number, countLabelPl: string) {
    await this.importSheet
      .getByRole("button", { name: new RegExp(`^(import ${count} transactions?|importuj ${count} ${countLabelPl})$`, "i") })
      .click();
  }

  /** A row of the Result step's summary, found by its label, with its count. */
  importResultItem(label: RegExp, count: number): Locator {
    return this.importSheet
      .getByRole("list", { name: /^(import summary|podsumowanie importu)$/i })
      .getByRole("listitem")
      .filter({ hasText: new RegExp(`^(${label.source})\\s*${count}$`, "i") });
  }

  async showImported() {
    await this.importSheet
      .locator('button[data-variant="brand"]', { hasText: /^(close|zamknij)$/i })
      .click();
  }

  get recurringTab(): Locator {
    return this.page.getByRole("tab", { name: /^(recurring|cykliczne)$/i });
  }

  async openRecurringTab() {
    await this.recurringTab.click();
  }

  /** Type → Relevance: Excluded, from the filter toolbar (shown in an empty month too). */
  async showExcluded() {
    await this.page.getByRole("main").getByRole("button", { name: /^(type|typ): /i }).click();
    await this.page.getByRole("menuitemradio", { name: /^(excluded|wykluczone)$/i }).click();
    await this.page.keyboard.press("Escape");
  }

  /** Phone: opens the Filters dialog, shows only incomes and closes it with its "Show N transactions" button. */
  async showIncomesOnPhone(count: number) {
    await this.page.getByRole("main").getByRole("button", { name: /^(filters|filtry)/i }).click();
    const dialog = this.page.getByRole("dialog", { name: /^(filters|filtry)$/i });
    await dialog.getByRole("tab", { name: /^(income|wpływy)$/i }).click();
    await dialog.getByRole("button", { name: new RegExp(`^(show|pokaż) ${count} transa`, "i") }).click();
  }

  /** The list's empty state once the filters match nothing. */
  get noMatches(): Locator {
    return this.page.getByText(/^(no transactions match these filters|żadna transakcja nie pasuje do filtrów)$/i);
  }

  /** Restores an excluded transaction from its expanded row (it has to be listed: `?relevance=excluded` / `all`). */
  async restoreTransaction(payee: string) {
    await this.expandRow(payee);
    await this.row(payee).getByRole("button", { name: /^(restore|przywróć)$/i }).click();
  }

  /** Make recurring → Add to existing from the expanded row, with `recurring` picked; resolves with the open dialog. */
  async openAddToExisting(payee: string, recurring: string): Promise<Locator> {
    await this.expandRow(payee);
    await this.row(payee).getByRole("button", { name: /^(make recurring|ustaw jako cykliczną)$/i }).click();
    const dialog = this.page.getByRole("dialog", { name: /^(make recurring|ustaw jako cykliczną)$/i });
    await dialog.getByRole("tab", { name: /^(add to existing|dołącz do istniejącej)$/i }).click();
    await dialog.getByRole("radio", { name: new RegExp(`^${recurring}\\b`) }).check();
    return dialog;
  }

  /** Saves the open Make recurring dialog in Add to existing mode. */
  async saveAddToExisting(dialog: Locator) {
    await dialog.getByRole("button", { name: /^(add to recurring|dołącz do cyklicznej)$/i }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** Recurring tab: a row of the recurring list, by its payee. */
  recurringRow(payee: string): Locator {
    return this.page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ has: this.page.getByRole("button", { name: new RegExp(`^${payee}\\b`) }) });
  }

  /** Recurring tab: the Excluded badge of a row. */
  recurringExcludedBadge(payee: string): Locator {
    return this.recurringRow(payee).getByText(/^(excluded|wykluczona)$/i);
  }

  /** Recurring tab: expands a row (left as it is when already expanded). */
  async expandRecurring(payee: string) {
    const summary = this.recurringRow(payee).getByRole("button", { name: new RegExp(`^${payee}\\b`) });
    if ((await summary.getAttribute("aria-expanded")) === "false") await summary.click();
  }

  /** Recurring tab: Exclude on a recurring transaction; resolves with the confirmation dialog, still open. */
  async openExcludeRecurring(payee: string): Promise<Locator> {
    await this.expandRecurring(payee);
    await this.recurringRow(payee).getByRole("button", { name: /^(exclude|wyklucz)$/i }).click();
    return this.page.getByRole("dialog", {
      name: /^(exclude this recurring transaction\?|wykluczyć tę transakcję cykliczną\?)$/i,
    });
  }

  async confirmExcludeRecurring(dialog: Locator) {
    await dialog.getByRole("button", { name: /^(exclude|wyklucz)$/i }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** Recurring tab: Include on an excluded recurring transaction (no confirmation). */
  async includeRecurring(payee: string) {
    await this.expandRecurring(payee);
    await this.recurringRow(payee).getByRole("button", { name: /^(include|przywróć)$/i }).click();
  }

  /** Recurring tab: a recurring transaction of the list, by its payee. */
  recurringItem(payee: string): Locator {
    return this.page.getByRole("main").getByText(payee, { exact: true }).first();
  }

  /** Recurring tab: a row of the Suggestions section, by its payee. */
  suggestion(payee: string): Locator {
    return this.page
      .getByRole("region", { name: /^(suggestions|sugestie)$/i })
      .getByRole("listitem")
      .filter({ hasText: payee });
  }

  async dismissSuggestion(payee: string) {
    await this.suggestion(payee).getByRole("button", { name: /^(remove the suggestion|usuń sugestię): /i }).click();
  }

  /** Any text of the view (e.g. a payee that must be gone). */
  text(value: string): Locator {
    return this.page.getByText(value);
  }
}
