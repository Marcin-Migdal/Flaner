import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Settlement, SplitGroup } from "../../../../api/splits";
import { SettlementsTab } from "./SettlementsTab";

const mockUser = createMockUser({ uid: "user-1" });

const deleteSettlementMock = vi.fn((_params, options?: { onSuccess?: () => void }) => {
  options?.onSuccess?.();
  return Promise.resolve();
});
const confirmSettlementMock = vi.fn();

vi.mock("../../../../hooks/api/mutation", () => ({
  useDeleteSettlementMutation: () => ({ mutateAsync: deleteSettlementMock, isPending: false }),
  useConfirmSettlementMutation: () => ({ mutate: confirmSettlementMock, isPending: false }),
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
  totalSpent: {},
  balances: {},
  pairBalances: {},
  expensesCount: 0,
  settlementsCount: 1,
  version: 7,
  status: "active",
  createdAt: 1,
  updatedAt: 1,
};

const settlement = (id: string, overrides: Partial<Settlement> = {}): Settlement => ({
  id,
  groupId: "grp-1",
  payerId: "user-2",
  receiverId: "user-1",
  amount: 750,
  currency: "EUR",
  note: "",
  status: "confirmed",
  date: "2026-08-13",
  createdBy: "user-2",
  createdAt: 1,
  ...overrides,
});

const renderTab = (settlements: Settlement[], isLoading = false) =>
  renderWithProviders(
    <SettlementsTab
      group={mockGroup}
      settlements={settlements}
      isLoading={isLoading}
      getMember={(id) => ({ id, name: id, isCurrentUser: id === "user-1" })}
      getMemberName={(id) => (id === "user-1" ? "You" : "Bob")}
    />,
    { user: mockUser },
  );

describe("SettlementsTab", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the empty state without payments and skeletons while loading", () => {
    renderTab([]);
    expect(screen.getByText("splits.settlements.emptyTitle")).toBeInTheDocument();

    const { container } = renderTab([], true);
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(3);
  });

  it("lists waiting and confirmed payments together, newest first", () => {
    renderTab([
      settlement("a", { note: "oldest", date: "2026-08-01" }),
      settlement("b", { note: "same day, added later", date: "2026-08-20", createdAt: 5 }),
      settlement("c", { note: "same day, added first", date: "2026-08-20", createdAt: 2, status: "pending" }),
    ]);

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("same day, added later");
    expect(rows[1]).toHaveTextContent("same day, added first");
    expect(rows[2]).toHaveTextContent("oldest");
  });

  it("confirms a waiting payment with the group's version, without asking again", async () => {
    const user = userEvent.setup();
    renderTab([settlement("stl-1", { status: "pending" })]);

    await user.click(screen.getByRole("button", { name: "splits.settlements.confirm" }));

    expect(confirmSettlementMock).toHaveBeenCalledWith({ groupId: "grp-1", settlementId: "stl-1", expectedVersion: 7 });
  });

  it("asks before rejecting a waiting payment, then removes it", async () => {
    const user = userEvent.setup();
    renderTab([settlement("stl-1", { status: "pending" })]);

    await user.click(screen.getByRole("button", { name: "splits.settlements.reject" }));
    expect(screen.getByText("splits.settlements.rejectTitle")).toBeInTheDocument();
    expect(deleteSettlementMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "splits.settlements.rejectAction" }));
    expect(deleteSettlementMock).toHaveBeenCalledWith({ groupId: "grp-1", settlementId: "stl-1" }, expect.any(Object));
    expect(screen.queryByText("splits.settlements.rejectTitle")).not.toBeInTheDocument();
  });

  it("deletes a payment from its menu after a confirmation that can be cancelled", async () => {
    const user = userEvent.setup();
    renderTab([settlement("stl-1")]);

    const openDelete = async () => {
      await user.click(screen.getByRole("button", { name: "splits.settlements.rowActions" }));
      await user.click(screen.getByRole("menuitem", { name: "splits.actions.delete" }));
    };
    await openDelete();
    await user.click(screen.getByRole("button", { name: "splits.actions.cancel" }));
    expect(deleteSettlementMock).not.toHaveBeenCalled();

    await openDelete();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "splits.actions.delete" }));
    expect(deleteSettlementMock).toHaveBeenCalledWith({ groupId: "grp-1", settlementId: "stl-1" }, expect.any(Object));
  });
});
