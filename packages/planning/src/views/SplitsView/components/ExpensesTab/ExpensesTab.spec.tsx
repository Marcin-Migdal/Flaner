import { describe, expect, it, vi } from "vitest";
import { screen, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import type { Expense, SplitGroup } from "../../../../api/splits";
import type { SplitGroupMember } from "../../../../hooks/useSplitGroupMembers";
import { ExpensesTab } from "./ExpensesTab";

const mockUser = createMockUser({ uid: "user-1", username: "Alice", email: "alice@flaner.app" });

const deleteExpenseMock = vi.fn().mockResolvedValue(undefined);

vi.mock("../../../../hooks/api/mutation", () => ({
  useDeleteExpenseMutation: () => ({ mutateAsync: deleteExpenseMock, isPending: false }),
}));

const mockGroup: SplitGroup = {
  id: "grp-1",
  name: "Eurotrip",
  description: "",
  defaultCurrency: "EUR",
  lastUsedCurrency: "EUR",
  createdBy: "user-1",
  participants: ["user-1", "user-2"],
  formerParticipants: [],
  simplifyDebts: false,
  totalSpent: { EUR: 6000 },
  balances: {},
  pairBalances: {},
  expensesCount: 2,
  settlementsCount: 1,
  status: "active",
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

const mockMembers: SplitGroupMember[] = [
  { id: "user-1", name: "Alice", avatarUrl: "", isCurrentUser: true },
  { id: "user-2", name: "Bob", avatarUrl: "", isCurrentUser: false },
];

const mockExpenses: Expense[] = [
  {
    id: "exp-1",
    groupId: "grp-1",
    title: "Gelato in Florence",
    amount: 1500,
    currency: "EUR",
    category: "food",
    paidBy: "user-1",
    splitType: "equally",
    splits: [
      { userId: "user-1", amount: 750 },
      { userId: "user-2", amount: 750 },
    ],
    date: "2026-08-12",
    createdBy: "user-1",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: "exp-2",
    groupId: "grp-1",
    title: "Taxi ride",
    amount: 2000,
    currency: "EUR",
    category: "transport",
    paidBy: "user-2",
    splitType: "equally",
    splits: [
      { userId: "user-1", amount: 1000 },
      { userId: "user-2", amount: 1000 },
    ],
    date: "2026-08-15",
    createdBy: "user-2",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
];

describe("ExpensesTab", () => {
  it("renders empty state when there are no items", () => {
    renderWithProviders(
      <ExpensesTab
        group={mockGroup}
        members={mockMembers}
        expenses={[]}
        isLoading={false}
        getMemberName={(id) => (id === "user-1" ? "Alice" : "Bob")}
        onEditExpense={vi.fn()}
      />,
      { user: mockUser },
    );

    expect(screen.getByText("splits.expenses.emptyTitle")).toBeInTheDocument();
  });

  it("groups expenses by month, newest first, with the month's total", () => {
    renderWithProviders(
      <ExpensesTab
        group={mockGroup}
        members={mockMembers}
        expenses={[{ ...mockExpenses[0], id: "exp-0", title: "Old coffee", date: "2026-07-30" }, ...mockExpenses]}
        isLoading={false}
        getMemberName={(id) => (id === "user-1" ? "Alice" : "Bob")}
        onEditExpense={vi.fn()}
      />,
      { user: mockUser },
    );

    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([
      expect.stringMatching(/^August 2026.*35/),
      expect.stringMatching(/^July 2026.*15/),
    ]);
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Taxi ride");
    expect(rows[1]).toHaveTextContent("Gelato in Florence");
    expect(rows[2]).toHaveTextContent("Old coffee");
  });

  it("renders loading skeletons when isLoading is true", () => {
    const { container } = renderWithProviders(
      <ExpensesTab
        group={mockGroup}
        members={mockMembers}
        expenses={[]}
        isLoading={true}
        getMemberName={(id) => (id === "user-1" ? "Alice" : "Bob")}
        onEditExpense={vi.fn()}
      />,
      { user: mockUser },
    );

    expect(container.querySelectorAll(".animate-pulse").length).toBe(3);
  });

  it("handles deleting an expense via confirmation popup", async () => {
    const user = userEvent.setup();
    deleteExpenseMock.mockImplementationOnce(async (_params, options) => {
      options?.onSuccess?.();
      return undefined;
    });

    renderWithProviders(
      <ExpensesTab
        group={mockGroup}
        members={mockMembers}
        expenses={mockExpenses}
        isLoading={false}
        getMemberName={(id) => (id === "user-1" ? "Alice" : "Bob")}
        onEditExpense={vi.fn()}
      />,
      { user: mockUser },
    );

    const openDelete = async () => {
      await user.click(screen.getByRole("button", { name: "splits.expenses.rowActions" }));
      await user.click(screen.getByRole("menuitem", { name: "splits.actions.delete" }));
    };
    await openDelete();

    expect(screen.getByText("splits.expenses.deleteTitle")).toBeInTheDocument();

    // Cancel first
    const cancelBtn = screen.getByRole("button", { name: "splits.actions.cancel" });
    await user.click(cancelBtn);
    expect(screen.queryByText("splits.expenses.deleteTitle")).not.toBeInTheDocument();

    // Reopen and confirm
    await openDelete();
    const expenseDialog = screen.getByRole("dialog");
    const confirmBtn = within(expenseDialog).getByRole("button", { name: "splits.actions.delete" });
    fireEvent.click(confirmBtn);

    expect(deleteExpenseMock).toHaveBeenCalledWith(
      { groupId: "grp-1", expenseId: "exp-1" },
      expect.any(Object),
    );
  });

  it("searches by title and clears everything from the empty result", async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <ExpensesTab
        group={mockGroup}
        members={mockMembers}
        expenses={mockExpenses}
        isLoading={false}
        getMemberName={(id) => (id === "user-1" ? "Alice" : "Bob")}
        onEditExpense={vi.fn()}
      />,
      { user: mockUser },
    );

    await user.click(screen.getByRole("button", { name: "splits.expenses.search" }));
    const searchInput = screen.getByRole("textbox", { name: "splits.expenses.search" });
    await user.type(searchInput, "TAXI");
    expect(screen.getByText("Taxi ride")).toBeInTheDocument();
    expect(screen.queryByText("Gelato in Florence")).not.toBeInTheDocument();

    await user.type(searchInput, " to the moon");
    expect(screen.getByText("splits.filters.noFilteredResults")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "splits.filters.reset" }));
    expect(screen.getByText("Gelato in Florence")).toBeInTheDocument();
    expect(searchInput).toHaveValue("");
  });

  it("triggers onEditExpense when clicking edit button", async () => {
    const user = userEvent.setup();
    const onEditMock = vi.fn();

    renderWithProviders(
      <ExpensesTab
        group={mockGroup}
        members={mockMembers}
        expenses={mockExpenses}
        isLoading={false}
        getMemberName={(id) => (id === "user-1" ? "Alice" : "Bob")}
        onEditExpense={onEditMock}
      />,
      { user: mockUser },
    );
    await user.click(screen.getByRole("button", { name: "splits.expenses.rowActions" }));
    await user.click(screen.getByRole("menuitem", { name: "splits.actions.edit" }));

    expect(onEditMock).toHaveBeenCalledWith(mockExpenses[0]);
  });

  it("filters expenses by category, payer, and scope", async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <ExpensesTab
        group={mockGroup}
        members={mockMembers}
        expenses={mockExpenses}
        isLoading={false}
        getMemberName={(id) => (id === "user-1" ? "Alice" : "Bob")}
        onEditExpense={vi.fn()}
      />,
      { user: mockUser },
    );

    // Open filter popover
    const filterBtn = screen.getByRole("button", { name: "splits.filters.title" });
    await user.click(filterBtn);

    // Filter by category: food
    const categorySelect = screen.getByLabelText("splits.filters.category");
    await user.selectOptions(categorySelect, "food");

    // Filter by payer: user-1
    const payerSelect = screen.getByLabelText("splits.filters.payer");
    await user.selectOptions(payerSelect, "user-1");

    // Filter by scope: paid_by_me
    const paidByMeBtn = screen.getByRole("button", { name: "splits.filters.scopePaidByMe" });
    await user.click(paidByMeBtn);

    const applyBtn = screen.getByRole("button", { name: "splits.filters.apply" });
    await user.click(applyBtn);

    expect(screen.getByText("Gelato in Florence")).toBeInTheDocument();
    expect(screen.queryByText("Taxi ride")).not.toBeInTheDocument();

    // Reopen and test scope: my_share
    await user.click(filterBtn);
    const myShareBtn = screen.getByRole("button", { name: "splits.filters.scopeMyShare" });
    await user.click(myShareBtn);
    const payerSelect2 = screen.getByLabelText("splits.filters.payer");
    const categorySelect2 = screen.getByLabelText("splits.filters.category");
    await user.selectOptions(payerSelect2, "user-2");
    await user.selectOptions(categorySelect2, "transport");
    const applyBtn2 = screen.getByRole("button", { name: "splits.filters.apply" });
    await user.click(applyBtn2);

    expect(screen.queryByText("Gelato in Florence")).not.toBeInTheDocument();
    expect(screen.getByText("Taxi ride")).toBeInTheDocument();
  });

  it("filters expenses by dateFrom and excludes non-matching dates", async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <ExpensesTab
        group={mockGroup}
        members={mockMembers}
        expenses={mockExpenses}
        isLoading={false}
        getMemberName={(id) => (id === "user-1" ? "Alice" : "Bob")}
        onEditExpense={vi.fn()}
      />,
      { user: mockUser },
    );

    const filterBtn = screen.getByRole("button", { name: "splits.filters.title" });
    await user.click(filterBtn);

    const datePickers = screen.getAllByRole("button", { name: /datePicker\.selectDate/ });
    if (datePickers[0]) {
      await user.click(datePickers[0]);
      const dayButtons = screen.getAllByRole("button");
      const day28 = dayButtons.find((btn) => btn.textContent?.trim() === "28");
      if (day28) {
        await user.click(day28);
      }
    }

    const applyBtn = screen.getByRole("button", { name: "splits.filters.apply" });
    await user.click(applyBtn);

    expect(screen.getByText("splits.filters.noFilteredResults")).toBeInTheDocument();
  });

  it("filters expenses by dateTo and excludes non-matching dates", async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <ExpensesTab
        group={mockGroup}
        members={mockMembers}
        expenses={[{ ...mockExpenses[0], date: "2099-01-01" }]}
        isLoading={false}
        getMemberName={(id) => (id === "user-1" ? "Alice" : "Bob")}
        onEditExpense={vi.fn()}
      />,
      { user: mockUser },
    );

    const filterBtn = screen.getByRole("button", { name: "splits.filters.title" });
    await user.click(filterBtn);

    const datePickers = screen.getAllByRole("button", { name: /datePicker\.selectDate/ });
    if (datePickers[1]) {
      await user.click(datePickers[1]);
      const dayButtons = screen.getAllByRole("button");
      const day1 = dayButtons.find((btn) => btn.textContent?.trim() === "1");
      if (day1) {
        await user.click(day1);
      }
    }

    const applyBtn = screen.getByRole("button", { name: "splits.filters.apply" });
    await user.click(applyBtn);

    expect(screen.getByText("splits.filters.noFilteredResults")).toBeInTheDocument();
  });

  it("filters expenses by payer only and excludes other payers", async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <ExpensesTab
        group={mockGroup}
        members={mockMembers}
        expenses={mockExpenses}
        isLoading={false}
        getMemberName={(id) => (id === "user-1" ? "Alice" : "Bob")}
        onEditExpense={vi.fn()}
      />,
      { user: mockUser },
    );

    const filterBtn = screen.getByRole("button", { name: "splits.filters.title" });
    await user.click(filterBtn);

    const payerSelect = screen.getByLabelText("splits.filters.payer");
    await user.selectOptions(payerSelect, "user-2");

    const applyBtn = screen.getByRole("button", { name: "splits.filters.apply" });
    await user.click(applyBtn);

    expect(screen.getByText("Taxi ride")).toBeInTheDocument();
    expect(screen.queryByText("Gelato in Florence")).not.toBeInTheDocument();
  });
});
