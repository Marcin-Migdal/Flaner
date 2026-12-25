import { Component, type ReactNode } from "react";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import type { WidgetProps } from "@flaner/shared/types";
import en from "../../../public/locales/en/planning.json";
import pl from "../../../public/locales/pl/planning.json";
import * as participantsApi from "../../api/participants/endpoints";
import * as splitsApi from "../../api/splits/endpoints";
import type { Settlement, SplitGroup } from "../../api/splits/types";
import { SplitsWidget } from "./SplitsWidget";

vi.mock("../../api/splits/endpoints", () => ({
  getUserSplitGroups: vi.fn(),
  subscribeToUserSplitGroups: vi.fn(() => vi.fn()),
  getPendingSettlementsByPayer: vi.fn(),
  subscribeToPendingSettlementsByPayer: vi.fn(() => vi.fn()),
  getGroupSettlements: vi.fn(),
  createSettlement: vi.fn(),
}));
vi.mock("../../api/participants/endpoints", () => ({ getEventParticipantsProfiles: vi.fn() }));

/** What the user ("me") owes (−) or is owed (+) by each person, e.g. `{ PLN: { ann: -8000 } }`: a group in pairwise mode */
type Debts = Record<string, Record<string, number>>;

const group = (id: string, debts: Debts, overrides: Partial<SplitGroup> = {}): SplitGroup => {
  const people = [...new Set(Object.values(debts).flatMap((amounts) => Object.keys(amounts)))];
  const mapDebts = (toEntries: (amounts: Record<string, number>) => [string, number][]) =>
    Object.fromEntries(Object.entries(debts).map(([currency, amounts]) => [currency, Object.fromEntries(toEntries(amounts))]));
  return {
    id,
    name: `Group ${id}`,
    description: "",
    defaultCurrency: "PLN",
    lastUsedCurrency: "PLN",
    createdBy: "me",
    participants: ["me", ...people],
    formerParticipants: [],
    balances: mapDebts((amounts) => [
      ["me", Object.values(amounts).reduce((sum, amount) => sum + amount, 0)],
      ...Object.entries(amounts).map(([person, amount]): [string, number] => [person, -amount]),
    ]),
    // The pair's key holds both ids in order; "+" means that the second owes the first
    pairBalances: mapDebts((amounts) =>
      Object.entries(amounts).map(([person, amount]) => (person < "me" ? [`${person}__me`, -amount] : [`me__${person}`, amount])),
    ),
    totalSpent: {},
    expensesCount: 1,
    settlementsCount: 0,
    status: "active",
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
};

const pending = (groupId: string, receiverId: string, amount: number, currency = "PLN"): Settlement => ({
  id: `${groupId}-${receiverId}`,
  groupId,
  payerId: "me",
  receiverId,
  amount,
  currency,
  date: "2026-12-20",
  note: "",
  status: "pending",
  createdBy: "me",
  createdAt: 1,
});

const trip = group("trip", { PLN: { ann: -8000, jan: -4000 } });
const flat = group("flat", { PLN: { ola: 6450 } });
const games = group("games", { PLN: { kasia: 2000 } });
const settled = group("settled", {});

// Heights for the content Start passes, by rows of the desktop grid
const HEIGHT = { 2: 7, 3: 13, 4: 19, 5: 25, 6: 31 };
const PHONE_2_ROWS = 6.75;

const renderWidget = (groups: SplitGroup[], props: WidgetProps = {}, lng = "en") => {
  vi.mocked(splitsApi.getUserSplitGroups).mockResolvedValue(groups);
  const i18n = createTestI18n({ en: { planning: en }, pl: { planning: pl } });
  void i18n.changeLanguage(lng);
  return renderWithProviders(<SplitsWidget size="medium" rows={3} contentHeight={HEIGHT[3]} {...props} />, {
    i18nInstance: i18n,
    user: createMockUser({ uid: "me" }),
  });
};

const plain = (element: HTMLElement) => element.textContent?.replaceAll("\u00a0", " ");
const total = async (name: string) => plain(await screen.findByRole("group", { name }));
const settleButtons = () => screen.queryAllByRole("button", { name: /^Settle up/ }).map((button) => button.getAttribute("aria-label")?.replaceAll("\u00a0", " "));
const links = async () => (await screen.findAllByRole("link")).map(plain);

describe("SplitsWidget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(splitsApi.getPendingSettlementsByPayer).mockResolvedValue([]);
    vi.mocked(participantsApi.getEventParticipantsProfiles).mockImplementation(async (ids) =>
      ids.map((id) => ({ type: "user", id, name: `${id}.name`, username: `${id}.name`, usernameLower: `${id}.name` })),
    );
  });

  it("small: shows how much the user owes and is owed, and nothing more at any height", async () => {
    const onHeaderChange = vi.fn();
    renderWidget([trip, flat, games], { size: "small", rows: 6, contentHeight: HEIGHT[6], onHeaderChange });

    expect(await total("You owe")).toBe("You owePLN 120.00");
    expect(await total("You are owed")).toBe("You are owedPLN 84.50");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(onHeaderChange).toHaveBeenLastCalledWith({});
  });

  it("medium: adds the unsettled split groups, the largest balance first, and reads no names", async () => {
    renderWidget([games, settled, flat, trip]);

    expect(await links()).toEqual(["Group trip−PLN 120.00", "Group flat+PLN 64.50", "Group games+PLN 20.00"]);
    expect(screen.getByRole("link", { name: /group flat/i })).toHaveAttribute("href", "/planning/splits#flat");
    expect(participantsApi.getEventParticipantsProfiles).not.toHaveBeenCalled();
    expect(splitsApi.getPendingSettlementsByPayer).not.toHaveBeenCalled();
    expect(splitsApi.subscribeToPendingSettlementsByPayer).not.toHaveBeenCalled();
  });

  it("shows whole rows only and reports the number of unsettled split groups while they do not fit", async () => {
    const onHeaderChange = vi.fn();
    const { rerender } = renderWidget([trip, flat, games, settled], { rows: 2, contentHeight: PHONE_2_ROWS, onHeaderChange });

    expect(await links()).toEqual(["Group trip−PLN 120.00"]);
    expect(onHeaderChange).toHaveBeenLastCalledWith({ allCount: 3 });

    rerender(<SplitsWidget size="medium" rows={3} contentHeight={HEIGHT[3]} onHeaderChange={onHeaderChange} />);
    expect(await links()).toHaveLength(3);
    expect(onHeaderChange).toHaveBeenLastCalledWith({});
  });

  it.each([
    ["medium from 4 rows", { size: "medium", rows: 4, contentHeight: HEIGHT[4] }],
    ["large", { size: "large", rows: 3, contentHeight: HEIGHT[3] }],
  ] satisfies [string, WidgetProps][])("%s: adds the people in each split group, who also lead to it", async (_, props) => {
    renderWidget([trip, flat], props);

    await screen.findByText("ann.name");
    expect((await links()).slice(0, 3)).toEqual([
      "Group trip−PLN 120.00",
      "ANann.nameYou pay PLN 80.00",
      "JAjan.nameYou pay PLN 40.00",
    ]);
    expect(screen.getByRole("link", { name: /jan\.name/ })).toHaveAttribute("href", "/planning/splits#trip");
  });

  it("reads only the names it shows, and counts split groups whose people do not fit", async () => {
    const onHeaderChange = vi.fn();
    const crowd = group("crowd", { PLN: { ann: -9000, bob: -8000, cid: -7000, dan: -6000, eve: -5000, fay: -4000 } });
    renderWidget([crowd, flat], { rows: 4, contentHeight: HEIGHT[4], onHeaderChange });

    expect(await screen.findByText("dan.name")).toBeInTheDocument();
    expect(await links()).toHaveLength(5);
    expect(vi.mocked(participantsApi.getEventParticipantsProfiles).mock.calls).toEqual([[["ann", "bob", "cid", "dan"]]]);
    expect(onHeaderChange).toHaveBeenLastCalledWith({ allCount: 2 });
  });

  it("a name still loading after the widget grew is not an unknown user", async () => {
    const { rerender } = renderWidget([trip, flat], { rows: 4, contentHeight: 10 });
    expect(await screen.findByText("ann.name")).toBeInTheDocument();
    vi.mocked(participantsApi.getEventParticipantsProfiles).mockReturnValue(new Promise(() => {}));

    rerender(<SplitsWidget size="medium" rows={5} contentHeight={HEIGHT[5]} />);
    expect(await links()).toHaveLength(5);
    expect(screen.getByText("ann.name")).toBeInTheDocument();
    expect(screen.queryByText("Unknown user")).not.toBeInTheDocument();
  });

  it("falls back to the list when a large widget is too low for people", async () => {
    renderWidget([trip, flat], { size: "large", rows: 2, contentHeight: HEIGHT[2] });

    expect(await links()).toEqual(["Group trip−PLN 120.00"]);
    expect(participantsApi.getEventParticipantsProfiles).not.toHaveBeenCalled();
  });

  it("marks a debt whose settlement waits for the receiver's confirmation", async () => {
    vi.mocked(splitsApi.getPendingSettlementsByPayer).mockResolvedValue([
      pending("trip", "jan", 4000),
      // Another group and another currency change nothing here
      pending("other", "ann", 8000),
      pending("trip", "ann", 8000, "EUR"),
    ]);
    renderWidget([trip], { rows: 4, contentHeight: HEIGHT[4] });

    const jan = await screen.findByRole("link", { name: /jan\.name/ });
    expect(await within(jan).findByText("Waiting for confirmation")).toBeInTheDocument();
    expect(screen.getAllByText("Waiting for confirmation")).toHaveLength(1);
  });

  it("offers to settle up at the user's own debts, except the ones that wait for a confirmation", async () => {
    vi.mocked(splitsApi.getPendingSettlementsByPayer).mockResolvedValue([pending("trip", "jan", 1000)]);
    renderWidget([trip, flat], { rows: 5, contentHeight: HEIGHT[5] });

    expect(await screen.findByText("Waiting for confirmation")).toBeInTheDocument();
    expect(settleButtons()).toEqual(["Settle up: ann.name, PLN 80.00"]);
  });

  it("has no button before it is known which debts wait, but has it when that could not load", async () => {
    let fail: (error: Error) => void = () => {};
    vi.mocked(splitsApi.getPendingSettlementsByPayer).mockReturnValue(new Promise((_, reject) => (fail = reject)));
    renderWidget([trip], { size: "large", rows: 4, contentHeight: HEIGHT[4] });
    await screen.findByText("ann.name");
    expect(settleButtons()).toEqual([]);

    fail(new Error("unavailable"));
    await waitFor(() => expect(settleButtons()).toHaveLength(2));
  });

  it.each([
    ["small", { size: "small", rows: 6, contentHeight: HEIGHT[6] }],
    ["medium below 4 rows", { size: "medium", rows: 3, contentHeight: HEIGHT[3] }],
  ] satisfies [string, WidgetProps][])("%s: has no buttons", async (_, props) => {
    renderWidget([trip], props);
    await total("You owe");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("opens the payment form filled in with the debt, and keeps it when the debt disappears under it", async () => {
    let onGroups: ((groups: SplitGroup[]) => void) | undefined;
    vi.mocked(splitsApi.subscribeToUserSplitGroups).mockImplementation((_uid, callback) => {
      onGroups = callback;
      return vi.fn();
    });
    vi.mocked(splitsApi.getGroupSettlements).mockResolvedValue([]);
    const user = userEvent.setup();
    renderWidget([trip, flat], { rows: 5, contentHeight: HEIGHT[5] });

    await user.click(await screen.findByRole("button", { name: /^Settle up: jan\.name/ }));
    const form = within(await screen.findByRole("dialog", { name: "Record a payment" }));
    expect(await form.findByRole("spinbutton", { name: "Amount" })).toHaveValue(40);
    expect(form.getByRole("radio", { name: /jan\.name/ })).toBeChecked();
    expect(form.getByText("Group trip")).toBeInTheDocument();

    act(() => onGroups?.([settled]));
    expect(await screen.findByText("All settled")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Record a payment" })).toBeInTheDocument();
  });

  it("keeps showing amounts when names or pending settlements could not load", async () => {
    vi.mocked(participantsApi.getEventParticipantsProfiles).mockRejectedValue(new Error("unavailable"));
    vi.mocked(splitsApi.getPendingSettlementsByPayer).mockRejectedValue(new Error("unavailable"));
    renderWidget([flat], { rows: 4, contentHeight: HEIGHT[4] });

    expect(await screen.findByRole("link", { name: /unknown user/i })).toHaveTextContent(/Pays you PLN.64\.50/);
  });

  it("never adds currencies together: the first is large, the rest is counted and listed in a tooltip", async () => {
    const user = userEvent.setup();
    renderWidget([
      group("a", { PLN: { ann: -1248050 }, EUR: { ann: -3500 }, CZK: { ann: -10000 } }),
      group("b", { PLN: { bob: 2000 } }),
    ]);

    expect(await total("You owe")).toMatch(/^You owe\+2PLN 12,480\.50/);
    expect(await total("You are owed")).toBe("You are owedPLN 20.00");
    await user.click(within(screen.getByRole("group", { name: "You owe" })).getAllByRole("button", { name: "2 more currencies" })[0]);
    expect((await screen.findByRole("tooltip")).textContent?.replaceAll("\u00a0", " ")).toBe("CZK 100.00€35.00");
  });

  it("orders split groups within the main currency first, then the others", async () => {
    renderWidget(
      [
        group("czech", { CZK: { ann: -120000 } }),
        group("small", { PLN: { ann: -1000 } }),
        group("two", { PLN: { ann: 5000 }, EUR: { ann: -300 } }),
        group("three", { PLN: { ann: 4000 }, EUR: { ann: -300 }, CZK: { ann: 700 } }),
      ],
      { contentHeight: 15.5 },
    );

    expect((await screen.findAllByRole("link")).map((link) => link.getAttribute("href")?.split("#")[1])).toEqual([
      "two",
      "three",
      "small",
      "czech",
    ]);
  });

  it("two debts that cancel out stay visible: both totals, and a zero balance", async () => {
    renderWidget([group("even", { PLN: { ann: -1000, bob: 1000 } })]);

    expect(await total("You owe")).toBe("You owePLN 10.00");
    expect(await total("You are owed")).toBe("You are owedPLN 10.00");
    expect(await links()).toEqual(["Group evenPLN 0.00"]);
  });

  it("follows the split group's simplified debts", async () => {
    // Ann owes me what I owe Bob, so Ann pays Bob and I am settled
    renderWidget([group("simple", { PLN: { ann: 1000, bob: -1000 } }, { simplifyDebts: true, balances: { PLN: { ann: -1000, bob: 1000 } } })]);

    expect(await screen.findByText("All settled")).toBeInTheDocument();
  });

  it("speaks Polish", async () => {
    renderWidget([trip, flat], { rows: 5, contentHeight: HEIGHT[5] }, "pl");

    await screen.findByText("ann.name");
    expect(await total("Do oddania")).toBe("Do oddania120,00 zł");
    expect(await total("Do odzyskania")).toBe("Do odzyskania64,50 zł");
    expect(await links()).toEqual([
      "Group trip−120,00 zł",
      "ANann.nameOddajesz 80,00 zł",
      "JAjan.nameOddajesz 40,00 zł",
      "Group flat+64,50 zł",
      "OLola.nameOddaje Ci 64,50 zł",
    ]);
  });

  it("says that there are no split groups yet and leads to Splits", async () => {
    renderWidget([]);

    expect(await screen.findByText("You have no split groups yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Splits" })).toHaveAttribute("href", "/planning/splits");
  });

  it("says that all is settled, also when only others owe each other", async () => {
    const others = group("others", {}, { balances: { PLN: { ann: -500, bob: 500 } }, pairBalances: { PLN: { ann__bob: -500 } } });
    renderWidget([settled, others]);

    expect(await screen.findByText("All settled")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows Start's skeleton while loading, and offline instead of claiming that there are no split groups", async () => {
    const skeleton = <p>Skeleton</p>;
    const { rerender, queryClient } = renderWidget([], { skeleton, isOffline: true });
    expect(screen.getByText("Skeleton")).toBeInTheDocument();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.getByText("Skeleton")).toBeInTheDocument();

    rerender(<SplitsWidget skeleton={skeleton} />);
    expect(screen.getByText("You have no split groups yet")).toBeInTheDocument();
  });

  it("throws when the split groups could not load, so that Start shows it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    class Frame extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
      override state = { hasFailed: false };
      static getDerivedStateFromError() {
        return { hasFailed: true };
      }
      override render() {
        return this.state.hasFailed ? "Failed" : this.props.children;
      }
    }
    vi.mocked(splitsApi.getUserSplitGroups).mockRejectedValue(new Error("unavailable"));
    renderWithProviders(
      <Frame>
        <SplitsWidget />
      </Frame>,
      { user: createMockUser({ uid: "me" }), onCaughtError: vi.fn() },
    );

    expect(await screen.findByText("Failed")).toBeInTheDocument();
  });

  it("marks every query as the widget's, so that Start handles their failures", async () => {
    const { queryClient } = renderWidget([trip], { rows: 4, contentHeight: HEIGHT[4] });
    await screen.findByText("ann.name");

    const metas = queryClient.getQueryCache().getAll().map(({ meta }) => meta);
    expect(metas).toEqual(Array(3).fill({ widget: { id: "splits", remote: "planning" } }));
  });

  it("follows the split groups live", async () => {
    let onGroups: ((groups: SplitGroup[]) => void) | undefined;
    vi.mocked(splitsApi.subscribeToUserSplitGroups).mockImplementation((_uid, callback) => {
      onGroups = callback;
      return vi.fn();
    });
    renderWidget([trip]);
    expect(await links()).toHaveLength(1);

    act(() => onGroups?.([trip, flat]));
    expect(await screen.findByRole("link", { name: /group flat/i })).toBeInTheDocument();
  });
});
