import { describe, expect, it } from "vitest";
import type {
  BudgetAccount,
  BudgetCategory,
  BudgetCategoryTree,
  BudgetRecurring,
  BudgetTransaction,
} from "../../api/budget";
import { UNCATEGORIZED_FILTER } from "../transactionFilters";
import {
  buildRangeLedgers,
  categorySeries,
  categoryStats,
  defaultAnalysisCategory,
  largestOneOffExpenses,
  topPayees,
  type AnalysisCategory,
} from "./budgetAnalysis";

const accounts: BudgetAccount[] = [
  { id: "main", name: "mBank", defaultCurrency: "PLN", hidden: false, shared: false, ownerId: "me", members: [], createdAt: 1 },
  { id: "savings", name: "Savings", defaultCurrency: "PLN", hidden: true, shared: false, ownerId: "me", members: [], createdAt: 2 },
];

const category = (id: string, subcategories: string[] = []): BudgetCategory => ({
  id,
  name: id,
  icon: "tag",
  color: 1,
  subcategories: subcategories.map((sub) => ({ id: sub, name: sub })),
});

const tree: BudgetCategoryTree = {
  expense: [category("food", ["groceries", "restaurants"]), category("home", ["rent"])],
  income: [category("salary")],
};

let nextId = 0;
const tx = (overrides: Partial<BudgetTransaction>): BudgetTransaction => ({
  id: `t${++nextId}`,
  accountId: "main",
  date: "2026-11-10",
  type: "expense",
  amount: 100,
  currency: "PLN",
  amountMain: 100,
  rate: 1,
  rateDate: "2026-11-10",
  rateOverridden: false,
  payee: "Shop",
  description: "",
  categoryId: "groceries",
  confirmed: true,
  excluded: false,
  ...overrides,
});

const months = ["2026-09", "2026-10", "2026-11"];
const rangeOf = (transactions: BudgetTransaction[], range = months) =>
  buildRangeLedgers({ months: range, transactions, accounts });

describe("categorySeries", () => {
  it("sums a category with its subcategories per month of the range", () => {
    const range = rangeOf([
      tx({ date: "2026-09-02", categoryId: "food", amountMain: 50 }),
      tx({ date: "2026-09-03", categoryId: "groceries", amountMain: 100 }),
      tx({ date: "2026-11-04", categoryId: "restaurants", amountMain: 30 }),
      tx({ date: "2026-11-05", categoryId: "rent", amountMain: 900 }),
    ]);
    expect(categorySeries(range, tree, { type: "expense", id: "food" })).toEqual([
      { month: "2026-09", amount: 150 },
      { month: "2026-10", amount: 0 },
      { month: "2026-11", amount: 30 },
    ]);
    expect(categorySeries(range, tree, { type: "expense", id: "groceries" }).map((point) => point.amount)).toEqual([
      100, 0, 0,
    ]);
  });

  it("counts split-offs under their own subcategory and leaves out excluded split-offs", () => {
    const range = rangeOf([
      tx({
        date: "2026-11-02",
        categoryId: "groceries",
        amount: 300,
        amountMain: 300,
        splitOffs: [
          { id: "s1", amount: 100, categoryId: "rent", note: "", excluded: false },
          { id: "s2", amount: 50, categoryId: "restaurants", note: "", excluded: true },
        ],
      }),
    ]);
    expect(categorySeries(range, tree, { type: "expense", id: "groceries" }).at(-1)?.amount).toBe(150);
    expect(categorySeries(range, tree, { type: "expense", id: "rent" }).at(-1)?.amount).toBe(100);
    expect(categorySeries(range, tree, { type: "expense", id: "food" }).at(-1)?.amount).toBe(150);
  });

  it("selects Uncategorized of one type: no category or one no longer in the tree", () => {
    const range = rangeOf([
      tx({ date: "2026-11-02", categoryId: null, amountMain: 10 }),
      tx({ date: "2026-11-03", categoryId: "gone", amountMain: 20 }),
      tx({ date: "2026-11-04", type: "income", categoryId: null, amountMain: 1000 }),
    ]);
    expect(categorySeries(range, tree, { type: "expense", id: UNCATEGORIZED_FILTER }).at(-1)?.amount).toBe(30);
    expect(categorySeries(range, tree, { type: "income", id: UNCATEGORIZED_FILTER }).at(-1)?.amount).toBe(1000);
  });

  it("ignores excluded transactions and hidden accounts", () => {
    const range = rangeOf([
      tx({ date: "2026-11-02", amountMain: 10 }),
      tx({ date: "2026-11-03", amountMain: 20, excluded: true }),
      tx({ date: "2026-11-04", amountMain: 40, accountId: "savings" }),
    ]);
    expect(categorySeries(range, tree, { type: "expense", id: "groceries" }).at(-1)?.amount).toBe(10);
  });

  it("does not mix types", () => {
    const range = rangeOf([tx({ date: "2026-11-02", type: "income", categoryId: "salary", amountMain: 5000 })]);
    expect(categorySeries(range, tree, { type: "income", id: "salary" }).at(-1)?.amount).toBe(5000);
    expect(categorySeries(range, tree, { type: "expense", id: "salary" }).at(-1)?.amount).toBe(0);
  });
});

describe("categoryStats", () => {
  const food: AnalysisCategory = { type: "expense", id: "food" };

  it("compares the current month with the previous one and with the average of the earlier months", () => {
    const range = rangeOf([
      tx({ date: "2026-09-02", categoryId: "food", amountMain: 100 }),
      tx({ date: "2026-10-02", categoryId: "food", amountMain: 200 }),
      tx({ date: "2026-11-02", categoryId: "food", amountMain: 240 }),
    ]);
    expect(categoryStats(range, categorySeries(range, tree, food))).toEqual({
      current: 240,
      previous: 200,
      previousChange: 40,
      average: 150,
      averageChange: 90,
      averageMonths: ["2026-09", "2026-10"],
    });
  });

  it("counts earlier months without an amount as 0", () => {
    const range = rangeOf([
      tx({ date: "2026-09-02", categoryId: "food", amountMain: 300 }),
      tx({ date: "2026-10-02", categoryId: "salary", type: "income", amountMain: 5000 }),
    ]);
    const stats = categoryStats(range, categorySeries(range, tree, food));
    expect(stats.average).toBe(150);
    expect(stats.averageMonths).toEqual(["2026-09", "2026-10"]);
  });

  it("starts the average at the month of the first counted transaction (any category)", () => {
    const range = rangeOf(
      [
        tx({ date: "2026-08-20", categoryId: "rent", amountMain: 900 }),
        tx({ date: "2026-09-20", categoryId: "food", amountMain: 90 }),
        tx({ date: "2026-10-01", excluded: true, categoryId: "food", amountMain: 999 }),
      ],
      ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"],
    );
    const stats = categoryStats(range, categorySeries(range, tree, food));
    expect(stats.averageMonths).toEqual(["2026-08", "2026-09", "2026-10"]);
    expect(stats.average).toBe(30);
  });

  it("has no average without a counted month before the current one", () => {
    const range = rangeOf([tx({ date: "2026-11-02", categoryId: "food", amountMain: 70 })]);
    expect(categoryStats(range, categorySeries(range, tree, food))).toEqual({
      current: 70,
      previous: 0,
      previousChange: 70,
      average: null,
      averageChange: null,
      averageMonths: [],
    });
  });

  it("rounds the average to minor units", () => {
    const range = rangeOf([
      tx({ date: "2026-09-02", categoryId: "food", amountMain: 100 }),
      tx({ date: "2026-10-02", categoryId: "food", amountMain: 101 }),
    ]);
    expect(categoryStats(range, categorySeries(range, tree, food)).average).toBe(101);
  });
});

const recurringMatching = (...transactionIds: string[]): BudgetRecurring => ({
  id: "rec",
  accountId: "main",
  type: "expense",
  payee: "Landlord",
  categoryId: "rent",
  amount: 100,
  currency: "PLN",
  amountMain: 100,
  rule: { pattern: { frequency: "monthly", interval: 1, day: 1 }, start: "2026-01-01", end: { type: "never" } },
  occurrences: Object.fromEntries(
    transactionIds.map((transactionId, index) => [
      `2026-1${index}-01`,
      { transactionId, date: `2026-1${index}-01`, amount: 100, amountMain: 100 },
    ]),
  ),
  createdAt: 1,
});

describe("largestOneOffExpenses", () => {
  it("lists the largest counted expenses, leaving out recurring matches, income, excluded and hidden", () => {
    const rent = tx({ date: "2026-10-01", amountMain: 9000, payee: "Landlord" });
    const range = rangeOf([
      rent,
      tx({ date: "2026-09-05", amountMain: 500, payee: "IKEA" }),
      tx({ date: "2026-11-05", amountMain: 300, payee: "Allegro" }),
      tx({ date: "2026-11-06", type: "income", categoryId: "salary", amountMain: 50000 }),
      tx({ date: "2026-11-07", amountMain: 8000, excluded: true }),
      tx({ date: "2026-11-08", amountMain: 7000, accountId: "savings" }),
    ]);
    const largest = largestOneOffExpenses(range, [recurringMatching(rent.id)]);
    expect(largest.map(({ transaction, amount }) => [transaction.payee, amount])).toEqual([
      ["IKEA", 500],
      ["Allegro", 300],
    ]);
  });

  it("lowers a purchase by its excluded split-offs (a linked refund), keeps the others", () => {
    const range = rangeOf([
      tx({
        payee: "Shoes",
        amount: 1000,
        amountMain: 1000,
        splitOffs: [
          { id: "refund", amount: 600, categoryId: null, note: "", excluded: true },
          { id: "gift", amount: 100, categoryId: "rent", note: "", excluded: false },
        ],
      }),
      tx({ payee: "Books", amountMain: 450 }),
      // Fully refunded: spent nothing
      tx({ payee: "Returned", splitOffs: [{ id: "r", amount: 100, categoryId: null, note: "", excluded: true }] }),
    ]);
    expect(largestOneOffExpenses(range, []).map(({ transaction, amount }) => [transaction.payee, amount])).toEqual([
      ["Books", 450],
      ["Shoes", 400],
    ]);
  });

  it("keeps the top 5 and puts the newer date first on ties", () => {
    const range = rangeOf([
      tx({ date: "2026-09-01", amountMain: 100, payee: "older" }),
      tx({ date: "2026-11-01", amountMain: 100, payee: "newer" }),
      ...[600, 500, 400, 300, 50].map((amountMain) => tx({ date: "2026-10-01", amountMain, payee: String(amountMain) })),
    ]);
    expect(largestOneOffExpenses(range, []).map(({ transaction }) => transaction.payee)).toEqual([
      "600",
      "500",
      "400",
      "300",
      "newer",
    ]);
  });
});

describe("topPayees", () => {
  it("groups by account number, else by the payee lowercased with whitespace collapsed", () => {
    const range = rangeOf([
      tx({ date: "2026-09-01", payee: "BIEDRONKA", amountMain: 100 }),
      tx({ date: "2026-10-01", payee: "  biedronka ", amountMain: 200 }),
      tx({ date: "2026-11-01", payee: "Biedronka   Sp", amountMain: 10 }),
      tx({ date: "2026-09-02", payee: "ORLEN 1", counterpartyAccount: "123", amountMain: 50 }),
      tx({ date: "2026-11-02", payee: "Orlen Stacja", counterpartyAccount: "123", amountMain: 60 }),
      tx({ date: "2026-11-03", payee: "Orlen Stacja", counterpartyAccount: "999", amountMain: 5 }),
    ]);
    expect(topPayees(range, [])).toEqual([
      { id: "payee:biedronka", name: "biedronka", total: 300, count: 2 },
      { id: "account:123", name: "Orlen Stacja", total: 110, count: 2 },
      { id: "payee:biedronka sp", name: "Biedronka   Sp", total: 10, count: 1 },
      { id: "account:999", name: "Orlen Stacja", total: 5, count: 1 },
    ]);
  });

  it("leaves out recurring matches, income, excluded and hidden, and keeps the top 5", () => {
    const rent = tx({ payee: "Landlord", amountMain: 9000 });
    const range = rangeOf([
      rent,
      tx({ type: "income", categoryId: "salary", payee: "Employer", amountMain: 50000 }),
      tx({ payee: "Excluded", amountMain: 8000, excluded: true }),
      tx({ payee: "Hidden", amountMain: 7000, accountId: "savings" }),
      ...["a", "b", "c", "d", "e", "f"].map((payee, index) => tx({ payee, amountMain: 100 - index })),
    ]);
    expect(topPayees(range, [recurringMatching(rent.id)]).map(({ name }) => name)).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("defaultAnalysisCategory", () => {
  it("picks the expense category with the largest total in the range", () => {
    const range = rangeOf([
      tx({ date: "2026-09-02", categoryId: "rent", amountMain: 500 }),
      tx({ date: "2026-10-02", categoryId: "groceries", amountMain: 400 }),
      tx({ date: "2026-11-02", categoryId: "restaurants", amountMain: 200 }),
      tx({ date: "2026-11-03", type: "income", categoryId: "salary", amountMain: 9000 }),
      tx({ date: "2026-11-04", categoryId: "home", amountMain: 900, excluded: true }),
    ]);
    expect(defaultAnalysisCategory(range, tree)).toEqual({ type: "expense", id: "food" });
  });

  it("is null when the range has no expenses", () => {
    const range = rangeOf([tx({ date: "2026-11-03", type: "income", categoryId: "salary", amountMain: 9000 })]);
    expect(defaultAnalysisCategory(range, tree)).toBeNull();
  });
});
