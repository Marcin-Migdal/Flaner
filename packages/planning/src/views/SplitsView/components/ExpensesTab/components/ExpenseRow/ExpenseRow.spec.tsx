import { renderWithProviders } from "@flaner/test-utils";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Expense } from "../../../../../../api/splits";
import { ExpenseRow } from "./ExpenseRow";

const ownExpense: Expense = {
  id: "exp-1",
  groupId: "grp-1",
  title: "Dinner in Rome",
  amount: 6000,
  currency: "EUR",
  category: "food",
  paidBy: "user-1",
  splitType: "equally",
  splits: [
    { userId: "user-1", amount: 2000 },
    { userId: "user-2", amount: 4000 },
  ],
  date: "2026-08-10",
  createdBy: "user-1",
  createdAt: 1700000000000,
};

const renderRow = (expense: Partial<Expense> = {}, currentUserId = "user-1") => {
  const handlers = { onEdit: vi.fn(), onDelete: vi.fn() };
  renderWithProviders(
    <ul>
      <ExpenseRow
        expense={{ ...ownExpense, ...expense }}
        currentUserId={currentUserId}
        getMemberName={(id) => id}
        {...handlers}
      />
    </ul>,
  );
  return handlers;
};

const menuButton = () => screen.queryByRole("button", { name: "splits.expenses.rowActions" });

describe("ExpenseRow", () => {
  it("shows what the others owe the user who paid, and lets the author edit and delete", async () => {
    const user = userEvent.setup();
    const { onEdit, onDelete } = renderRow();

    expect(screen.getByRole("listitem")).toHaveTextContent(/splits\.expenses\.youPay.*\+.*40.*splits\.expenses\.lent/);

    await user.click(screen.getByRole("button", { name: "splits.expenses.rowActions" }));
    await user.click(screen.getByRole("menuitem", { name: "splits.actions.edit" }));
    expect(onEdit).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "splits.expenses.rowActions" }));
    await user.click(screen.getByRole("menuitem", { name: "splits.actions.delete" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("shows the user's share of someone else's expense, without a menu", () => {
    renderRow({}, "user-2");

    expect(screen.getByRole("listitem")).toHaveTextContent(/splits\.expenses\.paidBy.*−.*40.*splits\.expenses\.borrowed/);
    expect(menuButton()).not.toBeInTheDocument();
  });

  it("says when the expense does not concern the user", () => {
    renderRow({}, "user-3");

    expect(screen.getByText("splits.expenses.notInvolved")).toBeInTheDocument();
  });

  it("shows the conversion, and treats the payer as the author of an old expense without one", () => {
    renderRow({
      createdBy: "",
      conversion: {
        originalAmount: 1000,
        originalCurrency: "USD",
        rate: 0.92,
        rateDate: "2026-08-10",
        convertedAt: 1700000000000,
        originalSplits: [],
      },
    });

    expect(screen.getByText(/splits\.conversion\.original/)).toBeInTheDocument();
    expect(menuButton()).toBeInTheDocument();
  });
});
