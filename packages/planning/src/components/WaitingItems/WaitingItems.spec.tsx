import { act, waitFor } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WaitingItem } from "@flaner/shared/types";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import pl from "../../../public/locales/pl/planning.json";
import * as budgetApi from "../../api/budget";
import * as eventsApi from "../../api/events/endpoints";
import type { SchedulerEvent } from "../../api/events/types";
import * as participantsApi from "../../api/participants";
import * as splitsApi from "../../api/splits";
import { WaitingItems } from "./WaitingItems";

vi.mock("../../api/events/endpoints");
vi.mock("../../api/splits");
vi.mock("../../api/participants");
vi.mock("../../api/budget");

const me = createMockUser({ uid: "me", username: "me.myself" });
const profile = (id: string) => ({ type: "user" as const, id, name: `name-${id}`, username: id, usernameLower: id, avatarUrl: `${id}.png` });

const event = (id: string, overrides: Partial<SchedulerEvent> = {}): SchedulerEvent => ({
  id,
  name: `Event ${id}`,
  description: "",
  creatorId: "ann",
  participants: ["me", "ann"],
  proposedDates: [{ start: "2027-01-05", end: "2027-01-05", color: "blue", votes: {} }],
  isFinalized: false,
  createdAt: 40,
  updatedAt: 50,
  ...overrides,
});
const settlement = (id: string, overrides: Partial<splitsApi.Settlement> = {}): splitsApi.Settlement => ({
  id,
  groupId: "flat",
  payerId: "ola",
  receiverId: "me",
  amount: 1248050,
  currency: "PLN",
  date: "2026-12-20",
  note: "",
  status: "pending",
  createdBy: "ola",
  createdAt: 30,
  ...overrides,
});
const splitGroup: splitsApi.SplitGroup = {
  id: "flat",
  name: "Shared flat",
  description: "",
  defaultCurrency: "PLN",
  lastUsedCurrency: "PLN",
  createdBy: "ola",
  participants: ["me", "ola"],
  formerParticipants: [],
  balances: {},
  pairBalances: {},
  totalSpent: {},
  expensesCount: 0,
  settlementsCount: 1,
  status: "active",
  createdAt: 1,
  updatedAt: 1,
};
const invitation: budgetApi.BudgetPendingInvitation = { accountId: "acc-1", inviterId: "ann", createdAt: 20 };

/** What the settlements' listener pushes after the first answer */
let pushSettlements: (settlements: splitsApi.Settlement[]) => void = () => {};

class Boundary extends Component<{ children: ReactNode }, { message?: string }> {
  override state: { message?: string } = {};
  static getDerivedStateFromError = ({ message }: Error) => ({ message });
  override render() {
    return this.state.message ?? this.props.children;
  }
}

const renderItems = (lng = "en") => {
  const onItemsChange = vi.fn<(items: WaitingItem[] | undefined) => void>();
  const i18nInstance = createTestI18n({ en: { planning: en }, pl: { planning: pl } });
  void i18nInstance.changeLanguage(lng);
  const view = renderWithProviders(
    <Boundary>
      <WaitingItems onItemsChange={onItemsChange} />
    </Boundary>,
    { i18nInstance, user: me },
  );
  return { ...view, items: () => onItemsChange.mock.lastCall?.[0] };
};
const label = ({ action }: WaitingItem) => (action.type === "open" ? action.label : action.type);

describe("WaitingItems", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ now: new Date(2026, 11, 25, 12), toFake: ["Date"] });
    vi.mocked(eventsApi.getUserSchedulerEvents).mockResolvedValue([]);
    vi.mocked(eventsApi.subscribeToUserSchedulerEvents).mockReturnValue(() => {});
    vi.mocked(splitsApi.getPendingSettlementsByReceiver).mockResolvedValue([]);
    vi.mocked(splitsApi.subscribeToPendingSettlementsByReceiver).mockImplementation((_uid, onUpdate) => {
      pushSettlements = onUpdate;
      return () => {};
    });
    vi.mocked(splitsApi.getUserSplitGroups).mockResolvedValue([splitGroup]);
    vi.mocked(splitsApi.subscribeToUserSplitGroups).mockReturnValue(() => {});
    vi.mocked(budgetApi.getReceivedBudgetInvitations).mockResolvedValue([]);
    vi.mocked(budgetApi.subscribeToReceivedBudgetInvitations).mockReturnValue(() => {});
    vi.mocked(participantsApi.getEventParticipantsProfiles).mockImplementation((uids) => Promise.resolve(uids.map(profile)));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["en", ["Vote", "Voting until 28 Dec"], ["name-ola pays back", "PLN 12,480.50"], ["Shared account", "Budget invitation from name-ann", "Check"]],
    ["pl", ["Głosuj", "Głosowanie do 28 gru"], ["name-ola oddaje", "12 480,50 zł"], ["Wspólne konto", "Zaproszenie do Budżetu od name-ann", "Sprawdź"]],
  ])("reports events, settlements and account invitations (%s)", async (lng, vote, payment, account) => {
    vi.mocked(eventsApi.getUserSchedulerEvents).mockResolvedValue([event("trip", { endDate: "2026-12-28" })]);
    vi.mocked(splitsApi.getPendingSettlementsByReceiver).mockResolvedValue([settlement("s1")]);
    vi.mocked(budgetApi.getReceivedBudgetInvitations).mockResolvedValue([invitation]);
    const { items } = renderItems(lng);

    await waitFor(() => expect(items()).toHaveLength(3));
    const [first, second, third] = items() ?? [];
    expect(first).toMatchObject({
      kind: "event",
      title: "Event trip",
      description: vote[1],
      date: 40,
      deadline: new Date(2026, 11, 29).getTime(),
      to: { pathname: "/planning/scheduling", hash: "trip" },
    });
    expect(label(first)).toBe(vote[0]);
    expect(second).toMatchObject({
      kind: "settlement",
      leading: { avatar: { name: "name-ola", url: "ola.png" } },
      title: payment[0],
      description: "Shared flat",
      date: 30,
      to: { pathname: "/planning/splits", hash: "flat" },
    });
    expect(second.amount?.replace(/\s/g, " ")).toBe(payment[1]);
    expect(third).toMatchObject({
      kind: "invitation",
      title: account[0],
      description: account[1],
      date: 20,
      to: { pathname: "/planning/budget/settings", search: "?invitation=acc-1" },
    });
    expect(label(third)).toBe(account[2]);
  });

  it("says why an event waits for its creator, and what about a vote without a deadline", async () => {
    const votes = { me: "yes", ann: "yes" } as const;
    const slot = { start: "2027-01-05", end: "2027-01-05", color: "blue" } as const;
    vi.mocked(eventsApi.getUserSchedulerEvents).mockResolvedValue([
      event("open"),
      event("late", { endDate: "2026-12-20" }),
      event("ready", { creatorId: "me", proposedDates: [{ ...slot, votes }] }),
      event("closed", { creatorId: "me", endDate: "2026-12-20" }),
      event("over", { creatorId: "me", proposedDates: [{ ...slot, start: "2026-12-20", end: "2026-12-20" }] }),
    ]);
    const { items } = renderItems();

    await waitFor(() => expect(items()).toHaveLength(5));
    expect(items()?.map((item) => [item.description, label(item), item.deadline])).toEqual([
      ["Voting is open", "Vote", undefined],
      ["The voting deadline has passed", "Vote", undefined],
      ["Everyone has voted", "Choose", undefined],
      ["The voting deadline has passed", "Choose", undefined],
      ["The dates have passed", "Choose", undefined],
    ]);
  });

  it("confirms or rejects a settlement as its receiver", async () => {
    vi.mocked(splitsApi.getPendingSettlementsByReceiver).mockResolvedValue([settlement("s1")]);
    const { items } = renderItems();
    await waitFor(() => expect(items()).toHaveLength(1));

    const action = items()?.[0].action;
    if (action?.type !== "answer") throw new Error("A settlement is answered in the row");
    await action.accept(me);
    await action.decline(me);

    expect(splitsApi.confirmSettlement).toHaveBeenCalledWith("flat", "s1", "me");
    expect(splitsApi.deleteSettlement).toHaveBeenCalledWith("flat", "s1", "me");
  });

  it("leaves out a settlement of a split group the user is no longer in, as it cannot be answered", async () => {
    vi.mocked(splitsApi.getPendingSettlementsByReceiver).mockResolvedValue([settlement("s1"), settlement("s2", { groupId: "left" })]);
    const { items } = renderItems();

    await waitFor(() => expect(items()?.map(({ id }) => id)).toEqual(["settlement_s1"]));
  });

  it("reads split groups and names only when they are needed, and adds a new row together with them", async () => {
    const { items } = renderItems();
    await waitFor(() => expect(items()).toEqual([]));
    expect(splitsApi.getUserSplitGroups).not.toHaveBeenCalled();
    expect(participantsApi.getEventParticipantsProfiles).not.toHaveBeenCalled();

    let sendNames = () => {};
    vi.mocked(participantsApi.getEventParticipantsProfiles).mockImplementation(
      (uids) => new Promise((resolve) => (sendNames = () => resolve(uids.map(profile)))),
    );
    act(() => pushSettlements([settlement("s1")]));
    await waitFor(() => expect(participantsApi.getEventParticipantsProfiles).toHaveBeenCalledWith(["ola"]));
    expect(items()).toEqual([]);
    await act(async () => sendNames());
    await waitFor(() => expect(items()?.map(({ title }) => title)).toEqual(["name-ola pays back"]));

    act(() => pushSettlements([]));
    await waitFor(() => expect(items()).toEqual([]));
  });

  it("reports nothing until every kind has answered", async () => {
    let answer = (_events: SchedulerEvent[]) => {};
    vi.mocked(eventsApi.getUserSchedulerEvents).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    vi.mocked(splitsApi.getPendingSettlementsByReceiver).mockResolvedValue([settlement("s1")]);
    const { items } = renderItems();

    await waitFor(() => expect(participantsApi.getEventParticipantsProfiles).toHaveBeenCalled());
    expect(items()).toBeUndefined();
    await act(async () => answer([event("trip")]));
    await waitFor(() => expect(items()).toHaveLength(2));
  });

  it("names a deleted account in general terms", async () => {
    vi.mocked(participantsApi.getEventParticipantsProfiles).mockResolvedValue([]);
    vi.mocked(budgetApi.getReceivedBudgetInvitations).mockResolvedValue([invitation]);
    const { items } = renderItems();

    await waitFor(() => expect(items()?.[0].description).toBe(`Budget invitation from ${en.splits.unknownUser}`));
  });

  it("throws when a kind could not be read, so that Start says so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(splitsApi.getPendingSettlementsByReceiver).mockRejectedValue(new Error("unavailable"));
    const { findByText } = renderItems();

    expect(await findByText("unavailable")).toBeInTheDocument();
  });
});
