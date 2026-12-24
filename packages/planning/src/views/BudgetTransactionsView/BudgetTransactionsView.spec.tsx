import { onlineManager } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FirebaseError } from "firebase/app";
import { useLocation } from "react-router";
import { format, setDate, subMonths } from "date-fns";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import { toast } from "@flaner/shared/utils";
import en from "../../../public/locales/en/planning.json";
import * as budgetApi from "../../api/budget";
import type {
  BudgetAccount,
  BudgetCategoryTree,
  BudgetRecurring,
  BudgetRule,
  BudgetTransaction,
  UnlockedBudget,
} from "../../api/budget";
import * as exchangeRatesApi from "../../api/exchangeRates";
import { useBudgetSession } from "../../context/BudgetContext";
import { BudgetTransactionsView } from "./BudgetTransactionsView";

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

vi.mock("../../api/budget", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/budget")>()),
  getBudgetProfile: vi.fn(),
  getBudgetAccounts: vi.fn(),
  getBudgetCategories: vi.fn(),
  getBudgetTransactions: vi.fn(),
  getBudgetRules: vi.fn(),
  getBudgetAccountsWithTransactions: vi.fn(),
  addBudgetTransaction: vi.fn(),
  deleteBudgetTransaction: vi.fn(),
  deleteBudgetTransactions: vi.fn(),
  updateBudgetTransactions: vi.fn(),
  getBudgetRecurring: vi.fn(),
  makeBudgetTransactionRecurring: vi.fn(),
  addBudgetRecurringFromSuggestion: vi.fn(),
  dismissBudgetRecurringSuggestion: vi.fn(),
  stopBudgetRecurring: vi.fn(),
}));
vi.mock("../../api/exchangeRates", () => ({ getExchangeRate: vi.fn() }));
// The wizard has its own specs; here only its Result step's "open the month" callback matters
vi.mock("../../components/StatementImportSheet", () => ({
  StatementImportSheet: ({ open, onOpenMonth }: { open: boolean; onOpenMonth: (month: string) => void }) =>
    open ? <button onClick={() => onOpenMonth("2026-10")}>Show imported transactions</button> : null,
}));
vi.mock("@flaner/shared/utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@flaner/shared/utils")>()),
  toast: { failure: vi.fn(), success: vi.fn(), message: vi.fn(), attention: vi.fn() },
}));

const i18n = createTestI18n({ en: { planning: en } });
const user = createMockUser({ uid: "user-1" });

const categories: BudgetCategoryTree = {
  expense: [
    {
      id: "shopping",
      name: "Shopping",
      icon: "shopping-bag",
      color: 1,
      subcategories: [
        { id: "groceries", name: "Groceries" },
        { id: "clothing", name: "Clothing" },
      ],
    },
  ],
  income: [{ id: "salary", name: "Salary", icon: "wallet", color: 2, subcategories: [] }],
};
const account = (overrides: Partial<BudgetAccount> = {}): BudgetAccount => ({
  id: "main",
  name: "mBank",
  defaultCurrency: "PLN",
  hidden: false,
  shared: false,
  ownerId: "me",
  members: [],
  createdAt: 1,
  ...overrides,
});
const tx = (overrides: Partial<BudgetTransaction>): BudgetTransaction => ({
  id: "t1",
  accountId: "main",
  date: "2026-11-10",
  type: "expense",
  amount: 1250,
  currency: "PLN",
  amountMain: 1250,
  rate: 1,
  rateDate: "2026-11-10",
  rateOverridden: false,
  payee: "Biedronka",
  description: "",
  categoryId: "groceries",
  confirmed: true,
  excluded: false,
  ...overrides,
});

const setUp = ({
  accounts = [account()],
  transactions = [],
  recurring = [],
  rules = [],
  accountsWithTransactions = [],
}: {
  accounts?: BudgetAccount[];
  transactions?: BudgetTransaction[];
  recurring?: BudgetRecurring[];
  rules?: BudgetRule[];
  /** Ids of the accounts holding a transaction in any month: empty for a new budget. */
  accountsWithTransactions?: string[];
} = {}) => {
  vi.mocked(budgetApi.getBudgetRules).mockResolvedValue(rules);
  vi.mocked(budgetApi.getBudgetAccountsWithTransactions).mockResolvedValue(accountsWithTransactions);
  vi.mocked(budgetApi.getBudgetProfile).mockResolvedValue({
    mainCurrency: "PLN",
    mainAccountId: "main",
    fileAccountMappings: {},
  });
  vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue(accounts);
  vi.mocked(budgetApi.getBudgetCategories).mockResolvedValue(categories);
  vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue(transactions);
  vi.mocked(budgetApi.addBudgetTransaction).mockImplementation(async (_, input) => ({ id: "new", ...input }));
  vi.mocked(budgetApi.deleteBudgetTransaction).mockResolvedValue(undefined);
  vi.mocked(budgetApi.deleteBudgetTransactions).mockResolvedValue(undefined);
  vi.mocked(budgetApi.updateBudgetTransactions).mockResolvedValue([]);
  vi.mocked(budgetApi.getBudgetRecurring).mockResolvedValue({ recurring: recurring, dismissedKeys: {}, sources: {} });
  vi.mocked(budgetApi.stopBudgetRecurring).mockResolvedValue(undefined);
};

// Stands in for the Budget gate: the page renders once the budget is unlocked
const Unlocked = ({ children }: { children: ReactNode }) => {
  const { budget: unlocked, setBudget } = useBudgetSession();
  useEffect(() => setBudget(budget), [setBudget]);
  return unlocked ? children : null;
};

const renderView = (entry = "/planning/budget/transactions?month=2026-11") =>
  renderWithProviders(
    <Unlocked>
      <BudgetTransactionsView />
    </Unlocked>,
    { i18nInstance: i18n, initialEntries: [entry], user },
  );

const openAddForm = async (userEvents: ReturnType<typeof userEvent.setup>) => {
  await userEvents.click(await screen.findByRole("button", { name: "Add transaction" }));
  return screen.findByRole("dialog", { name: "Add transaction" });
};

describe("BudgetTransactionsView", () => {
  beforeEach(() => setUp());
  afterEach(() => {
    onlineManager.setOnline(true);
    vi.clearAllMocks();
  });

  it("opens the Transactions tab by default and the Recurring tab from #recurring", async () => {
    const userEvents = userEvent.setup();
    renderView("/planning/budget/transactions#recurring");

    expect(await screen.findByRole("heading", { level: 1, name: "Transactions" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Recurring" })).toHaveAttribute("aria-selected", "true");

    await userEvents.click(screen.getByRole("tab", { name: "Transactions" }));
    expect(screen.getByRole("tab", { name: "Transactions" })).toHaveAttribute("aria-selected", "true");
  });

  it("shows the month's totals and its rows, and loads another month from the arrows", async () => {
    setUp({
      transactions: [
        tx({ id: "a", payee: "Biedronka", amountMain: 1250 }),
        tx({ id: "b", payee: "Employer", type: "income", amount: 500000, amountMain: 500000, categoryId: "salary" }),
      ],
    });
    const userEvents = userEvent.setup();
    renderView();

    expect(await screen.findByDisplayValue("Biedronka")).toBeInTheDocument();
    // Under the page title: signed income, expenses, then the labelled balance
    const totals = screen.getByRole("group", { name: "Month totals" });
    expect(totals).toHaveTextContent("+PLN 5,000.00");
    expect(totals).toHaveTextContent("-PLN 12.50");
    expect(totals).toHaveTextContent("PLN 4,987.50");
    expect(budgetApi.getBudgetTransactions).toHaveBeenCalledWith(budget, { from: "2026-11", to: "2026-11" });

    await userEvents.click(screen.getByRole("button", { name: "Previous month" }));

    await waitFor(() =>
      expect(budgetApi.getBudgetTransactions).toHaveBeenCalledWith(budget, { from: "2026-10", to: "2026-10" }),
    );
    expect(screen.getByRole("button", { name: "Pick a month" })).toHaveTextContent("October 2026");
  });

  it("invites to add a transaction in an empty month", async () => {
    renderView();

    expect(await screen.findByRole("heading", { name: "No transactions in November 2026" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add transaction" })).toBeEnabled();
    // No "-PLN 0.00" for an empty month
    expect(screen.getByRole("group", { name: "Month totals" })).not.toHaveTextContent("-");
  });

  describe("the address that opens the add form", () => {
    const LocationProbe = () => {
      const { pathname, search } = useLocation();
      return <output aria-label="address">{pathname + search}</output>;
    };
    const renderAt = (entry: string) =>
      renderWithProviders(
        <Unlocked>
          <BudgetTransactionsView />
          <LocationProbe />
        </Unlocked>,
        { i18nInstance: i18n, initialEntries: [entry], user },
      );

    it("opens the form once and leaves the address, so a reload or going back does not reopen it", async () => {
      const userEvents = userEvent.setup();
      renderAt("/planning/budget/transactions?month=2026-11&add=1");

      const dialog = await screen.findByRole("dialog", { name: "Add transaction" });
      // Behind the open form, so hidden from the accessibility tree
      expect(screen.getByLabelText("address")).toHaveTextContent(/^\/planning\/budget\/transactions\?month=2026-11$/);

      await userEvents.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(await screen.findByRole("heading", { name: "No transactions in November 2026" })).toBeInTheDocument();
    });

    it("waits for a new main account when the old one is gone", async () => {
      setUp({ accounts: [account({ id: "other", name: "Joint" })] });
      renderAt("/planning/budget/transactions?add=1");

      expect(await screen.findByRole("button", { name: /Joint/ })).toBeInTheDocument();
      expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(1);
    });
  });

  it("adds a confirmed expense on the main account with the picked category", async () => {
    const userEvents = userEvent.setup();
    renderView();
    const dialog = await openAddForm(userEvents);

    await userEvents.type(within(dialog).getByRole("spinbutton", { name: "Amount" }), "12.5");
    await userEvents.type(within(dialog).getByLabelText("Payee"), "Biedronka");
    await userEvents.type(within(dialog).getByLabelText("Category"), "Groc");
    await userEvents.click(screen.getByRole("option", { name: "Shopping / Groceries" }));
    // The only account cannot be changed
    expect(within(dialog).getByLabelText("Account")).toBeDisabled();
    await userEvents.click(within(dialog).getByRole("button", { name: "Add transaction" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const today = format(new Date(), "yyyy-MM-dd");
    expect(budgetApi.addBudgetTransaction).toHaveBeenCalledWith(budget, {
      accountId: "main",
      date: today,
      type: "expense",
      amount: 1250,
      currency: "PLN",
      amountMain: 1250,
      rate: 1,
      rateDate: today,
      rateOverridden: false,
      payee: "Biedronka",
      description: "",
      categoryId: "groceries",
      confirmed: true,
      excluded: false,
    });
  });

  it("prefills an empty category from a keyword rule once the payee is typed, and saves it confirmed", async () => {
    setUp({ rules: [{ type: "expense", payeeKeywords: ["biedronka"], descriptionKeywords: [], categoryId: "groceries" }] });
    const userEvents = userEvent.setup();
    renderView();
    const dialog = await openAddForm(userEvents);

    await userEvents.type(within(dialog).getByRole("spinbutton", { name: "Amount" }), "12.5");
    await userEvents.type(within(dialog).getByLabelText("Payee"), "Biedronka 102 Kraków");
    expect(within(dialog).getByText("Shopping / Groceries")).toBeInTheDocument();
    await userEvents.click(within(dialog).getByRole("button", { name: "Add transaction" }));

    await waitFor(() =>
      expect(budgetApi.addBudgetTransaction).toHaveBeenCalledWith(
        budget,
        expect.objectContaining({ payee: "Biedronka 102 Kraków", categoryId: "groceries", confirmed: true }),
      ),
    );
  });

  it("never replaces a category the user picked with a rule's guess", async () => {
    setUp({ rules: [{ type: "expense", payeeKeywords: ["biedronka"], descriptionKeywords: [], categoryId: "groceries" }] });
    const userEvents = userEvent.setup();
    renderView();
    const dialog = await openAddForm(userEvents);

    await userEvents.type(within(dialog).getByLabelText("Category"), "Cloth");
    await userEvents.click(screen.getByRole("option", { name: "Shopping / Clothing" }));
    await userEvents.type(within(dialog).getByLabelText("Payee"), "Biedronka");

    expect(within(dialog).getByText("Shopping / Clothing")).toBeInTheDocument();
    expect(within(dialog).queryByText("Shopping / Groceries")).not.toBeInTheDocument();
  });

  it("clears the category when switching between Expense and Income, saving unconfirmed without one", async () => {
    const userEvents = userEvent.setup();
    renderView();
    const dialog = await openAddForm(userEvents);

    await userEvents.type(within(dialog).getByLabelText("Category"), "Groc");
    await userEvents.click(screen.getByRole("option", { name: "Shopping / Groceries" }));
    await userEvents.click(within(dialog).getByRole("tab", { name: "Income" }));

    expect(within(dialog).getByText("Choose a category")).toBeInTheDocument();
    await userEvents.click(within(dialog).getByLabelText("Category"));
    expect(screen.getByRole("option", { name: "Salary" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Groceries" })).not.toBeInTheDocument();
    await userEvents.type(within(dialog).getByLabelText("Amount"), "100");
    await userEvents.type(within(dialog).getByLabelText("Payee"), "Employer");
    await userEvents.click(within(dialog).getByRole("button", { name: "Add transaction" }));

    await waitFor(() =>
      expect(budgetApi.addBudgetTransaction).toHaveBeenCalledWith(
        budget,
        expect.objectContaining({ type: "income", categoryId: null, confirmed: false }),
      ),
    );
  });

  it("converts a foreign-currency amount at the date's rate and keeps a typed override", async () => {
    setUp({ accounts: [account({ defaultCurrency: "EUR" })] });
    vi.mocked(exchangeRatesApi.getExchangeRate).mockResolvedValue({ rate: 4.25, date: "2026-11-13" });
    const userEvents = userEvent.setup();
    renderView();
    const dialog = await openAddForm(userEvents);

    await userEvents.type(within(dialog).getByLabelText("Amount"), "20");
    expect(await within(dialog).findByText("Rate 4.25 from Nov 13, 2026")).toBeInTheDocument();
    const amountMain = within(dialog).getByLabelText("Amount in PLN");
    await waitFor(() => expect(amountMain).toHaveValue(85));
    expect(exchangeRatesApi.getExchangeRate).toHaveBeenCalledWith("EUR", "PLN", format(new Date(), "yyyy-MM-dd"));

    await userEvents.clear(amountMain);
    await userEvents.type(amountMain, "86.1");
    await userEvents.type(within(dialog).getByLabelText("Payee"), "Zalando");
    await userEvents.click(within(dialog).getByRole("button", { name: "Add transaction" }));

    await waitFor(() =>
      expect(budgetApi.addBudgetTransaction).toHaveBeenCalledWith(
        budget,
        expect.objectContaining({
          amount: 2000,
          currency: "EUR",
          amountMain: 8610,
          rate: 4.25,
          rateDate: "2026-11-13",
          rateOverridden: true,
        }),
      ),
    );
  });

  it("deletes a transaction only after confirmation", async () => {
    const row = tx({ id: "a", payee: "Biedronka" });
    setUp({ transactions: [row] });
    const userEvents = userEvent.setup();
    renderView();

    await userEvents.click(await screen.findByRole("button", { name: "Details of Biedronka" }));
    await userEvents.click(screen.getByRole("button", { name: "Delete" }));
    const confirm = screen.getByRole("dialog", { name: "Delete this transaction?" });
    expect(budgetApi.deleteBudgetTransaction).not.toHaveBeenCalled();
    await userEvents.click(within(confirm).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(budgetApi.deleteBudgetTransaction).toHaveBeenCalledWith(budget, row));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("says only this month is empty when the budget has transactions in other months", async () => {
    setUp({ accountsWithTransactions: ["main"] });
    renderView();

    expect(await screen.findByRole("heading", { name: "No transactions in November 2026" })).toBeInTheDocument();
    // The description tells it from a new budget's empty state
    expect(screen.getByText("Add a transaction or import a bank statement file covering this month.")).toBeInTheDocument();
    // The header and the empty state both offer it
    for (const button of screen.getAllByRole("button", { name: "Import file" })) expect(button).toBeEnabled();
  });

  it("keeps a loaded month browsable offline, with a banner and writes disabled", async () => {
    setUp({ transactions: [tx({ payee: "Biedronka" })] });
    const userEvents = userEvent.setup();
    renderView();
    expect(await screen.findByDisplayValue("Biedronka")).toBeInTheDocument();

    onlineManager.setOnline(false);

    expect(await screen.findByText("You're offline")).toBeInTheDocument();
    // Inline fields turn back into text
    expect(screen.getByText("Biedronka")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add transaction" })).toBeDisabled();
    await userEvents.click(screen.getByRole("button", { name: "Details of Biedronka" }));
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Edit" })).toBeDisabled();
  });

  it("says a month never opened is not available offline instead of showing it empty", async () => {
    const userEvents = userEvent.setup();
    renderView();
    expect(await screen.findByRole("heading", { name: "No transactions in November 2026" })).toBeInTheDocument();

    onlineManager.setOnline(false);
    await userEvents.click(screen.getByRole("button", { name: "Previous month" }));

    expect(
      await screen.findByText("This month hasn't been opened on this device yet, so it isn't available offline."),
    ).toBeInTheDocument();
  });

  it("shows No connection with Retry when a save fails, and retries the save", async () => {
    vi.mocked(budgetApi.addBudgetTransaction).mockRejectedValueOnce(
      new FirebaseError("unavailable", "Failed to get document because the client is offline."),
    );
    const userEvents = userEvent.setup();
    renderView();
    const dialog = await openAddForm(userEvents);

    await userEvents.type(within(dialog).getByLabelText("Amount"), "5");
    await userEvents.type(within(dialog).getByLabelText("Payee"), "Kiosk");
    await userEvents.click(within(dialog).getByRole("button", { name: "Add transaction" }));

    await waitFor(() =>
      expect(toast.failure).toHaveBeenCalledWith("No connection. Your change was not saved.", {
        action: { label: "Retry", onClick: expect.any(Function) },
      }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    const [, options] = vi.mocked(toast.failure).mock.calls[0];
    options?.action?.onClick();

    await waitFor(() => expect(budgetApi.addBudgetTransaction).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  describe("list tools (#172)", () => {
    const rows = [
      tx({ id: "a", payee: "Biedronka", confirmed: false }),
      tx({ id: "b", payee: "Employer", type: "income", amount: 500000, amountMain: 500000, categoryId: "salary" }),
      tx({ id: "c", payee: "Old fridge", excluded: true }),
      tx({ id: "d", payee: "Savings move", accountId: "savings" }),
    ];
    const accounts = [account(), account({ id: "savings", name: "Savings", hidden: true, createdAt: 2 })];

    it("hides excluded rows and hidden accounts by default, and filters from the URL", async () => {
      setUp({ accounts, transactions: rows });
      const userEvents = userEvent.setup();
      renderView("/planning/budget/transactions?month=2026-11&status=unconfirmed");

      expect(await screen.findByDisplayValue("Biedronka")).toBeInTheDocument();
      expect(screen.queryByDisplayValue("Employer")).not.toBeInTheDocument();

      await userEvents.click(screen.getByRole("button", { name: "Clear filters" }));
      expect(screen.getByDisplayValue("Employer")).toBeInTheDocument();
      expect(screen.queryByDisplayValue("Old fridge")).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue("Savings move")).not.toBeInTheDocument();
      // The only other account is hidden, so there is nothing to pick in an Accounts filter
      expect(screen.queryByRole("button", { name: "Accounts" })).not.toBeInTheDocument();

      await userEvents.click(screen.getByRole("button", { name: /^Type: / }));
      await userEvents.click(screen.getByRole("menuitemradio", { name: "Excluded" }));
      await userEvents.keyboard("{Escape}");
      expect(screen.getByDisplayValue("Old fridge")).toBeInTheDocument();
      expect(screen.queryByDisplayValue("Biedronka")).not.toBeInTheDocument();
      expect(screen.getByText("Excluded")).toBeInTheDocument();

      await userEvents.click(screen.getByRole("button", { name: "Clear filters" }));
      // Search opens from its button
      await userEvents.click(screen.getByRole("button", { name: "Search payee or description" }));
      await userEvents.type(screen.getByRole("searchbox", { name: "Search payee or description" }), "nothing");
      expect(screen.getByRole("heading", { name: "No transactions match these filters" })).toBeInTheDocument();
    });

    it("keeps the filters in a month with only excluded rows, so Excluded can list them", async () => {
      setUp({ transactions: [tx({ id: "c", payee: "Old fridge", excluded: true })] });
      const userEvents = userEvent.setup();
      renderView();

      expect(await screen.findByRole("heading", { name: "No transactions in November 2026" })).toBeInTheDocument();

      await userEvents.click(screen.getByRole("button", { name: /^Type: / }));
      await userEvents.click(screen.getByRole("menuitemradio", { name: "Excluded" }));
      await userEvents.keyboard("{Escape}");
      expect(screen.getByDisplayValue("Old fridge")).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "No transactions in November 2026" })).not.toBeInTheDocument();

      // A filter matching nothing says so, not that the month is empty
      // Search opens from its button
      await userEvents.click(screen.getByRole("button", { name: "Search payee or description" }));
      await userEvents.type(screen.getByRole("searchbox", { name: "Search payee or description" }), "nothing");
      expect(screen.getByRole("heading", { name: "No transactions match these filters" })).toBeInTheDocument();
    });

    it("saves an inline edit and confirms a guessed category", async () => {
      setUp({ transactions: rows });
      const userEvents = userEvent.setup();
      renderView();

      const payee = await screen.findByDisplayValue("Biedronka");
      await userEvents.type(payee, " Sp. z o.o.{Enter}");
      await userEvents.click(screen.getByRole("button", { name: "Confirm category Groceries" }));

      await waitFor(() => expect(budgetApi.updateBudgetTransactions).toHaveBeenCalledTimes(2));
      expect(vi.mocked(budgetApi.updateBudgetTransactions).mock.calls.map(([, updates]) => updates)).toEqual([
        [{ ref: rows[0], patch: { payee: "Biedronka Sp. z o.o." } }],
        [{ ref: rows[0], patch: { confirmed: true } }],
      ]);
    });

    it("edits every field in the dialog; an unchanged category keeps its confirmation", async () => {
      setUp({ transactions: rows });
      const userEvents = userEvent.setup();
      renderView();

      await userEvents.click(await screen.findByRole("button", { name: "Details of Employer" }));
      await userEvents.click(screen.getByRole("button", { name: "Edit" }));
      const dialog = await screen.findByRole("dialog", { name: "Edit transaction" });
      expect(within(dialog).getByLabelText("Payee")).toHaveValue("Employer");
      const description = within(dialog).getByLabelText("Description");
      await userEvents.type(description, "Bonus");
      await userEvents.click(within(dialog).getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(budgetApi.updateBudgetTransactions).toHaveBeenCalled());
      const [[, [update]]] = vi.mocked(budgetApi.updateBudgetTransactions).mock.calls;
      expect(update.ref).toBe(rows[1]);
      expect(update.patch).toMatchObject({
        accountId: "main",
        date: "2026-11-10",
        type: "income",
        amount: 500000,
        payee: "Employer",
        description: "Bonus",
        categoryId: "salary",
        confirmed: true,
      });
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("sets a category on, confirms and deletes the selected rows in bulk", async () => {
      const expenses = [
        tx({ id: "a", payee: "Biedronka", confirmed: false }),
        tx({ id: "e", payee: "Lidl", categoryId: null, confirmed: false }),
      ];
      setUp({ transactions: expenses });
      const userEvents = userEvent.setup();
      renderView();

      await userEvents.click(await screen.findByRole("checkbox", { name: "Select Biedronka" }));
      await userEvents.click(screen.getByRole("checkbox", { name: "Select Lidl" }));
      const toolbar = screen.getByRole("toolbar", { name: "Bulk actions" });
      expect(within(toolbar).getByText("2 selected")).toBeInTheDocument();

      // Confirm skips the row without a category
      await userEvents.click(within(toolbar).getByRole("button", { name: "Confirm" }));
      await waitFor(() =>
        expect(budgetApi.updateBudgetTransactions).toHaveBeenCalledWith(budget, [
          { ref: expenses[0], patch: { confirmed: true } },
        ]),
      );
      expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();

      await userEvents.click(screen.getByRole("checkbox", { name: "Select Biedronka" }));
      await userEvents.click(screen.getByRole("checkbox", { name: "Select Lidl" }));
      await userEvents.click(screen.getByRole("button", { name: "Set category" }));
      const dialog = await screen.findByRole("dialog", { name: "Set the category of 2 transactions" });
      await userEvents.click(within(dialog).getByLabelText("Category"));
      await userEvents.click(screen.getByRole("button", { name: "Show the subcategories of Shopping" }));
      await userEvents.click(screen.getByRole("option", { name: "Groceries" }));
      await userEvents.click(within(dialog).getByRole("button", { name: "Set category" }));
      await waitFor(() =>
        expect(budgetApi.updateBudgetTransactions).toHaveBeenLastCalledWith(budget, [
          { ref: expenses[0], patch: { categoryId: "groceries", confirmed: true } },
          { ref: expenses[1], patch: { categoryId: "groceries", confirmed: true } },
        ]),
      );

      await userEvents.click(screen.getByRole("checkbox", { name: "Select Lidl" }));
      await userEvents.click(screen.getByRole("button", { name: "Delete" }));
      const confirm = screen.getByRole("dialog", { name: "Delete 1 transaction?" });
      await userEvents.click(within(confirm).getByRole("button", { name: "Delete" }));
      await waitFor(() => expect(budgetApi.deleteBudgetTransactions).toHaveBeenCalledWith(budget, [expenses[1]]));
    });
  });

  it("opens the month from the import's result unfiltered", async () => {
    setUp({ transactions: [tx({ payee: "Biedronka", confirmed: false })] });
    const userEvents = userEvent.setup();
    renderView("/planning/budget/transactions?month=2026-11&status=confirmed");
    expect(await screen.findByRole("heading", { name: "No transactions match these filters" })).toBeInTheDocument();

    await userEvents.click(screen.getAllByRole("button", { name: "Import file" })[0]);
    await userEvents.click(screen.getByRole("button", { name: "Show imported transactions" }));

    await waitFor(() =>
      expect(budgetApi.getBudgetTransactions).toHaveBeenCalledWith(budget, { from: "2026-10", to: "2026-10" }),
    );
    expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
  });

  it("makes a transaction recurring from its expanded row; the row then shows the marker", async () => {
    const source = tx({ id: "rent", payee: "Landlord", date: "2026-11-10" });
    setUp({ transactions: [source] });
    vi.mocked(budgetApi.makeBudgetTransactionRecurring).mockImplementation(async () => {
      const made: BudgetRecurring = {
        id: "r1",
        accountId: "main",
        type: "expense",
        payee: "Landlord",
        categoryId: "groceries",
        amount: 1250,
        currency: "PLN",
        amountMain: 1250,
        rule: { pattern: { frequency: "monthly", interval: 1, day: 10 }, start: "2026-11-10", end: { type: "never" } },
        occurrences: { "2026-11-10": { transactionId: "rent", date: "2026-11-10", amount: 1250, amountMain: 1250 } },
        createdAt: 1,
      };
      vi.mocked(budgetApi.getBudgetRecurring).mockResolvedValue({ recurring: [made], dismissedKeys: {}, sources: {} });
      return made;
    });
    const userEvents = userEvent.setup();
    renderView();

    await userEvents.click(await screen.findByRole("button", { name: "Details of Landlord" }));
    await userEvents.click(screen.getByRole("button", { name: "Make recurring" }));
    const dialog = await screen.findByRole("dialog", { name: "Make recurring" });
    // Prefilled from the transaction's date: monthly on the 10th
    expect(within(dialog).getByText("Every month on day 10")).toBeInTheDocument();
    await userEvents.click(within(dialog).getByRole("button", { name: "Make recurring" }));

    await waitFor(() =>
      expect(budgetApi.makeBudgetTransactionRecurring).toHaveBeenCalledWith(budget, source, {
        pattern: { frequency: "monthly", interval: 1, day: 10 },
        end: { type: "never" },
      }),
    );
    expect(await screen.findByText("Recurring", { selector: ".sr-only" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Make recurring" })).not.toBeInTheDocument();
  });

  describe("Recurring suggestions (#225)", () => {
    const monthDay = (monthsAgo: number) => format(setDate(subMonths(new Date(), monthsAgo), 10), "yyyy-MM-dd");
    const history = [3, 2, 1].map((monthsAgo) =>
      tx({ id: `n${monthsAgo}`, payee: "Netflix", date: monthDay(monthsAgo), rateDate: monthDay(monthsAgo) }),
    );
    const showSuggestion = async () => {
      setUp({ transactions: history });
      vi.mocked(budgetApi.getBudgetTransactions).mockImplementation(async (_, { from }) =>
        history.filter(({ date }) => date.startsWith(from)),
      );
      renderView("/planning/budget/transactions#recurring");
      return screen.findByRole("region", { name: "Suggestions" });
    };

    it("adds a suggestion as recurring through the prefilled Make recurring dialog", async () => {
      vi.mocked(budgetApi.addBudgetRecurringFromSuggestion).mockImplementation(async (_, transactions, rule) => ({
        id: "r1",
        accountId: "main",
        type: "expense",
        payee: "Netflix",
        categoryId: "groceries",
        amount: 1250,
        currency: "PLN",
        amountMain: 1250,
        rule: { ...rule, start: transactions[0].date, end: { type: "never" } },
        occurrences: {},
        createdAt: 1,
      }));
      const userEvents = userEvent.setup();
      const region = await showSuggestion();

      await userEvents.click(within(region).getByRole("button", { name: /^Add as recurring: / }));
      const dialog = await screen.findByRole("dialog", { name: "Make recurring" });
      expect(within(dialog).getByText("Every month on day 10")).toBeInTheDocument();
      await userEvents.click(within(dialog).getByRole("button", { name: "Make recurring" }));

      await waitFor(() =>
        expect(budgetApi.addBudgetRecurringFromSuggestion).toHaveBeenCalledWith(budget, history, {
          pattern: { frequency: "monthly", interval: 1, day: 10 },
          end: { type: "never" },
        }),
      );
    });

    it("dismisses a suggestion with Remove", async () => {
      vi.mocked(budgetApi.dismissBudgetRecurringSuggestion).mockResolvedValue(undefined);
      const userEvents = userEvent.setup();
      const region = await showSuggestion();

      await userEvents.click(within(region).getByRole("button", { name: /^Remove the suggestion: / }));

      await waitFor(() =>
        expect(budgetApi.dismissBudgetRecurringSuggestion).toHaveBeenCalledWith(budget, {
          accountId: "main",
          key: "main|expense|payee:netflix",
        }),
      );
    });
  });

  it("lists recurring transactions on the Recurring tab and stops one after confirmation", async () => {
    const rent: BudgetRecurring = {
      id: "r1",
      accountId: "main",
      type: "expense",
      payee: "Landlord",
      categoryId: "groceries",
      amount: 250000,
      currency: "PLN",
      amountMain: 250000,
      rule: { pattern: { frequency: "monthly", interval: 1, day: 10 }, start: "2026-01-10", end: { type: "never" } },
      occurrences: {},
      createdAt: 1,
    };
    setUp({ recurring: [rent] });
    const userEvents = userEvent.setup();
    renderView("/planning/budget/transactions#recurring");

    const region = await screen.findByRole("region", { name: "Expenses" });
    await userEvents.click(within(region).getByRole("button", { name: /Landlord/ }));
    await userEvents.click(screen.getByRole("button", { name: "Stop" }));
    const confirm = await screen.findByRole("dialog", { name: "Stop this recurring transaction?" });
    await userEvents.click(within(confirm).getByRole("button", { name: "Stop" }));

    await waitFor(() => expect(budgetApi.stopBudgetRecurring).toHaveBeenCalledWith(budget, rent));
  });

  it("filters the Recurring tab by search", async () => {
    const item = (id: string, payee: string): BudgetRecurring => ({
      id,
      accountId: "main",
      type: "expense",
      payee,
      categoryId: "groceries",
      amount: 1000,
      currency: "PLN",
      amountMain: 1000,
      rule: { pattern: { frequency: "monthly", interval: 1, day: 10 }, start: "2026-01-10", end: { type: "never" } },
      occurrences: {},
      createdAt: 1,
    });
    setUp({ recurring: [item("r1", "Landlord"), item("r2", "Netflix")] });
    const userEvents = userEvent.setup();
    renderView("/planning/budget/transactions#recurring");

    const region = await screen.findByRole("region", { name: "Expenses" });
    // Search and accounts only: no Categories or Type here
    expect(screen.queryByRole("button", { name: /^Type: / })).not.toBeInTheDocument();
    await userEvents.click(screen.getByRole("button", { name: "Search payee or description" }));
    await userEvents.type(screen.getByRole("searchbox", { name: "Search payee or description" }), "net");

    expect(within(region).getByRole("button", { name: /Netflix/ })).toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: /Landlord/ })).not.toBeInTheDocument();

    await userEvents.type(screen.getByRole("searchbox", { name: "Search payee or description" }), "zzz");
    expect(screen.getByRole("heading", { name: "No transactions match these filters" })).toBeInTheDocument();
  });
});
