import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import { useMemo, useState } from "react";
import en from "../../../public/locales/en/planning.json";
import type { BudgetAccount, BudgetCategoryTree, BudgetTransaction } from "../../api/budget";
import { buildMonthLedger, groupTransactionsByDay } from "../../utils/monthLedger";
import { BudgetTransactionList, FIRST_ROWS, type BudgetTransactionListProps } from "./BudgetTransactionList";
import type { TransactionRowSlot } from "./components/TransactionRow";

let mockIsMobile = false;

vi.mock("@flaner/shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@flaner/shared/hooks")>();
  return { ...actual, useIsMobile: () => mockIsMobile };
});

const i18n = createTestI18n({ en: { planning: en } });

const accounts: BudgetAccount[] = [
  { id: "main", name: "mBank", defaultCurrency: "PLN", hidden: false, shared: false, ownerId: "me", members: [], createdAt: 1 },
  { id: "cash", name: "Cash", defaultCurrency: "PLN", hidden: false, shared: false, ownerId: "me", members: [], createdAt: 2 },
];
const categories: BudgetCategoryTree = {
  expense: [
    { id: "shopping", name: "Shopping", icon: "shopping-bag", color: 1, subcategories: [{ id: "groceries", name: "Groceries" }] },
  ],
  income: [],
};

const tx = (overrides: Partial<BudgetTransaction>): BudgetTransaction => ({
  id: overrides.payee ?? "t",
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

const transactions = [
  tx({ payee: "Biedronka", date: "2026-11-03" }),
  tx({ payee: "Lidl", date: "2026-11-03", categoryId: null, accountId: "cash", description: "milk", confirmed: false }),
  tx({
    payee: "Zalando",
    date: "2026-11-12",
    currency: "EUR",
    amount: 2000,
    amountMain: 8600,
    rate: 4.3,
    sourceFile: "millennium-2026-11.csv",
  }),
];

// Holds the selection like the view does
const SelectableList = (props: Omit<BudgetTransactionListProps, "selectedIds" | "onSelectionChange">) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  return <BudgetTransactionList {...props} selectedIds={selectedIds} onSelectionChange={setSelectedIds} />;
};

const renderList = (props: Partial<BudgetTransactionListProps> = {}) =>
  renderWithProviders(
    <SelectableList
      days={buildMonthLedger({ month: "2026-11", transactions, accounts }).days}
      categories={categories}
      accounts={accounts}
      mainCurrency="PLN"
      expandable
      {...props}
    />,
    { i18nInstance: i18n },
  );

const rowOf = (payee: string) => {
  const row = screen.getAllByRole("listitem").find((item) => within(item).queryByText(payee) ?? within(item).queryByDisplayValue(payee));
  if (!row) throw new Error(`row ${payee} missing`);
  return row;
};

afterEach(() => {
  mockIsMobile = false;
  vi.useRealTimers();
});

describe("BudgetTransactionList", () => {
  it("groups rows by day, newest first, with each day's net", () => {
    renderList();

    const [newest, older] = screen.getAllByRole("region");
    expect(within(newest).getByRole("heading")).toHaveTextContent("Thursday, November 12");
    expect(within(newest).getByRole("heading").parentElement).toHaveTextContent("-PLN 86.00");
    expect(within(older).getByRole("heading")).toHaveTextContent("Tuesday, November 3");
    expect(within(older).getByRole("heading").parentElement).toHaveTextContent("-PLN 25.00");
    expect(within(older).getAllByRole("listitem").map((row) => within(row).getByText(/Biedronka|Lidl/).textContent)).toEqual([
      "Lidl",
      "Biedronka",
    ]);
  });

  it("read-only, shows category, account and description, and Uncategorized for a row without a category", () => {
    renderList();

    // One line, each in its own column: category, then account
    expect(within(rowOf("Biedronka")).getByText("Groceries")).toBeInTheDocument();
    expect(within(rowOf("Biedronka")).getByText("mBank")).toBeInTheDocument();
    expect(within(rowOf("Lidl")).getByText("Uncategorized")).toBeInTheDocument();
    expect(within(rowOf("Lidl")).getByText("Cash")).toBeInTheDocument();
    expect(screen.getByText("milk")).toBeInTheDocument();
  });

  it("marks only a shared account's rows with the Users marker after the account name", () => {
    const withShared = accounts.map((account) =>
      account.id === "cash"
        ? { ...account, shared: true, members: [{ uid: "me", username: "Me" }, { uid: "tomek", username: "Tomek" }] }
        : account,
    );
    renderWithProviders(
      <BudgetTransactionList
        days={buildMonthLedger({ month: "2026-11", transactions, accounts: withShared }).days}
        categories={categories}
        accounts={withShared}
        mainCurrency="PLN"
      />,
      { i18nInstance: i18n, user: createMockUser({ uid: "me" }) },
    );

    const marker = within(rowOf("Lidl")).getByRole("button", { name: /^Shared account\. Tomek sees and edits/ });
    expect(marker.previousElementSibling).toHaveTextContent("Cash");
    expect(within(rowOf("Biedronka")).queryByRole("button", { name: /Shared account/ })).not.toBeInTheDocument();
  });

  it("shows a foreign-currency amount with its main-currency amount", () => {
    renderList();

    const row = rowOf("Zalando");
    expect(within(row).getByText("-€20.00")).toBeInTheDocument();
    expect(within(row).getByText("-PLN 86.00")).toBeInTheDocument();
  });

  it("expands a row into date, account, source file and amount, with Edit and Delete", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const onEdit = vi.fn();
    renderList({ onDelete, onEdit });

    await user.click(screen.getByRole("button", { name: "Details of Zalando" }));
    const row = rowOf("Zalando");
    // One details line: date · account · source · how the amount splits
    const meta = within(row).getByText(/^Thursday, November 12, 2026 · /);
    expect(meta).toHaveTextContent("imported from millennium-2026-11.csv");
    expect(meta).toHaveTextContent("€20.00 = PLN 86.00 at the rate 4.3 from Nov 10, 2026");

    await user.click(within(row).getByRole("button", { name: "Edit" }));
    await user.click(within(row).getByRole("button", { name: "Delete" }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ payee: "Zalando" }));
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ payee: "Zalando" }));
  });

  describe("split-offs, exclusion and refunds", () => {
    const splitActions = () => ({
      onToggleExcluded: vi.fn(),
      onSplitOff: vi.fn(),
      onEditSplitOff: vi.fn(),
      onToggleSplitOffExcluded: vi.fn(),
      onRemoveSplitOff: vi.fn(),
      onLinkRefund: vi.fn(),
      onUnlinkRefund: vi.fn(),
    });
    const lamp = { id: "lamp", amount: 300, categoryId: "shopping", note: "Lamp", excluded: false };
    const gift = { id: "gift", amount: 200, categoryId: null, note: "Gift", excluded: true };
    const split = tx({ payee: "Ikea", amount: 1250, splitOffs: [lamp, gift] });

    it("shows a split transaction's rest of its bank amount, with its split-offs inside the open row (excluded greyed)", async () => {
      const user = userEvent.setup();
      renderList({ days: buildMonthLedger({ month: "2026-11", transactions: [split], accounts }).days });

      const row = rowOf("Ikea");
      expect(within(row).getByText("-PLN 7.50")).toBeInTheDocument();
      expect(within(row).queryByText(/PLN 12\.50/)).not.toBeInTheDocument();
      expect(within(row).getByText("2 split off")).toBeInTheDocument();
      expect(within(row).queryByRole("list", { name: "Split-offs of Ikea" })).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Details of Ikea" }));
      expect(within(row).getByText(/bank amount PLN 12.50 − PLN 5.00 split off = PLN 7.50 stays here/)).toBeInTheDocument();
      const splitOffs = within(row).getByRole("list", { name: "Split-offs of Ikea" });
      expect(within(splitOffs).getByText("Lamp")).toBeInTheDocument();
      expect(within(splitOffs).getByText("-PLN 3.00")).toBeInTheDocument();
      expect(within(splitOffs).getByText("Excluded")).toBeInTheDocument();
    });

    it("offers Split off, Link a refund and Exclude on an expense, and acts on a split-off", async () => {
      const user = userEvent.setup();
      const actions = splitActions();
      renderList({ splitActions: actions, days: buildMonthLedger({ month: "2026-11", transactions: [split], accounts }).days });

      await user.click(screen.getByRole("button", { name: "Details of Ikea" }));
      const row = rowOf("Ikea");
      // Split off is the row's own icon, with the count of split-offs on it (no badge beside the category)
      const splitButton = within(row).getByRole("button", { name: "Split off part of Ikea" });
      expect(splitButton).toHaveTextContent("2");
      expect(within(row).getAllByText("2 split off")).toHaveLength(1);
      await user.click(splitButton);
      await user.click(within(row).getByRole("button", { name: "Link a refund" }));
      await user.click(within(row).getByRole("button", { name: "Exclude" }));
      expect(actions.onSplitOff).toHaveBeenCalledWith(expect.objectContaining({ payee: "Ikea" }));
      expect(actions.onLinkRefund).toHaveBeenCalledWith(expect.objectContaining({ payee: "Ikea" }));
      expect(actions.onToggleExcluded).toHaveBeenCalledOnce();

      await user.click(screen.getByRole("button", { name: "Details of split-off Gift" }));
      await user.click(screen.getByRole("button", { name: "Restore" }));
      await user.click(screen.getByRole("button", { name: "Remove part" }));
      expect(actions.onToggleSplitOffExcluded).toHaveBeenCalledWith(expect.anything(), gift);
      expect(actions.onRemoveSplitOff).toHaveBeenCalledWith(expect.anything(), gift);
    });

    it("a linked refund shows Refund and offers Unlink instead of Restore", async () => {
      const user = userEvent.setup();
      const actions = splitActions();
      const refund = tx({
        payee: "Zwrot Ikea",
        type: "income",
        categoryId: null,
        excluded: true,
        refundOf: { transactionId: "buy", accountId: "main", month: "2026-11", splitOffId: "s" },
      });
      renderList({ splitActions: actions, days: groupTransactionsByDay([refund], accounts) });

      await user.click(screen.getByRole("button", { name: "Details of Zwrot Ikea" }));
      const row = rowOf("Zwrot Ikea");
      expect(within(row).getByText("Refund")).toBeInTheDocument();
      expect(within(row).getByText(/Linked to a purchase, not counted as income/)).toBeInTheDocument();
      expect(within(row).queryByRole("button", { name: "Restore" })).not.toBeInTheDocument();
      expect(within(row).queryByRole("button", { name: "Split off part of Zwrot Ikea" })).not.toBeInTheDocument();
      await user.click(within(row).getByRole("button", { name: "Unlink refund" }));
      expect(actions.onUnlinkRefund).toHaveBeenCalledWith({ transactionId: "Zwrot Ikea", accountId: "main", month: "2026-11" });
    });
  });

  describe("on desktop, with onUpdate", () => {
    it("saves payee, description and amount edited in place; an empty payee or a bad amount reverts", async () => {
      const user = userEvent.setup();
      const onUpdate = vi.fn();
      renderList({ onUpdate });

      const payee = screen.getByRole("textbox", { name: "Payee of Lidl" });
      await user.clear(payee);
      await user.type(payee, "Lidl Polska{Enter}");
      await user.type(screen.getByRole("textbox", { name: "Description of Biedronka" }), "weekly{Enter}");
      const amount = screen.getByRole("textbox", { name: "Amount of Zalando" });
      await user.clear(amount);
      await user.type(amount, "30,5{Enter}");

      expect(onUpdate.mock.calls).toEqual([
        [expect.objectContaining({ payee: "Lidl" }), { payee: "Lidl Polska" }],
        [expect.objectContaining({ payee: "Biedronka" }), { description: "weekly" }],
        // Converted at the stored rate
        [expect.objectContaining({ payee: "Zalando" }), { amount: 3050, amountMain: 13115 }],
      ]);

      onUpdate.mockClear();
      await user.clear(amount);
      await user.type(amount, "abc{Enter}");
      const biedronka = screen.getByDisplayValue("Biedronka");
      await user.clear(biedronka);
      await user.tab();
      expect(onUpdate).not.toHaveBeenCalled();
      expect(amount).toHaveValue("20.00");
      expect(screen.getByDisplayValue("Biedronka")).toBeInTheDocument();
    });

    it("confirms a guessed category with one click on its icon", async () => {
      const user = userEvent.setup();
      const onUpdate = vi.fn();
      renderList({
        onUpdate,
        days: buildMonthLedger({ month: "2026-11", transactions: [tx({ confirmed: false })], accounts }).days,
      });

      await user.click(screen.getByRole("button", { name: "Confirm category Groceries" }));

      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ payee: "Biedronka" }), { confirmed: true });
    });

    it("shows read-only rows while actions are disabled", () => {
      renderList({ onUpdate: vi.fn(), actionsDisabled: true });

      expect(screen.queryByRole("textbox", { name: "Amount of Zalando" })).not.toBeInTheDocument();
    });
  });

  it("selects with Ctrl + click, Shift + click a range, or each row's checkbox", async () => {
    const user = userEvent.setup();
    renderList();
    const isSelected = (payee: string) => screen.getByRole("checkbox", { name: `Select ${payee}` });

    // Shift + click only extends a selection: with nothing selected yet it is a plain click (it expands the row)
    await user.keyboard("{Shift>}");
    await user.click(within(rowOf("Biedronka")).getByText("Biedronka"));
    await user.keyboard("{/Shift}");
    expect(screen.queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
    expect(screen.getByText(/added by hand|imported from/)).toBeInTheDocument();
    await user.click(within(rowOf("Biedronka")).getByText("Biedronka"));

    await user.keyboard("{Control>}");
    await user.click(within(rowOf("Zalando")).getByText("Zalando"));
    await user.keyboard("{/Control}");
    expect(isSelected("Zalando")).toBeChecked();

    await user.keyboard("{Shift>}");
    await user.click(within(rowOf("Biedronka")).getByText("Biedronka"));
    await user.keyboard("{/Shift}");
    expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(3);

    await user.click(isSelected("Lidl"));
    expect(isSelected("Lidl")).not.toBeChecked();
    expect(isSelected("Biedronka")).toBeChecked();
    // A selection click never expands the row
    expect(screen.queryByText(/added by hand|imported from/)).not.toBeInTheDocument();
  });

  describe("on the phone", () => {
    it("shows plain rows that expand on tap", async () => {
      mockIsMobile = true;
      const user = userEvent.setup();
      renderList({ onUpdate: vi.fn() });

      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
      expect(within(rowOf("Lidl")).getByText("Uncategorized · milk")).toBeInTheDocument();
      expect(within(rowOf("Lidl")).getByText("Cash")).toBeInTheDocument();

      await user.click(screen.getByText("Lidl"));
      expect(within(rowOf("Lidl")).getByText(/added by hand|imported from/)).toBeInTheDocument();
      // The expanded row holds the category picker
      expect(within(rowOf("Lidl")).getByLabelText("Category of Lidl")).toBeInTheDocument();
    });

    it("takes a missing amount (an import row the file gives none) in a field beside the row", async () => {
      mockIsMobile = true;
      const user = userEvent.setup();
      const onUpdate = vi.fn();
      renderList({ onUpdate, isAmountMissing: ({ payee }) => payee === "Lidl" });

      const field = screen.getByRole("textbox", { name: "Amount of Lidl" });
      await user.type(field, "12,50{Enter}");

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ payee: "Lidl" }),
        expect.objectContaining({ amount: 1250 }),
      );
    });

    it("selects on a long-press, then toggles rows on tap", () => {
      mockIsMobile = true;
      vi.useFakeTimers();
      renderList();

      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
      const lidl = within(rowOf("Lidl")).getByRole("button");
      fireEvent.pointerDown(lidl);
      act(() => vi.advanceTimersByTime(500));
      fireEvent.pointerUp(lidl);
      fireEvent.click(lidl);
      expect(screen.getByRole("checkbox", { name: "Select Lidl" })).toBeChecked();

      fireEvent.click(within(rowOf("Biedronka")).getByText("Biedronka"));
      expect(screen.getByRole("checkbox", { name: "Select Biedronka" })).toBeChecked();
      expect(screen.queryByText(/added by hand|imported from/)).not.toBeInTheDocument();
    });
  });

  it("marks rows of a recurring transaction and offers Make recurring on the others", async () => {
    const user = userEvent.setup();
    const onMakeRecurring = vi.fn();
    renderList({ recurringIds: new Set(["Biedronka"]), onMakeRecurring });

    expect(within(rowOf("Biedronka")).getByText("Recurring")).toBeInTheDocument();
    expect(within(rowOf("Zalando")).queryByText("Recurring")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Details of Biedronka" }));
    expect(within(rowOf("Biedronka")).queryByRole("button", { name: "Make recurring" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Details of Zalando" }));
    await user.click(within(rowOf("Zalando")).getByRole("button", { name: "Make recurring" }));
    expect(onMakeRecurring).toHaveBeenCalledWith(expect.objectContaining({ payee: "Zalando" }));
  });

  describe("rendering (#355)", () => {
    // A row slot renders exactly when its row does
    const renders = new Map<string, number>();
    const CountRenders: TransactionRowSlot = ({ transaction }) => {
      renders.set(transaction.payee, (renders.get(transaction.payee) ?? 0) + 1);
      return null;
    };
    const rendered = () => [...renders].filter(([, count]) => count > 0).map(([payee]) => payee);
    beforeEach(() => renders.clear());

    // As Transactions: the rows come back from the store, an edited one as a new object
    const EditableList = () => {
      const [rows, setRows] = useState(transactions);
      const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
      const days = useMemo(() => buildMonthLedger({ month: "2026-11", transactions: rows, accounts }).days, [rows]);
      return (
        <BudgetTransactionList
          days={days}
          categories={categories}
          accounts={accounts}
          mainCurrency="PLN"
          expandable
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          // New callbacks every render, as the views pass them
          onUpdate={(transaction, patch) =>
            setRows((current) => current.map((row) => (row.id === transaction.id ? { ...row, ...patch } : row)))
          }
          onEdit={() => undefined}
          RowStart={CountRenders}
        />
      );
    };

    it("re-renders only the rows a selection, an amount commit or an expand changes", async () => {
      const user = userEvent.setup();
      renderWithProviders(<EditableList />, { i18nInstance: i18n });
      renders.clear();

      await user.keyboard("{Control>}");
      await user.click(screen.getByRole("textbox", { name: "Payee of Zalando" }));
      await user.keyboard("{/Control}");
      expect(screen.getByRole("checkbox", { name: "Select Zalando" })).toBeChecked();
      expect(rendered()).toEqual(["Zalando"]);

      renders.clear();
      const amount = screen.getByRole("textbox", { name: "Amount of Lidl" });
      await user.clear(amount);
      await user.type(amount, "7{Enter}");
      expect(screen.getByRole("textbox", { name: "Amount of Lidl" })).toHaveValue("7.00");
      expect(rendered()).toEqual(["Lidl"]);

      renders.clear();
      await user.click(screen.getByRole("button", { name: "Details of Biedronka" }));
      expect(screen.getByRole("button", { name: "Details of Biedronka" })).toHaveAttribute("aria-expanded", "true");
      expect(rendered()).toEqual(["Biedronka"]);
    });

    it("Shift + click after a selection made elsewhere still extends it (read at click time)", async () => {
      const user = userEvent.setup();
      renderWithProviders(<EditableList />, { i18nInstance: i18n });

      await user.click(screen.getByRole("checkbox", { name: "Select Zalando" }));
      await user.keyboard("{Shift>}");
      await user.click(screen.getByRole("textbox", { name: "Payee of Biedronka" }));
      await user.keyboard("{/Shift}");
      expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(3);
    });

    it("shows every row in the end, past the first batch", async () => {
      const many = Array.from({ length: FIRST_ROWS + 15 }, (_, index) =>
        tx({ payee: `Shop ${index}`, date: `2026-11-${String(1 + (index % 28)).padStart(2, "0")}` }),
      );
      renderList({ days: groupTransactionsByDay(many, accounts) });

      expect(await screen.findAllByRole("listitem")).toHaveLength(FIRST_ROWS + 15);
    });
  });
});
