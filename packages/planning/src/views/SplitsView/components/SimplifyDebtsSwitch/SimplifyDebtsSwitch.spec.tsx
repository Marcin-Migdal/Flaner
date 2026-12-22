import { renderWithProviders } from "@flaner/test-utils";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { SplitGroup } from "../../../../api/splits";
import { SimplifyDebtsSwitch } from "./SimplifyDebtsSwitch";

const updateGroupMock = vi.fn();
vi.mock("../../../../hooks/api/mutation", () => ({
  useUpdateSplitGroupMutation: () => ({ mutate: updateGroupMock, isPending: false }),
}));

const group: SplitGroup = {
  id: "grp-1",
  name: "Eurotrip",
  description: "",
  defaultCurrency: "EUR",
  lastUsedCurrency: "EUR",
  createdBy: "user-1",
  participants: ["user-1"],
  formerParticipants: [],
  totalSpent: {},
  balances: {},
  pairBalances: {},
  expensesCount: 0,
  settlementsCount: 0,
  status: "active",
  createdAt: 1,
  updatedAt: 1,
};

describe("SimplifyDebtsSwitch", () => {
  it("is off for a group without the setting and saves the change", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SimplifyDebtsSwitch group={group} />);

    const toggle = screen.getByLabelText("splits.balances.simplify");
    expect(toggle).not.toBeChecked();
    await user.click(toggle);

    expect(updateGroupMock).toHaveBeenCalledWith({ groupId: "grp-1", data: { simplifyDebts: true } });
  });

  it("is on for a group that simplifies debts", () => {
    renderWithProviders(<SimplifyDebtsSwitch group={{ ...group, simplifyDebts: true }} />);

    expect(screen.getByLabelText("splits.balances.simplify")).toBeChecked();
  });
});
