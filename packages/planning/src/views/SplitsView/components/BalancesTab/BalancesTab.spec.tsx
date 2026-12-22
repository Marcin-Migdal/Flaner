import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Settlement, SplitGroup } from "../../../../api/splits";
import type { SplitGroupMember } from "../../../../hooks/useSplitGroupMembers";
import type { Debt } from "../../../../utils/debtSimplification";
import { BalancesTab } from "./BalancesTab";

const mockUser = createMockUser({ uid: "user-1" });

const mockGroup: SplitGroup = {
  id: "grp-1",
  name: "Eurotrip",
  description: "",
  defaultCurrency: "EUR",
  lastUsedCurrency: "EUR",
  createdBy: "user-1",
  participants: ["user-1", "user-2", "user-3"],
  formerParticipants: [],
  simplifyDebts: true,
  totalSpent: { EUR: 6000 },
  balances: { EUR: { "user-1": 2500, "user-2": -3000, "user-3": 500 } },
  pairBalances: {},
  expensesCount: 1,
  settlementsCount: 0,
  status: "active",
  createdAt: 1,
  updatedAt: 1,
};

const members: SplitGroupMember[] = [
  { id: "user-1", name: "Alice", isCurrentUser: true },
  { id: "user-2", name: "Bob", isCurrentUser: false },
  { id: "user-3", name: "Carol", isCurrentUser: false },
];

const debts: Debt[] = [
  { from: "user-2", to: "user-1", amount: 2500, currency: "EUR" },
  { from: "user-2", to: "user-3", amount: 500, currency: "EUR" },
];

const pending = (amount: number): Settlement => ({
  id: "set-1",
  groupId: "grp-1",
  payerId: "user-2",
  receiverId: "user-1",
  amount,
  currency: "EUR",
  date: "2026-06-01",
  note: "",
  status: "pending",
  createdBy: "user-2",
  createdAt: 1,
});

const renderTab = ({
  group = mockGroup,
  shownDebts = debts,
  settlements = [],
}: { group?: SplitGroup; shownDebts?: Debt[]; settlements?: Settlement[] } = {}) => {
  const onSettleDebt = vi.fn();
  renderWithProviders(
    <BalancesTab
      group={group}
      members={members}
      settlements={settlements}
      debts={shownDebts}
      getMember={(id) => members.find((member) => member.id === id) ?? members[0]}
      getMemberName={(id) => (id === "user-1" ? "splits.you" : (members.find((member) => member.id === id)?.name ?? id))}
      onSettleDebt={onSettleDebt}
    />,
    { user: mockUser },
  );
  const [debtList, peopleList] = screen.getAllByRole("list");
  return { onSettleDebt, debtRows: within(debtList).queryAllByRole("listitem"), peopleList };
};

describe("BalancesTab", () => {
  it("offers to settle only the user's own debts", async () => {
    const user = userEvent.setup();
    const { onSettleDebt, debtRows } = renderTab();

    expect(debtRows).toHaveLength(2);
    expect(within(debtRows[1]).queryByRole("button")).not.toBeInTheDocument();

    await user.click(within(debtRows[0]).getByRole("button", { name: "splits.balances.settle" }));
    expect(onSettleDebt).toHaveBeenCalledWith(debts[0]);
  });

  it("shows the waiting part of a debt", () => {
    const partly = renderTab({ settlements: [pending(1000)] });
    expect(partly.debtRows[0]).toHaveTextContent("splits.balances.pending");
    expect(within(partly.debtRows[0]).getByRole("button")).toBeInTheDocument();
  });

  it("has no settle button once the whole debt waits for a confirmation", () => {
    const { debtRows } = renderTab({ settlements: [pending(2500)] });

    expect(debtRows[0]).toHaveTextContent("splits.balances.pending");
    expect(within(debtRows[0]).queryByRole("button")).not.toBeInTheDocument();
  });

  it("lists people from the highest balance to the lowest, with a sign and a description", () => {
    const { peopleList } = renderTab();
    const rows = within(peopleList).getAllByRole("listitem");

    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/Alice.*splits\.balances\.getsBack.*\+.*25/),
      expect.stringMatching(/Carol.*splits\.balances\.getsBack.*\+.*5/),
      expect.stringMatching(/Bob.*splits\.balances\.owes.*−.*30/),
    ]);
  });

  it("shows every currency of a person, the group's own first", () => {
    const { peopleList } = renderTab({
      group: { ...mockGroup, balances: { ...mockGroup.balances, CHF: { "user-1": -700, "user-2": 700 } } },
    });
    const alice = within(peopleList).getAllByRole("listitem")[0];

    expect(alice).toHaveTextContent(/splits\.balances\.mixed.*\+.*25.*−.*7/);
  });

  it("says that everyone is settled up when there are no debts", () => {
    renderWithProviders(
      <BalancesTab
        group={{ ...mockGroup, balances: {} }}
        members={members}
        settlements={[]}
        debts={[]}
        getMember={() => members[0]}
        getMemberName={(id) => id}
        onSettleDebt={vi.fn()}
      />,
      { user: mockUser },
    );

    expect(screen.getByText("splits.balances.allSettled")).toBeInTheDocument();
    expect(screen.getAllByText("splits.balances.settled")).toHaveLength(3);
  });
});
