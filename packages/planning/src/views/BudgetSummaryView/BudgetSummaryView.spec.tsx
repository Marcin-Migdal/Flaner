import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { Route, Routes, useLocation } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import * as budgetApi from "../../api/budget";
import type {
  BudgetCategoryTree,
  BudgetPlan,
  BudgetRecurring,
  BudgetTransaction,
  UnlockedBudget,
} from "../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../context/BudgetContext";
import { BudgetSummaryView } from "./BudgetSummaryView";

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

vi.mock("../../api/budget", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/budget")>()),
  getBudgetProfile: vi.fn(),
  getBudgetAccounts: vi.fn(),
  getBudgetCategories: vi.fn(),
  getBudgetTransactions: vi.fn(),
  getBudgetPlan: vi.fn(),
  getBudgetRecurring: vi.fn(),
}));

const i18n = createTestI18n({ en: { planning: en } });
const user = createMockUser({ uid: "user-1" });

const categories: BudgetCategoryTree = {
  expense: [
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
    { id: "home", name: "Home", icon: "house", color: 2, subcategories: [] },
  ],
  income: [{ id: "salary", name: "Salary", icon: "wallet", color: 3, subcategories: [] }],
};

let nextId = 0;
const tx = (overrides: Partial<BudgetTransaction>): BudgetTransaction => ({
  id: `t${++nextId}`,
  accountId: "main",
  date: "2026-11-10",
  type: "expense",
  amount: 1000,
  currency: "PLN",
  amountMain: 1000,
  rate: 1,
  rateDate: "2026-11-10",
  rateOverridden: false,
  payee: "Biedronka",
  description: "",
  categoryId: "groceries",
  confirmed: true,
  excluded: false,
  ...overrides,
});

const setUp = ({
  transactions = [],
  plan = null,
  recurring = [],
}: { transactions?: BudgetTransaction[]; plan?: BudgetPlan | null; recurring?: BudgetRecurring[] } = {}) => {
  vi.mocked(budgetApi.getBudgetProfile).mockResolvedValue({ mainCurrency: "PLN", mainAccountId: "main", fileAccountMappings: {} });
  vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([
    { id: "main", name: "mBank", defaultCurrency: "PLN", hidden: false, shared: false, ownerId: "me", members: [], createdAt: 1 },
  ]);
  vi.mocked(budgetApi.getBudgetCategories).mockResolvedValue(categories);
  // One query per month: each gets its own month's rows
  vi.mocked(budgetApi.getBudgetTransactions).mockImplementation(async (_, { from }) =>
    transactions.filter((transaction) => transaction.date.startsWith(from)),
  );
  vi.mocked(budgetApi.getBudgetPlan).mockResolvedValue(plan);
  vi.mocked(budgetApi.getBudgetRecurring).mockResolvedValue({ recurring: recurring, dismissedKeys: {}, sources: {} });
};

const Unlocked = ({ children }: { children: ReactNode }) => {
  const { budget: unlocked, setBudget } = useBudgetSession();
  useEffect(() => setBudget(budget), [setBudget]);
  return unlocked ? children : null;
};

const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{`${location.pathname}${location.search}${location.hash}`}</output>;
};

const renderView = (entry = "/planning/budget/summary?month=2026-11") =>
  renderWithProviders(
    <BudgetProvider>
      <Unlocked>
        <Routes>
          <Route path="/planning/budget">
            <Route
              path="summary"
              element={
                <>
                  <BudgetSummaryView />
                  <LocationProbe />
                </>
              }
            />
            <Route path="transactions" element={<LocationProbe />} />
            <Route path="planner" element={<LocationProbe />} />
          </Route>
        </Routes>
      </Unlocked>
    </BudgetProvider>,
    { i18nInstance: i18n, initialEntries: [entry], user },
  );


describe("BudgetSummaryView", () => {
  beforeEach(() => setUp());
  afterEach(() => vi.clearAllMocks());

  it("ranks categories, drills into subcategories and opens a subcategory's transactions", async () => {
    setUp({
      transactions: [
        tx({ categoryId: "groceries", amountMain: 30000 }),
        tx({ categoryId: "coffee", amountMain: 5000 }),
        tx({ categoryId: "home", amountMain: 20000 }),
      ],
    });
    renderView();

    const list = await screen.findByRole("list", { name: "Categories by spending" });
    const rows = within(list).getAllByRole("button");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("Food"),
      expect.stringContaining("Home"),
    ]);

    await userEvent.click(within(list).getByRole("button", { name: /Food/ }));
    const drilled = screen.getByRole("list", { name: "Food" });
    expect(within(drilled).getAllByRole("button").map((row) => row.textContent)).toEqual([
      expect.stringContaining("Groceries"),
      expect.stringContaining("Coffee"),
    ]);
    expect(screen.getByRole("button", { name: "All categories" })).toBeInTheDocument();

    await userEvent.click(within(drilled).getByRole("button", { name: /Coffee/ }));
    expect(screen.getByRole("status", { name: "location" })).toHaveTextContent(
      "/planning/budget/transactions?month=2026-11&categories=coffee&direction=expense",
    );
  });

  it("keeps the category drilled into in the hash, so coming back reopens it", async () => {
    setUp({ transactions: [tx({ categoryId: "groceries", amountMain: 30000 }), tx({ categoryId: "coffee", amountMain: 5000 })] });
    renderView("/planning/budget/summary?month=2026-11#food");

    expect(await screen.findByRole("list", { name: "Food" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "All categories" }));
    expect(await screen.findByRole("list", { name: "Categories by spending" })).toBeInTheDocument();
  });

  it("shows month totals with the change against the previous month", async () => {
    setUp({
      transactions: [
        tx({ date: "2026-10-05", amountMain: 10000 }),
        tx({ date: "2026-11-05", amountMain: 25000 }),
        tx({ date: "2026-11-06", type: "income", categoryId: "salary", amountMain: 500000 }),
      ],
    });
    renderView();

    const card = (await screen.findByRole("heading", { name: "Month totals" })).closest("[data-slot=card]");
    if (!(card instanceof HTMLElement)) throw new Error("no totals card");
    expect(within(card).getByText(/^Up PLN\s150\.00 vs October$/)).toBeInTheDocument();
    expect(within(card).getByText(/^Up PLN\s5,000\.00 vs October$/)).toBeInTheDocument();
    expect(within(card).getByText(/^Up PLN\s4,850\.00 vs October$/)).toBeInTheDocument();
  });

  it("shows plan progress and the to-review count linking to unconfirmed transactions", async () => {
    setUp({
      transactions: [
        tx({ categoryId: "food", amountMain: 12000 }),
        tx({ categoryId: "home", amountMain: 3000, confirmed: false }),
        tx({ categoryId: null, amountMain: 1000, confirmed: false }),
      ],
      plan: { month: "2026-11", limits: { food: 10000 }, plannedIncome: {} },
    });
    renderView();

    // All of the month's expenses against the sum of limits, as the Planner header
    expect(await screen.findByRole("meter", { name: "Expenses against limits" })).toHaveAttribute(
      "aria-valuetext",
      expect.stringMatching(/^PLN\s160\.00 of PLN\s100\.00$/),
    );
    const limits = screen.getByRole("list", { name: "Limits" });
    expect(within(limits).getByRole("meter", { name: "Food" })).toHaveAttribute(
      "aria-valuetext",
      expect.stringMatching(/^PLN\s120\.00 of PLN\s100\.00$/),
    );
    expect(within(limits).getByText(/^Over by PLN\s20\.00$/)).toBeInTheDocument();
    expect(screen.getByText("2 transactions to review")).toBeInTheDocument();
    expect(screen.getByText("2 unconfirmed · 1 uncategorized")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", { name: "Review in Transactions" }));
    expect(screen.getByRole("status", { name: "location" })).toHaveTextContent(
      "/planning/budget/transactions?month=2026-11&status=unconfirmed",
    );
  });

  it("shows the 12 months of income vs expenses ending on the chosen month", async () => {
    setUp({ transactions: [tx({ date: "2025-12-03", amountMain: 7000 }), tx({ amountMain: 2000 })] });
    renderView();

    const chart = await screen.findByRole("graphics-document", { name: /^Income vs expenses/ });
    expect(within(chart).getAllByRole("graphics-object")).toHaveLength(12);
    expect(screen.getByText(/^November 2026: income PLN\s0\.00 · expenses PLN\s20\.00$/)).toBeInTheDocument();
  });

  it("lists this month's recurring occurrences with N of M done and the amount still expected", async () => {
    const rule = (day: number) => ({
      pattern: { frequency: "monthly" as const, interval: 1, day },
      start: "2026-01-01",
      end: { type: "never" as const },
    });
    const recurring = (overrides: Partial<BudgetRecurring>): BudgetRecurring => ({
      id: "rec",
      accountId: "main",
      type: "expense",
      payee: "Netflix",
      categoryId: "home",
      amount: 4500,
      currency: "PLN",
      amountMain: 4500,
      rule: rule(28),
      occurrences: {},
      createdAt: 1,
      ...overrides,
    });
    setUp({
      recurring: [
        recurring({
          id: "rent",
          payee: "Rent",
          rule: rule(1),
          occurrences: { "2026-11-01": { transactionId: "t", date: "2026-11-01", amount: 200000, amountMain: 200000 } },
        }),
        recurring({ id: "netflix" }),
      ],
    });
    renderView();

    expect(await screen.findByText(/^1 of 2 done · -PLN\s45\.00 still expected$/)).toBeInTheDocument();
    expect(screen.getByText("Rent")).toBeInTheDocument();
    expect(screen.getByText("Netflix")).toBeInTheDocument();
  });

  describe("tabs", () => {
    // Analysis ranges end on the current month: pin "today" to 15 November 2026
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-15T12:00:00"));
    });
    afterEach(() => {
      vi.useRealTimers();
      onlineManager.setOnline(true);
      window.innerWidth = 1024;
    });

    const location = () => screen.getByRole("status", { name: "location" });
    const pickRange = async (label: string) => {
      fireEvent.keyDown(screen.getByRole("combobox", { name: "Range" }), { key: "ArrowDown" });
      await userEvent.click(await screen.findByText(label));
    };

    it("opens on Overview with its month switcher", async () => {
      renderView();

      expect(await screen.findByRole("heading", { name: "Month totals" })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("button", { name: "Previous month" })).toBeInTheDocument();
      expect(screen.queryByRole("combobox", { name: "Range" })).not.toBeInTheDocument();
    });

    it("keeps the tab and the range in the URL", async () => {
      setUp({ transactions: [tx({ date: "2026-11-05" })] });
      renderView("/planning/budget/summary?month=2026-10");

      await userEvent.click(await screen.findByRole("tab", { name: "Analysis" }));
      expect(location()).toHaveTextContent("/planning/budget/summary?month=2026-10&tab=analysis");
      expect(await screen.findByText("Last 6 months")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Previous month" })).not.toBeInTheDocument();

      await pickRange("Last 3 months");
      expect(location()).toHaveTextContent("/planning/budget/summary?month=2026-10&tab=analysis&range=3");

      await userEvent.click(screen.getByRole("tab", { name: "Overview" }));
      expect(location()).toHaveTextContent("/planning/budget/summary?month=2026-10&range=3");
      expect(await screen.findByRole("heading", { name: "Month totals" })).toBeInTheDocument();
    });

    it("falls back to Overview and to 6 months on invalid parameters", async () => {
      const { unmount } = renderView("/planning/budget/summary?tab=charts");
      expect(await screen.findByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
      unmount();

      renderView("/planning/budget/summary?tab=analysis&range=7");
      expect(await screen.findByRole("tab", { name: "Analysis" })).toHaveAttribute("aria-selected", "true");
      expect(await screen.findByText("Last 6 months")).toBeInTheDocument();
    });

    it("shows the range's months under full-width tabs on a phone", async () => {
      window.innerWidth = 375;
      setUp({ transactions: [tx({ date: "2026-11-05" })] });
      renderView("/planning/budget/summary?tab=analysis&range=6");

      expect(await screen.findByText("Jun – Nov 2026")).toBeInTheDocument();
      expect(screen.getByRole("combobox", { name: "Range" })).toBeInTheDocument();
    });

    it("shows an empty state with a way to Transactions when the range has no counted transactions", async () => {
      // Excluded, and outside the 3 months
      setUp({ transactions: [tx({ date: "2026-11-05", excluded: true }), tx({ date: "2026-07-05" })] });
      renderView("/planning/budget/summary?tab=analysis&range=3");

      expect(await screen.findByRole("heading", { name: "No transactions in this range" })).toBeInTheDocument();
      await userEvent.click(screen.getByRole("link", { name: "Open Transactions" }));
      expect(location()).toHaveTextContent("/planning/budget/transactions?month=2026-11");
    });

    it("shows the analysis when the range has counted transactions", async () => {
      setUp({ transactions: [tx({ date: "2026-07-05" })] });
      renderView("/planning/budget/summary?tab=analysis&range=6");

      expect(await screen.findByRole("tabpanel", { name: "Analysis" })).toBeInTheDocument();
      await vi.waitFor(() => expect(document.querySelector("[data-slot=skeleton]")).toBeNull());
      // Only the range's 6 months are read, not Overview's 12
      expect(budgetApi.getBudgetTransactions).toHaveBeenCalledTimes(6);
      expect(screen.queryByRole("heading", { name: "No transactions in this range" })).not.toBeInTheDocument();
    });

    describe("Category analysis", () => {
      const analysisData = [
        tx({ date: "2026-09-10", categoryId: "groceries", amountMain: 10000 }),
        tx({ date: "2026-10-10", categoryId: "food", amountMain: 20000 }),
        tx({ date: "2026-11-10", categoryId: "coffee", amountMain: 24000 }),
        tx({ date: "2026-11-11", categoryId: "home", amountMain: 30000 }),
        tx({ date: "2026-11-12", categoryId: "home", amountMain: 90000, excluded: true }),
        tx({ date: "2026-10-01", type: "income", categoryId: "salary", amountMain: 500000 }),
        tx({ date: "2026-11-01", type: "income", categoryId: "salary", amountMain: 600000 }),
      ];
      const card = async () => {
        const heading = await screen.findByRole("heading", { name: "Category analysis" });
        const element = heading.closest("[data-slot=chart-container]");
        if (!(element instanceof HTMLElement)) throw new Error("no category card");
        return element;
      };

      it("opens on the largest expense category with its bars, changes and average", async () => {
        setUp({ transactions: analysisData });
        renderView("/planning/budget/summary?tab=analysis&range=6");

        const element = await card();
        expect(within(element).getByText("Food · Jun – Nov 2026")).toBeInTheDocument();
        expect(within(element).getByText("November so far").parentElement).toHaveTextContent(
          /^November so farPLN\s240\.00Day 15 of 30$/,
        );
        expect(within(element).getByText(/^\+PLN\s40\.00$/)).toBeInTheDocument();
        // Spending more is bad: the danger colour, and the words say it
        expect(within(element).getByText("+20% · more than October")).toHaveClass("text-danger-text");
        expect(within(element).getByText(/^\+PLN\s90\.00$/)).toBeInTheDocument();
        expect(within(element).getByText("+60% · more than average")).toBeInTheDocument();
        // The average starts at the first counted month (September), not June
        expect(
          within(element).getByText(
            /^Average PLN\s150\.00 a month, Sep – Oct 2026\. The current month joins the average once it ends\.$/,
          ),
        ).toBeInTheDocument();
        const chart = within(element).getByRole("graphics-document", { name: /^Food per month, Jun\s–\sNov 2026$/ });
        expect(within(chart).getAllByRole("graphics-object")).toHaveLength(6);
      });

      it("switches to an income category, where earning more is good", async () => {
        setUp({ transactions: analysisData });
        renderView("/planning/budget/summary?tab=analysis&range=6");

        const element = await card();
        fireEvent.keyDown(within(element).getByRole("combobox", { name: "Category" }), { key: "ArrowDown" });
        await userEvent.click(await screen.findByRole("option", { name: "Salary" }));

        expect(within(element).getByText("Salary · Jun – Nov 2026")).toBeInTheDocument();
        expect(within(element).getByText("November so far").parentElement).toHaveTextContent(/PLN\s6,000\.00/);
        expect(within(element).getByText("+20% · more than October")).toHaveClass("text-success-text");
      });

      it("tells an income without a category from an expense without one", async () => {
        setUp({
          transactions: [
            tx({ date: "2026-11-05", categoryId: null, amountMain: 1000 }),
            tx({ date: "2026-11-06", type: "income", categoryId: null, amountMain: 70000 }),
          ],
        });
        renderView("/planning/budget/summary?tab=analysis&range=3");

        const element = await card();
        const soFar = () => within(element).getByText("November so far").parentElement;
        expect(soFar()).toHaveTextContent(/PLN\s10\.00/);
        await userEvent.click(within(element).getByRole("combobox", { name: "Category" }));
        await userEvent.click(screen.getAllByRole("option", { name: "Uncategorized" })[1]);

        expect(soFar()).toHaveTextContent(/PLN\s700\.00/);
      });

      it("opens on a category with amounts when the range has only income", async () => {
        setUp({ transactions: [tx({ date: "2026-11-01", type: "income", categoryId: "salary", amountMain: 5000 })] });
        renderView("/planning/budget/summary?tab=analysis&range=3");

        expect(within(await card()).getByText("Salary · Sep – Nov 2026")).toBeInTheDocument();
      });

      it("says so when the category has no amount in the range", async () => {
        setUp({ transactions: [tx({ date: "2026-11-05", categoryId: "home" })] });
        renderView("/planning/budget/summary?tab=analysis&range=3");

        const element = await card();
        fireEvent.keyDown(within(element).getByRole("combobox", { name: "Category" }), { key: "ArrowDown" });
        await userEvent.click(await screen.findByRole("button", { name: "Show the subcategories of Food" }));
        await userEvent.click(screen.getByRole("option", { name: "Groceries" }));

        expect(within(element).getByText("No amounts in Food / Groceries in this range.")).toBeInTheDocument();
        expect(within(element).queryByRole("graphics-document")).not.toBeInTheDocument();
      });
    });

    it("lists the largest one-off expenses and top payees without recurring payments", async () => {
      const rent = tx({ date: "2026-10-01", categoryId: "home", payee: "Landlord", amountMain: 200000 });
      setUp({
        transactions: [
          rent,
          tx({ date: "2026-09-12", categoryId: "home", payee: "IKEA", amountMain: 124590 }),
          tx({ date: "2026-11-03", payee: "BIEDRONKA", amountMain: 4000 }),
          tx({ date: "2026-11-08", payee: "Biedronka ", amountMain: 6000 }),
          tx({ date: "2026-11-09", type: "income", categoryId: "salary", payee: "Employer", amountMain: 900000 }),
        ],
        recurring: [
          {
            id: "rent",
            accountId: "main",
            type: "expense",
            payee: "Landlord",
            categoryId: "home",
            amount: 200000,
            currency: "PLN",
            amountMain: 200000,
            rule: { pattern: { frequency: "monthly", interval: 1, day: 1 }, start: "2026-01-01", end: { type: "never" } },
            occurrences: {
              "2026-10-01": { transactionId: rent.id, date: "2026-10-01", amount: 200000, amountMain: 200000 },
            },
            createdAt: 1,
          },
        ],
      });
      renderView("/planning/budget/summary?tab=analysis&range=6");

      expect(await screen.findByRole("heading", { name: "Largest one-off expenses" })).toBeInTheDocument();
      expect(
        screen.getByText("Jun – Nov 2026 · rent, loan instalments and subscriptions are left out"),
      ).toBeInTheDocument();
      const largest = screen.getAllByRole("link").filter((link) => link.closest("ol"));
      expect(largest.map((link) => link.textContent)).toEqual([
        expect.stringMatching(/^1IKEAHome · Sep 12, 2026PLN\s1,245\.90$/),
        expect.stringMatching(/^2Biedronka Groceries · Nov 8, 2026PLN\s60\.00$/),
        expect.stringMatching(/^3BIEDRONKAGroceries · Nov 3, 2026PLN\s40\.00$/),
      ]);

      const payees = screen.getByRole("list", { name: "Top payees" });
      expect(within(payees).getByText("IKEA · 1 payment")).toBeInTheDocument();
      expect(within(payees).getByText("Biedronka · 2 payments")).toBeInTheDocument();
      expect(within(payees).queryByText(/Landlord|Employer/)).not.toBeInTheDocument();

      await userEvent.click(largest[0]);
      expect(location()).toHaveTextContent("/planning/budget/transactions?month=2026-09");
    });

    it("says the range is not available offline when some month never loaded", async () => {
      onlineManager.setOnline(false);
      renderView("/planning/budget/summary?tab=analysis");

      expect(
        await screen.findByRole("heading", { name: "This range is not available offline" }),
      ).toBeInTheDocument();
    });
  });
});
