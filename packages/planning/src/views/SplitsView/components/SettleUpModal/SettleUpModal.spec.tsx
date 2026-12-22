import { toast } from "@flaner/shared/utils";
import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Settlement, SplitGroup } from "../../../../api/splits";
import type { SplitGroupMember } from "../../../../hooks/useSplitGroupMembers";
import type { Debt } from "../../../../utils/debtSimplification";
import { SettleUpModal, type SettleUpModalProps } from "./SettleUpModal";

const mockUser = createMockUser({ uid: "user-1", username: "Alice" });

vi.mock("@flaner/shared/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@flaner/shared/utils")>();
  return { ...actual, toast: { ...actual.toast, attention: vi.fn() } };
});

const createSettlementMock = vi.fn((_args, options?: { onSuccess?: () => void }) => {
  options?.onSuccess?.();
  return Promise.resolve("settle-id");
});
vi.mock("../../../../hooks/api/mutation", () => ({
  useCreateSettlementMutation: () => ({ mutateAsync: createSettlementMock, isPending: false }),
}));

// Alice owes Bob 20 and Carol 5; Dan owes Bob 10
const mockGroup: SplitGroup = {
  id: "grp-1",
  name: "Eurotrip 2026",
  description: "",
  defaultCurrency: "EUR",
  lastUsedCurrency: "EUR",
  createdBy: "user-1",
  participants: ["user-1", "user-2", "user-3", "user-4"],
  formerParticipants: [],
  simplifyDebts: false,
  totalSpent: { EUR: 0 },
  balances: { EUR: { "user-1": -2500, "user-2": 3000, "user-3": 500, "user-4": -1000 } },
  pairBalances: { EUR: { "user-1__user-2": -2000, "user-1__user-3": -500, "user-2__user-4": 1000 } },
  expensesCount: 0,
  settlementsCount: 0,
  status: "active",
  version: 1,
  createdAt: 1,
  updatedAt: 1,
};

const members: SplitGroupMember[] = [
  { id: "user-1", name: "Alice", isCurrentUser: true },
  { id: "user-2", name: "Bob", isCurrentUser: false },
  { id: "user-3", name: "Carol", isCurrentUser: false },
  { id: "user-4", name: "Dan", isCurrentUser: false },
];

const toBob: Debt = { from: "user-1", to: "user-2", amount: 2000, currency: "EUR" };
const toCarol: Debt = { from: "user-1", to: "user-3", amount: 500, currency: "EUR" };
const danToBob: Debt = { from: "user-4", to: "user-2", amount: 1000, currency: "EUR" };

const pending = (amount: number, { from, to }: Debt = toBob): Settlement => ({
  id: "s1",
  groupId: "grp-1",
  payerId: from,
  receiverId: to,
  amount,
  currency: "EUR",
  date: "2026-06-01",
  note: "",
  status: "pending",
  createdBy: from,
  createdAt: 1,
});

const renderModal = (props: Partial<SettleUpModalProps> = {}) => {
  const allProps: SettleUpModalProps = {
    open: true,
    onClose: vi.fn(),
    group: mockGroup,
    members,
    getMember: (id) => members.find((member) => member.id === id) ?? members[0],
    getMemberName: (id) => (id === "user-1" ? "splits.you" : (members.find((member) => member.id === id)?.name ?? id)),
    debts: [toBob, toCarol, danToBob],
    settlements: [],
    ...props,
  };
  const { rerender } = renderWithProviders(<SettleUpModal {...allProps} />, { user: mockUser });
  return {
    onClose: allProps.onClose,
    update: (next: Partial<SettleUpModalProps>) => rerender(<SettleUpModal {...allProps} {...next} />),
  };
};

const amountInput = () => screen.getByRole("spinbutton", { name: "splits.fields.amount" });
const debtRadio = (pair: RegExp) => screen.getByRole("radio", { name: pair });
const otherRadio = () => screen.getByRole("radio", { name: /splits\.settleModal\.other/ });
const save = () => screen.getByRole("button", { name: "splits.settleModal.title" });

const chooseOption = async (user: ReturnType<typeof userEvent.setup>, label: string, name: string) => {
  screen.getByLabelText(label).focus();
  await user.keyboard("{ArrowDown}");
  await user.click(screen.getByRole("option", { name }));
};

describe("SettleUpModal", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders nothing while closed", () => {
    renderModal({ open: false });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("starts with the user's first debt, its amount filled in, and saves it", async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();

    expect(debtRadio(/splits\.you.*Bob/)).toBeChecked();
    expect(amountInput()).toHaveValue(20);
    expect(screen.queryByLabelText("splits.fields.payer")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("splits.fields.note"), " cash ");
    await user.click(save());

    expect(createSettlementMock).toHaveBeenCalledWith(
      {
        groupId: "grp-1",
        data: expect.objectContaining({
          payerId: "user-1",
          receiverId: "user-2",
          amount: 2000,
          currency: "EUR",
          note: "cash",
          expectedVersion: 1,
        }),
      },
      expect.anything(),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("starts with the debt picked in the balances, and another pick fills in its amount but keeps the note", async () => {
    const user = userEvent.setup();
    renderModal({ initialDebt: toCarol });

    expect(debtRadio(/Carol/)).toBeChecked();
    expect(amountInput()).toHaveValue(5);
    await user.type(screen.getByLabelText("splits.fields.note"), "tickets");

    await user.click(debtRadio(/Dan/));
    expect(amountInput()).toHaveValue(10);
    expect(screen.getByLabelText("splits.fields.note")).toHaveValue("tickets");
  });

  it("offers what is left after the payments waiting for confirmation, without debts that wait whole", () => {
    renderModal({ settlements: [pending(1500), { ...pending(500, toCarol), id: "s2" }] });

    expect(amountInput()).toHaveValue(5);
    expect(screen.queryByRole("radio", { name: /Carol/ })).not.toBeInTheDocument();
  });

  it("records another payment between any two people, with an empty amount to start", async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(otherRadio());
    expect(amountInput()).toHaveValue(null);

    await chooseOption(user, "splits.fields.payer", "Dan");
    await chooseOption(user, "splits.fields.receiver", "Bob");
    await user.type(amountInput(), "3");
    await user.click(save());

    expect(createSettlementMock).toHaveBeenCalledWith(
      { groupId: "grp-1", data: expect.objectContaining({ payerId: "user-4", receiverId: "user-2", amount: 300 }) },
      expect.anything(),
    );
  });

  it("goes straight to another payment when the user has no debts", () => {
    renderModal({ debts: [danToBob] });

    expect(otherRadio()).toBeChecked();
    expect(screen.getByLabelText("splits.fields.payer")).toBeInTheDocument();
  });

  it("says that a payment to the user is confirmed at once", () => {
    const { update } = renderModal();
    expect(screen.queryByText("splits.settleModal.instantHint")).not.toBeInTheDocument();
    update({ open: false });

    const fromBob = { ...toBob, from: "user-2", to: "user-1" };
    update({
      debts: [fromBob],
      group: { ...mockGroup, pairBalances: { EUR: { "user-1__user-2": 2000 } } },
    });
    expect(screen.getByText("splits.settleModal.instantHint")).toBeInTheDocument();
  });

  it("does not save more than the debt", async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();

    await user.clear(amountInput());
    await user.type(amountInput(), "50");
    await user.click(save());

    expect(await screen.findByText("errors.settlementAmountExceedsDebt")).toBeInTheDocument();
    expect(createSettlementMock).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([
    ["there is no debt between the two people", [], "errors.noOutstandingDebtToSettle", "Carol", "Dan"],
    ["the whole debt already waits for confirmation", [pending(2000)], "errors.settlementAlreadyPending", "splits.you", "Bob"],
  ])("explains that %s", async (_case, settlements, message, payer, receiver) => {
    const user = userEvent.setup();
    renderModal({ settlements });

    await user.click(otherRadio());
    await chooseOption(user, "splits.fields.payer", payer);
    await chooseOption(user, "splits.fields.receiver", receiver);
    await user.type(amountInput(), "1");
    await user.click(save());

    expect(toast.attention).toHaveBeenCalledWith(message);
    expect(createSettlementMock).not.toHaveBeenCalled();
  });

  describe("when the group's balances change meanwhile", () => {
    const changedGroup = { ...mockGroup, version: 2 };

    it("warns, updates the amount on request and saves with the new version", async () => {
      const user = userEvent.setup();
      const { update } = renderModal();
      expect(screen.queryByText("splits.settleModal.staleWarning")).not.toBeInTheDocument();

      update({ group: changedGroup, settlements: [pending(1200)] });
      expect(screen.getByText("splits.settleModal.staleWarning")).toBeInTheDocument();
      expect(amountInput()).toHaveValue(20);

      await user.click(screen.getByRole("button", { name: "splits.settleModal.refreshAmount" }));
      expect(screen.queryByText("splits.settleModal.staleWarning")).not.toBeInTheDocument();
      expect(amountInput()).toHaveValue(8);

      await user.click(save());
      expect(createSettlementMock).toHaveBeenCalledWith(
        { groupId: "grp-1", data: expect.objectContaining({ amount: 800, expectedVersion: 2 }) },
        expect.anything(),
      );
    });

    it("picks no other debt when the picked one is gone", async () => {
      const user = userEvent.setup();
      const { update } = renderModal();

      update({
        group: { ...changedGroup, pairBalances: { EUR: { "user-1__user-3": -500, "user-2__user-4": 1000 } } },
        debts: [toCarol, danToBob],
      });
      await user.click(screen.getByRole("button", { name: "splits.settleModal.refreshAmount" }));

      expect(otherRadio()).toBeChecked();
      expect(amountInput()).toHaveValue(null);
    });
  });

  it("stays open when saving fails", async () => {
    const user = userEvent.setup();
    createSettlementMock.mockImplementationOnce(() => Promise.reject(new Error("offline")));
    const { onClose } = renderModal();

    await user.click(save());

    expect(createSettlementMock).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("starts afresh every time it opens", async () => {
    const user = userEvent.setup();
    const { onClose, update } = renderModal();
    await user.click(otherRadio());
    await user.click(screen.getByRole("button", { name: "splits.actions.cancel" }));
    expect(onClose).toHaveBeenCalled();

    update({ open: false });
    update({ open: true });
    expect(debtRadio(/splits\.you.*Bob/)).toBeChecked();
  });
});
