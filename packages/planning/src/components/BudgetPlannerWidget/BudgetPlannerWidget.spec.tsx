import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Component, useState, type ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { WidgetHeader, WidgetProps } from "@flaner/shared/types";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import pl from "../../../public/locales/pl/planning.json";
import * as budgetApi from "../../api/budget";
import type {
  BudgetAccount,
  BudgetCategoryTree,
  BudgetPlan,
  BudgetRecurring,
  BudgetTransaction,
  LockedBudget,
  UnlockedBudget,
} from "../../api/budget";
import { lockBudget } from "../../context/BudgetContext";
import { budgetKeys } from "../../hooks/api/queryKeys";
import * as budgetDevice from "../../utils/budgetDevice";
import { BudgetPlannerWidget } from "./BudgetPlannerWidget";

vi.mock("../../api/budget", () => ({
  getLockedBudget: vi.fn(),
  unlockWithPassphrase: vi.fn(),
  openBudget: vi.fn(),
  getBudgetProfile: vi.fn(),
  getBudgetAccounts: vi.fn(),
  getBudgetTransactions: vi.fn(),
  getBudgetCategories: vi.fn(),
  getBudgetPlan: vi.fn(),
  getBudgetRecurring: vi.fn(),
  startBudgetPlan: vi.fn(),
  syncSharedRecurring: vi.fn(),
}));
vi.mock("../../utils/budgetDevice", () => ({
  getRememberedBudget: vi.fn(),
  rememberBudget: vi.fn(),
  forgetBudget: vi.fn(),
}));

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
const categories: BudgetCategoryTree = {
  expense: [
    { id: "bills", name: "Bills", icon: "receipt-text", color: 4, subcategories: [{ id: "power", name: "Power" }] },
    {
      id: "food",
      name: "Food",
      icon: "utensils",
      color: 1,
      subcategories: [
        { id: "groceries", name: "Groceries" },
        { id: "coffee", name: "Coffee" },
      ],
    },
    { id: "gifts", name: "Gifts", icon: "gift", color: 5, subcategories: [] },
    { id: "car", name: "Car", icon: "car", color: 2, subcategories: [] },
    { id: "health", name: "Health", icon: "pill", color: 6, subcategories: [] },
  ],
  income: [],
};

let nextId = 0;
const spend = (categoryId: string | null, amount: number, overrides: Partial<BudgetTransaction> = {}): BudgetTransaction => ({
  id: `t${++nextId}`,
  accountId: "cash",
  date: "2026-12-10",
  type: "expense",
  amount,
  currency: "PLN",
  amountMain: amount,
  rate: 1,
  rateDate: "2026-12-10",
  rateOverridden: false,
  payee: "Shop",
  description: "",
  categoryId,
  confirmed: true,
  excluded: false,
  ...overrides,
});
const monthly = (payee: string, day: number, amount: number, overrides: Partial<BudgetRecurring> = {}): BudgetRecurring => ({
  id: payee,
  accountId: "cash",
  type: "expense",
  payee,
  categoryId: "bills",
  amount,
  currency: "PLN",
  amountMain: amount,
  rule: { pattern: { frequency: "monthly", interval: 1, day }, start: "2026-12-01", end: { type: "never" } },
  occurrences: {},
  createdAt: 1,
  ...overrides,
});
const plan = (limits: Record<string, number>): BudgetPlan => ({ month: "2026-12", limits, plannedIncome: {} });

const FULL_PLAN = plan({ bills: 170000, groceries: 100000, coffee: 20000, gifts: 60000 });
const FULL_SPENDING = [
  spend("bills", 164000),
  spend("groceries", 50000),
  spend("coffee", 18000),
  spend("gifts", 74218),
  spend("car", 5000),
  spend(null, 2850),
];

type Month = { plan: BudgetPlan | null; transactions: BudgetTransaction[]; recurring: BudgetRecurring[] };
const setUp = ({ plan: stored = FULL_PLAN, transactions = FULL_SPENDING, recurring = [] }: Partial<Month> = {}) => {
  vi.mocked(budgetApi.getBudgetPlan).mockResolvedValue(stored);
  vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue(transactions);
  vi.mocked(budgetApi.getBudgetRecurring).mockResolvedValue({ recurring, dismissedKeys: {}, sources: {} });
};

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
      <BudgetPlannerWidget size="medium" contentHeight={43} skeleton={<p>Skeleton</p>} onHeaderChange={setHeader} {...props} />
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

/** Every element is this wide, in px (16 px = 1 rem): jsdom does no layout */
const setWidth = (width: number) => vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);

const renderWidget = (props: WidgetProps = {}, lng = "en") => {
  const i18nInstance = createTestI18n({ en: { planning: en }, pl: { planning: pl } });
  void i18nInstance.changeLanguage(lng);
  return renderWithProviders(
    <FrameBoundary>
      <Frame {...props} />
    </FrameBoundary>,
    { i18nInstance, user: createMockUser({ uid: "alice" }) },
  );
};

const events = userEvent.setup();
/** Spaces inside amounts are no-break ones */
const textOf = (element: HTMLElement) => element.textContent?.replace(/\s/g, " ") ?? "";
const totals = () => screen.getAllByRole("definition").map(textOf);
const rowsOf = (name: string) => within(screen.getByRole("list", { name })).getAllByRole("listitem").map(textOf);
const loaded = () => screen.findByRole("meter", { name: "Used of the plan" });

describe("BudgetPlannerWidget", () => {
  beforeAll(async () => {
    const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
    unlocked = { uid: "alice", keyId: "key-1", userKey };
  });
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 12), toFake: ["Date"] });
    document.documentElement.style.fontSize = "16px";
    setWidth(400);
    vi.mocked(budgetDevice.forgetBudget).mockResolvedValue(undefined);
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(locked);
    vi.mocked(budgetApi.openBudget).mockImplementation(async (_locked, budget) => budget);
    vi.mocked(budgetApi.getBudgetProfile).mockResolvedValue({
      mainCurrency: "PLN",
      mainAccountId: "cash",
      fileAccountMappings: {},
      publicKeyPins: {},
    });
    vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([account]);
    vi.mocked(budgetApi.getBudgetCategories).mockResolvedValue(categories);
    setUp();
    // The session outlives a render: every test starts locked
    await lockBudget();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
    document.documentElement.style.fontSize = "";
  });

  it("shows what is left of the plan as the Planner's header counts it, with a bar and the days left", async () => {
    renderWidget();
    const meter = await loaded();

    // 3,500.00 planned, 3,062.18 of it spent; the 78.50 without a limit is outside
    expect(screen.getByText("Left · December")).toBeInTheDocument();
    expect(totals()).toEqual(["PLN 437.82", "PLN 78.50", "8 days"]);
    expect(meter).toHaveAttribute("aria-valuetext", "87%");
    expect(textOf(document.body)).toContain("PLN 3,062.18 of PLN 3,500.00");
  });

  it("lists every limit by the share used, the highest first, and says by how much one is exceeded", async () => {
    renderWidget();
    await loaded();

    expect(rowsOf("Limits")).toEqual([
      "GiftsOver by PLN 142.18",
      "BillsPLN 1,640.00 of PLN 1,700.00",
      "Food / CoffeePLN 180.00 of PLN 200.00",
      "Food / GroceriesPLN 500.00 of PLN 1,000.00",
    ]);
    for (const link of within(screen.getByRole("list", { name: "Limits" })).getAllByRole("link")) {
      expect(link).toHaveAttribute("href", "/planning/budget/planner");
    }
  });

  it("lists only the unpaid recurring expenses the Planner counts, overdue first, leading to the Recurring tab", async () => {
    setUp({
      recurring: [
        monthly("Netflix", 28, 6700),
        monthly("Gym", 20, 12900),
        monthly("Due today", 24, 100, { categoryId: null }),
        monthly("Paid", 27, 7900, {
          occurrences: { "2026-12-27": { transactionId: "t1", date: "2026-12-23", amount: 7900, amountMain: 7900 } },
        }),
        monthly("Salary", 29, 900000, { type: "income" }),
        monthly("Savings", 29, 50000, { excluded: true }),
      ],
    });
    renderWidget();
    await loaded();

    expect(rowsOf("Upcoming recurring")).toEqual([
      "Dec 20GymOverdue-PLN 129.00",
      "Dec 24Due today-PLN 1.00",
      "Dec 28Netflix-PLN 67.00",
    ]);
    expect(screen.getByRole("link", { name: /Netflix/ })).toHaveAttribute("href", "/planning/budget/transactions#recurring");
  });

  it("says that the plan is exceeded, and by how much", async () => {
    setUp({ plan: plan({ gifts: 60000 }), transactions: [spend("gifts", 74218)] });
    renderWidget();

    expect(await loaded()).toHaveAttribute("aria-valuetext", "124%");
    expect(screen.getByText("Over plan")).toBeInTheDocument();
    expect(totals()[0]).toBe("PLN 142.18");
  });

  it.each([
    ["en", "No plan for December", "Plan the month"],
    ["pl", "Brak planu na grudzień", "Zaplanuj miesiąc"],
  ])("leads to the Planner in a month without a plan and starts none (%s)", async (lng, sentence, link) => {
    setUp({ plan: null });
    renderWidget({}, lng);

    expect(await screen.findByText(sentence)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: link })).toHaveAttribute("href", "/planning/budget/planner");
    expect(budgetApi.startBudgetPlan).not.toHaveBeenCalled();
  });

  it("shows a plan without transactions with nothing spent", async () => {
    setUp({ plan: plan({ bills: 170000, gifts: 60000 }), transactions: [] });
    renderWidget();
    await loaded();

    expect(totals()).toEqual(["PLN 2,300.00", "PLN 0.00", "8 days"]);
    expect(screen.getByText("No transactions in December")).toBeInTheDocument();
    expect(rowsOf("Limits")).toEqual(["BillsPLN 0.00 of PLN 1,700.00", "GiftsPLN 0.00 of PLN 600.00"]);
  });

  it("shows a plan without limits", async () => {
    setUp({ plan: plan({}) });
    renderWidget();

    expect(await loaded()).toHaveAttribute("aria-valuetext", "0%");
    expect(totals()).toEqual(["PLN 0.00", "PLN 3,140.68", "8 days"]);
    expect(screen.getByText("No limits yet")).toBeInTheDocument();
  });

  describe("sizes", () => {
    const recurring = [monthly("Gym", 20, 12900), monthly("Internet", 27, 7900), monthly("Netflix", 28, 6700)];
    const count = (name: string) => {
      const list = screen.queryByRole("list", { name });
      return list ? within(list).getAllByRole("listitem").length : 0;
    };

    // Content heights of 2, 3, 5 and 8 rows on a desktop, 12.5 of 3 rows on a phone
    it.each([
      ["small", 7, 400, { limits: 0, outside: false, recurring: 0 }],
      ["small", 13, 400, { limits: 2, outside: true, recurring: 0 }],
      ["small", 12.5, 110, { limits: 2, outside: true, recurring: 0 }],
      ["small", 25, 400, { limits: 4, outside: true, recurring: 2 }],
      ["small", 43, 400, { limits: 4, outside: true, recurring: 3 }],
      ["medium", 13, 400, { limits: 3, outside: false, recurring: 0 }],
      ["large", 13, 700, { limits: 2, outside: false, recurring: 2 }],
      // A phone: the recurring expenses go under the limits
      ["large", 13, 300, { limits: 3, outside: false, recurring: 0 }],
    ] as const)("%s, %s rem high, %s px wide: only whole rows, the most important first", async (size, contentHeight, width, expected) => {
      setWidth(width);
      setUp({ recurring });
      renderWidget({ size, contentHeight });
      await loaded();

      // Beyond the totals, which only a small widget lacks it in
      const outside = size === "small" && screen.queryByText("Outside the plan") !== null;
      expect({ limits: count("Limits"), outside, recurring: count("Upcoming recurring") }).toEqual(expected);
    });

    it("has only shares in a narrow widget, and the recurring expenses on two lines", async () => {
      setWidth(110);
      setUp({ recurring });
      renderWidget({ size: "small" });
      await loaded();

      expect(screen.getByText("Left")).toBeInTheDocument();
      expect(textOf(document.body)).toContain("of PLN 3,500.008 days");
      expect(rowsOf("Limits")).toEqual(["GiftsExceeded124%", "Bills96%", "Food / Coffee90%", "Food / Groceries50%"]);
      expect(rowsOf("Upcoming recurring")).toEqual(["GymOverdue-PLN 129.00", "InternetDec 27-PLN 79.00", "NetflixDec 28-PLN 67.00"]);
    });
  });

  it("hides every amount, also from the bars, and keeps names, shares and days", async () => {
    setUp({ recurring: [monthly("Gym", 20, 12900)] });
    renderWidget();
    await loaded();
    await events.click(screen.getByRole("button", { name: "Hide amounts" }));

    expect(totals()).toEqual(["•••", "•••", "8 days"]);
    expect(rowsOf("Limits")[0]).toBe("GiftsOver by •••");
    expect(rowsOf("Upcoming recurring")).toEqual(["Dec 20GymOverdue•••"]);
    for (const meter of screen.getAllByRole("meter")) {
      expect(meter).toHaveAttribute("aria-valuetext", expect.stringMatching(/^\d+%$/));
      expect(meter).toHaveAttribute("aria-valuemax", "100");
    }
    await events.click(screen.getByRole("button", { name: "Show amounts" }));
  });

  it("is locked and unlocked with the other Budget widgets", async () => {
    const { queryClient } = renderWidget();
    await loaded();
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(null);
    await events.click(screen.getByRole("button", { name: "Lock budget" }));

    expect(await screen.findByText("The Budget is locked")).toBeInTheDocument();
    expect(queryClient.getQueryData(budgetKeys.plan("alice", "2026-12"))).toBeUndefined();
    expect(budgetApi.syncSharedRecurring).not.toHaveBeenCalled();
  });

  it("does not believe a missing plan offline", async () => {
    setUp({ plan: null });
    const { queryClient } = renderWidget({ isOffline: true });
    await waitFor(() => expect(queryClient.getQueryData(budgetKeys.plan("alice", "2026-12"))).toBeNull());

    expect(await screen.findByText("Skeleton")).toBeInTheDocument();
    expect(screen.queryByText(/^No plan/)).not.toBeInTheDocument();
    // The next visit asks again
    expect(queryClient.getQueryState(budgetKeys.plan("alice", "2026-12"))?.isInvalidated).toBe(true);
  });

  it("hands a failure over to its frame", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(budgetApi.getBudgetPlan).mockRejectedValue(new Error("Broken"));
    renderWidget();

    expect(await screen.findByText("Frame: Broken")).toBeInTheDocument();
  });
});
