import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Settlement } from "../../../../../../api/splits";
import { SettlementRow } from "./SettlementRow";

const mockUser = createMockUser({ uid: "user-1" });

/** Reported by Bob: waits for the user's confirmation. */
const pendingSettlement: Settlement = {
  id: "stl-1",
  groupId: "grp-1",
  payerId: "user-2",
  receiverId: "user-1",
  amount: 1500,
  currency: "EUR",
  note: "",
  status: "pending",
  date: "2026-08-16",
  createdBy: "user-2",
  createdAt: 1700000000000,
};

const names: Record<string, string> = { "user-1": "You", "user-2": "Bob", "user-3": "Carol" };

const renderRow = (settlement: Partial<Settlement> = {}, isBusy = false) => {
  const handlers = { onConfirm: vi.fn(), onReject: vi.fn(), onDelete: vi.fn() };
  renderWithProviders(
    <ul>
      <SettlementRow
        settlement={{ ...pendingSettlement, ...settlement }}
        currentUserId="user-1"
        getMember={(id) => ({ id, name: names[id], isCurrentUser: id === "user-1" })}
        getMemberName={(id) => names[id]}
        isBusy={isBusy}
        {...handlers}
      />
    </ul>,
    { user: mockUser },
  );
  return handlers;
};

const confirmButton = () => screen.queryByRole("button", { name: "splits.settlements.confirm" });
const rejectButton = () => screen.queryByRole("button", { name: "splits.settlements.reject" });
const menuButton = () => screen.queryByRole("button", { name: "splits.settlements.rowActions" });

describe("SettlementRow", () => {
  it("lets the receiver of a waiting payment confirm or reject it", async () => {
    const user = userEvent.setup();
    const { onConfirm, onReject } = renderRow();

    expect(screen.getByText("splits.settlements.waiting")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "splits.settlements.confirm" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "splits.settlements.reject" }));
    expect(onReject).toHaveBeenCalledTimes(1);
  });

  it("blocks the answers while another payment is being confirmed", () => {
    renderRow({}, true);

    expect(confirmButton()).toBeDisabled();
    expect(rejectButton()).toBeDisabled();
  });

  it("only marks a payment the user reported as waiting, and lets them delete it", async () => {
    const user = userEvent.setup();
    const { onDelete } = renderRow({ payerId: "user-1", receiverId: "user-2" });

    expect(screen.getByText("splits.settlements.waiting")).toBeInTheDocument();
    expect(confirmButton()).not.toBeInTheDocument();
    expect(rejectButton()).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "splits.settlements.rowActions" }));
    await user.click(screen.getByRole("menuitem", { name: "splits.actions.delete" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("has no answers and no menu for a payment between other people", () => {
    renderRow({ payerId: "user-2", receiverId: "user-3" });

    expect(confirmButton()).not.toBeInTheDocument();
    expect(menuButton()).not.toBeInTheDocument();
  });

  it("treats a payment without a status as confirmed and shows its note and conversion", () => {
    renderRow({
      status: undefined,
      note: "For the tickets",
      conversion: { originalAmount: 1700, originalCurrency: "USD", rate: 0.88, rateDate: "2026-08-16", convertedAt: 1 },
    });

    expect(screen.queryByText("splits.settlements.waiting")).not.toBeInTheDocument();
    expect(confirmButton()).not.toBeInTheDocument();
    expect(screen.getByText(/For the tickets · splits\.conversion\.original/)).toBeInTheDocument();
  });
});
