import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import type { SplitGroup } from "../../../../../../api/splits";
import { SplitGroupCard } from "./SplitGroupCard";

const mockUser = createMockUser({ uid: "user-1", username: "Alice", email: "alice@flaner.app" });

const mockGroup: SplitGroup = {
  id: "grp-1",
  name: "Eurotrip 2026",
  description: "",
  defaultCurrency: "EUR",
  lastUsedCurrency: "EUR",
  createdBy: "user-1",
  participants: ["user-1", "user-2"],
  formerParticipants: [],
  simplifyDebts: false,
  totalSpent: { EUR: 200 },
  balances: {},
  pairBalances: {},
  expensesCount: 0,
  settlementsCount: 0,
  status: "active",
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

describe("SplitGroupCard", () => {
  it("renders group name and settled label when no debts exist", () => {
    renderWithProviders(
      <SplitGroupCard
        group={mockGroup}
        isActive={false}
        onSelect={vi.fn()}
      />,
      { user: mockUser },
    );

    expect(screen.getByText("Eurotrip 2026")).toBeInTheDocument();
    expect(screen.getByText("splits.list.settled")).toBeInTheDocument();
  });

  it("calls onSelect when main card area is clicked", async () => {
    const user = userEvent.setup();
    const onSelectMock = vi.fn();

    renderWithProviders(
      <SplitGroupCard
        group={mockGroup}
        isActive={true}
        onSelect={onSelectMock}
      />,
      { user: mockUser },
    );

    await user.click(screen.getByRole("button", { name: /Eurotrip 2026/i }));
    expect(onSelectMock).toHaveBeenCalledTimes(1);
  });

  it("renders the positive balance with simplified debts", () => {
    const simplifiedGroup: SplitGroup = {
      ...mockGroup,
      simplifyDebts: true,
      balances: { EUR: { "user-1": 5000, "user-2": -5000 } },
    };

    renderWithProviders(
      <SplitGroupCard
        group={simplifiedGroup}
        isActive={false}
        onSelect={vi.fn()}
      />,
      { user: mockUser },
    );

    expect(screen.getByText(/splits\.list\.onPlus/)).toBeInTheDocument();
  });

  it("renders the negative balance with pairwise debts", () => {
    const owingGroup: SplitGroup = {
      ...mockGroup,
      simplifyDebts: false,
      balances: { EUR: { "user-1": -3000, "user-2": 3000 } },
      pairBalances: { EUR: { "user-1__user-2": -3000 } },
    };

    renderWithProviders(
      <SplitGroupCard
        group={owingGroup}
        isActive={false}
        onSelect={vi.fn()}
      />,
      { user: mockUser },
    );

    expect(screen.getByText(/splits\.list\.onMinus/)).toBeInTheDocument();
  });

  it("renders correctly when user is unauthenticated", () => {

    renderWithProviders(
      <SplitGroupCard
        group={mockGroup}
        isActive={false}
        onSelect={vi.fn()}
      />,
      { user: null },
    );

    expect(screen.getByText("Eurotrip 2026")).toBeInTheDocument();
  });

  it("shows both directions in different currencies in one line, what the user owes first", () => {
    const group: SplitGroup = {
      ...mockGroup,
      balances: { EUR: { "user-1": 5000, "user-2": -5000 }, PLN: { "user-1": -3000, "user-2": 3000 } },
      pairBalances: { EUR: { "user-1__user-2": 5000 }, PLN: { "user-1__user-2": -3000 } },
    };
    renderWithProviders(<SplitGroupCard group={group} isActive={false} onSelect={vi.fn()} />, { user: mockUser });

    expect(screen.getByText("splits.list.onMinus · splits.list.onPlus")).toBeInTheDocument();
  });

  it("does not call debts that cancel out settled", () => {
    const group: SplitGroup = {
      ...mockGroup,
      participants: ["user-1", "user-2", "user-3"],
      pairBalances: { EUR: { "user-1__user-2": 3000, "user-1__user-3": -3000 } },
    };
    renderWithProviders(<SplitGroupCard group={group} isActive={false} onSelect={vi.fn()} />, { user: mockUser });

    expect(screen.getByText("splits.list.even")).toBeInTheDocument();
  });
});
