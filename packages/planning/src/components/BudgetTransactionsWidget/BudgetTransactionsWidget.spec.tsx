import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Component, useState, type ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { WidgetHeader, WidgetProps } from "@flaner/shared/types";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import pl from "../../../public/locales/pl/planning.json";
import * as budgetApi from "../../api/budget";
import type { BudgetAccount, BudgetCategoryTree, BudgetTransaction, UnlockedBudget } from "../../api/budget";
import { lockBudget } from "../../context/BudgetContext";
import * as budgetDevice from "../../utils/budgetDevice";
import { BudgetTransactionsWidget } from "./BudgetTransactionsWidget";

vi.mock("../../api/budget", () => ({
  getLockedBudget: vi.fn(),
  openBudget: vi.fn(),
  getBudgetProfile: vi.fn(),
  getBudgetAccounts: vi.fn(),
  getBudgetCategories: vi.fn(),
  getBudgetTransactions: vi.fn(),
}));
vi.mock("../../utils/budgetDevice", () => ({
  getRememberedBudget: vi.fn(),
  rememberBudget: vi.fn(),
  forgetBudget: vi.fn(),
}));

let unlocked: UnlockedBudget;

const account = (id: string, name: string): BudgetAccount => ({
  id,
  name,
  defaultCurrency: "PLN",
  hidden: false,
  shared: false,
  ownerId: "alice",
  members: [],
  createdAt: 1,
});
const categories: BudgetCategoryTree = {
  expense: [
    { id: "food", name: "Food", icon: "utensils", color: 1, subcategories: [{ id: "groceries", name: "Groceries" }] },
    { id: "car", name: "Car", icon: "car", color: 2, subcategories: [] },
  ],
  income: [{ id: "salary", name: "Salary", icon: "wallet", color: 3, subcategories: [] }],
};
const transaction = (payee: string, overrides: Partial<BudgetTransaction>): BudgetTransaction => ({
  id: payee,
  accountId: "cash",
  date: "2026-12-10",
  type: "expense",
  amount: 100,
  currency: "PLN",
  amountMain: overrides.amount ?? 100,
  rate: 1,
  rateDate: "2026-12-10",
  rateOverridden: false,
  payee,
  description: "",
  categoryId: "groceries",
  confirmed: true,
  excluded: false,
  ...overrides,
});
/** As stored: the oldest first */
const december = [
  transaction("Employer", { date: "2026-12-01", type: "income", amount: 890000, categoryId: "salary" }),
  transaction("Unknown transfer", { date: "2026-12-21", amount: 6000, categoryId: null, confirmed: false }),
  transaction("Orlen", { date: "2026-12-22", amount: 21230, categoryId: "car", accountId: "home" }),
  transaction("Own transfer", { date: "2026-12-23", amount: 50000, excluded: true, confirmed: false }),
  transaction("Allegro", { date: "2026-12-23", amount: 14999 }),
  transaction("Biedronka", { date: "2026-12-24", amount: 8640, confirmed: false }),
];
const many = Array.from({ length: 30 }, (_, index) => transaction(`Shop ${index + 1}`, {}));

/** Stands in for the frame Start draws: the header buttons a widget asks for */
const Frame = (props: WidgetProps) => {
  const [{ button, menu = [], allCount }, setHeader] = useState<WidgetHeader>({});
  return (
    <section>
      {allCount !== undefined && <p>All ({allCount})</p>}
      {[...(button ? [button] : []), ...menu].map(({ label, onSelect }) => (
        <button key={label} type="button" onClick={onSelect}>
          {label}
        </button>
      ))}
      <BudgetTransactionsWidget skeleton={<p>Skeleton</p>} onHeaderChange={setHeader} {...props} />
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

const renderWidget = (props: WidgetProps, lng = "en") => {
  const i18n = createTestI18n({ en: { planning: en }, pl: { planning: pl } });
  void i18n.changeLanguage(lng);
  return renderWithProviders(
    <FrameBoundary>
      <Frame {...props} />
    </FrameBoundary>,
    { i18nInstance: i18n, user: createMockUser({ uid: "alice" }) },
  );
};

/** jsdom does no layout: the width of the widget's content, in px */
const setWidth = (width: number) => vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);

const events = userEvent.setup();
/** The texts of the rows, part by part; spaces inside amounts are no-break ones */
const findRows = async () => (await screen.findAllByRole("listitem")).map(textsOf);
const textsOf = (element: Element): string[] =>
  [...element.childNodes].flatMap((node) => {
    if (node instanceof Element) return textsOf(node);
    return [(node.textContent ?? "").replace(/\s/g, " ")];
  });

describe("BudgetTransactionsWidget", () => {
  beforeAll(async () => {
    const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
    unlocked = { uid: "alice", keyId: "key-1", userKey };
  });
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 12), toFake: ["Date"] });
    document.documentElement.style.fontSize = "16px";
    vi.mocked(budgetDevice.forgetBudget).mockResolvedValue(undefined);
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue({
      uid: "alice",
      keyId: "key-1",
      salt: new Uint8Array(16),
      iterations: 600000,
      passphraseWrappedKey: new Uint8Array(60),
      recoveryWrappedKey: new Uint8Array(60),
    });
    vi.mocked(budgetApi.openBudget).mockImplementation(async (_locked, budget) => budget);
    vi.mocked(budgetApi.getBudgetProfile).mockResolvedValue({
      mainCurrency: "PLN",
      mainAccountId: "cash",
      fileAccountMappings: {},
      publicKeyPins: {},
    });
    vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([account("cash", "Cash"), account("home", "Household")]);
    vi.mocked(budgetApi.getBudgetCategories).mockResolvedValue(categories);
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue(december);
    // The session outlives a render: every test opens it again
    await lockBudget();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
    document.documentElement.style.fontSize = "";
  });

  it("shows the number to review, leading to the filtered list, and the latest transactions of the month", async () => {
    renderWidget({ size: "medium", contentHeight: 13 });

    // As many whole rows as fit; an excluded transaction is neither listed nor counted
    expect(await findRows()).toEqual([
      ["Dec 24", "?", "Unconfirmed category", "Biedronka", "-PLN 86.40"],
      ["Dec 23", "Allegro", "-PLN 149.99"],
      ["Dec 22", "Orlen", "-PLN 212.30"],
      ["Dec 21", "Unknown transfer", "-PLN 60.00"],
    ]);
    expect(screen.getByRole("link", { name: "To review 2" })).toHaveAttribute(
      "href",
      "/planning/budget/transactions?month=2026-12&status=unconfirmed",
    );
    expect(screen.getByRole("link", { name: /Allegro/ })).toHaveAttribute("href", "/planning/budget/transactions?month=2026-12");
    expect(budgetApi.getBudgetTransactions).toHaveBeenCalledExactlyOnceWith(unlocked, { from: "2026-12", to: "2026-12" });
    // The header's place is taken by the eye
    expect(screen.queryByText(/^All \(/)).not.toBeInTheDocument();
  });

  it.each([
    ["small, 300 px or wider", "small", 340, ["Dec 22 · Car", "-PLN 212.30"]],
    ["small and narrow", "small", 188, ["Dec 22", "-PLN 212.30"]],
    ["medium", "medium", 308, ["Dec 22", "-PLN 212.30"]],
    ["large", "large", 730, ["Dec 22", "Car", "Household", "-PLN 212.30"]],
    ["large, narrow on a desktop", "large", 429, ["Dec 22 · Car", "Household", "-PLN 212.30"]],
    ["large on a phone", "large", 308, ["Dec 22 · Car", "Household", "-PLN 212.30"]],
  ] as const)("shows in a %s widget what it has room for", async (_name, size, width, parts) => {
    setWidth(width);
    renderWidget({ size, contentHeight: 13 });

    // In any order: each form lays the parts out its own way
    const row = (await findRows())[2];
    expect(row).toHaveLength(parts.length + 1);
    expect(row).toEqual(expect.arrayContaining(["Orlen", ...parts]));
  });

  it.each([
    // From the approved drawings: 2, 3 and 8 rows of the desktop grid, 6 of the phone one
    ["medium", 308, 7, 2],
    ["medium", 308, 13, 4],
    ["large", 730, 43, 18],
    ["small", 340, 7, 1],
    ["small", 340, 13, 3],
    ["small", 340, 43, 13],
    ["large", 308, 29.75, 8],
    ["small", 139, 6.75, 1],
    ["small", 139, 29.75, 9],
  ] as const)("fills a %s widget (content of %i px × %d rem) with %i whole rows", async (size, width, contentHeight, count) => {
    setWidth(width);
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue(many);
    renderWidget({ size, contentHeight });

    expect(await findRows()).toHaveLength(count);
  });

  it("names a transaction without a category and shows a long number to review in short", async () => {
    setWidth(730);
    const unknown = Array.from({ length: 120 }, (_, index) =>
      transaction(`Transfer ${index}`, { categoryId: null, confirmed: false }),
    );
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue(unknown);
    renderWidget({ size: "large", contentHeight: 7 });

    expect((await findRows())[0]).toEqual(["Dec 10", "Transfer 119", "Uncategorized", "Cash", "-PLN 1.00"]);
    expect(screen.getByRole("link", { name: "To review 120" })).toHaveTextContent("99+");
  });

  it.each([
    ["en", "All reviewed"],
    ["pl", "Wszystko przejrzane"],
  ])("says that nothing is left to review (%s)", async (lng, sentence) => {
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue([transaction("Allegro", {})]);
    renderWidget({ size: "small", contentHeight: 7 }, lng);

    expect(await screen.findByText(sentence)).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("shows what a split transaction counts itself, in its own currency", async () => {
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue([
      transaction("Media Expert", {
        amount: 50000,
        currency: "EUR",
        splitOffs: [{ id: "headphones", amount: 20000, categoryId: "car", note: "", excluded: false }],
      }),
    ]);
    renderWidget({ size: "medium", contentHeight: 7 });

    expect(await findRows()).toEqual([["Dec 10", "Media Expert", "-€300.00"]]);
  });

  it("hides the amounts, and only them, with the eye", async () => {
    renderWidget({ size: "medium", contentHeight: 7 });
    await findRows();
    await events.click(screen.getByRole("button", { name: "Hide amounts" }));

    expect(await findRows()).toEqual([
      ["Dec 24", "?", "Unconfirmed category", "Biedronka", "•••"],
      ["Dec 23", "Allegro", "•••"],
    ]);
    expect(document.body.innerHTML).not.toMatch(/86.40|149.99/);
    // The choice outlives a render
    await events.click(screen.getByRole("button", { name: "Show amounts" }));
  });

  it("shows a cut name in full in a tooltip", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(5);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(10);
    renderWidget({ size: "medium", contentHeight: 7 });

    await events.hover(await screen.findByText("Biedronka"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Biedronka");
  });

  it("shares the empty month, the setup and the lock with the other Budget widgets", async () => {
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue([]);
    const { unmount } = renderWidget({ size: "small", contentHeight: 7 }, "pl");
    expect(await screen.findByText("Brak transakcji: grudzień")).toBeInTheDocument();
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(null);
    await events.click(screen.getByRole("button", { name: "Zablokuj budżet" }));
    expect(await screen.findByText("Budżet jest zablokowany")).toBeInTheDocument();
    unmount();

    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(null);
    renderWidget({ size: "small", contentHeight: 7 });
    expect(await screen.findByRole("link", { name: "Set up the Budget" })).toBeInTheDocument();
  });

  it("shows the skeleton until the categories are there, and hands their failure over to its frame", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let fail: (error: Error) => void = () => {};
    vi.mocked(budgetApi.getBudgetCategories).mockReturnValue(new Promise((_resolve, reject) => (fail = reject)));
    renderWidget({ size: "medium", contentHeight: 7 });
    await waitFor(() => expect(budgetApi.getBudgetCategories).toHaveBeenCalled());
    expect(screen.getByText("Skeleton")).toBeInTheDocument();

    fail(new Error("Broken"));
    expect(await screen.findByText("Frame: Broken")).toBeInTheDocument();
  });
});
