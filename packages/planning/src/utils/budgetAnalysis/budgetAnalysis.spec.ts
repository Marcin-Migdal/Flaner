import { describe, expect, it } from "vitest";
import type { BudgetAccount, BudgetCategory, BudgetCategoryTree, BudgetTransaction } from "../../api/budget";
import { UNCATEGORIZED_FILTER } from "../transactionFilters";
import {
  buildRangeLedgers,
  categorySeries,
  categoryStats,
  defaultAnalysisCategory,
  type AnalysisCategory,
} from "./budgetAnalysis";

const accounts: BudgetAccount[] = [
  { id: "main", name: "mBank", defaultCurrency: "PLN", hidden: false, createdAt: 1 },
  { id: "savings", name: "Savings", defaultCurrency: "PLN", hidden: true, createdAt: 2 },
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
