import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Component, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { WidgetHeader, WidgetProps } from "@flaner/shared/types";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import pl from "../../../public/locales/pl/planning.json";
import * as budgetApi from "../../api/budget";
import type { BudgetAccount, BudgetCategory, BudgetCategoryTree, BudgetTransaction, LockedBudget, UnlockedBudget } from "../../api/budget";
import { lockBudget } from "../../context/BudgetContext";
import { budgetKeys } from "../../hooks/api/queryKeys";
import { setAmountsHidden } from "../../hooks/useHiddenAmounts";
import * as budgetDevice from "../../utils/budgetDevice";
// Loaded on click; here at once, or a busy machine is too slow for the tests
import "../BudgetUnlockDialog";
import { BudgetSummaryWidget } from "./BudgetSummaryWidget";

vi.mock("../../api/budget", () => ({
  getLockedBudget: vi.fn(),
  unlockWithPassphrase: vi.fn(),
  openBudget: vi.fn(),
  getBudgetProfile: vi.fn(),
  getBudgetAccounts: vi.fn(),
  getBudgetCategories: vi.fn(),
  getBudgetTransactions: vi.fn(),
  syncSharedRecurring: vi.fn(),
}));
vi.mock("../../utils/budgetDevice", () => ({
  getRememberedBudget: vi.fn(),
  rememberBudget: vi.fn(),
  forgetBudget: vi.fn(),
}));

const PASSPHRASE = "purple tractor sings loudly";
const locked: LockedBudget = {
  uid: "alice",
  keyId: "key-1",
  salt: new Uint8Array(16),
  iterations: 600000,
  passphraseWrappedKey: new Uint8Array(60),
  recoveryWrappedKey: new Uint8Array(60),
};
let unlocked: UnlockedBudget;

const account: BudgetAccount = {
  id: "cash",
  name: "Cash",
  defaultCurrency: "PLN",
  hidden: false,
  shared: false,
  ownerId: "alice",
  members: [],
  createdAt: 1,
};
const transaction = (id: string, overrides: Partial<BudgetTransaction>): BudgetTransaction => ({
  id,
  accountId: "cash",
  date: "2026-12-10",
  type: "expense",
  amount: 0,
  currency: "PLN",
  amountMain: 0,
  rate: 1,
  rateDate: "2026-12-10",
  rateOverridden: false,
  payee: "Shop",
  description: "",
  categoryId: null,
  confirmed: true,
  excluded: false,
  ...overrides,
});
const december = [
  transaction("salary", { type: "income", amount: 924000, amountMain: 924000 }),
  transaction("rent", { amount: 531248, amountMain: 531248 }),
];

const category = (id: string, name: string, overrides: Partial<BudgetCategory> = {}): BudgetCategory => ({
  id,
  name,
  icon: "tag",
  color: 1,
  subcategories: [],
  ...overrides,
});
const tree: BudgetCategoryTree = {
  expense: [
    category("food", "Food", { subcategories: [{ id: "groceries", name: "Groceries" }] }),
    category("home", "Home"),
    ...["c3", "c4", "c5", "c6", "c7", "c8", "c9"].map((id) => category(id, `Category ${id}`)),
  ],
  income: [category("salary", "Salary")],
};
/** Nine categories, from 900 down to 100, and 100 without one */
const spending = [
  ...["groceries", "home", "c3", "c4", "c5", "c6", "c7", "c8", "c9"].map((categoryId, index) =>
    transaction(categoryId, { categoryId, amount: 90000 - index * 10000, amountMain: 90000 - index * 10000 }),
  ),
  transaction("unknown", { amount: 10000, amountMain: 10000 }),
];
const mockMonths = (months: Record<string, BudgetTransaction[]>) =>
  vi.mocked(budgetApi.getBudgetTransactions).mockImplementation(async (_budget, { from }) => months[from] ?? []);
/** jsdom does no layout: the widget is as wide as the test says, and nothing in it is cut */
const setWidth = (width: number) => vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
// Content heights Start gives for rows of the desktop grid
const HEIGHT = { 2: 7, 3: 13, 4: 19, 5: 25, 6: 31 };

/** Stands in for the frame Start draws: the header buttons a widget asks for */
const Frame = (props: WidgetProps) => {
  const [{ button, menu = [] }, setHeader] = useState<WidgetHeader>({});
  return (
    <section>
      {[...(button ? [button] : []), ...menu].map(({ label, onSelect }) => (
        <button key={label} type="button" onClick={onSelect}>
          {label}
        </button>
      ))}
      <BudgetSummaryWidget size="medium" contentHeight={13} skeleton={<p>Skeleton</p>} onHeaderChange={setHeader} {...props} />
    </section>
  );
};

class FrameBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError = (error: Error) => ({ error });
  override render() {
    return this.state.error ? <p>Frame: {this.state.error.message}</p> : this.props.children;
  }
}

const i18nFor = (lng: string) => {
  const i18n = createTestI18n({ en: { planning: en }, pl: { planning: pl } });
  void i18n.changeLanguage(lng);
  return i18n;
};
const renderWidget = (props: WidgetProps = {}, lng = "en") =>
  renderWithProviders(<Frame {...props} />, { i18nInstance: i18nFor(lng), user: createMockUser({ uid: "alice" }) });

const events = userEvent.setup();
const button = (name: string) => screen.findByRole("button", { name });
const unlock = async () => {
  await events.click(await button("Unlock"));
  const dialog = await screen.findByRole("dialog", { name: "Unlock your Budget" });
  await events.type(within(dialog).getByLabelText("Budget passphrase"), PASSPHRASE);
  await events.click(within(dialog).getByRole("button", { name: "Unlock" }));
};
/** Spaces inside amounts are no-break ones */
const texts = () => screen.getAllByRole("definition").map(({ textContent }) => textContent?.replace(/\s/g, " "));

describe("BudgetSummaryWidget", () => {
  beforeAll(async () => {
    const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
    unlocked = { uid: "alice", keyId: "key-1", userKey };
  });
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 12), toFake: ["Date"] });
    vi.mocked(budgetDevice.forgetBudget).mockResolvedValue(undefined);
    vi.mocked(budgetDevice.rememberBudget).mockResolvedValue(undefined);
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(null);
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(locked);
    vi.mocked(budgetApi.openBudget).mockImplementation(async (_locked, budget) => budget);
    vi.mocked(budgetApi.unlockWithPassphrase).mockResolvedValue(unlocked);
    vi.mocked(budgetApi.getBudgetProfile).mockResolvedValue({
      mainCurrency: "PLN",
      mainAccountId: "cash",
      fileAccountMappings: {},
      publicKeyPins: {},
    });
    vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([account]);
    vi.mocked(budgetApi.getBudgetCategories).mockResolvedValue(tree);
    mockMonths({ "2026-12": december });
    // The session outlives a render: every test starts locked
    await lockBudget();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    setAmountsHidden(false);
    localStorage.clear();
  });

  it("asks for the passphrase in a dialog, then shows this month's balance, income and expenses", async () => {
    renderWidget();
    expect(await screen.findByText("The Budget is locked")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hide amounts" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lock budget" })).not.toBeInTheDocument();

    await unlock();

    expect(await screen.findByText("Balance · December")).toBeInTheDocument();
    expect(texts()).toEqual(["PLN 3,927.52", "PLN 9,240.00", "-PLN 5,312.48"]);
    expect(budgetApi.unlockWithPassphrase).toHaveBeenCalledWith(locked, PASSPHRASE);
    expect(budgetApi.getBudgetTransactions).toHaveBeenCalledWith(unlocked, { from: "2026-12", to: "2026-12" });
    // Off by default; nothing about the unlock is written down
    expect(budgetDevice.rememberBudget).not.toHaveBeenCalled();
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
    // It can write, so it runs only on entering the Budget
    expect(budgetApi.syncSharedRecurring).not.toHaveBeenCalled();
  });

  it("remembers the device only when asked to, and leads a forgotten passphrase to the Budget", async () => {
    renderWidget();
    await events.click(await button("Unlock"));
    const dialog = await screen.findByRole("dialog");
    const remember = within(dialog).getByRole("checkbox", { name: /Remember this device/ });
    expect(remember).not.toBeChecked();
    expect(within(dialog).getByRole("link", { name: "I forgot the passphrase" })).toHaveAttribute("href", "/planning/budget/summary");

    await events.click(remember);
    await events.type(within(dialog).getByLabelText("Budget passphrase"), PASSPHRASE);
    await events.click(within(dialog).getByRole("button", { name: "Unlock" }));

    await screen.findByText("Balance · December");
    expect(budgetDevice.rememberBudget).toHaveBeenCalledWith(unlocked);
  });

  it("explains a wrong passphrase and stays locked", async () => {
    vi.mocked(budgetApi.unlockWithPassphrase).mockRejectedValue(new Error("planning:errors.budget.wrongPassphrase"));
    renderWidget();
    await unlock();

    expect(await within(screen.getByRole("dialog")).findByText(/^Wrong passphrase/)).toBeInTheDocument();
    expect(budgetApi.getBudgetTransactions).not.toHaveBeenCalled();
  });

  it("does not unlock once the dialog is closed or the Budget is locked elsewhere, though the check still runs", async () => {
    const finish: ((budget: UnlockedBudget) => void)[] = [];
    vi.mocked(budgetApi.unlockWithPassphrase).mockImplementation(() => new Promise((resolve) => finish.push(resolve)));
    renderWidget();

    await unlock();
    await events.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unlock" })).toHaveFocus());
    await act(async () => finish[0]?.(unlocked));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await screen.findByText("The Budget is locked")).toBeInTheDocument();

    await unlock();
    await act(lockBudget);
    await act(async () => finish[1]?.(unlocked));
    expect(await screen.findByText("The Budget is locked")).toBeInTheDocument();
    expect(budgetApi.getBudgetTransactions).not.toHaveBeenCalled();
  });

  it("opens by itself on a remembered device, once for all Budget widgets, which share the month's queries", async () => {
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    renderWithProviders(
      <>
        <Frame />
        <Frame />
      </>,
      { i18nInstance: i18nFor("en"), user: createMockUser({ uid: "alice" }) },
    );

    expect(await screen.findAllByText("Balance · December")).toHaveLength(2);
    expect(budgetApi.openBudget).toHaveBeenCalledTimes(1);
    // This month and the previous one
    expect(budgetApi.getBudgetTransactions).toHaveBeenCalledTimes(2);
  });

  it("locks the Budget from its menu and drops the decrypted data", async () => {
    const { queryClient } = renderWidget();
    await unlock();
    await screen.findByText("Balance · December");

    await events.click(await button("Lock budget"));

    expect(await screen.findByText("The Budget is locked")).toBeInTheDocument();
    expect(budgetDevice.forgetBudget).toHaveBeenCalledWith("alice");
    expect(queryClient.getQueryData(budgetKeys.transactions("alice", "2026-12"))).toBeUndefined();
    expect(screen.queryByRole("button", { name: "Lock budget" })).not.toBeInTheDocument();
  });

  it("hides the amounts in every Budget widget, also after a reload, and leaves no trace of them", async () => {
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    const options = { i18nInstance: i18nFor("en"), user: createMockUser({ uid: "alice" }) };
    const widgets = (
      <>
        <Frame />
        <Frame />
      </>
    );
    const { unmount } = renderWithProviders(widgets, options);
    const [hide] = await screen.findAllByRole("button", { name: "Hide amounts" });
    await screen.findAllByText("Balance · December");
    await events.click(hide);

    expect(texts()).toEqual(Array.from({ length: 6 }, () => "•••"));
    expect(document.body.innerHTML).not.toMatch(/3.?927|9.?240|5.?312/);
    expect(JSON.stringify(localStorage)).not.toMatch(/927|240|312/);
    unmount();

    renderWithProviders(widgets, options);
    const [show] = await screen.findAllByRole("button", { name: "Show amounts" });
    await screen.findAllByText("Balance · December");
    expect(texts()[0]).toBe("•••");
    await events.click(show);
    expect(texts()[0]).toBe("PLN 3,927.52");
  });

  it.each([
    // jsdom does no layout: a letter takes 1 px here. The longest amount decides for all of them
    ["drops the decimals of all amounts together", 11, ["PLN 3,928", "PLN 9,240", "-PLN 5,312"]],
    ["shortens them rather than cutting any in the extreme", 9, ["PLN 3.9K", "PLN 9.2K", "-PLN 5.3K"]],
  ])("%s, with the full amount in a tooltip", async (_name, width, expected) => {
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.textContent.length;
    });
    renderWidget();
    await screen.findByText("Balance · December");

    expect(texts()).toEqual(expected);
    await events.hover(within(screen.getAllByRole("definition")[2]).getByText(/PLN/));
    expect((await screen.findByRole("tooltip")).textContent?.replace(/\s/g, " ")).toBe("-PLN 5,312.48");
  });

  it("measures again when the widget gets narrower or wider", async () => {
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    const observers = new Set<() => void>();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private readonly notify: () => void) {}
        observe = () => observers.add(this.notify);
        disconnect = () => observers.delete(this.notify);
      },
    );
    let width = 20;
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.textContent.length;
    });
    const resizeTo = (next: number) =>
      act(() => {
        width = next;
        observers.forEach((notify) => notify());
      });
    renderWidget();
    await screen.findByText("Balance · December");
    expect(texts()[0]).toBe("PLN 3,927.52");

    resizeTo(11);
    expect(texts()[0]).toBe("PLN 3,928");
    resizeTo(20);
    expect(texts()[0]).toBe("PLN 3,927.52");
  });

  it.each([
    ["en", "No transactions in December", "Transactions"],
    ["pl", "Brak transakcji: grudzień", "Transakcje"],
  ])("says that the month is empty (%s)", async (lng, sentence, link) => {
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue([]);
    renderWidget({}, lng);

    expect(await screen.findByText(sentence)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: link })).toHaveAttribute("href", "/planning/budget/transactions");
  });

  it("counts a month with only excluded transactions as empty, like the Transactions page", async () => {
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue([transaction("own", { amount: 100, amountMain: 100, excluded: true })]);
    renderWidget();

    expect(await screen.findByText("No transactions in December")).toBeInTheDocument();
  });

  it("leads a user without the Budget to its setup", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(null);
    renderWidget();

    expect(await screen.findByRole("link", { name: "Set up the Budget" })).toHaveAttribute("href", "/planning/budget/summary");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("keeps the skeleton for an empty answer given offline", async () => {
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue([]);
    const { queryClient } = renderWidget({ isOffline: true });
    await waitFor(() => expect(queryClient.getQueryData(budgetKeys.transactions("alice", "2026-12"))).toEqual([]));

    expect(await screen.findByText("Skeleton")).toBeInTheDocument();
    expect(screen.queryByText(/^No transactions/)).not.toBeInTheDocument();
    // Left while still offline: the next visit asks again instead of believing the empty answer
    expect(queryClient.getQueryState(budgetKeys.transactions("alice", "2026-12"))?.isInvalidated).toBe(true);
  });

  it.each([
    ["the stored keys", () => vi.mocked(budgetApi.getLockedBudget).mockRejectedValue(new Error("Broken"))],
    ["the transactions", () => vi.mocked(budgetApi.getBudgetTransactions).mockRejectedValue(new Error("Broken"))],
  ])("hands a failure of %s over to its frame", async (_name, breakIt) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    breakIt();
    renderWithProviders(
      <FrameBoundary>
        <Frame />
      </FrameBoundary>,
      { i18nInstance: i18nFor("en"), user: createMockUser({ uid: "alice" }) },
    );

    expect(await screen.findByText("Frame: Broken")).toBeInTheDocument();
  });

  describe("while unlocked", () => {
    beforeEach(() => {
      document.documentElement.style.fontSize = "16px";
      vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    });
    afterEach(() => {
      document.documentElement.style.fontSize = "";
    });
    const categoryLinks = async () => within(await screen.findByRole("region", { name: "Largest categories" })).getAllByRole("link");
    const names = (links: HTMLElement[]) => links.map((link) => link.textContent.replace(/\s/g, " "));

    const november = [
      transaction("earlier", { date: "2026-11-24", amount: 490000, amountMain: 490000 }),
      transaction("later", { date: "2026-11-25", amount: 999999, amountMain: 999999 }),
      transaction("november-salary", { date: "2026-11-02", type: "income", amount: 924000, amountMain: 924000 }),
    ];

    it.each([
      ["en", "Compared to November 24", ["PLN 3,927.52", "Down PLN 412.48", "PLN 9,240.00", "No change", "-PLN 5,312.48", "Up PLN 412.48"]],
      ["pl", "Porównanie do 24 listopada", ["3927,52 zł", "Mniej o 412,48 zł", "9240,00 zł", "Bez zmian", "-5312,48 zł", "Więcej o 412,48 zł"]],
    ])("compares each total with the same day of the previous month (%s)", async (lng, note, expected) => {
      mockMonths({ "2026-12": december, "2026-11": november });
      renderWidget({}, lng);

      expect(await screen.findByText(note)).toBeInTheDocument();
      expect(texts()).toEqual(expected);
    });

    it("hides the change with the other amounts", async () => {
      mockMonths({ "2026-12": december, "2026-11": november });
      renderWidget();
      await screen.findByText("Compared to November 24");
      await events.click(await button("Hide amounts"));

      expect(texts()).toEqual(["•••", "Down •••", "•••", "No change", "•••", "Up •••"]);
    });

    it("keeps the month when the previous one cannot be loaded", async () => {
      vi.mocked(budgetApi.getBudgetTransactions).mockImplementation(async (_budget, { from }) => {
        if (from === "2026-11") throw new Error("Broken");
        return december;
      });
      renderWidget();

      expect(await screen.findByText("Balance · December")).toBeInTheDocument();
      expect(screen.queryByText(/^Compared to/)).not.toBeInTheDocument();
    });

    it("leaves the comparison out of a small widget of two rows", async () => {
      mockMonths({ "2026-12": december, "2026-11": november });
      renderWidget({ size: "small", rows: 2, contentHeight: HEIGHT[2] });

      expect(await screen.findByText("Balance · December")).toBeInTheDocument();
      expect(texts()).toHaveLength(3);
      expect(screen.queryByText(/November|Nov/)).not.toBeInTheDocument();
    });

    it("lists the largest categories with their share, as many whole rows as fit", async () => {
      mockMonths({ "2026-12": spending, "2026-11": november });
      const { unmount } = renderWidget({ rows: 3, contentHeight: HEIGHT[3] });
      expect(names(await categoryLinks())).toEqual(["FoodPLN 900.0020%", "HomePLN 800.0017%"]);
      unmount();

      renderWidget({ rows: 6, contentHeight: HEIGHT[6] });
      expect(await categoryLinks()).toHaveLength(9);
      expect(screen.queryByText("Others")).not.toBeInTheDocument();
    });

    it("opens the month's transactions filtered by a category", async () => {
      mockMonths({ "2026-12": [transaction("unknown", { amountMain: 5 }), transaction("shop", { categoryId: "groceries", amountMain: 9000 })] });
      renderWidget({ rows: 4, contentHeight: HEIGHT[4] });
      const [food, uncategorized] = await categoryLinks();

      expect(food).toHaveAttribute("href", "/planning/budget/transactions?month=2026-12&categories=food&direction=expense");
      expect(uncategorized).toHaveAttribute("href", "/planning/budget/transactions?month=2026-12&categories=uncategorized&direction=expense");
      expect(names([uncategorized])).toEqual(["UncategorizedPLN 0.05<1%"]);
    });

    it("has no list of categories in a month without expenses", async () => {
      mockMonths({ "2026-12": [december[0]] });
      renderWidget({ size: "large", rows: 6, contentHeight: HEIGHT[6] });

      expect(await screen.findByText("Balance · December")).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Largest categories" })).not.toBeInTheDocument();
      expect(screen.queryByRole("graphics-document")).not.toBeInTheDocument();
    });

    it.each([
      ["wide", 700, 9, "PLN 4,600"],
      ["narrow", 340, 2, "PLN 4,600"],
      // jsdom gives every element this width: a small donut has less room for its total
      ["very narrow", 150, 2, "PLN 4.6K"],
    ])("adds the donut to a %s large widget from five rows", async (_name, width, rowCount, spent) => {
      setWidth(width);
      mockMonths({ "2026-12": spending, "2026-11": november });
      const { unmount } = renderWidget({ size: "large", rows: 4, contentHeight: HEIGHT[4] });
      await categoryLinks();
      expect(screen.queryByRole("graphics-document")).not.toBeInTheDocument();
      unmount();

      renderWidget({ size: "large", rows: 5, contentHeight: HEIGHT[5] });
      const donut = await screen.findByRole("graphics-document", { name: "Spending by category, December" });
      // The top seven and the rest, as in the Budget's Summary
      expect(within(donut).getAllByRole("button")).toHaveLength(8);
      expect(within(donut).getByRole("button", { name: /^Others: PLN.* \(9%\)$/ })).toBeInTheDocument();
      expect(screen.getByText("Spent").nextSibling?.textContent?.replace(/\s/g, " ")).toBe(spent);
      expect(await categoryLinks()).toHaveLength(rowCount);
    });

    it("has no donut in a medium widget, however high", async () => {
      mockMonths({ "2026-12": spending });
      renderWidget({ size: "medium", rows: 6, contentHeight: HEIGHT[6] });
      await categoryLinks();

      expect(screen.queryByRole("graphics-document")).not.toBeInTheDocument();
    });

    it("hides every amount of the categories and the donut, but not names, bars and percentages", async () => {
      setWidth(700);
      mockMonths({ "2026-12": spending });
      renderWidget({ size: "large", rows: 5, contentHeight: HEIGHT[5] });
      await screen.findByRole("graphics-document");
      await events.click(await button("Hide amounts"));

      expect(names(await categoryLinks())[0]).toBe("Food•••20%");
      expect(screen.getByText("Spent").nextSibling).toHaveTextContent("•••");
      expect(screen.getByRole("button", { name: "Food: ••• (20%)" })).toBeInTheDocument();
      expect(document.body.innerHTML).not.toMatch(/PLN|4,?600/);
    });

    it("opens the transactions of a slice, all remaining categories for Others", async () => {
      setWidth(700);
      mockMonths({ "2026-12": spending });
      const Location = () => {
        const { pathname, search } = useLocation();
        return <output>{pathname + search}</output>;
      };
      renderWithProviders(
        <>
          <Frame size="large" rows={5} contentHeight={HEIGHT[5]} />
          <Location />
        </>,
        { i18nInstance: i18nFor("en"), user: createMockUser({ uid: "alice" }) },
      );
      await events.click(await screen.findByRole("button", { name: /^Others/ }));

      const [pathname, search] = screen.getByRole("status").textContent.split("?");
      expect(pathname).toBe("/planning/budget/transactions");
      expect(Object.fromEntries(new URLSearchParams(search))).toEqual({
        month: "2026-12",
        direction: "expense",
        categories: "c8,c9,uncategorized",
      });
    });

    it("asks for the previous month again after an empty answer given offline", async () => {
      const { queryClient } = renderWidget({ isOffline: true });

      expect(await screen.findByText("Balance · December")).toBeInTheDocument();
      expect(queryClient.getQueryState(budgetKeys.transactions("alice", "2026-11"))?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(budgetKeys.transactions("alice", "2026-12"))?.isInvalidated).toBe(false);
    });
  });
});
