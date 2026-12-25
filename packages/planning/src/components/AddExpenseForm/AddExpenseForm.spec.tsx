import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import * as participantsApi from "../../api/participants/endpoints";
import * as splitsApi from "../../api/splits/endpoints";
import type { SplitGroup } from "../../api/splits/types";
import { AddExpenseForm } from "./AddExpenseForm";

vi.mock("../../api/splits/endpoints", () => ({
  getUserSplitGroups: vi.fn(),
  subscribeToUserSplitGroups: vi.fn(() => vi.fn()),
  createExpense: vi.fn(),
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

const trip = group("trip", { participants: ["me", "ann", "bob"], lastUsedCurrency: "EUR", updatedAt: 3 });
const flat = group("flat", { participants: ["me", "ola"], updatedAt: 2 });

const onOpenChange = vi.fn();
/** `groups` in the order the endpoint gives them: the most recently changed first */
const renderForm = (groups: SplitGroup[] | Promise<SplitGroup[]>) => {
  vi.mocked(splitsApi.getUserSplitGroups).mockImplementation(async () => groups);
  return renderWithProviders(<AddExpenseForm open onOpenChange={onOpenChange} />, {
    i18nInstance: createTestI18n({ en: { planning: en } }),
    user: createMockUser({ uid: "me" }),
  });
};

const pickGroup = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  screen.getByLabelText("Split group").focus();
  await user.keyboard("{ArrowDown}");
  await user.click(screen.getByRole("option", { name }));
};

const chosenGroup = (name: string) => within(screen.getByRole("dialog")).findByText(name);

describe("AddExpenseForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(splitsApi.subscribeToUserSplitGroups).mockImplementation(() => vi.fn());
    vi.mocked(participantsApi.getEventParticipantsProfiles).mockImplementation(async (ids) =>
      ids.map((id) => ({ type: "user", id, name: `${id}.name`, username: `${id}.name`, usernameLower: `${id}.name` })),
    );
  });
  afterEach(() => onlineManager.setOnline(true));

  it("preselects the most recently changed split group and saves the expense in it", async () => {
    const user = userEvent.setup();
    renderForm([trip, flat]);
    await user.type(await screen.findByLabelText("Expense title"), "Dinner");
    expect(await chosenGroup("Group trip")).toBeInTheDocument();
    expect(await screen.findByText("bob.name")).toBeInTheDocument();
    await user.type(screen.getByRole("spinbutton", { name: "Amount" }), "30");
    await user.click(screen.getByRole("button", { name: "Add expense" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(splitsApi.createExpense).toHaveBeenCalledWith(
      "trip",
      expect.objectContaining({
        title: "Dinner",
        amount: 3000,
        currency: "EUR",
        paidBy: "me",
        splits: [
          { userId: "me", amount: 1000 },
          { userId: "ann", amount: 1000 },
          { userId: "bob", amount: 1000 },
        ],
      }),
      "me",
    );
  });

  it("another split group brings its people and currency, and keeps what was typed", async () => {
    const user = userEvent.setup();
    renderForm([trip, flat]);
    await user.type(await screen.findByLabelText("Expense title"), "Rent");
    await user.type(screen.getByRole("spinbutton", { name: "Amount" }), "50");
    await pickGroup(user, "Group flat");

    expect(await screen.findByText("ola.name")).toBeInTheDocument();
    expect(screen.queryByText("bob.name")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Expense title")).toHaveValue("Rent");
    await user.click(screen.getByRole("button", { name: "Add expense" }));
    await waitFor(() => expect(splitsApi.createExpense).toHaveBeenCalled());
    expect(splitsApi.createExpense).toHaveBeenCalledWith(
      "flat",
      expect.objectContaining({
        title: "Rent",
        amount: 5000,
        currency: "PLN",
        splits: [
          { userId: "me", amount: 2500 },
          { userId: "ola", amount: 2500 },
        ],
      }),
      "me",
    );
  });

  it("a change made by someone else neither switches the split group nor clears the form", async () => {
    let onGroups: ((groups: SplitGroup[]) => void) | undefined;
    vi.mocked(splitsApi.subscribeToUserSplitGroups).mockImplementation((_uid, callback) => {
      onGroups = callback;
      return vi.fn();
    });
    const user = userEvent.setup();
    renderForm([trip, flat]);
    await user.type(await screen.findByLabelText("Expense title"), "Dinner");

    act(() => onGroups?.([{ ...flat, updatedAt: 9 }, { ...trip }]));
    expect(await chosenGroup("Group trip")).toBeInTheDocument();
    expect(screen.getByLabelText("Expense title")).toHaveValue("Dinner");
  });

  it("chooses only once the whole list is here, not from what this device has saved", async () => {
    // The listener first gives the split groups in Firestore's cache, which may be only some of them
    vi.mocked(splitsApi.subscribeToUserSplitGroups).mockImplementationOnce((_uid, callback) => {
      callback([flat]);
      return vi.fn();
    });
    let answer: (groups: SplitGroup[]) => void = () => {};
    renderForm(new Promise((resolve) => (answer = resolve)));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByLabelText("Expense title")).not.toBeInTheDocument();

    answer([trip, flat]);
    await screen.findByLabelText("Expense title");
    expect(await chosenGroup("Group trip")).toBeInTheDocument();
  });

  it("choosing the chosen split group again clears nothing", async () => {
    let onGroups: ((groups: SplitGroup[]) => void) | undefined;
    vi.mocked(splitsApi.subscribeToUserSplitGroups).mockImplementation((_uid, callback) => {
      onGroups = callback;
      return vi.fn();
    });
    const user = userEvent.setup();
    renderForm([trip, flat]);
    await user.type(await screen.findByLabelText("Expense title"), "Dinner");
    act(() => onGroups?.([{ ...trip, updatedAt: 9 }, flat]));

    await pickGroup(user, "Group trip");
    expect(screen.getByLabelText("Expense title")).toHaveValue("Dinner");
  });

  it("starts empty with the latest split group at every opening", async () => {
    const user = userEvent.setup();
    const { rerender } = renderForm([trip, flat]);
    await user.type(await screen.findByLabelText("Expense title"), "Dinner");
    await pickGroup(user, "Group flat");

    rerender(<AddExpenseForm open={false} onOpenChange={onOpenChange} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    rerender(<AddExpenseForm open onOpenChange={onOpenChange} />);
    expect(await chosenGroup("Group trip")).toBeInTheDocument();
    expect(screen.getByLabelText("Expense title")).toHaveValue("");
  });

  it("without a split group explains what is missing and leads to Splits", async () => {
    renderForm([]);

    expect(await screen.findByText("Create a split group first")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Splits" })).toHaveAttribute("href", "/planning/splits");
    expect(screen.queryByLabelText("Expense title")).not.toBeInTheDocument();
  });

  it("offline, does not claim that there are no split groups", async () => {
    onlineManager.setOnline(false);
    renderForm([]);
    expect(await screen.findByText("Not available offline")).toBeInTheDocument();
  });
});
