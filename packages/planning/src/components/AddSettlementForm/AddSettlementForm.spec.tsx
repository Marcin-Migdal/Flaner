import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import * as participantsApi from "../../api/participants/endpoints";
import * as splitsApi from "../../api/splits/endpoints";
import type { Settlement, SplitGroup } from "../../api/splits/types";
import { AddSettlementForm, type AddSettlementFormProps } from "./AddSettlementForm";

vi.mock("../../api/splits/endpoints", () => ({
  getUserSplitGroups: vi.fn(),
  subscribeToUserSplitGroups: vi.fn(() => vi.fn()),
  getGroupSettlements: vi.fn(),
  createSettlement: vi.fn(),
}));
vi.mock("../../api/participants/endpoints", () => ({ getEventParticipantsProfiles: vi.fn() }));

const group = (id: string, overrides: Partial<SplitGroup> = {}): SplitGroup => ({
  id,
  name: `Group ${id}`,
  description: "",
  defaultCurrency: "PLN",
  lastUsedCurrency: "PLN",
  createdBy: "me",
  participants: ["me", "ann"],
  formerParticipants: [],
  balances: {},
  pairBalances: {},
  totalSpent: {},
  expensesCount: 0,
  settlementsCount: 1,
  version: 1,
  status: "active",
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

/** I owe Ann 80 and Bob 40 */
const trip = group("trip", {
  participants: ["me", "ann", "bob"],
  balances: { PLN: { me: -12000, ann: 8000, bob: 4000 } },
  pairBalances: { PLN: { ann__me: 8000, bob__me: 4000 } },
});
/** Ola owes me 20 */
const flat = group("flat", { participants: ["me", "ola"], balances: { PLN: { me: 2000, ola: -2000 } }, pairBalances: { PLN: { me__ola: 2000 } } });
const settled = group("settled");

const pending = (receiverId: string, amount: number): Settlement => ({
  id: "s1",
  groupId: "trip",
  payerId: "me",
  receiverId,
  amount,
  currency: "PLN",
  date: "2026-12-20",
  note: "",
  status: "pending",
  createdBy: "me",
  createdAt: 1,
});

const onOpenChange = vi.fn();
const renderForm = (groups: SplitGroup[], props: Partial<AddSettlementFormProps> = {}) => {
  vi.mocked(splitsApi.getUserSplitGroups).mockResolvedValue(groups);
  return renderWithProviders(<AddSettlementForm open onOpenChange={onOpenChange} {...props} />, {
    i18nInstance: createTestI18n({ en: { planning: en } }),
    user: createMockUser({ uid: "me" }),
  });
};

const pickGroup = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  screen.getByLabelText("Split group").focus();
  await user.keyboard("{ArrowDown}");
  await user.click(screen.getByRole("option", { name }));
};

const amount = () => screen.findByRole("spinbutton", { name: "Amount" });
const save = () => screen.getByRole("button", { name: "Record a payment" });

describe("AddSettlementForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(splitsApi.getGroupSettlements).mockResolvedValue([]);
    vi.mocked(participantsApi.getEventParticipantsProfiles).mockImplementation(async (ids) =>
      ids.map((id) => ({ type: "user", id, name: `${id}.name`, username: `${id}.name`, usernameLower: `${id}.name` })),
    );
  });

  it("selects the only split group at once and saves the payment of the user's debt", async () => {
    const user = userEvent.setup();
    renderForm([trip]);

    expect(await amount()).toHaveValue(80);
    expect(screen.getByRole("radio", { name: /ann\.name/ })).toBeChecked();
    await user.click(save());
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(splitsApi.createSettlement).toHaveBeenCalledWith(
      "trip",
      expect.objectContaining({ payerId: "me", receiverId: "ann", amount: 8000, currency: "PLN" }),
      expect.objectContaining({ uid: "me" }),
    );
  });

  it("with several lets the user pick, the ones where they owe or are owed first", async () => {
    const user = userEvent.setup();
    renderForm([settled, flat, trip]);

    (await screen.findByLabelText("Split group")).focus();
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    expect(screen.getAllByRole("option").map(({ textContent }) => textContent)).toEqual(["Group flat", "Group trip", "Group settled"]);
    await user.click(screen.getByRole("option", { name: "Group flat" }));
    expect(await amount()).toHaveValue(20);

    await pickGroup(user, "Group trip");
    await waitFor(() => expect(screen.getByRole("radio", { name: /ann\.name/ })).toBeChecked());
    expect(await amount()).toHaveValue(80);
  });

  it("opens filled in with the given debt", async () => {
    renderForm([flat, trip], { initialGroupId: "trip", initialDebt: { from: "me", to: "bob", amount: 4000, currency: "PLN" } });

    expect(await amount()).toHaveValue(40);
    expect(screen.getByRole("radio", { name: /bob\.name/ })).toBeChecked();
    expect(screen.getByText("Group trip")).toBeInTheDocument();
  });

  it("waits for the settlements, so a debt that waits for a confirmation is not offered again", async () => {
    let answer: (settlements: Settlement[]) => void = () => {};
    vi.mocked(splitsApi.getGroupSettlements).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderForm([trip]);
    await waitFor(() => expect(splitsApi.getGroupSettlements).toHaveBeenCalledWith("trip"));
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();

    answer([pending("ann", 8000)]);
    expect(await amount()).toHaveValue(40);
    expect(screen.queryByRole("radio", { name: /ann\.name/ })).not.toBeInTheDocument();
  });

  it("without a split group explains what is missing", async () => {
    renderForm([]);
    expect(await screen.findByText("Create a split group first")).toBeInTheDocument();
  });
});
